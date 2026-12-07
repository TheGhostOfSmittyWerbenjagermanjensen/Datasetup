# SPDX-License-Identifier: MIT
"""Mask Studio's tagger worker: the process that holds an image-tagging model.

Mask Studio's server starts this file with a Python that has onnxruntime (an existing installation's, or the one
Mask Studio set up for itself) and sends it pictures over a local connection. Keeping the model in a process of its
own means the server itself needs nothing installed.

It runs tagging models in ONNX form. Which kind a model is, is told from the list of tags beside it, and how each
kind wants its picture was taken from the model's own card or documentation and checked against the real model:

    WD taggers (SmilingWolf), IdolSankaku (deepghs)   selected_tags.csv
        laid on white, padded to a square, bicubic to the input size, blue-green-red, 0 to 255
    Z3D-E621-Convnext                                 tags-selected.csv
        the same; its categories are e621's
    JoyTag (fancyfeast)                               top_tags.txt
        padded as above, red-green-blue, 0 to 1, less CLIP's mean over CLIP's deviation; the answer needs a sigmoid
    models converted by deepghs (PixAI Tagger)        selected_tags.csv with preprocess.json
        resized as preprocess.json says (stretched, not padded), normalised as it says; output "prediction"
    Camie Tagger v2                                   <name>-metadata.json
        padded as above to 512, 0 to 1, ImageNet's mean and deviation; output "refined_predictions", then a sigmoid

It is started by the server, not by hand:

    python mask_studio_tag_worker.py --model model.onnx --labels selected_tags.csv
    python mask_studio_tag_worker.py --mock

It prints one line, "READY <port>", and then answers on 127.0.0.1:<port> only, and only requests that carry the
token the server gave it (environment variable MASK_STUDIO_WORKER_TOKEN):

    GET  /info                 what is loaded, on what, and what it is doing now
    POST /tag?floor=0.05       body: the picture -> {"tags": [[name, probability, kind], ...]}, likeliest first.
                               kind is "g" (general), "c" (character), "r" (rating), or the name of another
                               category the model has ("artist", "copyright", "meta", ...). Tags under `floor`
                               are left out, except the ratings, which are always all given.

The server asks /info every few seconds. When nothing has been heard from it for a while, this worker stops too.
"""
import argparse
import contextlib
import csv
import io
import json
import os
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

MAX_BODY = 64 * 1024 * 1024
TOKEN = os.environ.get("MASK_STUDIO_WORKER_TOKEN", "")
DANBOORU = {"0": "g", "1": "artist", "3": "copyright", "4": "c", "5": "meta", "9": "r"}     # selected_tags.csv
E621 = {"0": "g", "1": "artist", "3": "copyright", "4": "c", "5": "g", "7": "meta", "8": "lore"}    # 5 is species
CLIP_MEAN, CLIP_STD = (0.48145466, 0.4578275, 0.40821073), (0.26862954, 0.26130258, 0.27577711)
IMAGENET_MEAN, IMAGENET_STD = (0.485, 0.456, 0.406), (0.229, 0.224, 0.225)
QUIET = 60                               # seconds without a word from the server before this worker stops
_lock = threading.Lock()                 # one picture on the model at a time
_state = {"tagger": None, "device": "?", "args": None, "stage": "waiting", "since": time.time(),
          "heard": time.monotonic(), "busy": 0}


def say(text):
    """Write a line for the server's window. The server may be gone, and that must never stop anything here."""
    try:
        print(text, file=sys.stderr, flush=True)
    except Exception:
        pass


def stage(text):
    _state["stage"], _state["since"] = text, time.time()
    say(text)


def read_picture(body):
    """The request body as an upright RGB picture; a see-through picture is laid on white."""
    from PIL import Image, ImageOps
    with Image.open(io.BytesIO(body)) as im:
        im = ImageOps.exif_transpose(im)
        if im.mode in ("RGBA", "LA", "PA") or (im.mode == "P" and "transparency" in im.info):
            rgba = im.convert("RGBA")
            base = Image.new("RGBA", rgba.size, (255, 255, 255, 255))
            im = Image.alpha_composite(base, rgba)
        return im.convert("RGB")


