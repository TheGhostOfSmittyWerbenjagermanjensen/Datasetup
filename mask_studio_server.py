"""Mask Studio's local server.

It does two separate jobs, and you can use either without the other:

1. Folder access for browsers that cannot open a folder themselves (Firefox). Start it with a dataset folder and
   open the address it prints; the page then lists, loads and saves masks through this server. This part needs
   only plain Python 3.8+, nothing installed.

       python mask_studio_server.py --folder "D:\\Datasets\\my_set" --open

2. SAM 3.1 for the page's "Detect from words" and "SAM click". This needs a Python that has PyTorch, and code that
   can run the model. Two ways to give it that:

   - Fizgig's SAM 3.1 (run this script with Fizgig's Python):
       "C:\\Fizgig\\venv\\Scripts\\python.exe" mask_studio_server.py --fizgig "C:\\Fizgig"
   - Any other SAM installation, through a small adapter file you write (see README, "Other SAM installations"):
       python mask_studio_server.py --sam-module my_adapter.py --model "C:\\models\\sam3.pt"

It listens on this computer only (127.0.0.1). It reads pictures and writes only `name-masklabel.png` files (and a
one-time `.bak` of a mask it is about to replace) inside the folder you give it.
"""
import argparse
import importlib.util
import io
import json
import os
import secrets
import subprocess
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

MODEL_NAME = "sam3.1_multiplex_fp16.safetensors"
HERE = os.path.dirname(os.path.abspath(__file__))
MAX_BODY = 64 * 1024 * 1024
IMG_EXT = (".png", ".jpg", ".jpeg", ".webp", ".bmp", ".avif", ".gif")
MASK_EXT = (".png", ".webp", ".jpg", ".jpeg", ".bmp")
MASK_SUFFIX = "-masklabel"
PNG_SIG = b"\x89PNG\r\n\x1a\n"
SETTINGS_FILE = os.path.join(HERE, "local_settings.json")
TYPES = {".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp",
         ".bmp": "image/bmp", ".avif": "image/avif", ".gif": "image/gif"}

_lock = threading.Lock()
_state = {"seg": None, "device": "?", "args": None, "folder": "", "token": secrets.token_urlsafe(24), "sam": False}

# Pages that are open: id -> when each last said so. The server stops once there were some and none are left.
CLIENT_TIMEOUT = 180          # a page that has said nothing for this long is taken to be gone (a crashed browser)
GRACE = 6                     # after the last page closes: long enough for a reload to say hello again
_clients, _clients_lock = {}, threading.Lock()
_stop = {"at": None, "httpd": None, "why": ""}


# --------------------------------------------------------------------------------------------- folder access
def set_folder(path):
    """Make `path` the dataset folder. Returns its full path, or raises ValueError."""
    path = os.path.realpath(os.path.expanduser(str(path or "").strip().strip('"')))
    if not os.path.isdir(path):
        raise ValueError(f"That folder does not exist: {path}")
    _state["folder"] = path
    return path


def inside(rel):
    """The full path of `rel` (as the page names files, with / between folders), only if it is inside the folder."""
    root = _state["folder"]
    if not root:
        raise ValueError("No folder is open.")
    full = os.path.realpath(os.path.join(root, *[p for p in str(rel).split("/") if p not in ("", ".")]))
    if os.path.commonpath([full, root]) != root or full == root:
        raise ValueError("That file is outside the open folder.")
    return full


def list_folder(recursive):
    """Every picture in the folder with the name of its mask file, if it has one - the same pairing the page does."""
    root, out = _state["folder"], []
    if not root:
        return out

    def scan(folder, prefix):
        try:
            names = sorted(os.listdir(folder))
        except OSError:
            return
        files = {n.lower(): n for n in names if os.path.isfile(os.path.join(folder, n))}
        for n in files.values():
            stem, ext = os.path.splitext(n)
            if ext.lower() not in IMG_EXT or stem.lower().endswith(MASK_SUFFIX):
                continue
            mask = next((files[(stem + MASK_SUFFIX + e).lower()] for e in MASK_EXT
                         if (stem + MASK_SUFFIX + e).lower() in files), None)
            out.append({"rel": prefix + n, "name": n, "stem": stem, "mask": mask})
        if recursive:
            for n in names:
                if not n.startswith(".") and os.path.isdir(os.path.join(folder, n)):
                    scan(os.path.join(folder, n), prefix + n + "/")
    scan(root, "")
    return out


