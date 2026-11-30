"""Mask Studio's SAM 3.1 helper.

A small local web service that lets mask-studio.html use the SAM 3.1 model Fizgig already has on this computer.
It imports Fizgig's own SAM 3.1 code, so run it with Fizgig's Python:

    "C:\\path\\to\\Fizgig\\venv\\Scripts\\python.exe" mask_studio_sam_server.py --fizgig "C:\\path\\to\\Fizgig"

Add  --model "C:\\path\\to\\sam3.1_multiplex_fp16.safetensors"  if the file is not found by itself.
It listens on this computer only (127.0.0.1) and never writes any file. It also serves mask-studio.html at
http://127.0.0.1:8765/ when that file sits beside this script.

Endpoints (the request body is the picture, JPEG or PNG; the answer is a black-and-white PNG the same size):
    GET  /health
    POST /text?include=person,red dress&exclude=glasses&threshold=0.5
    POST /point?points=x,y,1;x,y,0        (1 = this object, 0 = not this)
"""
import argparse
import io
import json
import os
import sys
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

MODEL_NAME = "sam3.1_multiplex_fp16.safetensors"
HERE = os.path.dirname(os.path.abspath(__file__))
MAX_BODY = 64 * 1024 * 1024

_lock = threading.Lock()
_state = {"seg": None, "device": "?", "args": None}


def find_model(fizgig_dir):
    """The SAM 3.1 file somewhere under the Fizgig folder (not in its Python environment), or ""."""
    skip = {"venv", ".git", "node_modules", "__pycache__", "src", "docs", "assets"}
    for root, dirs, files in os.walk(fizgig_dir):
        dirs[:] = [d for d in dirs if d not in skip]
        if MODEL_NAME in files:
            return os.path.join(root, MODEL_NAME)
    return ""