def read_model(labels):
    """What kind of model the list of tags belongs to. -> {"names": [(name, kind)], and how it wants its picture:
    "pad" (to a square, on white) or stretched, "resample", "bgr", "mean" and "std" (None: plain 0 to 255),
    "output" (a name to prefer), "sigmoid" (True, False, or None to tell from the numbers)}."""
    low = os.path.basename(labels).lower()
    spec = {"pad": True, "resample": "bicubic", "bgr": False, "mean": None, "std": None, "output": "", "sigmoid": None,
            "size": 0}
    if low.endswith(".json"):                     # Camie Tagger: its metadata file
        with open(labels, encoding="utf-8") as f:
            meta = json.load(f)
        maps = meta["dataset_info"]["tag_mapping"]
        kinds = {"general": "g", "character": "c", "rating": "r"}
        names = []
        for i in range(len(maps["idx_to_tag"])):
            name = maps["idx_to_tag"][str(i)]
            kind = str(maps["tag_to_category"].get(name, "general"))
            kind = kinds.get(kind, kind)
            names.append((name[7:] if kind == "r" and name.startswith("rating_") else name, kind))
        spec.update(names=names, mean=IMAGENET_MEAN, std=IMAGENET_STD, output="refined_predictions", sigmoid=True,
                    size=int(meta.get("model_info", {}).get("img_size") or 0))
    elif low.endswith(".txt"):                    # JoyTag: one tag a line, no categories
        with open(labels, encoding="utf-8") as f:
            spec.update(names=[(line.strip(), "g") for line in f if line.strip()], mean=CLIP_MEAN, std=CLIP_STD,
                        sigmoid=True)
    else:
        with open(labels, newline="", encoding="utf-8") as f:
            rows = list(csv.DictReader(f))
        table = E621 if rows and ("post_count" in rows[0] or low == "tags-selected.csv") else DANBOORU
        spec.update(names=[(r["name"], table.get(str(r.get("category", "0")).strip(), "g")) for r in rows], bgr=True)
        steps = os.path.join(os.path.dirname(labels), "preprocess.json")
        if os.path.isfile(steps):                 # a model converted by deepghs says how it wants its picture
            with open(steps, encoding="utf-8") as f:
                stages = json.load(f).get("stages", [])
            spec.update(pad=False, bgr=False, output="prediction", mean=(0.0, 0.0, 0.0), std=(1.0, 1.0, 1.0))
            for st in stages:
                if st.get("type") == "resize":
                    size = st.get("size")
                    spec.update(size=int(size[0] if isinstance(size, (list, tuple)) else size or 0),
                                resample=str(st.get("interpolation") or "bilinear"))
                elif st.get("type") == "normalize":
                    spec.update(mean=tuple(st["mean"]), std=tuple(st["std"]))
                elif st.get("type") not in ("to_tensor", "convert_rgb"):
                    raise ValueError(f"preprocess.json asks for a step Mask Studio does not know: {st.get('type')}.")
    if not spec.get("names"):
        raise ValueError(f"No tags were found in {labels}.")
    return spec


class MockTagger:
    """Stands in for the model with --mock: the same few tags for every picture, plus one that depends on its shape."""
    device = "mock"

    def tag(self, image):
        w, h = image.size
        return [("general", 0.91, "r"), ("sensitive", 0.07, "r"), ("questionable", 0.01, "r"), ("explicit", 0.01, "r"),
                ("1girl", 0.99, "g"), ("solo", 0.95, "g"), ("test_character_(mask_studio)", 0.92, "c"),
                ("wide_image" if w >= h else "tall_image", 0.80, "g"), ("long_hair", 0.62, "g"), ("^_^", 0.55, "g"),
                ("outdoors", 0.40, "g"), ("smile", 0.30, "g"), ("other_character", 0.50, "c"), ("blue_sky", 0.12, "g"),
                ("test_series", 0.97, "copyright"), ("test_artist", 0.45, "artist")]