def write_mask(rel, body, backup):
    """Save `body` (a PNG) as the mask of the picture `rel`. Returns the mask's file name."""
    image = inside(rel)
    stem, ext = os.path.splitext(os.path.basename(image))
    if ext.lower() not in IMG_EXT or stem.lower().endswith(MASK_SUFFIX) or not os.path.isfile(image):
        raise ValueError("That is not a picture in the open folder.")
    if not body.startswith(PNG_SIG):
        raise ValueError("The mask must be a PNG.")
    folder = os.path.dirname(image)
    name = stem + MASK_SUFFIX + ".png"
    out = os.path.join(folder, name)
    if backup:                                    # once: the mask as it was before this tool first replaced it
        files = {n.lower(): n for n in os.listdir(folder)}
        old = next((files[(stem + MASK_SUFFIX + e).lower()] for e in MASK_EXT
                    if (stem + MASK_SUFFIX + e).lower() in files), None)
        if old and not os.path.exists(os.path.join(folder, old + ".bak")):
            with open(os.path.join(folder, old), "rb") as src, open(os.path.join(folder, old + ".bak"), "wb") as dst:
                dst.write(src.read())
    tmp = out + ".part"
    with open(tmp, "wb") as f:
        f.write(body)
    os.replace(tmp, out)
    return name


def delete_mask(rel, backup):
    """Remove the mask file of the picture `rel`. With `backup`, it is kept as .bak unless a .bak is there already.
    Returns whether a copy was kept."""
    image = inside(rel)
    stem, ext = os.path.splitext(os.path.basename(image))
    if ext.lower() not in IMG_EXT or stem.lower().endswith(MASK_SUFFIX) or not os.path.isfile(image):
        raise ValueError("That is not a picture in the open folder.")
    folder = os.path.dirname(image)
    files = {n.lower(): n for n in os.listdir(folder)}
    old = next((files[(stem + MASK_SUFFIX + e).lower()] for e in MASK_EXT
                if (stem + MASK_SUFFIX + e).lower() in files), None)
    if not old:
        raise ValueError("That picture has no mask file.")
    path = os.path.join(folder, old)
    if backup and not os.path.exists(path + ".bak"):
        os.replace(path, path + ".bak")
        return True
    os.remove(path)
    return False


def read_settings():
    """What the page last saved (its settings and the user's defaults), or None."""
    try:
        with open(SETTINGS_FILE, encoding="utf-8") as f:
            data = json.load(f)
        return data if isinstance(data, dict) else None
    except (OSError, ValueError):
        return None


def write_settings(body):
    data = json.loads(body.decode("utf-8"))
    if not isinstance(data, dict) or len(body) > 256 * 1024:
        raise ValueError("Settings must be a small JSON object.")
    tmp = SETTINGS_FILE + ".part"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=1)
    os.replace(tmp, SETTINGS_FILE)


# --------------------------------------------------------------------------------------------- the system's folder dialog
_TK_PICK = r"""
import sys
try:
    import tkinter as tk
    from tkinter import filedialog
except Exception:
    sys.exit(3)
root = tk.Tk(); root.withdraw(); root.attributes('-topmost', True); root.update()
path = filedialog.askdirectory(parent=root, initialdir=(sys.argv[1] or None), title='Choose the dataset folder', mustexist=True)
root.destroy()
sys.stdout.buffer.write((path or '').encode('utf-8'))
"""
_PS_PICK = ("Add-Type -AssemblyName System.Windows.Forms; $d = New-Object System.Windows.Forms.FolderBrowserDialog; "
            "$d.Description = 'Choose the dataset folder'; if ($args[0]) { $d.SelectedPath = $args[0] }; "
            "$top = New-Object System.Windows.Forms.Form -Property @{TopMost = $true}; "
            "if ($d.ShowDialog($top) -eq 'OK') { [Console]::OutputEncoding = [Text.Encoding]::UTF8; [Console]::Out.Write($d.SelectedPath) }")


