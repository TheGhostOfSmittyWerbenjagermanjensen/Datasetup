"""Mask Studio's SAM worker: the process that holds the SAM model.

Mask Studio's server starts this file with a Python that has PyTorch (an existing installation's, or the one Mask
Studio set up for itself) and sends it pictures over a local connection. Keeping the model in a process of its own
means the server itself needs nothing installed, and the model's Python can be any one on the computer.

It is started by the server, not by hand:

    python mask_studio_sam_worker.py --model sam3.1_multiplex_fp16.safetensors
    python mask_studio_sam_worker.py --adapter my_adapter.py --model my_model.pt
    python mask_studio_sam_worker.py --mock

It prints one line, "READY <port>", and then answers on 127.0.0.1:<port> only, and only requests that carry the
token the server gave it (environment variable MASK_STUDIO_WORKER_TOKEN):

    GET  /info                                         what is loaded, and on which device
    POST /text?include=a,b&exclude=c&threshold=0.5     body: the picture -> a black-and-white PNG of the same size
    POST /point?points=x,y,1;x,y,0                     body: the picture -> a black-and-white PNG of the same size

It stops when the server that started it goes away (its standard input closes).
"""
import argparse
import importlib.util
import io
import json
import os
import sys
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

HERE = os.path.dirname(os.path.abspath(__file__))
MAX_BODY = 64 * 1024 * 1024
TOKEN = os.environ.get("MASK_STUDIO_WORKER_TOKEN", "")
_lock = threading.Lock()                 # one picture on the model at a time
_state = {"seg": None, "device": "?", "args": None}


class MockSegmenter:
    """Stands in for the model with --mock, to check that the page, the server and this worker talk to each other."""

    def masks(self, image, prompts, threshold=0.5):
        import numpy as np
        h, w = image.shape[:2]
        out = []
        for i, p in enumerate(prompts):
            m = np.zeros((h, w), bool)
            if i == 0:
                m[h // 4: 3 * h // 4, w // 4: 3 * w // 4] = True
            else:
                m[h // 4: h // 2, w // 4: w // 2] = True
            out.append({"prompt": p, "mask": m})
        return out

    def point_mask(self, image, points):
        import numpy as np
        h, w = image.shape[:2]
        yy, xx = np.mgrid[0:h, 0:w]
        out = np.zeros((h, w), bool)
        for label in (1, 0):                      # every "this" point adds a disc, every "not this" point removes one
            for x, y, l in points:
                if l == label:
                    disc = (xx - x) ** 2 + (yy - y) ** 2 <= (min(h, w) / 6) ** 2
                    out = (out | disc) if label else (out & ~disc)
        return out


def segmenter():
    """The loaded model: read from disk the first time it is needed, then kept."""
    if _state["seg"] is not None:
        return _state["seg"]
    args = _state["args"]
    if args.mock:
        _state["seg"], _state["device"] = MockSegmenter(), "mock"
    elif args.adapter:
        spec = importlib.util.spec_from_file_location("mask_studio_sam_adapter", args.adapter)
        mod = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(mod)
        print(f"Loading SAM through {args.adapter} ...", file=sys.stderr, flush=True)
        _state["seg"] = mod.load(args.model)
        _state["device"] = str(getattr(_state["seg"], "device", "adapter"))
    else:
        import torch
        sys.path.insert(0, HERE)
        from sam_engine.segment import SAM3Segmenter
        if torch.cuda.is_available():
            device, dtype = "cuda", torch.float16
        elif getattr(torch.backends, "mps", None) is not None and torch.backends.mps.is_available():
            device, dtype = "mps", torch.float32
        else:
            device, dtype = "cpu", torch.float32
        print(f"Loading SAM 3.1 from {args.model} on {device} ...", file=sys.stderr, flush=True)
        _state["seg"] = SAM3Segmenter(args.model, device=device, dtype=dtype)
        _state["device"] = device
    print(f"SAM ready ({_state['device']}).", file=sys.stderr, flush=True)
    return _state["seg"]


def read_picture(body):
    """The request body as an upright RGB array; a see-through picture is laid on white."""
    import numpy as np
    from PIL import Image, ImageOps
    with Image.open(io.BytesIO(body)) as im:
        im = ImageOps.exif_transpose(im)
        if im.mode in ("RGBA", "LA", "PA") or (im.mode == "P" and "transparency" in im.info):
            rgba = im.convert("RGBA")
            base = Image.new("RGBA", rgba.size, (255, 255, 255, 255))
            im = Image.alpha_composite(base, rgba)
        return np.array(im.convert("RGB"))        # a copy PyTorch may write to (a view of the picture is read-only)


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
            m |= np.asarray(f["mask"], bool)
    for f in found:
        if f["prompt"] in exclude:
            m &= ~np.asarray(f["mask"], bool)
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
    server_version = "MaskStudioSAMWorker/1.0"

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
        if urlparse(self.path).path == "/info":
            return self._send(200, json.dumps({"loaded": _state["seg"] is not None, "device": _state["device"]}).encode(),
                              "application/json")
        self._text(404, "Not found")

    def do_POST(self):
        if not self._allowed():
            return self._text(403, "Not allowed.")
        url = urlparse(self.path)
        q = {k: v[0] for k, v in parse_qs(url.query).items()}
        try:
            n = int(self.headers.get("Content-Length", "0") or 0)
            if n <= 0 or n > MAX_BODY:
                return self._text(400, "Send the picture as the request body (64 MB at most).")
            arr = read_picture(self.rfile.read(n))
            if url.path == "/text":
                m = run_text(arr, q.get("include", ""), q.get("exclude", ""), float(q.get("threshold", 0.5)))
            elif url.path == "/point":
                m = run_point(arr, q.get("points", ""))
            else:
                return self._text(404, "Not found")
            self._send(200, mask_png(m), "image/png")
        except ValueError as e:
            self._text(400, str(e))
        except Exception as e:                       # the page shows this text to the user
            import traceback
            traceback.print_exc()
            self._text(500, f"{type(e).__name__}: {e}")


def watch_parent(httpd):
    """Stop when the server that started this worker is gone: its end of our standard input closes."""
    try:
        while sys.stdin.buffer.read(1):
            pass
    except Exception:
        pass
    httpd.shutdown()


def main():
    p = argparse.ArgumentParser(description="Mask Studio's SAM worker (started by mask_studio_server.py).")
    p.add_argument("--model", default="", help="path to the SAM model file")
    p.add_argument("--adapter", default="", help="a Python file with load(model_path) for another SAM installation")
    p.add_argument("--mock", action="store_true", help="no model: return fixed shapes, for testing")
    args = p.parse_args()
    _state["args"] = args
    if not TOKEN:
        sys.exit("This worker is started by mask_studio_server.py, not by hand.")
    httpd = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    threading.Thread(target=watch_parent, args=(httpd,), daemon=True).start()
    print(f"READY {httpd.server_address[1]}", flush=True)
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        pass
    httpd.server_close()


if __name__ == "__main__":
    main()