class OnnxTagger:
    def __init__(self, model, labels):
        stage("starting onnxruntime")
        import numpy
        import onnxruntime as ort
        self.np = numpy
        self.spec = spec = read_model(labels)
        self.labels = spec["names"]
        have = ort.get_available_providers()
        want = [p for p in ("CUDAExecutionProvider", "DmlExecutionProvider", "CoreMLExecutionProvider") if p in have]
        if "CUDAExecutionProvider" in want and hasattr(ort, "preload_dlls"):
            try:                                  # find NVIDIA's libraries where pip put them (it may print: keep
                with contextlib.redirect_stdout(sys.stderr):   # that off the line the server reads)
                    ort.preload_dlls()
            except Exception as e:
                say(f"NVIDIA's libraries could not be loaded ahead of time: {e}")
        stage(f"loading the model from {model}")
        self.session = None
        for providers in ([*want, "CPUExecutionProvider"], ["CPUExecutionProvider"]):
            try:
                self.session = ort.InferenceSession(model, providers=providers)
                break
            except Exception as e:                # a graphics card that cannot be used must not stop tagging
                if providers == ["CPUExecutionProvider"]:
                    raise
                say(f"The model could not be loaded on the graphics card ({e}); using the processor.")
        used = self.session.get_providers()[0]
        self.device = {"CUDAExecutionProvider": "cuda", "DmlExecutionProvider": "directml",
                       "CoreMLExecutionProvider": "coreml", "CPUExecutionProvider": "cpu"}.get(used, used)
        inp = self.session.get_inputs()[0]
        self.input = inp.name
        shape = list(inp.shape)
        if len(shape) == 4 and shape[3] == 3:
            self.channels_last, side = True, shape[1]
        elif len(shape) == 4 and shape[1] == 3:
            self.channels_last, side = False, shape[2]
            if spec["mean"] is None:              # a list of tags in the WD form, but not a WD model
                raise ValueError("This model takes its picture in a form Mask Studio has no description of "
                                 f"(input {shape}, and no preprocess.json beside it).")
        else:
            raise ValueError(f"This model does not take a picture (its input is {shape}), so Mask Studio cannot run it.")
        self.size = side if isinstance(side, int) and side > 0 else spec["size"] or 448
        outs = self.session.get_outputs()
        out = next((o for o in outs if o.name == spec["output"]), None)
        out = out or next((o for o in outs if o.shape and o.shape[-1] == len(self.labels)), outs[0])
        self.output = out.name
        count = out.shape[-1] if out.shape else None
        if isinstance(count, int) and count != len(self.labels):
            raise ValueError(f"The tag list has {len(self.labels)} tags but the model gives {count}: "
                             "they do not belong together.")

    def tag(self, image):
        from PIL import Image
        np, spec = self.np, self.spec
        how = {"bicubic": Image.BICUBIC, "bilinear": Image.BILINEAR, "lanczos": Image.LANCZOS,
               "nearest": Image.NEAREST}.get(spec["resample"], Image.BICUBIC)
        if spec["pad"]:
            w, h = image.size
            side = max(w, h)
            square = Image.new("RGB", (side, side), (255, 255, 255))
            square.paste(image, ((side - w) // 2, (side - h) // 2))
            image = square
        if image.size != (self.size, self.size):
            image = image.resize((self.size, self.size), how)
        arr = np.asarray(image, dtype=np.float32)
        if spec["mean"] is not None:
            arr = (arr / 255.0 - np.array(spec["mean"], np.float32)) / np.array(spec["std"], np.float32)
        if spec["bgr"]:
            arr = arr[:, :, ::-1]
        if not self.channels_last:
            arr = arr.transpose(2, 0, 1)
        out = self.session.run([self.output], {self.input: np.ascontiguousarray(arr, dtype=np.float32)[None]})[0][0]
        sigmoid = spec["sigmoid"]
        if sigmoid is None:                       # probabilities lie between 0 and 1; anything else is not one yet
            sigmoid = bool(out.min() < 0.0 or out.max() > 1.0)
        if sigmoid:
            out = 1.0 / (1.0 + np.exp(-out.astype(np.float64)))
        return [(name, float(p), kind) for (name, kind), p in zip(self.labels, out)]


def tagger():
    """The loaded model: read from disk the first time it is needed, then kept."""
    if _state["tagger"] is None:
        args = _state["args"]
        t = MockTagger() if args.mock else OnnxTagger(args.model, args.labels)
        _state["tagger"], _state["device"] = t, t.device
        stage(f"ready ({t.device})")
    return _state["tagger"]


class Handler(BaseHTTPRequestHandler):
    server_version = "MaskStudioTagWorker/1.0"

    def log_message(self, fmt, *a):
        pass

    def _send(self, code, body, ctype):
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _text(self, code, msg):
        self._send(code, msg.encode("utf-8"), "text/plain; charset=utf-8")

    def _allowed(self):
        import secrets
        return bool(TOKEN) and secrets.compare_digest(self.headers.get("X-Worker-Token", ""), TOKEN)

    def do_GET(self):
        if not self._allowed():
            return self._text(403, "Not allowed.")
        _state["heard"] = time.monotonic()
        if urlparse(self.path).path == "/info":
            info = {"loaded": _state["tagger"] is not None, "device": _state["device"], "stage": _state["stage"],
                    "seconds": round(time.time() - _state["since"]), "busy": _state["busy"] > 0}
            return self._send(200, json.dumps(info).encode(), "application/json")
        self._text(404, "Not found")

    def do_POST(self):
        if not self._allowed():
            return self._text(403, "Not allowed.")
        url = urlparse(self.path)
        q = {k: v[0] for k, v in parse_qs(url.query).items()}
        _state["heard"] = time.monotonic()
        _state["busy"] += 1
        try:
            if url.path != "/tag":
                return self._text(404, "Not found")
            n = int(self.headers.get("Content-Length", "0") or 0)
            if n <= 0 or n > MAX_BODY:
                return self._text(400, "Send the picture as the request body (64 MB at most).")
            try:
                image = read_picture(self.rfile.read(n))
            except Exception as e:
                return self._text(415, f"That picture could not be read ({type(e).__name__}).")
            floor = max(0.0, min(1.0, float(q.get("floor", 0.05))))
            began = time.time()
            with _lock:
                found = tagger().tag(image)
            keep = sorted((t for t in found if t[2] == "r" or t[1] >= floor), key=lambda t: -t[1])
            out = {"tags": [[name, round(p, 4), kind] for name, p, kind in keep], "device": _state["device"],
                   "ms": round((time.time() - began) * 1000)}
            self._send(200, json.dumps(out).encode("utf-8"), "application/json")
        except ValueError as e:
            if _state["tagger"] is None:
                _state["stage"] = f"could not load: {e}"[:300]
            self._text(400, str(e))
        except Exception as e:                       # the page shows this text to the user
            import traceback
            say(traceback.format_exc())
            if _state["tagger"] is None:
                _state["stage"] = f"could not load: {type(e).__name__}: {e}"[:300]
            self._text(500, f"{type(e).__name__}: {e}")
        finally:
            _state["busy"] -= 1
            _state["heard"] = time.monotonic()


def watch_parent():
    """Stop when the server that started this worker has not been heard from for a while."""
    while True:
        time.sleep(5)
        if _state["busy"] <= 0 and time.monotonic() - _state["heard"] > QUIET:
            say("The server has gone quiet: stopping.")
            os._exit(0)


def main():
    p = argparse.ArgumentParser(description="Mask Studio's tagger worker (started by mask_studio_server.py).")
    p.add_argument("--model", default="", help="path to the tagger's .onnx file")
    p.add_argument("--labels", default="", help="path to its list of tags (selected_tags.csv)")
    p.add_argument("--mock", action="store_true", help="no model: return fixed tags, for testing")
    args = p.parse_args()
    _state["args"] = args
    if not TOKEN:
        sys.exit("This worker is started by mask_studio_server.py, not by hand.")
    httpd = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    threading.Thread(target=watch_parent, daemon=True).start()
    print(f"READY {httpd.server_address[1]}", flush=True)
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        pass
    httpd.server_close()


if __name__ == "__main__":
    main()