def pick_folder(start=""):
    """Show this computer's own choose-a-folder window. -> the chosen path, "" if it was cancelled, None if no such
    window could be shown here (the page then asks for the path as text). Each try runs in its own process, so a
    missing or broken toolkit cannot disturb the server."""
    test = os.environ.get("MASK_STUDIO_TEST_PICK")            # for the automated checks: stands in for the dialog
    if test is not None:
        return None if test == "unavailable" else test
    start = start if start and os.path.isdir(start) else ""
    tries = [[sys.executable, "-c", _TK_PICK, start]]
    if sys.platform == "win32":
        tries.append(["powershell", "-NoProfile", "-STA", "-Command", "& {" + _PS_PICK + "}", start])
    elif sys.platform == "darwin":
        tries.append(["osascript", "-e", 'POSIX path of (choose folder with prompt "Choose the dataset folder")'])
    else:
        tries.append(["zenity", "--file-selection", "--directory", "--title=Choose the dataset folder"])
        tries.append(["kdialog", "--getexistingdirectory", start or os.path.expanduser("~")])
    flags = getattr(subprocess, "CREATE_NO_WINDOW", 0)
    for cmd in tries:
        try:
            r = subprocess.run(cmd, capture_output=True, creationflags=flags)
        except OSError:
            continue
        out = r.stdout.decode("utf-8", "replace").strip()
        if r.returncode == 0 or (out == "" and r.returncode == 1 and cmd[0] != sys.executable):   # 1 = cancelled, for the tools
            return out
    return None


# --------------------------------------------------------------------------------------------- stopping by itself
def client_seen(cid):
    with _clients_lock:
        _clients[cid] = time.time()
        _stop["at"] = None                        # someone is here: any planned stop is off


def client_gone(cid, now=False, forget=False):
    with _clients_lock:
        known = _clients.pop(cid, None) is not None
        if forget or _state["args"].keep_running:
            return
        if (known or now) and not _clients:
            _stop["at"] = time.time() + (0.4 if now else GRACE)
            _stop["why"] = "Mask Studio was closed"


def watchdog():
    """Stops the server when its planned time comes, and plans one when every page has gone quiet."""
    while True:
        time.sleep(0.2 if _stop["at"] else 1.0)
        with _clients_lock:
            t = time.time()
            if not _state["args"].keep_running and _clients:
                for cid in [c for c, seen in _clients.items() if t - seen > CLIENT_TIMEOUT]:
                    del _clients[cid]
                if not _clients and _stop["at"] is None:
                    _stop["at"], _stop["why"] = t, "no Mask Studio page has answered for a while"
            due = _stop["at"] is not None and t >= _stop["at"]
        if due:
            print(f"Stopping: {_stop['why']}.", flush=True)
            _stop["httpd"].shutdown()
            return


# --------------------------------------------------------------------------------------------- SAM
def find_model(fizgig_dir):
    """The SAM 3.1 file somewhere under the Fizgig folder (not in its Python environment), or ""."""
    skip = {"venv", ".git", "node_modules", "__pycache__", "src", "docs", "assets"}
    for root, dirs, files in os.walk(fizgig_dir):
        dirs[:] = [d for d in dirs if d not in skip]
        if MODEL_NAME in files:
            return os.path.join(root, MODEL_NAME)
    return ""


class MockSegmenter:
    """Stands in for the model with --mock, to check the page and this server talk to each other."""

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
    elif args.sam_module:
        spec = importlib.util.spec_from_file_location("mask_studio_sam_adapter", args.sam_module)
        mod = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(mod)
        print(f"Loading SAM through {args.sam_module} ...", flush=True)
        _state["seg"] = mod.load(args.model)
        _state["device"] = str(getattr(_state["seg"], "device", "adapter"))
    else:
        import torch
        from fizgig.sam3.segment import SAM3Segmenter
        cuda = torch.cuda.is_available()
        print(f"Loading SAM 3.1 from {args.model} ...", flush=True)
        _state["seg"] = SAM3Segmenter(args.model, device="cuda" if cuda else "cpu",
                                      dtype=torch.float16 if cuda else torch.float32)
        _state["device"] = "cuda" if cuda else "cpu"
    print(f"SAM ready ({_state['device']}).", flush=True)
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