class MockSegmenter:
    """Stands in for the model with --mock, to check the page and this service talk to each other."""

    def masks(self, image, prompts, threshold=0.5, refine=2, max_each=None):
        import numpy as np
        h, w = image.shape[:2]
        out = []
        for i, p in enumerate(prompts):
            m = np.zeros((h, w), bool)
            if i == 0:
                m[h // 4: 3 * h // 4, w // 4: 3 * w // 4] = True
            else:
                m[h // 4: h // 2, w // 4: w // 2] = True
            out.append({"prompt": p, "score": 0.9, "box": [0, 0, w, h], "mask": m})
        return out

    def point_mask(self, image, points, refine=2):
        import numpy as np
        h, w = image.shape[:2]
        yy, xx = np.mgrid[0:h, 0:w]
        x, y, _ = points[0]
        return (xx - x) ** 2 + (yy - y) ** 2 <= (min(h, w) / 6) ** 2


def segmenter():
    """The loaded model: read from disk the first time it is needed, then kept."""
    if _state["seg"] is not None:
        return _state["seg"]
    args = _state["args"]
    if args.mock:
        _state["seg"], _state["device"] = MockSegmenter(), "mock"
        return _state["seg"]
    import torch
    from fizgig.sam3.segment import SAM3Segmenter
    cuda = torch.cuda.is_available()
    print(f"Loading SAM 3.1 from {args.model} ...", flush=True)
    _state["seg"] = SAM3Segmenter(args.model, device="cuda" if cuda else "cpu",
                                  dtype=torch.float16 if cuda else torch.float32)
    _state["device"] = "cuda" if cuda else "cpu"
    print(f"SAM 3.1 ready on {_state['device']}.", flush=True)
    return _state["seg"]


def read_picture(body):
    """The request body as an upright RGB array; a see-through picture is laid on white, as Fizgig does."""
    import numpy as np
    from PIL import Image, ImageOps
    with Image.open(io.BytesIO(body)) as im:
        im = ImageOps.exif_transpose(im)
        if im.mode in ("RGBA", "LA", "PA") or (im.mode == "P" and "transparency" in im.info):
            rgba = im.convert("RGBA")
            base = Image.new("RGBA", rgba.size, (255, 255, 255, 255))
            im = Image.alpha_composite(base, rgba)
        return np.asarray(im.convert("RGB"))


def mask_png(mask):
    import numpy as np
    from PIL import Image
    buf = io.BytesIO()
    Image.fromarray(np.asarray(mask, bool).astype(np.uint8) * 255, "L").save(buf, "PNG")
    return buf.getvalue()


def split_words(text):
    return [p.strip() for p in str(text or "").replace("\n", ",").split(",") if p.strip()]


def run_text(arr, include, exclude, threshold):
    import numpy as np
    include, exclude = split_words(include), split_words(exclude)
    if not include:
        raise ValueError("Give at least one thing to mask (include=...).")
    with _lock:
        found = segmenter().masks(arr, list(dict.fromkeys(include + exclude)), threshold=threshold)
    m = np.zeros(arr.shape[:2], bool)
    for f in found:
        if f["prompt"] in include:
            m |= f["mask"]
    for f in found:
        if f["prompt"] in exclude:
            m &= ~f["mask"]
    return m


def run_point(arr, points):
    pts = []
    for part in str(points or "").split(";"):
        if not part.strip():
            continue
        x, y, label = (float(v) for v in part.split(","))
        pts.append((x, y, int(label)))
    if not pts:
        raise ValueError("Give at least one point (points=x,y,1).")
    with _lock:
        return segmenter().point_mask(arr, pts)


class Handler(BaseHTTPRequestHandler):
    server_version = "MaskStudioSAM/1.0"

    def log_message(self, fmt, *a):
        sys.stderr.write("  %s\n" % (fmt % a))

    def _cors(self):
        origin = self.headers.get("Origin", "")
        ok = origin == "null" or origin.startswith(("http://127.0.0.1", "http://localhost"))
        if ok:
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")
            self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
            self.send_header("Access-Control-Allow-Headers", "Content-Type")
            self.send_header("Access-Control-Allow-Private-Network", "true")

    def _send(self, code, body, ctype):
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self._cors()
        self.end_headers()
        self.wfile.write(body)

    def _text(self, code, msg):
        self._send(code, msg.encode("utf-8"), "text/plain; charset=utf-8")

    def do_OPTIONS(self):
        self.send_response(204)
        self._cors()
        self.send_header("Content-Length", "0")
        self.end_headers()

    def do_GET(self):
        path = urlparse(self.path).path
        if path == "/health":
            args = _state["args"]
            info = {"ok": True, "model": "mock" if args.mock else os.path.basename(args.model),
                    "loaded": _state["seg"] is not None, "device": _state["device"]}
            return self._send(200, json.dumps(info).encode(), "application/json")
        if path in ("/", "/mask-studio.html"):
            page = os.path.join(HERE, "mask-studio.html")
            if os.path.isfile(page):
                with open(page, "rb") as f:
                    return self._send(200, f.read(), "text/html; charset=utf-8")
        self._text(404, "Not found")

    def do_POST(self):
        url = urlparse(self.path)
        q = {k: v[0] for k, v in parse_qs(url.query).items()}
        try:
            n = int(self.headers.get("Content-Length", "0"))
            if n <= 0 or n > MAX_BODY:
                return self._text(400, "Send the picture as the request body (up to 64 MB).")
            arr = read_picture(self.rfile.read(n))
            if url.path == "/text":
                m = run_text(arr, q.get("include", ""), q.get("exclude", ""), float(q.get("threshold", 0.5)))
            elif url.path == "/point":
                m = run_point(arr, q.get("points", ""))
            else:
                return self._text(404, "Not found")
            self._send(200, mask_png(m), "image/png")
        except Exception as e:                       # the page shows this text to the user
            import traceback
            traceback.print_exc()
            self._text(500, f"{type(e).__name__}: {e}")


def main():
    p = argparse.ArgumentParser(description="SAM 3.1 helper for Mask Studio (uses Fizgig's SAM 3.1 code and model).")
    p.add_argument("--fizgig", default="", help="the Fizgig folder (the one with fizgig.py and src in it)")
    p.add_argument("--model", default="", help=f"path to {MODEL_NAME}; searched for under the Fizgig folder if left out")
    p.add_argument("--host", default="127.0.0.1")
    p.add_argument("--port", type=int, default=8765)
    p.add_argument("--mock", action="store_true", help="no model: return a fixed shape, to test the connection")
    args = p.parse_args()

    if not args.mock:
        fiz = os.path.abspath(args.fizgig or os.getcwd())
        src = os.path.join(fiz, "src")
        if not os.path.isdir(os.path.join(src, "fizgig", "sam3")):
            sys.exit(f"Fizgig's SAM 3.1 code was not found under {src}.\n"
                     "Pass --fizgig with the folder that holds fizgig.py, and run this with Fizgig's own Python "
                     "(venv\\Scripts\\python.exe).")
        sys.path.insert(0, src)
        if not args.model:
            args.model = find_model(fiz)
        if not args.model or not os.path.isfile(args.model):
            sys.exit(f"{MODEL_NAME} was not found. Pass --model with its full path "
                     "(Fizgig downloads it from the Image Prep tab's masks card).")
        try:
            import torch  # noqa: F401
        except ImportError:
            sys.exit("PyTorch is not installed in this Python. Run this script with Fizgig's Python "
                     "(venv\\Scripts\\python.exe inside the Fizgig folder).")
    _state["args"] = args

    httpd = ThreadingHTTPServer((args.host, args.port), Handler)
    print(f"Mask Studio SAM helper on http://{args.host}:{args.port}/  (Ctrl+C to stop)", flush=True)
    if not args.mock:
        print(f"Model: {args.model}\nIt loads the first time the page asks for a mask.", flush=True)
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\nStopped.")


if __name__ == "__main__":
    main()
