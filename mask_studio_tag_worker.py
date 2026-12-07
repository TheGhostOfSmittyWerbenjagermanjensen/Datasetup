# SPDX-License-Identifier: MIT
"""Mask Studio's tagger worker: the process that holds an image-tagging model.

Mask Studio's server starts this file with a Python that has onnxruntime (an existing installation's, or the one
Mask Studio set up for itself) and sends it pictures over a local connection. Keeping the model in a process of its
own means the server itself needs nothing installed.

It runs the WD tagger family published by SmilingWolf as ONNX files (for example wd-eva02-large-tagger-v3): one
`model.onnx` and its list of tags, `selected_tags.csv`. What those models expect is taken from their model cards:
the picture laid on white, padded to a square, resized to the model's input size, as blue-green-red numbers from
0 to 255; the answer is one probability for each line of the tag list.

It is started by the server, not by hand:

    python mask_studio_tag_worker.py --model model.onnx --labels selected_tags.csv
    python mask_studio_tag_worker.py --mock

It prints one line, "READY <port>", and then answers on 127.0.0.1:<port> only, and only requests that carry the
token the server gave it (environment variable MASK_STUDIO_WORKER_TOKEN):

    GET  /info                 what is loaded, on what, and what it is doing now
    POST /tag?floor=0.05       body: the picture -> {"tags": [[name, probability, kind], ...]}, likeliest first.
                               kind is "g" (general), "c" (character) or "r" (rating). Tags under `floor` are left
                               out, except the ratings, which are always all given.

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
KINDS = {"0": "g", "4": "c", "9": "r"}     # the category numbers of selected_tags.csv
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


def read_labels(path):
    """[(name, kind)] in the order of the model's outputs."""
    out = []
    with open(path, newline="", encoding="utf-8") as f:
        for row in csv.DictReader(f):
            out.append((row["name"], KINDS.get(str(row.get("category", "0")).strip(), "g")))
    if not out:
        raise ValueError(f"No tags were found in {path}.")
    return out


class MockTagger:
    """Stands in for the model with --mock: the same few tags for every picture, plus one that depends on its shape."""
    device = "mock"

    def tag(self, image):
        w, h = image.size
        return [("general", 0.91, "r"), ("sensitive", 0.07, "r"), ("questionable", 0.01, "r"), ("explicit", 0.01, "r"),
                ("1girl", 0.99, "g"), ("solo", 0.95, "g"), ("test_character_(mask_studio)", 0.92, "c"),
                ("wide_image" if w >= h else "tall_image", 0.80, "g"), ("long_hair", 0.62, "g"), ("^_^", 0.55, "g"),
                ("outdoors", 0.40, "g"), ("smile", 0.30, "g"), ("other_character", 0.50, "c"), ("blue_sky", 0.12, "g")]


class OnnxTagger:
    def __init__(self, model, labels):
        stage("starting onnxruntime")
        import numpy
        import onnxruntime as ort
        self.np = numpy
        self.labels = read_labels(labels)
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
        if len(shape) != 4 or shape[3] != 3:
            raise ValueError("This model does not take pictures the way the WD taggers do (its input is "
                             f"{shape}), so Mask Studio cannot run it.")
        self.size = shape[1] if isinstance(shape[1], int) and shape[1] > 0 else 448
        count = self.session.get_outputs()[0].shape[-1]
        if isinstance(count, int) and count != len(self.labels):
            raise ValueError(f"The tag list has {len(self.labels)} tags but the model gives {count}: "
                             "they do not belong together.")

    def tag(self, image):
        from PIL import Image
        np = self.np
        w, h = image.size
        side = max(w, h)
        square = Image.new("RGB", (side, side), (255, 255, 255))
        square.paste(image, ((side - w) // 2, (side - h) // 2))
        if side != self.size:
            square = square.resize((self.size, self.size), Image.BICUBIC)
        arr = np.asarray(square, dtype=np.float32)[:, :, ::-1]          # red-green-blue -> blue-green-red
        out = self.session.run(None, {self.input: np.ascontiguousarray(arr)[None]})[0][0]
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