# --------------------------------------------------------------------------------------------- web
class Handler(BaseHTTPRequestHandler):
    server_version = "MaskStudio/1.1"

    def log_message(self, fmt, *a):
        if "/api/file" not in (a[0] if a else ""):                # one line per picture would bury everything else
            sys.stderr.write("  %s\n" % (fmt % a))

    def _cors(self):
        """Only the SAM calls may come from another page (mask-studio.html opened straight from disk)."""
        origin = self.headers.get("Origin", "")
        if origin == "null" or origin.startswith(("http://127.0.0.1", "http://localhost")):
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")
            self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
            self.send_header("Access-Control-Allow-Headers", "Content-Type")
            self.send_header("Access-Control-Allow-Private-Network", "true")

    def _send(self, code, body, ctype, cors=False):
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        if cors:
            self._cors()
        self.end_headers()
        self.wfile.write(body)

    def _text(self, code, msg, cors=False):
        self._send(code, msg.encode("utf-8"), "text/plain; charset=utf-8", cors)

    def _json(self, obj, cors=False):
        self._send(200, json.dumps(obj).encode("utf-8"), "application/json", cors)

    def _authorised(self):
        """Folder calls must carry the token this server put into the page it served: no other page can learn it."""
        return secrets.compare_digest(self.headers.get("X-MS-Token", ""), _state["token"])

    def _body(self):
        n = int(self.headers.get("Content-Length", "0") or 0)
        if n < 0 or n > MAX_BODY:
            raise ValueError("The request is too large (64 MB at most).")
        return self.rfile.read(n) if n else b""

    def do_OPTIONS(self):
        self.send_response(204)
        if urlparse(self.path).path in ("/health", "/text", "/point", "/ping", "/bye", "/forget"):
            self._cors()
        self.send_header("Content-Length", "0")
        self.end_headers()

    def do_GET(self):
        url = urlparse(self.path)
        q = {k: v[0] for k, v in parse_qs(url.query).items()}
        try:
            if url.path == "/health":
                args = _state["args"]
                return self._json({"ok": True, "sam": _state["sam"], "loaded": _state["seg"] is not None,
                                   "model": "mock" if args.mock else os.path.basename(args.model or ""),
                                   "device": _state["device"]}, cors=True)
            if url.path in ("/", "/mask-studio.html"):
                with _clients_lock:
                    _stop["at"] = None            # a page is loading (or reloading): do not stop under it
                page = os.path.join(HERE, "mask-studio.html")
                if not os.path.isfile(page):
                    return self._text(404, "mask-studio.html is not beside mask_studio_server.py.")
                with open(page, "rb") as f:
                    html = f.read().decode("utf-8")
                info = json.dumps({"token": _state["token"], "folder": _state["folder"], "sam": _state["sam"],
                                   "settings": read_settings()})
                tag = "<script>window.MS_SERVER=" + info.replace("</", "<\\/") + ";</script>"
                return self._send(200, html.replace("</head>", tag + "</head>", 1).encode("utf-8"),
                                  "text/html; charset=utf-8")
            if url.path.startswith("/api/"):
                if not self._authorised():
                    return self._text(403, "Open the page from this server's own address.")
                if url.path == "/api/list":
                    return self._json({"folder": _state["folder"], "entries": list_folder(q.get("sub") == "1")})
                if url.path == "/api/file":
                    full = inside(q.get("rel", ""))
                    ext = os.path.splitext(full)[1].lower()
                    if ext not in TYPES or not os.path.isfile(full):
                        return self._text(404, "Not a picture in the open folder.")
                    with open(full, "rb") as f:
                        return self._send(200, f.read(), TYPES[ext])
            self._text(404, "Not found")
        except ValueError as e:
            self._text(400, str(e))
        except Exception as e:
            self._text(500, f"{type(e).__name__}: {e}")

    def do_POST(self):
        url = urlparse(self.path)
        q = {k: v[0] for k, v in parse_qs(url.query).items()}
        sam_call = url.path in ("/text", "/point")
        try:
            if url.path in ("/ping", "/bye", "/forget"):      # a page saying it is open, closing, or opting out
                self._body()
                cid = q.get("id", "")[:64]
                if cid:
                    if url.path == "/ping":
                        client_seen(cid)
                    else:
                        client_gone(cid, now=q.get("now") == "1", forget=url.path == "/forget")
                return self._json({"ok": True}, cors=True)
            if url.path.startswith("/api/"):
                if not self._authorised():
                    return self._text(403, "Open the page from this server's own address.")
                if url.path == "/api/pick":
                    self._body()
                    got = pick_folder(q.get("start", ""))
                    return self._json({"unavailable": True} if got is None else {"cancelled": True} if got == "" else {"path": got})
                if url.path == "/api/open":
                    return self._json({"folder": set_folder(q.get("path", ""))})
                if url.path == "/api/settings":
                    write_settings(self._body())
                    return self._json({"ok": True})
                if url.path == "/api/unmask":
                    self._body()
                    return self._json({"kept": delete_mask(q.get("rel", ""), q.get("backup") == "1")})
                if url.path == "/api/mask":
                    return self._json({"mask": write_mask(q.get("rel", ""), self._body(), q.get("backup") == "1")})
                return self._text(404, "Not found")
            if not sam_call:
                return self._text(404, "Not found")
            if not _state["sam"]:
                return self._text(503, "This server was started without SAM. Start it with --fizgig or --sam-module.",
                                  cors=True)
            body = self._body()
            if not body:
                return self._text(400, "Send the picture as the request body.", cors=True)
            arr = read_picture(body)
            m = (run_text(arr, q.get("include", ""), q.get("exclude", ""), float(q.get("threshold", 0.5)))
                 if url.path == "/text" else run_point(arr, q.get("points", "")))
            self._send(200, mask_png(m), "image/png", cors=True)
        except ValueError as e:
            self._text(400, str(e), cors=sam_call)
        except Exception as e:                       # the page shows this text to the user
            import traceback
            traceback.print_exc()
            self._text(500, f"{type(e).__name__}: {e}", cors=sam_call)


