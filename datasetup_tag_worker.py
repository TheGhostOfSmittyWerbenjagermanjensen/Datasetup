# SPDX-License-Identifier: MIT
"""Datasetup's tagger worker: the process that holds an image-tagging model.

Datasetup's server starts this file with a Python that has onnxruntime (an existing installation's, or the one
Datasetup set up for itself) and sends it pictures over a local connection. Keeping the model in a process of its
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

    python datasetup_tag_worker.py --model model.onnx --labels selected_tags.csv
    python datasetup_tag_worker.py --mock

It prints one line, "READY <port>", and then answers on 127.0.0.1:<port> only, and only requests that carry the
token the server gave it (environment variable DATASETUP_WORKER_TOKEN):

    GET  /info                 what is loaded, on what, and what it is doing now
    POST /erase?model=<lama.onnx>&grow=6&level=6
                               body: 4 bytes giving the picture's length, the picture, then a mask (white where
                               something is to be erased) -> the whole picture as a PNG with those places filled
                               in by the LaMa model. Only the marked places, and a few pixels around them, change.
    POST /blend?grow=6&level=6 body: three parts, each after 4 bytes giving its length (the last without): the
                               picture, another version of it, and a mask -> the picture as a PNG with the marked
                               places taken from the other version. No model is involved.
                               With box=x,y,w,h the other version is of that part of the picture only.
    POST /cut?pad=160&least=1024  body: 4 bytes giving the picture's length, the picture, then a mask -> 16 bytes
                               (x, y, width and height of the part around the marked places, widened by `pad`
                               pixels), 4 bytes giving a length, that part of the picture as a PNG, and that part
                               of the mask (white and see-through where marked). No model is involved.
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

MAX_BODY = 96 * 1024 * 1024
TOKEN = os.environ.get("DATASETUP_WORKER_TOKEN", "")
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
                    raise ValueError(f"preprocess.json asks for a step Datasetup does not know: {st.get('type')}.")
    if not spec.get("names"):
        raise ValueError(f"No tags were found in {labels}.")
    return spec


class MockTagger:
    """Stands in for the model with --mock: the same few tags for every picture, plus one that depends on its shape."""
    device = "mock"

    def tag(self, image):
        w, h = image.size
        return [("general", 0.91, "r"), ("sensitive", 0.07, "r"), ("questionable", 0.01, "r"), ("explicit", 0.01, "r"),
                ("1girl", 0.99, "g"), ("solo", 0.95, "g"), ("test_character_(datasetup)", 0.92, "c"),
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
                raise ValueError("This model takes its picture in a form Datasetup has no description of "
                                 f"(input {shape}, and no preprocess.json beside it).")
        else:
            raise ValueError(f"This model does not take a picture (its input is {shape}), so Datasetup cannot run it.")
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


# ----- erasing: the LaMa inpainting model, as the ONNX file published by Carve (Apache-2.0)
# That file takes a 512 x 512 picture (red-green-blue, 0 to 1) and a mask of the same size (1 where to fill), and
# gives the filled picture back (0 to 255). A picture is therefore worked on in pieces: for each group of marked
# places a square around it is cut out, with enough of its surroundings for the model to see what belongs there,
# brought to 512 x 512, filled, brought back to its size, and only the marked part is put back into the picture.
_erasers = {}


def open_session(model):
    """An onnxruntime session for `model`, on the graphics card when that works. -> (session, where it runs)."""
    import onnxruntime as ort
    have = ort.get_available_providers()
    want = [p for p in ("CUDAExecutionProvider", "DmlExecutionProvider", "CoreMLExecutionProvider") if p in have]
    if "CUDAExecutionProvider" in want and hasattr(ort, "preload_dlls"):
        try:
            with contextlib.redirect_stdout(sys.stderr):
                ort.preload_dlls()
        except Exception as e:
            say(f"NVIDIA's libraries could not be loaded ahead of time: {e}")
    for providers in ([*want, "CPUExecutionProvider"], ["CPUExecutionProvider"]):
        try:
            session = ort.InferenceSession(model, providers=providers)
            break
        except Exception as e:
            if providers == ["CPUExecutionProvider"]:
                raise
            say(f"The model could not be loaded on the graphics card ({e}); using the processor.")
    used = session.get_providers()[0]
    return session, {"CUDAExecutionProvider": "cuda", "DmlExecutionProvider": "directml",
                     "CoreMLExecutionProvider": "coreml", "CPUExecutionProvider": "cpu"}.get(used, used)


def hole_groups(hole, cell=64):
    """The marked places as separate groups: boxes (x0, y0, x1, y1) around marks that lie near one another."""
    import numpy as np
    h, w = hole.shape
    gh, gw = -(-h // cell), -(-w // cell)
    grid = np.zeros((gh, gw), bool)
    for gy in range(gh):
        row = hole[gy * cell:(gy + 1) * cell]
        for gx in range(gw):
            grid[gy, gx] = row[:, gx * cell:(gx + 1) * cell].any()
    seen, boxes = np.zeros_like(grid), []
    for sy, sx in zip(*np.nonzero(grid)):
        if seen[sy, sx]:
            continue
        seen[sy, sx] = True
        todo, cells = [(sy, sx)], []
        while todo:
            y, x = todo.pop()
            cells.append((y, x))
            for ny in range(max(0, y - 1), min(gh, y + 2)):
                for nx in range(max(0, x - 1), min(gw, x + 2)):
                    if grid[ny, nx] and not seen[ny, nx]:
                        seen[ny, nx] = True
                        todo.append((ny, nx))
        y0, y1 = min(c[0] for c in cells) * cell, min(h, (max(c[0] for c in cells) + 1) * cell)
        x0, x1 = min(c[1] for c in cells) * cell, min(w, (max(c[1] for c in cells) + 1) * cell)
        ys, xs = np.nonzero(hole[y0:y1, x0:x1])
        boxes.append((x0 + int(xs.min()), y0 + int(ys.min()), x0 + int(xs.max()) + 1, y0 + int(ys.max()) + 1))
    return boxes


def erase(image_bytes, mask_bytes, model, grow, level):
    """-> the picture as PNG bytes, with the marked places filled in."""
    import numpy as np
    from PIL import Image, ImageFilter, ImageOps
    with Image.open(io.BytesIO(image_bytes)) as im:
        im = ImageOps.exif_transpose(im)
        icc = im.info.get("icc_profile")
        alpha = im.getchannel("A") if im.mode in ("RGBA", "LA", "PA") else None
        rgb = np.array(im.convert("RGB"))
    H, W = rgb.shape[:2]
    with Image.open(io.BytesIO(mask_bytes)) as m:
        m = m.convert("RGBA").getchannel("R")
        if m.size != (W, H):
            m = m.resize((W, H), Image.BILINEAR)
        marked = m.point(lambda v: 255 if v >= 128 else 0)
    if grow > 0:                                  # take in the soft rim of what is being erased
        marked = marked.filter(ImageFilter.GaussianBlur(grow / 2.0)).point(lambda v: 255 if v >= 8 else 0)
    hole = np.asarray(marked) > 0
    if not hole.any():
        raise ValueError("Nothing is marked to erase.")
    soft = np.asarray(marked.filter(ImageFilter.GaussianBlur(1.5)), np.float32) / 255.0     # a soft seam
    soft = np.maximum(soft, hole.astype(np.float32))
    mock = _state["args"].mock
    if not mock and model not in _erasers:
        stage(f"loading the erasing model from {model}")
        _erasers[model] = open_session(model)
        stage(f"ready to erase ({_erasers[model][1]})")
    out = rgb.astype(np.float32)
    for x0, y0, x1, y1 in hole_groups(hole):
        side = max(x1 - x0, y1 - y0)
        side = max(256, int(side + 2 * max(96, side * 0.6)))            # the marks, and their surroundings
        bw, bh = min(side, W), min(side, H)
        cx, cy = (x0 + x1) // 2, (y0 + y1) // 2
        bx, by = max(0, min(W - bw, cx - bw // 2)), max(0, min(H - bh, cy - bh // 2))
        piece = np.clip(out[by:by + bh, bx:bx + bw], 0, 255).astype(np.uint8)
        part = hole[by:by + bh, bx:bx + bw]
        if mock:                                  # the stand-in: one flat colour, that of everything not marked
            filled = np.empty_like(piece)
            filled[:] = piece[~part].mean(axis=0) if (~part).any() else 128
        else:
            session = _erasers[model][0]
            small = np.asarray(Image.fromarray(piece).resize((512, 512), Image.BICUBIC), np.float32) / 255.0
            mask = np.asarray(Image.fromarray(part.astype(np.uint8) * 255).resize((512, 512), Image.NEAREST)) > 0
            got = session.run(None, {"image": small.transpose(2, 0, 1)[None], "mask": mask.astype(np.float32)[None, None]})[0][0]
            got = np.clip(got if got.max() > 2 else got * 255.0, 0, 255).transpose(1, 2, 0).astype(np.uint8)
            filled = np.asarray(Image.fromarray(got).resize((bw, bh), Image.BICUBIC))
        w = soft[by:by + bh, bx:bx + bw, None] * (hole_near(hole, bx, by, bw, bh, x0, y0, x1, y1))[..., None]
        out[by:by + bh, bx:bx + bw] = out[by:by + bh, bx:bx + bw] * (1 - w) + filled.astype(np.float32) * w
    result = Image.fromarray(np.clip(out + 0.5, 0, 255).astype(np.uint8))
    if alpha is not None:
        result.putalpha(alpha)
    buf = io.BytesIO()
    result.save(buf, "PNG", compress_level=max(1, min(9, level)), **({"icc_profile": icc} if icc else {}))
    return buf.getvalue()


def cut(image_bytes, mask_bytes, pad, least=0):
    """The part of the picture around its marked places, widened by `pad` pixels on each side, with that part of the
    mask. For handing only that part to another program, so that it works on it at its full size.
    The part is never more than twice as long as it is high, or the other way round, and holds at least as many
    pixels as a square of `least` a side where the picture is large enough: a program that brings what it gets to
    the size its model works at would otherwise enlarge a small part several times over, or be given a thin strip."""
    from PIL import Image, ImageOps
    with Image.open(io.BytesIO(image_bytes)) as im:
        im = ImageOps.exif_transpose(im).convert("RGB")
    W, H = im.size
    with Image.open(io.BytesIO(mask_bytes)) as m:
        m = m.convert("RGBA").getchannel("R")
        if m.size != (W, H):
            m = m.resize((W, H), Image.BILINEAR)
        m = m.point(lambda v: 255 if v >= 128 else 0)
    box = m.getbbox() or (0, 0, W, H)
    x0, y0, x1, y1 = max(0, box[0] - pad), max(0, box[1] - pad), min(W, box[2] + pad), min(H, box[3] + pad)
    w, h = float(x1 - x0), float(y1 - y0)
    w, h = max(w, h / 2.0), max(h, w / 2.0)
    if w * h < least * least:
        f = (least * least / (w * h)) ** 0.5
        w, h = w * f, h * f
    w, h = min(W, int(round(w))), min(H, int(round(h)))
    if w > x1 - x0:                                        # widened about the middle, and kept inside the picture
        x0 = max(0, min(W - w, (x0 + x1 - w) // 2))
        x1 = x0 + w
    if h > y1 - y0:
        y0 = max(0, min(H - h, (y0 + y1 - h) // 2))
        y1 = y0 + h
    part = m.crop((x0, y0, x1, y1))
    rgba = Image.merge("RGBA", (part, part, part, part.point(lambda v: 255 - v)))
    a, b = io.BytesIO(), io.BytesIO()
    im.crop((x0, y0, x1, y1)).save(a, "PNG", compress_level=1)
    rgba.save(b, "PNG", compress_level=1)
    head = b"".join(int(v).to_bytes(4, "big") for v in (x0, y0, x1 - x0, y1 - y0))
    return head + len(a.getvalue()).to_bytes(4, "big") + a.getvalue() + b.getvalue()


def blend(image_bytes, other_bytes, mask_bytes, grow, level, box=None):
    """The picture with its marked places replaced by those of `other` (a version of the same picture that some
    other program made, brought to the same size if it is not). Everything else stays exactly as it was.
    With `box` (x, y, width, height), `other` is a version of that part of the picture only."""
    import numpy as np
    from PIL import Image, ImageFilter, ImageOps
    with Image.open(io.BytesIO(image_bytes)) as im:
        im = ImageOps.exif_transpose(im)
        icc = im.info.get("icc_profile")
        alpha = im.getchannel("A") if im.mode in ("RGBA", "LA", "PA") else None
        rgb = np.asarray(im.convert("RGB"), np.float32)
    H, W = rgb.shape[:2]
    with Image.open(io.BytesIO(other_bytes)) as o:
        o = o.convert("RGB")
        if box:
            bx, by, bw, bh = box
            if bw <= 0 or bh <= 0 or bx < 0 or by < 0 or bx + bw > W or by + bh > H:
                raise ValueError("The part does not lie inside the picture.")
            if o.size != (bw, bh):
                o = o.resize((bw, bh), Image.LANCZOS)
            new = rgb.copy()
            new[by:by + bh, bx:bx + bw] = np.asarray(o, np.float32)
        else:
            if o.size != (W, H):
                o = o.resize((W, H), Image.LANCZOS)
            new = np.asarray(o, np.float32)
    with Image.open(io.BytesIO(mask_bytes)) as m:
        m = m.convert("RGBA").getchannel("R")
        if m.size != (W, H):
            m = m.resize((W, H), Image.BILINEAR)
        marked = m.point(lambda v: 255 if v >= 128 else 0)
    if grow > 0:
        marked = marked.filter(ImageFilter.GaussianBlur(grow / 2.0)).point(lambda v: 255 if v >= 8 else 0)
    soft = np.asarray(marked.filter(ImageFilter.GaussianBlur(1.5)), np.float32) / 255.0
    w = np.maximum(soft, (np.asarray(marked) > 0).astype(np.float32))[..., None]
    result = Image.fromarray(np.clip(rgb * (1 - w) + new * w + 0.5, 0, 255).astype(np.uint8))
    if alpha is not None:
        result.putalpha(alpha)
    buf = io.BytesIO()
    result.save(buf, "PNG", compress_level=max(1, min(9, level)), **({"icc_profile": icc} if icc else {}))
    return buf.getvalue()


def hole_near(hole, bx, by, bw, bh, x0, y0, x1, y1, rim=8):
    """1 inside this group's own box (a little widened), 0 elsewhere in the piece: another group's marks that
    happen to fall inside this piece are left for their own turn."""
    import numpy as np
    keep = np.zeros((bh, bw), np.float32)
    keep[max(0, y0 - rim - by):max(0, y1 + rim - by), max(0, x0 - rim - bx):max(0, x1 + rim - bx)] = 1.0
    return keep


def tagger():
    """The loaded model: read from disk the first time it is needed, then kept."""
    if _state["tagger"] is None:
        args = _state["args"]
        t = MockTagger() if args.mock else OnnxTagger(args.model, args.labels)
        _state["tagger"], _state["device"] = t, t.device
        stage(f"ready ({t.device})")
    return _state["tagger"]


class Handler(BaseHTTPRequestHandler):
    server_version = "DatasetupTagWorker/1.0"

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
            if url.path not in ("/tag", "/erase", "/blend", "/cut"):
                return self._text(404, "Not found")
            n = int(self.headers.get("Content-Length", "0") or 0)
            if n <= 0 or n > MAX_BODY:
                return self._text(400, "Send the picture as the request body (64 MB at most).")
            if url.path == "/blend":
                body = self.rfile.read(n)
                a = int.from_bytes(body[:4], "big")
                b = int.from_bytes(body[4 + a:8 + a], "big")
                if a <= 0 or b <= 0 or 8 + a + b >= len(body):
                    return self._text(400, "Send the picture, its other version and the mask.")
                try:
                    box = [int(v) for v in q["box"].split(",")] if q.get("box") else None
                    out = blend(body[4:4 + a], body[8 + a:8 + a + b], body[8 + a + b:], int(q.get("grow", 6)), int(q.get("level", 6)), box)
                except (OSError, SyntaxError, ValueError) as e:
                    return self._text(415, f"One of the pictures could not be read ({type(e).__name__}).")
                return self._send(200, out, "image/png")
            if url.path == "/cut":
                body = self.rfile.read(n)
                size = int.from_bytes(body[:4], "big")
                if size <= 0 or 4 + size >= len(body):
                    return self._text(400, "Send the picture's length, the picture and the mask.")
                try:
                    out = cut(body[4:4 + size], body[4 + size:], max(0, min(4096, int(q.get("pad", 160)))), max(0, min(8192, int(q.get("least", 0)))))
                except (OSError, SyntaxError) as e:
                    return self._text(415, f"That picture could not be read ({type(e).__name__}).")
                return self._send(200, out, "application/octet-stream")
            if url.path == "/erase":
                body = self.rfile.read(n)
                size = int.from_bytes(body[:4], "big")
                if size <= 0 or 4 + size >= len(body):
                    return self._text(400, "Send the picture's length, the picture and the mask.")
                try:
                    with _lock:
                        out = erase(body[4:4 + size], body[4 + size:], q.get("model", ""), int(q.get("grow", 6)), int(q.get("level", 6)))
                except (OSError, SyntaxError) as e:
                    return self._text(415, f"That picture could not be read ({type(e).__name__}).")
                return self._send(200, out, "image/png")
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
    p = argparse.ArgumentParser(description="Datasetup's tagger worker (started by datasetup_server.py).")
    p.add_argument("--model", default="", help="path to the tagger's .onnx file")
    p.add_argument("--labels", default="", help="path to its list of tags (selected_tags.csv)")
    p.add_argument("--mock", action="store_true", help="no model: return fixed tags, for testing")
    args = p.parse_args()
    _state["args"] = args
    if not TOKEN:
        sys.exit("This worker is started by datasetup_server.py, not by hand.")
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