def setup_sam(args):
    """Check what SAM needs before the server starts. True when SAM calls will work."""
    if args.mock:
        return True
    if args.sam_module:
        if not os.path.isfile(args.sam_module):
            sys.exit(f"The adapter file was not found: {args.sam_module}")
        return True
    if not args.fizgig:
        return False
    fiz = os.path.abspath(args.fizgig)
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
    return True


def main():
    p = argparse.ArgumentParser(description="Mask Studio's local server: folder access for any browser, and SAM.")
    p.add_argument("--folder", default="", help="the dataset folder to edit (for browsers that cannot open one)")
    p.add_argument("--fizgig", default="", help="the Fizgig folder, to use Fizgig's SAM 3.1 code and model")
    p.add_argument("--sam-module", default="", help="a Python file with load(model_path) for another SAM install")
    p.add_argument("--model", default="", help="path to the SAM model file")
    p.add_argument("--host", default="127.0.0.1")
    p.add_argument("--port", type=int, default=8765)
    p.add_argument("--open", action="store_true", help="open the page in the default browser")
    p.add_argument("--keep-running", action="store_true", help="do not stop when the last Mask Studio page closes")
    p.add_argument("--mock", action="store_true", help="no model: SAM calls return a fixed shape, for testing")
    args = p.parse_args()
    _state["args"] = args
    _state["sam"] = setup_sam(args)
    if args.folder:
        try:
            set_folder(args.folder)
        except ValueError as e:
            sys.exit(str(e))

    httpd = ThreadingHTTPServer((args.host, args.port), Handler)
    url = f"http://{args.host}:{args.port}/"
    print(f"Mask Studio is at {url}   (Ctrl+C to stop)", flush=True)
    print(f"Folder: {_state['folder'] or 'none yet - choose it with Open folder in the page'}", flush=True)
    print("SAM: " + ("on, the model loads the first time the page asks for a mask" if _state["sam"]
                     else "off (start with --fizgig or --sam-module to turn it on)"), flush=True)
    if args.open:
        import webbrowser

        def show():
            try:
                opened = webbrowser.open(url)
            except Exception as e:                  # never let a browser problem stop the server
                opened = False
                print(f"Could not start the browser ({e}).", flush=True)
            print("Opened the page in your default browser." if opened
                  else f"No browser was started. Open {url} yourself.", flush=True)
        threading.Timer(0.6, show).start()
    _stop["httpd"] = httpd
    threading.Thread(target=watchdog, daemon=True).start()
    if not args.keep_running:
        print("It stops by itself when you close Mask Studio in the browser.", flush=True)
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\nStopped.")
    httpd.server_close()


if __name__ == "__main__":
    main()
