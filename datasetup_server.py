# SPDX-License-Identifier: MIT
"""Datasetup's local server.

It does two separate jobs, and you can use either without the other:

1. Folder access for browsers that cannot open a folder themselves (Firefox). Start it with a dataset folder and
   open the address it prints; the page then lists, loads and saves masks through this server. This part needs
   only plain Python 3.8+, nothing installed.

       python datasetup_server.py --folder "D:\\Datasets\\my_set" --open

2. SAM 3.1 for the page's "Detect from words" and "SAM click". The model runs in a helper process
   (datasetup_sam_worker.py) under a Python that has PyTorch, so this server itself still needs nothing
   installed. Where that Python and the model file come from is chosen in the page (Settings > Set up SAM):

   - an existing installation: the folder of a program that already runs SAM 3.1, such as ComfyUI or Fizgig.
     Its Python is used, and its model file. `--sam "C:\\ComfyUI"` gives the same folder from the command line.
   - Datasetup's own: the page can set up a Python environment (folder `sam_env`) and download the model
     (folder `models`) beside this file.
   - any other SAM installation, through a small adapter file you write (see README, "Other SAM installations"):
       python datasetup_server.py --sam-module my_adapter.py --model "C:\\models\\sam3.pt"

3. Auto-tagging for the page's "Auto-tag" panel. A WD tagger model (ONNX) runs in a second helper process
   (datasetup_tag_worker.py) under a Python that has onnxruntime: one the user names, or an environment the
   page can set up (folder `tag_env`), with a model the user names or one it downloads (folder `models`).

4. Captions for the page's "Caption" panel, written by a vision-language model: either a program that answers
   in the OpenAI chat form (LM Studio and the like, at an address the user gives), or a GGUF model run by a third
   helper process (datasetup_caption_worker.py) under a Python that has llama-cpp-python.

It listens on this computer only (127.0.0.1). It reads pictures and writes only mask files (`name-masklabel.png` unless the page is set otherwise) (and a
one-time `.bak` of a mask it is about to replace) inside the folder you give it. Setting up SAM writes only to
`sam_env`, `models` and `local_sam.json` beside this file; setting up the tagger, only to `tag_env`, `models` and
`local_tagger.json`.
"""
import argparse
import atexit
import collections
import gzip
import hashlib
import http.client
import io
import json
import os
import re
import secrets
import shutil
import socket
import struct
import subprocess
import sys
import threading
import time
import unicodedata
import urllib.error
import urllib.request
import zlib
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, quote, unquote, urlencode, urlparse

MODEL_NAME = "sam3.1_multiplex_fp16.safetensors"
HERE = os.path.dirname(os.path.abspath(__file__))
MAX_BODY = 96 * 1024 * 1024
IMG_EXT = (".png", ".jpg", ".jpeg", ".webp", ".bmp", ".avif", ".gif")
MASK_EXT = (".png", ".webp", ".jpg", ".jpeg", ".bmp")
MASK_SUFFIX = "-masklabel"
_req = threading.local()             # what the request being answered asked for


def mask_suffix_ok(s):
    """Is `s` usable as the ending of a mask's name (before ".png")? Nothing that could leave the folder."""
    return bool(re.fullmatch(r'[^\\/:*?"<>|\x00-\x1f]{1,40}', s or "")) and not s.endswith((" ", ".")) and s.strip() == s


def msuf():
    """The ending that marks a mask file, lower-case: the page's setting for this request, else the usual one."""
    return getattr(_req, "suffix", MASK_SUFFIX)


def mdir():
    """The folder of masks inside each picture's folder, or "" when masks are kept beside their pictures."""
    return getattr(_req, "mdir", "")


def mout():
    """What the name of the folder of masks beside the open folder adds to that folder's name, or "" when masks are
    not kept there."""
    return getattr(_req, "mout", "")


def mask_root(ending):
    """The folder of masks beside the open folder: its name is the open folder's with `ending` added. Inside it
    the masks lie as their pictures lie in the open folder."""
    root = _state["folder"]
    if not root:
        raise ValueError("No folder is open.")
    if not re.match(r'^[^\\/:*?"<>|.][^\\/:*?"<>|]{0,39}$', ending or "") or ending.strip() != ending:
        raise ValueError("That cannot be part of a folder's name.")
    parent, name = os.path.split(root.rstrip("\\/"))
    if not name or not parent or os.path.realpath(parent) == os.path.realpath(root):
        raise ValueError("The open folder has no folder around it to put the masks beside it.")
    return os.path.join(parent, name + ending)


def mask_home(folder):
    """The folder that holds the masks of the pictures in `folder`."""
    if mout():
        return os.path.normpath(os.path.join(mask_root(mout()), os.path.relpath(folder, _state["folder"])))
    return os.path.join(folder, mdir()) if mdir() else folder


def is_mask_stem(stem):
    """Whether a file with this name (without its ending) is a mask and not a picture of the dataset. Only beside
    the pictures can a mask be told by its name; in a folder of masks every file is one."""
    return not mdir() and not mout() and stem.lower().endswith(msuf())


def mask_name(stem):
    """The name a new mask of the picture `stem` gets."""
    return stem + ("" if mdir() or mout() else getattr(_req, "suffix_as_typed", MASK_SUFFIX)) + ".png"


def mask_files(folder):
    """(the folder that holds the masks of the pictures in `folder`, its files by lower-case name)."""
    where = mask_home(folder)
    try:
        return where, {n.lower(): n for n in os.listdir(where) if os.path.isfile(os.path.join(where, n))}
    except OSError:
        return where, {}


def mask_find(folder, stem, known=None):
    """(the folder that holds the masks of the pictures in `folder`, the name of this picture's mask or None).
    `known` is what mask_files gave for the folder, when many pictures of it are asked about."""
    where, files = known or mask_files(folder)
    tail = "" if mdir() or mout() else msuf()
    return where, next((files[(stem + tail + e).lower()] for e in MASK_EXT if (stem + tail + e).lower() in files), None)
PNG_SIG = b"\x89PNG\r\n\x1a\n"
SETTINGS_FILE = os.path.join(HERE, "local_settings.json")
MODEL_URL = "https://huggingface.co/Comfy-Org/sam3.1/resolve/main/checkpoints/" + MODEL_NAME
MODEL_GB = 1.75
DATA = os.environ.get("DATASETUP_DATA") or HERE     # where the three below are kept (the checks point it elsewhere)
SAM_FILE = os.path.join(DATA, "local_sam.json")       # which existing installation / model file the user chose
ENV_DIR = os.path.join(DATA, "sam_env")               # the Python environment Datasetup sets up for itself
MODELS_DIR = os.path.join(DATA, "models")             # where it downloads the model
WORKER = os.path.join(HERE, "datasetup_sam_worker.py")
TAG_FILE = os.path.join(DATA, "local_tagger.json")  # which Python and which tagging model the user chose
TAG_ENV = os.path.join(DATA, "tag_env")               # the Python environment Datasetup sets up for the tagger
TAG_WORKER = os.path.join(HERE, "datasetup_tag_worker.py")
TAG_MODEL = "wd-eva02-large-tagger-v3"                # the tagger offered first
_WD = ("model.onnx", "selected_tags.csv")
# The tagging models Datasetup can download, each approved by the owner with its licence (code-provenance-rules.md).
# id (also its folder under models/) -> repository on Hugging Face, its files, download size in GB, licence, a line
# for the page. Other models work too when the user names their folder; these are only the ones offered.
TAG_MODELS = {
    "wd-eva02-large-tagger-v3": ("SmilingWolf/wd-eva02-large-tagger-v3", _WD, 1.26, "Apache-2.0", "WD v3, the largest and most accurate. Danbooru tags, for drawn and anime-style pictures."),
    "wd-vit-large-tagger-v3": ("SmilingWolf/wd-vit-large-tagger-v3", _WD, 1.26, "Apache-2.0", "WD v3, large. Danbooru tags."),
    "wd-swinv2-tagger-v3": ("SmilingWolf/wd-swinv2-tagger-v3", _WD, 0.47, "Apache-2.0", "WD v3, mid-sized and the most widely used. Danbooru tags."),
    "wd-convnext-tagger-v3": ("SmilingWolf/wd-convnext-tagger-v3", _WD, 0.39, "Apache-2.0", "WD v3, mid-sized. Danbooru tags."),
    "wd-vit-tagger-v3": ("SmilingWolf/wd-vit-tagger-v3", _WD, 0.38, "Apache-2.0", "WD v3, the smallest and quickest. Danbooru tags."),
    "wd-v1-4-moat-tagger-v2": ("SmilingWolf/wd-v1-4-moat-tagger-v2", _WD, 0.33, "Apache-2.0", "WD 1.4 v2 (older, tags up to early 2023)."),
    "wd-v1-4-swinv2-tagger-v2": ("SmilingWolf/wd-v1-4-swinv2-tagger-v2", _WD, 0.46, "Apache-2.0", "WD 1.4 v2 (older, tags up to early 2023)."),
    "wd-v1-4-convnextv2-tagger-v2": ("SmilingWolf/wd-v1-4-convnextv2-tagger-v2", _WD, 0.39, "Apache-2.0", "WD 1.4 v2 (older, tags up to early 2023)."),
    "wd-v1-4-convnext-tagger-v2": ("SmilingWolf/wd-v1-4-convnext-tagger-v2", _WD, 0.39, "Apache-2.0", "WD 1.4 v2 (older, tags up to early 2023)."),
    "wd-v1-4-vit-tagger-v2": ("SmilingWolf/wd-v1-4-vit-tagger-v2", _WD, 0.37, "Apache-2.0", "WD 1.4 v2 (older, tags up to early 2023)."),
    "pixai-tagger-v0.9": ("deepghs/pixai-tagger-v0.9-onnx", _WD + ("preprocess.json",), 1.27, "Apache-2.0", "PixAI's tagger in deepghs's ONNX form. 13,461 Danbooru tags, strong on characters; no rating."),
    "joytag": ("fancyfeast/joytag", ("model.onnx", "top_tags.txt"), 0.37, "Apache-2.0", "JoyTag. Danbooru-style tags; also trained on photographs. One list, without separate characters or rating."),
    "idolsankaku-eva02-large-tagger-v1": ("deepghs/idolsankaku-eva02-large-tagger-v1", _WD, 1.21, "Apache-2.0", "For real-world photographs of people. Large."),
    "idolsankaku-swinv2-tagger-v1": ("deepghs/idolsankaku-swinv2-tagger-v1", _WD, 0.42, "Apache-2.0", "For real-world photographs of people. Mid-sized."),
    "camie-tagger-v2": ("Camais03/camie-tagger-v2", ("camie-tagger-v2.onnx", "camie-tagger-v2-metadata.json"), 0.80, "GPL-3.0", "Camie Tagger v2. 70,527 Danbooru tags, with artists, copyrights and years as well."),
}
LABEL_NAMES = ("selected_tags.csv", "tags-selected.csv", "top_tags.txt")   # then <model>.csv, <model>-metadata.json
# The model that erases things from a picture: LaMa, in the ONNX form published by Carve (Apache-2.0), approved by
# the owner. It runs in the tagger's helper, with the same onnxruntime.
LAMA_FILE = os.path.join(MODELS_DIR, "lama", "lama_fp32.onnx")
LAMA_URL = "https://huggingface.co/Carve/LaMa-ONNX/resolve/main/lama_fp32.onnx"
LAMA_MB = 208
COMFY_FILE = os.path.join(DATA, "local_comfy.json")   # where the user's ComfyUI is, and which workflow to send it
LISTS_DIR = os.path.join(DATA, "tag_lists")            # tag lists downloaded for autocomplete
REC_DIR = os.path.join(DATA, "recovery")              # unsaved work put aside, a folder for each dataset folder
TOK_DIR = os.path.join(DATA, "tokenizers")             # vocabularies downloaded for the token count
CLIP_MERGES = os.path.join(HERE, "sam_engine", "clip_tokenizer", "merges.txt")
T5_URL = "https://huggingface.co/google/t5-v1_1-xxl/resolve/main/spiece.model"
T5_SHA256 = "d60acb128cf7b7f2536e8f38a5b18a05535c9e14c7a355904270e15b0945ea86"
# The lists offered, from DraconicDragon's archive of Danbooru and e621 tag lists (released into the public domain
# with the Unlicense), asked for by the owner. id -> file in that archive, size in MB.
LISTS_URL = "https://raw.githubusercontent.com/DraconicDragon/dbr-e621-lists-archive/main/tag-lists/"
TAG_LISTS = {"danbooru": ("danbooru/danbooru_2026-10-01_pt20-ia-dd.csv", 5.6),
             "e621": ("e621/e621_2026-10-01_pt20-ia-ed.csv", 3.8)}
# What is known about tags beyond their names, each a file fetched when the user asks and checked against the copy
# this was written for: which tags imply which (Danbooru's and e621's lists), and Japanese names for Danbooru's tags.
# id -> (address at a fixed revision, megabytes, the ending it is kept under, SHA-256)
KNOW = {"imp-danbooru": ("https://huggingface.co/datasets/deepghs/danbooru_wikis_full/resolve/"
                         "34b306815f64f046d5b08fcee65e962f87f32593/tag_implications.csv", 2.5, ".csv",
                         "47c23b17c0145b721be22e48e4686caba137650f10333a2b973d219b5fccf4d5"),
        "imp-e621": ("https://raw.githubusercontent.com/DraconicDragon/dbr-e621-lists-archive/main/raw/e621/"
                     "2025-05-01_07-47/tag_implications-2025-05-01.csv.gz", 1.0, ".csv.gz",
                     "af64fdb346548c77e5a069e1bb7f93cc3c8535f66f59d638bc0af1de4b34ce9c"),
        "ja": ("https://huggingface.co/datasets/p1atdev/danbooru-ja-tag-pair-20241015/resolve/"
               "846b9a569c8595ba5fdde77a06af92d589e94692/data/train-00000-of-00001.parquet", 6.9, ".parquet",
               "2aaadab9b9d0c40a4d77187bd842a9e0ecb816540cbe2e85751ca54a4ce18f65")}
CAP_FILE = os.path.join(DATA, "local_caption.json")  # how captions are written: a server's address, or a model's files
CAP_WORKER = os.path.join(HERE, "datasetup_caption_worker.py")
CAP_ENV = os.path.join(DATA, "cap_env")               # the Python environment Datasetup sets up for GGUF models
# llama-cpp-python for that environment: JamePeng's pre-built wheels (MIT), one fixed release, approved by the owner.
LLAMA_VERSION, LLAMA_DATE = "0.4.10", "20261205"
LLAMA_URL = "https://github.com/JamePeng/llama-cpp-python/releases/download/"
TAG_NEEDS = ("onnxruntime", "numpy", "PIL")
NEEDS = ("torch", "torchvision", "transformers", "safetensors", "numpy", "scipy", "PIL")   # what the SAM engine imports
TYPES = {".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp",
         ".bmp": "image/bmp", ".avif": "image/avif", ".gif": "image/gif"}

_lock = threading.Lock()
_state = {"args": None, "folder": "", "token": secrets.token_urlsafe(24)}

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


def inside(rel, masks=False, itself=False):
    """The full path of `rel` (as the page names files, with / between folders), only if it is inside the folder.
    With `masks`, a path that begins with "@<ending>/" is taken inside the folder of masks beside the open folder
    (see mask_root) instead; `itself` lets that folder itself be named, for listing it."""
    root = _state["folder"]
    if not root:
        raise ValueError("No folder is open.")
    parts = [p for p in str(rel).split("/") if p not in ("", ".")]
    if parts and parts[0].startswith("@"):
        if not masks:
            raise ValueError("That file is outside the open folder.")
        root, parts = os.path.realpath(mask_root(parts[0][1:])), parts[1:]
    full = os.path.realpath(os.path.join(root, *parts))
    if os.path.commonpath([full, root]) != root or (full == root and not itself):
        raise ValueError("That file is outside the open folder.")
    return full


TEXT_EXT_NO = {".bak", ".part", ".py", ".bat", ".cmd", ".sh", ".exe", ".html", ".js"}
TEXT_MAX = 2 * 1024 * 1024


def text_ext(ext):
    """A file ending the page may read and write text under (".txt", ".caption", ...), or ValueError."""
    ext = str(ext or "").strip().lower()
    last = ext[ext.rfind("."):]                   # ".zh.txt" is a text file's ending too: a translation beside the original
    if not re.fullmatch(r"(\.[a-z0-9_-]{1,16}){1,2}", ext) or last in IMG_EXT or last in TEXT_EXT_NO or ext in TEXT_EXT_NO:
        raise ValueError(f"Text files cannot end in {ext or 'nothing'}.")
    return ext


def text_path(rel, ext):
    """(folder, file name) of the text file that goes with the picture `rel`: the name already there, whatever its
    letter case, or the one a new file would get."""
    image = inside(rel)
    stem, iext = os.path.splitext(os.path.basename(image))
    if iext.lower() not in IMG_EXT or is_mask_stem(stem) or not os.path.isfile(image):
        raise ValueError("That is not a picture in the open folder.")
    ext, folder = text_ext(ext), os.path.dirname(image)
    want = (stem + ext).lower()
    name = next((n for n in os.listdir(folder) if n.lower() == want and os.path.isfile(os.path.join(folder, n))), None)
    return folder, name or stem + ext, name is not None


def read_text(rel, ext):
    """The text that goes with a picture. A file that is not UTF-8 is read as Windows-1252, and says so."""
    folder, name, exists = text_path(rel, ext)
    if not exists:
        return {"exists": False, "text": "", "name": name}
    path = os.path.join(folder, name)
    if os.path.getsize(path) > TEXT_MAX:
        raise ValueError(f"{name} is too large to be a tag or caption file.")
    with open(path, "rb") as f:
        raw = f.read()
    try:
        return {"exists": True, "text": raw.decode("utf-8-sig"), "name": name}
    except UnicodeDecodeError:
        return {"exists": True, "text": raw.decode("cp1252", "replace"), "name": name, "guessed": True}


def read_all_texts(recursive, exts, skip=""):
    """The text files of every picture in the folder, for the page's filter: {rel: {ending: text}}. A file that is
    too large or cannot be read is left out; the page reads it by itself when its picture is shown."""
    out = {}
    for e in list_folder(recursive, exts, skip):
        if not e["texts"]:
            continue
        got = {}
        for ext in e["texts"]:
            try:
                r = read_text(e["rel"], ext)
            except (ValueError, OSError):
                continue
            if r["exists"] and not r.get("guessed"):
                got[ext] = r["text"]
        if got:
            out[e["rel"]] = got
    return out


def _mask_backups(folder, sub):
    """Where the copy of a mask kept in a folder of masks goes when backups have a folder too: the same folder
    inside the backups, since the mask shares its name with its picture. None: the usual place."""
    sub = str(sub or "").strip()
    if not sub:
        return None
    if mout():
        return os.path.join(mask_home(folder), sub)
    return os.path.join(folder, sub, mdir()) if mdir() else None


def keep_copy(path, sub="", move=False, into=None):
    """Keep the file at `path` as it is now, once: in the folder `sub` beside it under its own name, or, with no
    folder named, beside it as <name>.bak. A copy that is already there is never replaced: it is the file as it was
    before this tool first changed it. With `move` the file itself becomes the copy. -> whether a copy was made."""
    sub = str(sub or "").strip()
    if sub and not re.match(r'^[^\\/:*?"<>|.][^\\/:*?"<>|]{0,39}$', sub):
        raise ValueError("That is not a usable name for the folder of backups.")
    if sub:
        there = into or os.path.join(os.path.dirname(path), sub)
        os.makedirs(there, exist_ok=True)
        dst = os.path.join(there, os.path.basename(path))
    else:
        dst = path + ".bak"
    if os.path.exists(dst):
        return False
    if move:
        os.replace(path, dst)
    else:
        with open(path, "rb") as src, open(dst + ".part", "wb") as out:
            out.write(src.read())
        os.replace(dst + ".part", dst)
    return True


def write_text(rel, ext, body, backup, sub=""):
    """Save `body` (UTF-8) as the text that goes with a picture. Nothing in it removes the file instead; with `backup`
    the file as it was is first kept (see keep_copy). Returns what happened."""
    folder, name, exists = text_path(rel, ext)
    if len(body) > TEXT_MAX:
        raise ValueError("That is too much text for a tag or caption file.")
    body.decode("utf-8")                              # UnicodeDecodeError is a ValueError: not text, not written
    path = os.path.join(folder, name)
    kept = bool(exists and backup and keep_copy(path, sub))
    if not body:
        if exists:
            os.remove(path)
        return {"name": name, "exists": False, "kept": kept}
    tmp = path + ".part"
    with open(tmp, "wb") as f:
        f.write(body)
    os.replace(tmp, path)
    return {"name": name, "exists": True, "kept": kept}


def _movable(path):
    """Whether the page may create or move this file: pictures, their masks and text files only."""
    if path.lower().endswith(".bak"):                 # a backup this tool made goes where its file goes
        path = path[:-4]
    ext = os.path.splitext(path)[1].lower()
    if ext in IMG_EXT:
        return True
    try:
        text_ext(ext)
        return True
    except ValueError:
        return False


def list_names(rel):
    """The names of the files in a sub-folder of the open folder (none if it is not there)."""
    full = inside(rel, masks=True, itself=True) if str(rel).strip("/") else _state["folder"]          # "" is the open folder itself
    if not full:
        raise ValueError("No folder is open.")
    return sorted(n for n in os.listdir(full) if os.path.isfile(os.path.join(full, n))) if os.path.isdir(full) else []


def new_file(rel, body):
    """Write a new picture or text file. A file already there is never replaced."""
    full = inside(rel, masks=True)
    if not _movable(full):
        raise ValueError("Only pictures and text files can be written.")
    if os.path.exists(full):
        raise ValueError(f"{os.path.basename(full)} is already there.")
    os.makedirs(os.path.dirname(full), exist_ok=True)
    tmp = full + ".part"
    with open(tmp, "wb") as f:
        f.write(body)
    os.replace(tmp, full)
    _created.add(full)
    return {"name": os.path.basename(full)}


_created = set()        # files written by new_file since the server started: the only ones discard_file may remove


def discard_file(rel):
    """Take back a file new_file wrote, when the work it was part of could not be finished. Nothing else can be
    removed this way."""
    full = inside(rel, masks=True)
    if full not in _created:
        raise ValueError("Only a file just written here can be taken back.")
    _created.discard(full)
    if os.path.isfile(full):
        os.remove(full)
    return {"ok": True}


def move_file(src, dst):
    """Move a picture or text file to another place inside the open folder. Nothing already there is replaced."""
    a, b = inside(src, masks=True), inside(dst, masks=True)
    if not os.path.isfile(a):
        raise ValueError(f"{os.path.basename(a)} is not there.")
    if not _movable(a) or not _movable(b):
        raise ValueError("Only pictures and text files can be moved.")
    if os.path.exists(b):
        raise ValueError(f"{os.path.basename(b)} is already there.")
    os.makedirs(os.path.dirname(b), exist_ok=True)
    os.replace(a, b)
    return {"name": os.path.basename(b)}


def list_folder(recursive, texts=(), skip=""):
    """Every picture in the folder with the name of its mask file, if it has one - the same pairing the page does -
    and which of the text files asked about (by ending) it has."""
    root, out = _state["folder"], []
    if not root:
        return out
    skipped = {n.strip().lower() for n in skip.split("|") if n.strip()}      # folders of originals and of backups

    def scan(folder, prefix):
        try:
            names = sorted(os.listdir(folder))
        except OSError:
            return
        files = {n.lower(): n for n in names if os.path.isfile(os.path.join(folder, n))}
        known = mask_files(folder)
        for n in files.values():
            stem, ext = os.path.splitext(n)
            if ext.lower() not in IMG_EXT or is_mask_stem(stem):
                continue
            mask = mask_find(folder, stem, known)[1]
            out.append({"rel": prefix + n, "name": n, "stem": stem, "mask": mask,
                        "texts": [t for t in texts if (stem + t).lower() in files]})
        if recursive:
            for n in names:
                if not n.startswith(".") and n.lower() not in skipped and os.path.isdir(os.path.join(folder, n)):
                    scan(os.path.join(folder, n), prefix + n + "/")
    scan(root, "")
    return out


_export = {"busy": False, "done": 0, "total": 0}
_export_later = {}                 # rel -> what the page is still to hand over for the last export (see export_put)


def picture_size(path):
    """(width, height) of a PNG, JPEG, WebP, BMP or GIF file, read from its first bytes; None for anything else."""
    try:
        with open(path, "rb") as f:
            head = f.read(64)
            if head.startswith(PNG_SIG):
                return struct.unpack(">II", head[16:24])
            if head[:3] == b"GIF":
                return struct.unpack("<HH", head[6:10])
            if head[:2] == b"BM":
                w, h = struct.unpack("<ii", head[18:26])
                return w, abs(h)
            if head[:4] == b"RIFF" and head[8:12] == b"WEBP":
                kind = head[12:16]
                if kind == b"VP8X":
                    return int.from_bytes(head[24:27], "little") + 1, int.from_bytes(head[27:30], "little") + 1
                if kind == b"VP8L":
                    bits = int.from_bytes(head[21:25], "little")
                    return (bits & 0x3FFF) + 1, ((bits >> 14) & 0x3FFF) + 1
                if kind == b"VP8 ":
                    w, h = struct.unpack("<HH", head[26:30])
                    return w & 0x3FFF, h & 0x3FFF
                return None
            if head[:2] == b"\xff\xd8":                      # JPEG: walk the segments to the one that gives the size
                f.seek(2)
                while True:
                    b = f.read(1)
                    while b and b != b"\xff":
                        b = f.read(1)
                    while b == b"\xff":
                        b = f.read(1)
                    if not b:
                        return None
                    marker = b[0]
                    if marker in (0xD8, 0x01) or 0xD0 <= marker <= 0xD7:
                        continue
                    size = struct.unpack(">H", f.read(2))[0]
                    if 0xC0 <= marker <= 0xCF and marker not in (0xC4, 0xC8, 0xCC):
                        h, w = struct.unpack(">HH", f.read(5)[1:5])
                        return w, h
                    f.seek(size - 2, 1)
    except (OSError, struct.error, IndexError):
        pass
    return None


def white_png(w, h):
    """A greyscale PNG of that size, white all over: the mask that means "train all of this picture"."""
    def chunk(kind, data):
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data) & 0xFFFFFFFF)
    raw = (b"\x00" + b"\xff" * w) * h
    return PNG_SIG + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 0, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b"")


# --------------------------------------------------------------------------------------------- recovery
# Copies of unsaved tags, captions and masks, which the page sends a few seconds after a change and takes back when
# the work is saved. They are kept beside the server, never in the dataset: a folder named by a hash of the dataset
# folder's path, files named by a hash of the picture's name, and index.json saying which is which.
REC_KINDS = ("tags", "caption", "mask")
_rec_lock = threading.Lock()


def _rec_dir():
    root = _state["folder"]
    if not root:
        raise ValueError("No folder is open.")
    return os.path.join(REC_DIR, hashlib.sha256(os.path.realpath(root).encode("utf-8")).hexdigest()[:16])


def _rec_index(folder):
    try:
        with open(os.path.join(folder, "index.json"), encoding="utf-8") as f:
            data = json.load(f)
        return data if isinstance(data, dict) else {}
    except (OSError, ValueError):
        return {}


def _rec_write(folder, index):
    tmp = os.path.join(folder, "index.json.part")
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(index, f)
    os.replace(tmp, os.path.join(folder, "index.json"))


def _rec_name(rel, kind):
    if kind not in REC_KINDS or not rel or len(rel) > 2000:
        raise ValueError("That is not something kept for recovery.")
    return hashlib.sha256(rel.encode("utf-8")).hexdigest()[:24] + "." + kind


def recover_put(rel, kind, body):
    name, folder = _rec_name(rel, kind), _rec_dir()
    with _rec_lock:
        os.makedirs(folder, exist_ok=True)
        with open(os.path.join(folder, name + ".part"), "wb") as f:
            f.write(body)
        os.replace(os.path.join(folder, name + ".part"), os.path.join(folder, name))
        index = _rec_index(folder)
        index[name] = {"rel": rel, "kind": kind, "time": int(time.time() * 1000)}
        _rec_write(folder, index)
    return {"ok": True}


def recover_del(rel, kind):
    name, folder = _rec_name(rel, kind), _rec_dir()
    with _rec_lock:
        index = _rec_index(folder)
        if index.pop(name, None) is not None:
            _rec_write(folder, index)
        try:
            os.remove(os.path.join(folder, name))
        except OSError:
            pass
    return {"ok": True}


def recover_list():
    folder = _rec_dir()
    with _rec_lock:
        return {"items": [v for k, v in _rec_index(folder).items() if os.path.isfile(os.path.join(folder, k))]}


def recover_get(rel, kind):
    path = os.path.join(_rec_dir(), _rec_name(rel, kind))
    if not os.path.isfile(path):
        return None
    with open(path, "rb") as f:
        return f.read()


def recover_clear():
    folder = _rec_dir()
    with _rec_lock:
        shutil.rmtree(folder, ignore_errors=True)
        try:
            os.rmdir(REC_DIR)                         # only when it is empty
        except OSError:
            pass
    return {"ok": True}


def picture_sizes(recursive, skip=""):
    """Width, height and file size of every listed picture, for the overview and the list's order: {rel: [w, h, bytes, changed (ms)]}. A size that the
    file's first bytes do not give is 0, and the page then finds it by opening the picture."""
    out = {}
    for e in list_folder(recursive, (), skip):
        path = inside(e["rel"])
        size = picture_size(path) or (0, 0)
        try:
            st = os.stat(path)
            out[e["rel"]] = [int(size[0]), int(size[1]), st.st_size, int(st.st_mtime * 1000)]
        except OSError:
            out[e["rel"]] = [0, 0, 0, 0]
    return out


def export_dataset(dest, where, name, recursive, texts, skip, force, flat=False, fill=False, remake=None):
    """Copy the open folder's pictures, with their text files and masks, into `dest` as a trainer wants them. The
    masks go `where` this export asks: "beside" each picture with the ending `name`, in a "folder" called `name`
    inside each folder of pictures, or "outside", in a folder beside `dest` whose name is dest's with `name` added.
    With `flat`, the masks of pictures in sub-folders go into the one folder of masks at the top as well, which is
    where ai-toolkit looks for them. With `fill`, a picture without a mask gets a white one, since kohya's scripts
    stop when a mask is missing. Nothing in the open folder is changed. Without `force`, a destination that already
    holds something is only reported. -> what was copied.

    `remake` names pictures the page will hand over itself, made smaller or as another kind of file (this server
    cannot read pictures): rel -> {"ext": the ending the new file has, "mask": whether its mask comes anew as well}.
    Those are not copied here; where they belong is remembered for export_put."""
    root = _state["folder"]
    remake = remake if isinstance(remake, dict) else {}
    later = {}
    if not root:
        raise ValueError("No folder is open.")
    dest = clean_path(dest)
    if not dest:
        raise ValueError("Name the folder to export into.")
    real, rroot = os.path.realpath(dest), os.path.realpath(root)
    if real == rroot or os.path.commonpath([real, rroot]) == rroot:
        raise ValueError("The destination is the open folder or inside it. Choose a folder elsewhere.")
    name = str(name or "").strip()
    folder_ok = lambda n, dot: bool(re.match(r'^(?!\.+$)[^\\/:*?"<>|]{1,40}$' if dot else r'^[^\\/:*?"<>|.][^\\/:*?"<>|]{0,39}$', n))
    if where == "beside":
        if not mask_suffix_ok(name):
            raise ValueError("That cannot be the ending of a file name.")
    elif where == "folder":
        if not folder_ok(name, True):
            raise ValueError("That cannot be a folder's name.")
    elif where == "outside":
        if not folder_ok(name, False):
            raise ValueError("That cannot be part of a folder's name.")
    else:
        raise ValueError("That is not a way to keep masks.")
    mroot = dest.rstrip("\\/") + name if where == "outside" else None
    if mroot and os.path.commonpath([os.path.realpath(mroot), rroot]) == rroot:
        raise ValueError("The folder of masks would land inside the open folder. Choose another destination.")
    plan, counts = [], {"images": 0, "texts": 0, "masks": 0, "filled": 0, "unfilled": 0}
    for e in list_folder(recursive, texts, skip):
        src = inside(e["rel"])
        folder, sub = os.path.dirname(src), os.path.dirname(e["rel"].replace("/", os.sep))
        job = remake.get(e["rel"])
        asis = []                                            # what would have been copied, should the page give up on it
        if isinstance(job, dict):
            ext = str(job.get("ext", "")).lower()
            if ext not in (".png", ".jpg", ".jpeg", ".webp"):
                raise ValueError("Pictures can be written as PNG, JPEG or WebP.")
            later[e["rel"]] = {"image": os.path.join(dest, sub, e["stem"] + ext), "mask": None, "asis": asis}
            plan.append((None, later[e["rel"]]["image"]))    # only so that two wanting one name are noticed
            asis.append((src, os.path.join(dest, sub, e["name"])))
        else:
            job = None
            plan.append((src, os.path.join(dest, sub, e["name"])))
        counts["images"] += 1
        for t in e["texts"]:
            tfolder, tname, there = text_path(e["rel"], t)
            if there:
                plan.append((os.path.join(tfolder, tname), os.path.join(dest, sub, tname)))
                counts["texts"] += 1
        msub = "" if flat and where != "beside" else sub
        place = (lambda n: os.path.join(dest, msub, n) if where == "beside" else os.path.join(dest, msub, name, n)
                 if where == "folder" else os.path.join(mroot, msub, n))
        if e["mask"]:
            mext = os.path.splitext(e["mask"])[1]
            to = place(e["stem"] + (name if where == "beside" else "") + mext)
            if job and job.get("mask"):
                later[e["rel"]]["mask"] = place(e["stem"] + (name if where == "beside" else "") + ".png")
                plan.append((None, later[e["rel"]]["mask"]))
                asis.append((os.path.join(mask_home(folder), e["mask"]), to))
            else:
                plan.append((os.path.join(mask_home(folder), e["mask"]), to))
            counts["masks"] += 1
        elif fill:
            size = picture_size(src)
            to = place(e["stem"] + (name if where == "beside" else "") + ".png")
            if job and job.get("mask"):                      # the white one has to have the new size
                later[e["rel"]]["mask"] = to
                plan.append((None, to))
                if size and 0 < size[0] <= 32768 and 0 < size[1] <= 32768:
                    asis.append((size, to))
                counts["filled"] += 1
            elif size and 0 < size[0] <= 32768 and 0 < size[1] <= 32768:
                plan.append((size, to))
                counts["filled"] += 1
            else:
                counts["unfilled"] += 1
    seen = {}
    for src, dst in plan:                                    # with every mask in one folder, two may want one name
        key = os.path.normcase(dst)
        if key in seen:
            raise ValueError(f"Two files would be written as {os.path.basename(dst)}: pictures in different sub-folders "
                             "have the same name. Rename one, or export without putting all masks in one folder.")
        seen[key] = src
    holds = lambda p: os.path.isdir(p) and any(True for _ in os.scandir(p))
    if not force and (holds(dest) or (mroot and holds(mroot))):
        return {"nonempty": True, "dest": dest}
    if _export["busy"]:
        raise ValueError("An export is already running.")
    plan = [p for p in plan if p[0] is not None]
    _export.update(busy=True, done=0, total=len(plan))
    _export_later.clear()
    _export_later.update(later)
    try:
        for src, dst in plan:
            os.makedirs(os.path.dirname(dst), exist_ok=True)
            if isinstance(src, tuple):                       # a size: the white mask to make
                with open(dst + ".part", "wb") as f:
                    f.write(white_png(*src))
            else:
                shutil.copyfile(src, dst + ".part")
            os.replace(dst + ".part", dst)
            _export["done"] += 1
    except OSError as err:
        raise ValueError(f"{os.path.basename(dst)} could not be written ({err.strerror or err}).")
    finally:
        _export["busy"] = False
    return dict(counts, dest=dest, masks_in=mroot or "")


def export_put(rel, what, body):
    """The page hands over a picture it made for the last export ("image"), its mask ("mask"), or gives up on the
    picture ("asis"), which is then copied as it is."""
    job = _export_later.get(rel)
    if not job:
        raise ValueError("That picture is not part of the last export.")
    try:
        if what == "asis":
            for src, dst in job["asis"]:
                os.makedirs(os.path.dirname(dst), exist_ok=True)
                if isinstance(src, tuple):
                    with open(dst + ".part", "wb") as f:
                        f.write(white_png(*src))
                else:
                    shutil.copyfile(src, dst + ".part")
                os.replace(dst + ".part", dst)
            _export_later.pop(rel, None)
            return {"ok": True}
        dst = job.get(what) if what in ("image", "mask") else None
        if not dst or not body:
            raise ValueError("Nothing to write for that picture.")
        if what == "mask" and not body.startswith(PNG_SIG):
            raise ValueError("The mask must be a PNG.")
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        with open(dst + ".part", "wb") as f:
            f.write(body)
        os.replace(dst + ".part", dst)
    except OSError as err:
        raise ValueError(f"A file could not be written into the export ({err.strerror or err}).")
    return {"ok": True}


def write_mask(rel, body, backup, sub=""):
    """Save `body` (a PNG) as the mask of the picture `rel`. Returns the mask's file name."""
    image = inside(rel)
    stem, ext = os.path.splitext(os.path.basename(image))
    if ext.lower() not in IMG_EXT or is_mask_stem(stem) or not os.path.isfile(image):
        raise ValueError("That is not a picture in the open folder.")
    if not body.startswith(PNG_SIG):
        raise ValueError("The mask must be a PNG.")
    folder = os.path.dirname(image)
    where, old = mask_find(folder, stem)
    name = mask_name(stem)
    os.makedirs(where, exist_ok=True)
    out = os.path.join(where, name)
    if backup and old:                            # once: the mask as it was before this tool first replaced it
        keep_copy(os.path.join(where, old), sub, into=_mask_backups(folder, sub))
    tmp = out + ".part"
    with open(tmp, "wb") as f:
        f.write(body)
    os.replace(tmp, out)
    return name


def delete_mask(rel, backup, sub=""):
    """Remove the mask file of the picture `rel`. With `backup`, it is kept (see keep_copy) unless a copy is there
    already. Returns whether a copy was kept."""
    image = inside(rel)
    stem, ext = os.path.splitext(os.path.basename(image))
    if ext.lower() not in IMG_EXT or is_mask_stem(stem) or not os.path.isfile(image):
        raise ValueError("That is not a picture in the open folder.")
    folder = os.path.dirname(image)
    where, old = mask_find(folder, stem)
    if not old:
        raise ValueError("That picture has no mask file.")
    path = os.path.join(where, old)
    if backup and keep_copy(path, sub, move=True, into=_mask_backups(folder, sub)):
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
start, title, kind, label, pats = sys.argv[1:6]
root = tk.Tk(); root.withdraw(); root.attributes('-topmost', True); root.update()
if kind == 'file':
    path = filedialog.askopenfilename(parent=root, initialdir=(start or None), title=title,
                                      filetypes=[(label, pats), ('All files', '*.*')])
else:
    path = filedialog.askdirectory(parent=root, initialdir=(start or None), title=title, mustexist=True)
root.destroy()
sys.stdout.buffer.write((path or '').encode('utf-8'))
"""
_PS_PICK = ("Add-Type -AssemblyName System.Windows.Forms; "
            "$top = New-Object System.Windows.Forms.Form -Property @{TopMost = $true}; "
            "if ($args[2] -eq 'file') { $d = New-Object System.Windows.Forms.OpenFileDialog; $d.Title = $args[1]; "
            "$d.Filter = $args[3] + '|' + ($args[4] -replace ' ', ';') + '|All files|*.*'; "
            "if ($args[0]) { $d.InitialDirectory = $args[0] }; "
            "if ($d.ShowDialog($top) -eq 'OK') { [Console]::OutputEncoding = [Text.Encoding]::UTF8; [Console]::Out.Write($d.FileName) } } "
            "else { $d = New-Object System.Windows.Forms.FolderBrowserDialog; $d.Description = $args[1]; "
            "if ($args[0]) { $d.SelectedPath = $args[0] }; "
            "if ($d.ShowDialog($top) -eq 'OK') { [Console]::OutputEncoding = [Text.Encoding]::UTF8; [Console]::Out.Write($d.SelectedPath) } }")
PICK_TITLES = {"dataset": "Choose the dataset folder", "export": "Choose the folder to export into", "sam": "Choose the folder of a program that runs SAM 3.1",
               "model": "Choose the SAM 3.1 model file",
               "tagger": "Choose the folder of a program whose Python has onnxruntime",
               "tagmodel": "Choose the tagger's model file (model.onnx)",
               "taglist": "Choose your tag list (a .csv or .txt file)",
               "knowfile": "Choose your file (.csv, .tsv, .txt or .json)",
               "workflow": "Choose the workflow you exported from ComfyUI (a .json file)",
               "llama": "Choose the folder of a program whose Python has llama-cpp-python",
               "hf": "Choose the folder of a program whose Python has PyTorch and transformers",
               "hfmodel": "Choose the model's folder (the one with config.json)",
               "gguf": "Choose the model's .gguf file", "mmproj": "Choose the model's projector (mmproj) .gguf file"}


# What a file dialog shows to begin with, for each kind of file asked for (the user can always switch to all files).
_MODELS = ("Model files", "*.safetensors *.pt *.pth *.ckpt *.onnx *.gguf")
PICK_FILTERS = {"model": _MODELS, "tagmodel": ("ONNX models", "*.onnx"), "gguf": ("GGUF files", "*.gguf"), "mmproj": ("GGUF files", "*.gguf"),
                "taglist": ("Tag lists", "*.csv *.txt"), "knowfile": ("Lists", "*.csv *.tsv *.txt *.json"), "workflow": ("ComfyUI workflows", "*.json")}


def _explorer_window(found, names):
    """Which of Explorer's windows [(window, title)] shows the folder called one of `names` (its path and its own
    name, in small letters). A title is the folder's name or path, alone or followed by more: " - File Explorer",
    "and 2 more tabs", in whatever language and with whatever dash. Marks that cannot be seen are passed over. The
    closer fit wins; the only window there is will do when no title fits."""
    def plain(text):
        return "".join(c for c in text if unicodedata.category(c) != "Cf").strip().lower()
    titles = [(window, plain(title)) for window, title in found]
    for fits in (lambda t, n: t == n,                                                  # the name alone
                 lambda t, n: t.startswith(n) and t[len(n):].lstrip()[:1] in "-\u2013\u2014|:",  # the name, a dash, the program
                 lambda t, n: t.startswith(n + " ")):                                  # the name and more words
        hit = next((window for window, t in titles if any(fits(t, n) for n in names if len(t) > len(n) or t == n)), None)
        if hit is not None:
            return hit
    return found[0][0] if len(found) == 1 else None


def _windows_to_front(folder):
    """Bring the Explorer window that shows `folder` in front of the browser. Windows lets only the program in
    front do that, so a window asked for by this server merely flashes in the taskbar. Joining this thread's input
    to that of the window in front, for the one call, is the accepted way round it. Whatever fails here is left
    alone: the file is shown either way."""
    try:
        import ctypes
        from ctypes import wintypes
        user32, kernel32 = ctypes.windll.user32, ctypes.windll.kernel32
        each_type = ctypes.WINFUNCTYPE(wintypes.BOOL, wintypes.HWND, wintypes.LPARAM)
        user32.EnumWindows.argtypes, user32.EnumWindows.restype = [each_type, wintypes.LPARAM], wintypes.BOOL
        user32.IsWindowVisible.argtypes, user32.IsWindowVisible.restype = [wintypes.HWND], wintypes.BOOL
        user32.IsIconic.argtypes, user32.IsIconic.restype = [wintypes.HWND], wintypes.BOOL
        user32.GetClassNameW.argtypes, user32.GetClassNameW.restype = [wintypes.HWND, wintypes.LPWSTR, ctypes.c_int], ctypes.c_int
        user32.GetWindowTextW.argtypes, user32.GetWindowTextW.restype = [wintypes.HWND, wintypes.LPWSTR, ctypes.c_int], ctypes.c_int
        user32.ShowWindow.argtypes, user32.ShowWindow.restype = [wintypes.HWND, ctypes.c_int], wintypes.BOOL
        user32.GetForegroundWindow.argtypes, user32.GetForegroundWindow.restype = [], wintypes.HWND
        user32.GetWindowThreadProcessId.argtypes = [wintypes.HWND, ctypes.c_void_p]
        user32.GetWindowThreadProcessId.restype = wintypes.DWORD
        user32.AttachThreadInput.argtypes, user32.AttachThreadInput.restype = [wintypes.DWORD, wintypes.DWORD, wintypes.BOOL], wintypes.BOOL
        user32.BringWindowToTop.argtypes, user32.BringWindowToTop.restype = [wintypes.HWND], wintypes.BOOL
        user32.SetForegroundWindow.argtypes, user32.SetForegroundWindow.restype = [wintypes.HWND], wintypes.BOOL
        kernel32.GetCurrentThreadId.argtypes, kernel32.GetCurrentThreadId.restype = [], wintypes.DWORD
        folder = folder.rstrip("\\/")
        names = {folder.lower(), os.path.basename(folder).lower()}      # Explorer's title is the folder's name, or its path

        def explorers():                                                # Explorer's folder windows, the one in front first
            found = []

            def each(window, _):
                if user32.IsWindowVisible(window):
                    kind = ctypes.create_unicode_buffer(64)
                    user32.GetClassNameW(window, kind, 64)
                    if kind.value == "CabinetWClass":
                        title = ctypes.create_unicode_buffer(600)
                        user32.GetWindowTextW(window, title, 600)
                        found.append((window, title.value))
                return True
            user32.EnumWindows(each_type(each), 0)
            return found
        window, found = None, []
        for _ in range(15):                                             # a new window takes a moment to appear
            found = explorers()
            window = _explorer_window(found, names)
            if window is not None:
                break
            time.sleep(0.1)
        if window is None:                                              # said in the server's window, to tell what to match
            print("  [show file] no Explorer window is titled like the folder; its windows: "
                  + "; ".join(repr(title) for _, title in found), flush=True)
            return
        if user32.IsIconic(window):
            user32.ShowWindow(window, 9)                                # SW_RESTORE: it was minimised
        front, me = user32.GetForegroundWindow(), kernel32.GetCurrentThreadId()
        other = user32.GetWindowThreadProcessId(front, None) if front else 0
        joined = bool(other and other != me and user32.AttachThreadInput(me, other, True))
        try:
            user32.BringWindowToTop(window)
            user32.SetForegroundWindow(window)
        finally:
            if joined:
                user32.AttachThreadInput(me, other, False)
    except (OSError, AttributeError, ImportError, ValueError, TypeError):
        pass


def _reveal_windows(full):
    """Ask the Windows shell to show the file: SHOpenFolderAndSelectItems, which uses a window that already shows
    the folder and scrolls to the file, where `explorer /select` opens a new window each time and leaves the file
    out of sight. -> False when the shell could not be asked, and the caller falls back on that command."""
    try:
        import ctypes
        from ctypes import wintypes
        shell32, ole32 = ctypes.windll.shell32, ctypes.windll.ole32
        ole32.CoInitialize.argtypes, ole32.CoInitialize.restype = [ctypes.c_void_p], ctypes.c_long
        shell32.ILCreateFromPathW.argtypes, shell32.ILCreateFromPathW.restype = [wintypes.LPCWSTR], ctypes.c_void_p
        shell32.ILFree.argtypes, shell32.ILFree.restype = [ctypes.c_void_p], None
        shell32.SHOpenFolderAndSelectItems.argtypes = [ctypes.c_void_p, ctypes.c_uint, ctypes.c_void_p, wintypes.DWORD]
        shell32.SHOpenFolderAndSelectItems.restype = ctypes.c_long
        began = ole32.CoInitialize(None)              # each request has its own thread; below 0, COM is already set up another way
        try:
            item = shell32.ILCreateFromPathW(full)
            if not item:
                return False
            try:                                      # with no list of items, the path itself is the one to select
                shown = shell32.SHOpenFolderAndSelectItems(item, 0, None, 0) == 0
            finally:
                shell32.ILFree(item)
            if shown:
                _windows_to_front(os.path.dirname(full))
            return shown
        finally:
            if began >= 0:
                ole32.CoUninitialize()
    except (OSError, AttributeError, ImportError, ValueError, TypeError):
        return False


def reveal(full):
    """Show the file `full` in this computer's file manager, selected where the file manager can be told to.
    -> {"selected": bool}; ValueError when the file is gone or no file manager could be started."""
    if not os.path.isfile(full):
        raise ValueError("That file is not there (any more).")
    test = os.environ.get("DATASETUP_TEST_REVEAL")          # for the automated checks: a file that is told instead
    if test:
        with open(test, "a", encoding="utf-8") as f:
            f.write(full + "\n")
        return {"selected": True}
    quiet = {"stdout": subprocess.DEVNULL, "stderr": subprocess.DEVNULL}
    try:
        if sys.platform == "win32":
            if not _reveal_windows(full):
                subprocess.Popen('explorer /select,"' + full + '"')  # Explorer's own spelling; a Windows path holds no quote
            return {"selected": True}
        if sys.platform == "darwin":
            subprocess.Popen(["open", "-R", full], **quiet)
            return {"selected": True}
        uri = "file://" + quote(full)                               # the desktop's shared way to ask for a file to be shown
        asks = (["gdbus", "call", "--session", "--dest", "org.freedesktop.FileManager1", "--object-path",
                 "/org/freedesktop/FileManager1", "--method", "org.freedesktop.FileManager1.ShowItems", "['" + uri + "']", ""],
                ["dbus-send", "--session", "--print-reply", "--dest=org.freedesktop.FileManager1", "--type=method_call",
                 "/org/freedesktop/FileManager1", "org.freedesktop.FileManager1.ShowItems", "array:string:" + uri, "string:"])
        for cmd in asks:
            if shutil.which(cmd[0]):
                try:
                    if subprocess.run(cmd, timeout=10, **quiet).returncode == 0:
                        return {"selected": True}
                except subprocess.SubprocessError:
                    pass
        if shutil.which("xdg-open"):                                # no such file manager: its folder, at least
            subprocess.Popen(["xdg-open", os.path.dirname(full)], **quiet)
            return {"selected": False}
    except OSError as err:
        raise ValueError(f"The file manager could not be started ({err}).")
    raise ValueError("No file manager could be started on this computer.")


def pick_path(start="", what="dataset"):
    """Show this computer's own choose-a-folder window (a choose-a-file window for what="model"). -> the chosen
    path, "" if it was cancelled, None if no such window could be shown here (the page then asks for the path as
    text). Each try runs in its own process, so a missing or broken toolkit cannot disturb the server."""
    test = os.environ.get("DATASETUP_TEST_PICK")            # for the automated checks: stands in for the dialog
    if test is not None:
        return None if test == "unavailable" else test
    title = PICK_TITLES.get(what, PICK_TITLES["dataset"])
    kind = "file" if what in ("model", "tagmodel", "gguf", "mmproj", "taglist", "knowfile", "workflow") else "folder"
    start = start if start and os.path.isdir(start) else ""
    label, pats = PICK_FILTERS.get(what, _MODELS)
    tries = [[sys.executable, "-c", _TK_PICK, start, title, kind, label, pats]]
    if sys.platform == "win32":
        tries.append(["powershell", "-NoProfile", "-STA", "-Command", "& {" + _PS_PICK + "}", start, title, kind, label, pats])
    elif sys.platform == "darwin":
        verb = "choose file" if kind == "file" else "choose folder"
        tries.append(["osascript", "-e", f'POSIX path of ({verb} with prompt "{title}")'])
    elif kind == "file":
        tries.append(["zenity", "--file-selection", "--title=" + title, f"--file-filter={label} | {pats}", "--file-filter=All files | *"])
        tries.append(["kdialog", "--getopenfilename", start or os.path.expanduser("~"), f"{label} ({pats})"])
    else:
        tries.append(["zenity", "--file-selection", "--directory", "--title=" + title])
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
            _stop["why"] = "Datasetup was closed"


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
                    _stop["at"], _stop["why"] = t, "no Datasetup page has answered for a while"
            due = _stop["at"] is not None and t >= _stop["at"]
        if due:
            print(f"Stopping: {_stop['why']}.", flush=True)
            _stop["httpd"].shutdown()
            return


# --------------------------------------------------------------------------------------------- SAM
# The model runs in a helper process (datasetup_sam_worker.py). It needs two things, and each can come from an
# existing installation or from Datasetup's own set-up:
#   a Python with PyTorch:  the chosen folder's, else Datasetup's own environment (sam_env) if it has been set up
#   the model file:         the one named in the settings, else one found in the chosen folder, else models/<name>
class SamError(Exception):
    """SAM cannot be used right now; the text says why, in words for the user."""


# Where a program keeps its Python, relative to the folder the user names. The first that exists is used.
PY_PLACES = ("venv/Scripts/python.exe", ".venv/Scripts/python.exe", "python_embeded/python.exe",
             "../python_embeded/python.exe", "python/python.exe", "env/Scripts/python.exe", "Scripts/python.exe",
             "python.exe", "venv/bin/python", ".venv/bin/python", "env/bin/python", "bin/python")
SKIP_DIRS = {"venv", ".venv", "env", "python_embeded", "python", ".git", "node_modules", "__pycache__", "site-packages",
             "custom_nodes", "input", "output", "temp", "user", "docs", "src", "web", "tests"}
_sam_lock = threading.Lock()
_probes = {}                               # python path -> what probe_python found
_worker = {"proc": None, "port": 0, "token": "", "key": None}
_worker_log = collections.deque(maxlen=30)     # the helper's latest lines, for the page to show when something is wrong
_job = {"running": False, "step": "", "detail": "", "percent": None, "error": "", "done": False, "cancel": False,
        "proc": None}


def clean_path(path):
    path = str(path or "").strip().strip('"').strip()
    return os.path.abspath(os.path.expanduser(path)) if path else ""


def load_sam_config():
    try:
        with open(SAM_FILE, encoding="utf-8") as f:
            data = json.load(f)
        if isinstance(data, dict):
            return {"folder": str(data.get("folder") or ""), "model": str(data.get("model") or "")}
    except (OSError, ValueError):
        pass
    return {"folder": "", "model": ""}


def save_sam_config(cfg):
    tmp = SAM_FILE + ".part"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump({"folder": cfg.get("folder", ""), "model": cfg.get("model", "")}, f, indent=1)
    os.replace(tmp, SAM_FILE)


def find_python(folder):
    """The Python of the program in `folder`, or ""."""
    for rel in PY_PLACES:
        full = os.path.normpath(os.path.join(folder, *rel.split("/")))
        if os.path.isfile(full):
            return full
    return ""


def env_python():
    """The Python of Datasetup's own environment, or "" when it has not been set up."""
    for rel in ("Scripts/python.exe", "bin/python"):
        full = os.path.join(ENV_DIR, *rel.split("/"))
        if os.path.isfile(full) and os.path.isfile(os.path.join(ENV_DIR, "ready.txt")):
            return full
    return ""


def find_model(folder, limit=6000):
    """A SAM 3 model file somewhere under `folder` (not inside its Python environment), or "". SAM 3.1 is preferred,
    then the usual file name. Shared model folders reached through links are followed; the search gives up after
    `limit` folders, so naming a whole drive does no harm."""
    best, seen, count = None, set(), 0
    for root, dirs, files in os.walk(folder, followlinks=True):
        count += 1
        real = os.path.realpath(root)
        if real in seen or count > limit:
            dirs[:] = []
            continue
        seen.add(real)
        dirs[:] = sorted(d for d in dirs if d.lower() not in SKIP_DIRS and not d.startswith("."))
        for n in files:
            low = n.lower()
            if "sam3" in low and low.endswith((".safetensors", ".pt", ".pth")) and not low.endswith(".part"):
                rank = (low != MODEL_NAME, "sam3.1" not in low, not low.endswith(".safetensors"), len(root), low)
                if best is None or rank < best[0]:
                    best = (rank, os.path.join(root, n))
    return best[1] if best else ""


_PROBE = r"""
import json, sys
out = {"missing": [], "python": sys.version.split()[0]}
for name in %r:
    try:
        __import__(name)
    except Exception as e:
        out["missing"].append(name)
if "scipy" in out["missing"]:
    try:
        import cv2                      # the engine uses OpenCV where there is no SciPy
        out["missing"].remove("scipy")
    except Exception:
        pass
if "torch" not in out["missing"]:
    import torch
    out["torch"] = torch.__version__
    if torch.cuda.is_available():
        out["device"] = "cuda"; out["gpu"] = torch.cuda.get_device_name(0)
    elif getattr(torch.backends, "mps", None) is not None and torch.backends.mps.is_available():
        out["device"] = "mps"
    else:
        out["device"] = "cpu"
print("PROBE " + json.dumps(out))
""" % (NEEDS,)


def probe_python(python, fresh=False):
    """Start `python` once and ask what it has. -> {"missing": [...], "torch", "device", "gpu", "error"}."""
    if _state["args"].test_sam:
        return {"missing": [], "torch": "test", "device": "mock", "python": "test"}
    if not fresh and python in _probes:
        return _probes[python]
    out = {"missing": list(NEEDS), "error": ""}
    try:
        r = subprocess.run([python, "-c", _PROBE], capture_output=True, timeout=180,
                           creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
        line = next((l for l in r.stdout.decode("utf-8", "replace").splitlines() if l.startswith("PROBE ")), None)
        if line:
            out = json.loads(line[6:])
            out.setdefault("error", "")
        else:
            out["error"] = (r.stderr.decode("utf-8", "replace").strip().splitlines() or ["it gave no answer"])[-1][:300]
    except subprocess.TimeoutExpired:
        out["error"] = "it did not answer within three minutes"
    except OSError as e:
        out["error"] = str(e)
    _probes[python] = out
    return out


def effective():
    """What SAM would run with right now. -> {"kind": "mock" | "adapter" | "engine", "python", "model", "ready",
    "source": a few words for the console, "folder", "folder_python", "folder_model", "own_python", "own_model"}."""
    args = _state["args"]
    if args.mock:
        return {"kind": "mock", "python": sys.executable, "model": "", "ready": True, "source": "stand-in model"}
    if args.sam_module:
        return {"kind": "adapter", "python": sys.executable, "model": args.model, "ready": True,
                "source": "adapter " + os.path.basename(args.sam_module)}
    cfg = load_sam_config()
    folder = cfg["folder"] if cfg["folder"] and os.path.isdir(cfg["folder"]) else ""
    folder_python = find_python(folder) if folder else ""
    own_python = env_python()
    own_model = os.path.join(MODELS_DIR, MODEL_NAME)
    own_model = own_model if os.path.isfile(own_model) else ""
    named = cfg["model"] if cfg["model"] and os.path.isfile(cfg["model"]) else ""
    folder_model = "" if named or not folder else _found_model(folder)
    bad = _probes.get(folder_python, {})
    if folder_python and own_python and (bad.get("missing") or bad.get("error")):
        folder_python = ""                    # that program's Python cannot run SAM: fall back to our own
    python = folder_python or own_python
    model = named or folder_model or own_model
    source = ("the installation in " + folder) if folder_python else "Datasetup's own set-up" if own_python else ""
    return {"kind": "engine", "python": python, "model": model, "ready": bool(python and model), "source": source,
            "folder": folder, "folder_python": folder_python, "folder_model": folder_model, "named_model": named,
            "own_python": own_python, "own_model": own_model, "config": cfg}


_model_cache = {}


def _found_model(folder):
    """find_model, remembered for a minute: the search can walk thousands of folders."""
    hit = _model_cache.get(folder)
    if hit and ((hit[1] and os.path.isfile(hit[1])) or (not hit[1] and time.time() - hit[0] < 60)):
        return hit[1]
    got = find_model(folder)
    _model_cache[folder] = (time.time(), got)
    return got


def sam_status(probe=False):
    """Everything the page's "Set up SAM" panel shows."""
    e = effective()
    job = {k: _job[k] for k in ("running", "step", "detail", "percent", "error", "done")}
    if e["kind"] != "engine":
        return {"fixed": e["source"], "ready": True, "problems": [], "job": job, "log": list(_worker_log)[-12:]}
    cfg, problems, notes = e["config"], [], []
    if cfg["folder"] and not e["folder"]:
        problems.append(f"The folder {cfg['folder']} does not exist.")
    elif e["folder"] and not e["folder_python"]:
        (notes if e["own_python"] else problems).append(
            "No Python was found in that folder. Give the program's top folder: the one that holds its Python "
            "environment (a folder named venv, .venv or python_embeded) as well as its models.")
    if cfg["model"] and not e["named_model"]:
        problems.append(f"The model file {cfg['model']} does not exist.")
    elif e["folder"] and not e["model"]:
        problems.append("No SAM 3.1 model file was found in that folder. Give the model file's own path below, "
                        f"or download it. It is usually named {MODEL_NAME}.")
    info = {}
    if e["python"] and (probe or e["python"] in _probes):
        info = probe_python(e["python"])
        if info.get("error"):
            problems.append(f"That Python could not be started: {info['error']}")
        elif info.get("missing"):
            names = ", ".join("Pillow" if m == "PIL" else m for m in info["missing"])
            problems.append(f"That Python is missing what SAM needs: {names}. Choose a program that already runs "
                            "SAM 3.1, or let Datasetup set up its own.")
    if not e["python"] and not e["folder"]:
        notes.append("SAM is not set up yet.")
    return {"ready": e["ready"] and not problems, "folder": cfg["folder"], "model_setting": cfg["model"],
            "python": e["python"], "model": e["model"], "uses_own_python": bool(e["python"]) and e["python"] == e["own_python"],
            "uses_own_model": bool(e["model"]) and e["model"] == e["own_model"],
            "own_python": bool(e["own_python"]), "own_model": bool(e["own_model"]),
            "torch": info.get("torch", ""), "device": info.get("device", ""), "gpu": info.get("gpu", ""),
            "problems": problems, "notes": notes, "job": job, "model_name": MODEL_NAME, "model_gb": MODEL_GB,
            "log": list(_worker_log)[-12:], "own_exists": bool(own_files()),
            "own_gb": own_size_gb(fresh=probe) if own_files() else 0}


def sam_use(folder, model):
    """Remember the folder of an existing installation and / or a model file, and say what was found there."""
    folder, model = clean_path(folder), clean_path(model)
    if folder and os.path.isfile(folder):                 # a file was given where a folder was meant
        if folder.lower().endswith((".safetensors", ".pt", ".pth", ".ckpt")) and not model:
            folder, model = "", folder
        else:
            folder = os.path.dirname(folder)
    save_sam_config({"folder": folder, "model": model})
    _model_cache.clear()
    worker_stop()
    e = effective()
    if e["kind"] == "engine" and e["python"]:
        probe_python(e["python"], fresh=True)
    return sam_status(probe=True)


# ----- the helper process
def worker_stop():
    with _sam_lock:
        proc, _worker["proc"], _worker["key"] = _worker["proc"], None, None
    if proc and proc.poll() is None:
        try:
            proc.terminate()
            proc.wait(timeout=5)
        except Exception:
            proc.kill()


def _worker_output(proc):
    """Pass on what the helper writes (its progress and its errors) to this window, and keep the latest lines."""
    for raw in iter(proc.stderr.readline, b""):
        line = raw.decode("utf-8", "replace").rstrip()
        if line:
            _worker_log.append(line[:400])
            print("  [SAM] " + line, flush=True)


def worker_keepalive():
    """Tell a running helper every few seconds that this server is still here; it stops itself when that ends."""
    while True:
        time.sleep(10)
        worker_info()
        tag_info()
        cap_info()


def worker_start(e):
    """Start the helper for what effective() says, unless that one is running already."""
    key = (e["kind"], e["python"], e["model"], _state["args"].sam_module)
    with _sam_lock:
        proc = _worker["proc"]
        if proc and proc.poll() is None and _worker["key"] == key:
            return
    worker_stop()
    args = _state["args"]
    cmd = [e["python"], WORKER]
    if e["kind"] == "mock" or args.test_sam:
        cmd.append("--mock")
    elif e["kind"] == "adapter":
        cmd += ["--adapter", args.sam_module, "--model", e["model"]]
    else:
        cmd += ["--model", e["model"]]
    token = secrets.token_urlsafe(24)
    env = dict(os.environ, DATASETUP_WORKER_TOKEN=token, PYTHONUNBUFFERED="1")
    try:
        _worker_log.clear()
        proc = subprocess.Popen(cmd, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.PIPE, env=env,
                                creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
    except OSError as err:
        raise SamError(f"SAM's Python could not be started ({err}). Open Settings > Set up SAM.")
    threading.Thread(target=_worker_output, args=(proc,), daemon=True).start()
    got = {}

    def first_line():
        got["line"] = proc.stdout.readline().decode("utf-8", "replace").strip()
    t = threading.Thread(target=first_line, daemon=True)
    t.start()
    t.join(120)
    line = got.get("line", "")
    if not line.startswith("READY "):
        proc.kill()
        time.sleep(0.3)                           # let its last words arrive
        why = line[:200] or (_worker_log[-1] if _worker_log else "")
        raise SamError("SAM's helper did not start" + (f": {why}" if why else "") +
                       ". Open Settings > Set up SAM to see what it said.")
    threading.Thread(target=lambda: [None for _ in iter(proc.stdout.readline, b"")], daemon=True).start()
    with _sam_lock:
        _worker.update(proc=proc, port=int(line.split()[1]), token=token, key=key)


def worker_call(path, body):
    """Send one picture to the helper. -> (status, content type, body)."""
    e = effective()
    if not e["ready"]:
        raise SamError("SAM is not set up yet. Open Settings > Set up SAM.")
    for attempt in (0, 1):
        worker_start(e)
        try:
            conn = http.client.HTTPConnection("127.0.0.1", _worker["port"], timeout=1800)
            conn.request("POST", path, body=body, headers={"X-Worker-Token": _worker["token"],
                                                           "Content-Type": "application/octet-stream"})
            r = conn.getresponse()
            out = r.read()
            conn.close()
            return r.status, r.getheader("Content-Type", "text/plain"), out
        except (OSError, http.client.HTTPException) as err:
            worker_stop()
            if attempt:
                raise SamError(f"SAM's helper stopped answering ({err}). Look at the server's window for the reason.")


def worker_info():
    """{"loaded", "device", "stage", "seconds", "busy"} from the helper when it is running, else {}."""
    with _sam_lock:
        proc, port, token = _worker["proc"], _worker["port"], _worker["token"]
    if not proc or proc.poll() is not None:
        return {}
    try:
        conn = http.client.HTTPConnection("127.0.0.1", port, timeout=5)
        conn.request("GET", "/info", headers={"X-Worker-Token": token})
        out = json.loads(conn.getresponse().read())
        conn.close()
        return out
    except Exception:
        return {}


# ----- Datasetup's own set-up: a Python environment in sam_env, and the model file in models
def has_nvidia():
    try:
        r = subprocess.run(["nvidia-smi", "-L"], capture_output=True, timeout=20,
                           creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
        return r.returncode == 0 and b"GPU" in r.stdout
    except (OSError, subprocess.TimeoutExpired):
        return False


def torch_index():
    """Extra pip arguments that pick the right PyTorch build for this computer, and a word for which it is."""
    if sys.platform == "darwin":
        return [], "the Mac build"
    if has_nvidia():
        return ["--index-url", "https://download.pytorch.org/whl/cu128"], "the NVIDIA (CUDA) build, about 3 GB"
    if sys.platform == "win32":
        return [], "the processor-only build (no NVIDIA card was found; SAM will be slow)"
    return ["--index-url", "https://download.pytorch.org/whl/cpu"], "the processor-only build (no NVIDIA card was found; SAM will be slow)"


def _amount(got, total=0):
    """'12.4 of 80.0 MB' or '1.20 of 3.40 GB'; without a total, just what has arrived."""
    unit, div, places = ("GB", 1e9, 2) if max(got, total) >= 1e9 else ("MB", 1e6, 1)
    return (f"{got / div:.{places}f} of {total / div:.{places}f} {unit}" if total else f"{got / div:.{places}f} {unit}")


def _pip_raw(cmd):
    """The same installer command, asked to report each download's bytes as lines this program can read, where the
    installer there is new enough to (pip 24.1). The step that updates the installer itself is left as it is."""
    if "--progress-bar" not in cmd or cmd[-2:] == ["--upgrade", "pip"]:
        return cmd
    try:
        out = subprocess.run([cmd[0], "-m", "pip", "--version"], capture_output=True, timeout=60,
                             creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0)).stdout.decode("utf-8", "replace")
        m = re.match(r"pip (\d+)\.(\d+)", out)
        if not m or (int(m.group(1)), int(m.group(2))) < (24, 1):
            return cmd
    except (OSError, subprocess.SubprocessError):
        return cmd
    i = cmd.index("--progress-bar")
    return cmd[:i + 1] + ["raw"] + cmd[i + 2:]


def _step_line(line, seen, _job):
    """One line of the installer's output. Its reports of a download's bytes become the job's percentage and
    "x of y MB"; -> True for those, which are not shown or kept as they stand."""
    m = re.match(r"Progress (\d+) of (\d+)$", line)
    if m:
        got, total = int(m.group(1)), int(m.group(2))
        _job["percent"] = round(100 * got / total, 1) if total else None
        _job["detail"] = (seen["name"] + ": " if seen.get("name") else "") + _amount(got, total)
        seen["bar"] = True
        return True
    m = re.match(r"Downloading (\S+)", line)
    if m:
        seen["name"] = "-".join(m.group(1).rstrip("/").split("/")[-1].split("#")[0].split("-")[:2])[:60]   # name and version
    if seen.pop("bar", None):
        _job["percent"] = None                    # that file has arrived: what follows has no measure
    return False


def _run_step(cmd, _job=None):
    """Run one installer command, showing its latest line as the detail. Raises SamError when it fails."""
    _job = _job or globals()["_job"]              # the tagger's set-up passes its own
    cmd, seen = _pip_raw(cmd), {}
    proc = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
    _job["proc"] = proc
    last, errors = [], []
    for raw in iter(proc.stdout.readline, b""):
        line = raw.decode("utf-8", "replace").strip()
        if line and not _step_line(line, seen, _job):
            last = (last + [line])[-6:]
            if line.startswith("ERROR"):
                errors = (errors + [line])[-3:]       # the installer's own reasons say more than its closing lines
            _job["detail"] = line[:160]
            print("  [setup] " + line, flush=True)
    code = proc.wait()
    _job["proc"] = None
    if seen.get("bar"):
        _job["percent"] = None
    if _job["cancel"]:
        raise SamError("Cancelled.")
    if code:
        raise SamError("It failed: " + " / ".join(errors or last[-3:])[:400] +
                       " (the server's window has the installer's full output)")


def _download_model(url=MODEL_URL, out="", _job=None):
    _job = _job or globals()["_job"]
    out = out or os.path.join(MODELS_DIR, MODEL_NAME)
    os.makedirs(os.path.dirname(out), exist_ok=True)
    part = out + ".part"
    have = os.path.getsize(part) if os.path.isfile(part) else 0
    req = urllib.request.Request(url, headers={"User-Agent": "Datasetup"})
    if have:
        req.add_header("Range", f"bytes={have}-")          # carry on from an earlier, interrupted download
    try:
        r = urllib.request.urlopen(req, timeout=60)
    except urllib.error.HTTPError as err:
        if err.code == 416 and have:                       # the part file is already the whole file
            os.replace(part, out)
            return
        raise SamError(f"The model could not be downloaded (the site answered {err.code}).")
    except OSError as err:
        raise SamError(f"The model could not be downloaded ({err}). Check the internet connection and try again.")
    if have and r.status != 206:
        have = 0                                           # the site sent the whole file again
    total = have + int(r.headers.get("Content-Length") or 0)
    with r, open(part, "ab" if have else "wb") as f:
        got = have
        while True:
            if _job["cancel"]:
                raise SamError("Cancelled. What was downloaded so far is kept, and the download carries on from there next time.")
            chunk = r.read(1 << 20)
            if not chunk:
                break
            f.write(chunk)
            got += len(chunk)
            _job["percent"] = round(100 * got / total, 1) if total else None
            _job["detail"] = _amount(got, total)
    if total and got < total:
        raise SamError("The download stopped early. Press the button again to carry on from where it stopped.")
    os.replace(part, out)


def _setup(model):
    """Make Datasetup's own set-up whole, then switch SAM to it. `model` is a model file the user named, if any:
    with one, nothing is downloaded. An existing installation that was in use stays in use until this has worked."""
    args = _state["args"]
    try:
        own_model = os.path.join(MODELS_DIR, MODEL_NAME)
        need_env = not env_python()
        need_model = not (model and os.path.isfile(model)) and not os.path.isfile(own_model)
        if args.test_sam:                                  # the automated checks: go through the motions only
            for step in ("Making a Python environment", "Installing PyTorch", "Downloading the model"):
                _job.update(step=step, detail="", percent=None)
                for i in range(5):
                    if _job["cancel"]:
                        raise SamError("Cancelled.")
                    _job["percent"] = i * 20
                    time.sleep(0.12)
            os.makedirs(os.path.join(ENV_DIR, "bin"), exist_ok=True)
            link = os.path.join(ENV_DIR, "bin", "python")
            if not os.path.exists(link):
                os.symlink(sys.executable, link)
            open(os.path.join(ENV_DIR, "ready.txt"), "w").close()
            os.makedirs(MODELS_DIR, exist_ok=True)
            open(os.path.join(MODELS_DIR, MODEL_NAME), "wb").close()
        else:
            free = shutil.disk_usage(DATA).free / 2**30
            want = (6 if need_env else 0) + (2 if need_model else 0)
            if free < want:
                raise SamError(f"There is not enough free disk space: about {want} GB is needed and {free:.1f} GB is free.")
            if need_env:
                _job.update(step="Making a Python environment", detail="", percent=None)
                if os.path.isdir(ENV_DIR):
                    shutil.rmtree(ENV_DIR, ignore_errors=True)     # left over from a set-up that did not finish
                try:
                    _run_step([sys.executable, "-m", "venv", ENV_DIR])
                except SamError as err:
                    raise SamError("This Python cannot make an environment (" + str(err)[:200] + "). Install Python "
                                   "from python.org and start Datasetup with it, or use an existing installation.")
                py = next(p for p in (os.path.join(ENV_DIR, "Scripts", "python.exe"), os.path.join(ENV_DIR, "bin", "python"))
                          if os.path.isfile(p))
                # The pip a new environment starts with can be years old, and an old pip cannot read today's package
                # files: it then tries to build them from source and fails. Bring it up to date first.
                _job.update(step="Updating the installer", detail="")
                try:
                    _run_step([py, "-m", "pip", "install", "--disable-pip-version-check", "--progress-bar", "off",
                               "--upgrade", "pip"])
                except SamError:
                    if _job["cancel"]:
                        raise                 # otherwise carry on: the pip that is there may be new enough
                index, which = torch_index()
                _job.update(step="Installing PyTorch: " + which, detail="")
                torch_cmd = [py, "-m", "pip", "install", "--disable-pip-version-check", "--progress-bar", "off",
                             "torch", "torchvision"]
                try:
                    _run_step(torch_cmd + index)
                except SamError:
                    if _job["cancel"] or not index or index[-1].endswith("cu128"):
                        raise                 # the NVIDIA build must not quietly become a processor-only one
                    _job.update(step="Installing PyTorch: the standard build", detail="")
                    _run_step(torch_cmd)      # the processor-only site could not be reached: PyPI's build works too
                _job.update(step="Installing the other packages", detail="")
                _run_step([py, "-m", "pip", "install", "--disable-pip-version-check", "--progress-bar", "off",
                           "transformers", "safetensors", "numpy", "scipy", "pillow"])
                info = probe_python(py, fresh=True)
                if info.get("missing") or info.get("error"):
                    raise SamError("The environment was made but does not work: " +
                                   (info.get("error") or "missing " + ", ".join(info["missing"])))
                open(os.path.join(ENV_DIR, "ready.txt"), "w").close()
            if need_model:
                _job.update(step="Downloading the model", detail="", percent=0)
                _download_model()
        save_sam_config({"folder": "", "model": model if model and os.path.isfile(model) else ""})   # from now on: our own
        _model_cache.clear()
        worker_stop()
        _job.update(step="", detail="", percent=None, done=True)
    except SamError as err:
        _job.update(error=str(err), percent=None)
    except Exception as err:
        import traceback
        traceback.print_exc()
        _job.update(error=f"{type(err).__name__}: {err}", percent=None)
    finally:
        _job.update(running=False, proc=None)


def setup_start(model=""):
    """Begin Datasetup's own set-up in the background (whatever of it is still missing), and switch to it."""
    with _sam_lock:
        if not _job["running"]:
            _job.update(running=True, step="Starting", detail="", percent=None, error="", done=False, cancel=False)
            threading.Thread(target=_setup, args=(clean_path(model),), daemon=True).start()
    return sam_status()


_own_size = {"at": 0.0, "gb": 0.0}


def own_files():
    """What Datasetup's own set-up has put on the disk: the environment folder, and the model file whole or part."""
    out = [ENV_DIR] if os.path.isdir(ENV_DIR) else []
    for name in (MODEL_NAME, MODEL_NAME + ".part"):
        full = os.path.join(MODELS_DIR, name)
        if os.path.isfile(full):
            out.append(full)
    return out


def own_size_gb(fresh=False):
    """How much disk that takes, in GB, as last counted. Counting an environment's files can take many seconds, so
    it is done in the background and never holds up an answer; 0 means "not counted yet"."""
    def count():
        total = 0
        for path in own_files():
            if os.path.isfile(path):
                total += os.path.getsize(path)
                continue
            for root, _dirs, files in os.walk(path):
                for n in files:
                    try:
                        total += os.lstat(os.path.join(root, n)).st_size
                    except OSError:
                        pass
        _own_size.update(gb=round(total / 1e9, 2), counting=False)
    if (fresh or time.time() - _own_size["at"] > 120) and not _own_size.get("counting"):
        _own_size.update(at=time.time(), counting=True)
        threading.Thread(target=count, daemon=True).start()
    return _own_size["gb"]


def own_remove():
    """Delete Datasetup's own set-up, finished or not, to free the disk. An installation named in the settings is
    not touched. Raises ValueError with the reason when something could not be deleted."""
    if _job["running"]:
        raise ValueError("The set-up is still running. Cancel it first.")
    worker_stop()                                  # it may be running on the environment about to go
    time.sleep(0.5)
    failed = []
    for path in own_files():
        try:
            if os.path.isdir(path):
                shutil.rmtree(path)
            else:
                os.remove(path)
        except OSError as err:
            failed.append(f"{path} ({err.strerror or err})")
    try:
        os.rmdir(MODELS_DIR)                       # only when nothing else is in it
    except OSError:
        pass
    _probes.clear()
    _model_cache.clear()
    _job.update(step="", detail="", percent=None, error="", done=False)
    _own_size.update(gb=0.0, at=0.0)
    if failed:
        raise ValueError("Some of it could not be deleted, probably because a program is still using it: " +
                         "; ".join(failed)[:400] + ". Close Datasetup, start it again and try once more.")
    return sam_status(probe=True)


def setup_cancel():
    _job["cancel"] = True
    proc = _job["proc"]
    if proc and proc.poll() is None:
        proc.terminate()


# --------------------------------------------------------------------------------------------- the tagger
# Auto-tagging works like SAM: the model runs in a helper process (datasetup_tag_worker.py), under a Python that
# has onnxruntime. Each of the two things it needs can come from the user or from Datasetup's own set-up:
#   a Python with onnxruntime:  the chosen folder's, else Datasetup's own environment (tag_env)
#   the model:                  the folder or .onnx file named in the settings, else models/<TAG_MODEL>
class TagError(SamError):
    """The tagger cannot be used right now; the text says why, in words for the user."""


_tag_lock = threading.Lock()
_tag = {"proc": None, "port": 0, "token": "", "key": None}
_tag_log = collections.deque(maxlen=30)
_tag_probes = {}
_tag_job = {"running": False, "step": "", "detail": "", "percent": None, "error": "", "done": False, "cancel": False,
            "proc": None}
_tag_size = {"at": 0.0, "gb": 0.0}


def load_tag_config():
    try:
        with open(TAG_FILE, encoding="utf-8") as f:
            data = json.load(f)
        if isinstance(data, dict):
            return {"folder": str(data.get("folder") or ""), "model": str(data.get("model") or ""),
                    "pick": str(data.get("pick") or "")}
    except (OSError, ValueError):
        pass
    return {"folder": "", "model": "", "pick": ""}


def save_tag_config(cfg):
    tmp = TAG_FILE + ".part"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump({"folder": cfg.get("folder", ""), "model": cfg.get("model", ""), "pick": cfg.get("pick", "")}, f, indent=1)
    os.replace(tmp, TAG_FILE)


def tag_env_python():
    for rel in ("Scripts/python.exe", "bin/python"):
        full = os.path.join(TAG_ENV, *rel.split("/"))
        if os.path.isfile(full) and os.path.isfile(os.path.join(TAG_ENV, "ready.txt")):
            return full
    return ""


def tag_model_files(path):
    """The model file and its list of tags, for a folder or an .onnx file the user named. -> (onnx, csv, problem)."""
    if not path:
        return "", "", ""
    if os.path.isdir(path):
        onnx = os.path.join(path, "model.onnx")
        if not os.path.isfile(onnx):
            found = sorted(n for n in os.listdir(path) if n.lower().endswith(".onnx"))
            if len(found) != 1:
                return "", "", (f"No model file was found in {path}." if not found else
                                f"There are several .onnx files in {path}. Give the one to use.")
            onnx = os.path.join(path, found[0])
    elif os.path.isfile(path) and path.lower().endswith(".onnx"):
        onnx = path
    else:
        return "", "", f"{path} is not a folder or an .onnx file."
    stem = os.path.splitext(os.path.basename(onnx))[0]
    for name in LABEL_NAMES + (stem + ".csv", stem + "-metadata.json", stem + ".txt"):
        csv_file = os.path.join(os.path.dirname(onnx), name)
        if os.path.isfile(csv_file):
            return onnx, csv_file, ""
    return onnx, "", ("The model's list of tags was not found beside it. It is the file published with the model: "
                      "selected_tags.csv, tags-selected.csv, top_tags.txt, or one named like the model and ending "
                      ".csv or -metadata.json.")


def tag_own_models():
    """The offered models that have been downloaded whole: [id, ...] in the order they are offered."""
    return [mid for mid, m in TAG_MODELS.items()
            if all(os.path.isfile(os.path.join(MODELS_DIR, mid, n)) for n in m[1])]


def tag_model_name(onnx):
    stem = os.path.splitext(os.path.basename(onnx))[0]
    return os.path.basename(os.path.dirname(onnx)) if stem.lower() == "model" else stem


_TAG_PROBE = r"""
import json, sys
out = {"missing": [], "python": sys.version.split()[0]}
for name in %r:
    try:
        __import__(name)
    except Exception as e:
        out["missing"].append(name)
if "onnxruntime" not in out["missing"]:
    import onnxruntime
    have = onnxruntime.get_available_providers()
    out["runtime"] = onnxruntime.__version__
    out["device"] = ("cuda" if "CUDAExecutionProvider" in have else "directml" if "DmlExecutionProvider" in have
                     else "coreml" if "CoreMLExecutionProvider" in have else "cpu")
print("PROBE " + json.dumps(out))
""" % (TAG_NEEDS,)


def tag_probe(python, fresh=False):
    """Start `python` once and ask what it has. -> {"missing": [...], "runtime", "device", "error"}."""
    if _state["args"].test_sam:
        return {"missing": [], "runtime": "test", "device": "mock", "python": "test"}
    if not fresh and python in _tag_probes:
        return _tag_probes[python]
    out = {"missing": list(TAG_NEEDS), "error": ""}
    try:
        r = subprocess.run([python, "-c", _TAG_PROBE], capture_output=True, timeout=120,
                           creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
        line = next((l for l in r.stdout.decode("utf-8", "replace").splitlines() if l.startswith("PROBE ")), None)
        if line:
            out = json.loads(line[6:])
            out.setdefault("error", "")
        else:
            out["error"] = (r.stderr.decode("utf-8", "replace").strip().splitlines() or ["it gave no answer"])[-1][:300]
    except subprocess.TimeoutExpired:
        out["error"] = "it did not answer within two minutes"
    except OSError as e:
        out["error"] = str(e)
    _tag_probes[python] = out
    return out


def tag_effective():
    """What the tagger would run with right now."""
    args = _state["args"]
    if args.mock:
        return {"kind": "mock", "python": sys.executable, "onnx": "", "csv": "", "ready": True, "source": "stand-in model"}
    cfg = load_tag_config()
    folder = cfg["folder"] if cfg["folder"] and os.path.isdir(cfg["folder"]) else ""
    folder_python = find_python(folder) if folder else ""
    own_python = tag_env_python()
    bad = _tag_probes.get(folder_python, {})
    if folder_python and own_python and (bad.get("missing") or bad.get("error")):
        folder_python = ""                    # that program's Python cannot run the tagger: fall back to our own
    named = tag_model_files(cfg["model"]) if cfg["model"] else ("", "", "")
    have = tag_own_models()
    pick = cfg["pick"] if cfg["pick"] in have else have[0] if have else ""
    own = tag_model_files(os.path.join(MODELS_DIR, pick)) if pick else ("", "", "")
    own_ok = bool(own[0] and own[1])
    onnx, csv_file = (named[0], named[1]) if cfg["model"] else (own[0], own[1]) if own_ok else ("", "")
    python = folder_python or own_python
    return {"kind": "engine", "python": python, "onnx": onnx, "csv": csv_file, "ready": bool(python and onnx and csv_file),
            "source": ("the installation in " + folder) if folder_python else "Datasetup's own set-up" if own_python else "",
            "folder": folder, "folder_python": folder_python, "own_python": own_python, "own_model": own[0] if own_ok else "",
            "model_problem": named[2], "config": cfg, "have": have, "pick": pick if not cfg["model"] else ""}


def tag_own_files():
    out = [TAG_ENV] if os.path.isdir(TAG_ENV) else []
    return out + [os.path.join(MODELS_DIR, mid) for mid in TAG_MODELS if os.path.isdir(os.path.join(MODELS_DIR, mid))]


def tag_own_gb(fresh=False):
    """How much disk the own set-up takes, as last counted in the background; 0 means "not counted yet"."""
    def count():
        total = 0
        for path in tag_own_files():
            for root, _dirs, files in os.walk(path):
                for n in files:
                    try:
                        total += os.lstat(os.path.join(root, n)).st_size
                    except OSError:
                        pass
        _tag_size.update(gb=round(total / 1e9, 2), counting=False)
    if (fresh or time.time() - _tag_size["at"] > 120) and not _tag_size.get("counting"):
        _tag_size.update(at=time.time(), counting=True)
        threading.Thread(target=count, daemon=True).start()
    return _tag_size["gb"]


def tag_status(probe=False):
    """Everything the page's "Set up the tagger" panel shows."""
    e = tag_effective()
    job = {k: _tag_job[k] for k in ("running", "step", "detail", "percent", "error", "done")}
    if e["kind"] != "engine":
        return {"fixed": e["source"], "ready": True, "problems": [], "job": job, "log": list(_tag_log)[-12:],
                "model_name": "stand-in model", "device": "mock"}
    cfg, problems, notes = e["config"], [], []
    if cfg["folder"] and not e["folder"]:
        problems.append(f"The folder {cfg['folder']} does not exist.")
    elif e["folder"] and not e["folder_python"]:
        (notes if e["own_python"] else problems).append(
            "No Python was found in that folder. Give the program's top folder: the one that holds its Python "
            "environment (a folder named venv, .venv or python_embeded).")
    if e["model_problem"]:
        problems.append(e["model_problem"])
    elif e["python"] and not e["onnx"]:
        problems.append("No tagging model has been chosen. Give its folder or .onnx file below, or let Datasetup "
                        "download one.")
    info = {}
    if e["python"] and (probe or e["python"] in _tag_probes):
        info = tag_probe(e["python"])
        if info.get("error"):
            problems.append(f"That Python could not be started: {info['error']}")
        elif info.get("missing"):
            names = ", ".join("Pillow" if m == "PIL" else m for m in info["missing"])
            problems.append(f"That Python is missing what the tagger needs: {names}. Choose a program that has them, "
                            "or let Datasetup set up its own.")
    if not e["python"] and not e["folder"]:
        notes.append("The tagger is not set up yet.")
    live = tag_info()
    return {"ready": e["ready"] and not problems, "folder": cfg["folder"], "model_setting": cfg["model"],
            "python": e["python"], "model": e["onnx"], "model_name": tag_model_name(e["onnx"]) if e["onnx"] else "",
            "uses_own_python": bool(e["python"]) and e["python"] == e["own_python"],
            "uses_own_model": bool(e["onnx"]) and e["onnx"] == e["own_model"],
            "own_python": bool(e["own_python"]), "own_model": bool(e["own_model"]),
            "runtime": info.get("runtime", ""), "device": live.get("device") if live.get("loaded") else info.get("device", ""),
            "loaded": bool(live.get("loaded")), "problems": problems, "notes": notes, "job": job,
            "default_model": TAG_MODEL, "pick": e["pick"], "log": list(_tag_log)[-12:],
            "models": [{"id": mid, "repo": m[0], "gb": m[2], "licence": m[3], "about": m[4], "have": mid in e["have"]}
                       for mid, m in TAG_MODELS.items()],
            "own_exists": bool(tag_own_files()), "own_gb": tag_own_gb(fresh=probe) if tag_own_files() else 0}


def tag_use(folder, model):
    """Remember a program's folder (for its Python) and / or a model, and say what was found."""
    folder, model = clean_path(folder), clean_path(model)
    if folder and os.path.isfile(folder):                 # a file was given where a folder was meant
        if folder.lower().endswith(".onnx") and not model:
            folder, model = "", folder
        else:
            folder = os.path.dirname(folder)
    save_tag_config({"folder": folder, "model": model, "pick": load_tag_config()["pick"]})
    tag_stop()
    e = tag_effective()
    if e["kind"] == "engine" and e["python"]:
        tag_probe(e["python"], fresh=True)
    return tag_status(probe=True)


def tag_pick(mid):
    """Switch to one of the downloaded models. A model the user named gives way to it."""
    if mid not in tag_own_models():
        raise ValueError("That model has not been downloaded.")
    cfg = load_tag_config()
    save_tag_config({"folder": cfg["folder"], "model": "", "pick": mid})
    tag_stop()
    return tag_status(probe=True)


# ----- the tagger's helper process
def tag_stop():
    with _tag_lock:
        proc, _tag["proc"], _tag["key"] = _tag["proc"], None, None
    if proc and proc.poll() is None:
        try:
            proc.terminate()
            proc.wait(timeout=5)
        except Exception:
            proc.kill()


def _tag_output(proc):
    for raw in iter(proc.stderr.readline, b""):
        line = raw.decode("utf-8", "replace").rstrip()
        if line:
            _tag_log.append(line[:400])
            print("  [tagger] " + line, flush=True)


def tag_start(e):
    """Start the helper for what tag_effective() says, unless that one is running already."""
    key = (e["kind"], e["python"], e["onnx"], e["csv"])
    with _tag_lock:
        proc = _tag["proc"]
        if proc and proc.poll() is None and _tag["key"] == key:
            return
    tag_stop()
    cmd = [e["python"], TAG_WORKER]
    cmd += ["--mock"] if e["kind"] == "mock" or _state["args"].test_sam else ["--model", e["onnx"], "--labels", e["csv"]]
    token = secrets.token_urlsafe(24)
    env = dict(os.environ, DATASETUP_WORKER_TOKEN=token, PYTHONUNBUFFERED="1")
    try:
        _tag_log.clear()
        proc = subprocess.Popen(cmd, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.PIPE, env=env,
                                creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
    except OSError as err:
        raise TagError(f"The tagger's Python could not be started ({err}). Open Settings > Set up the tagger.")
    threading.Thread(target=_tag_output, args=(proc,), daemon=True).start()
    got = {}

    def first_line():
        got["line"] = proc.stdout.readline().decode("utf-8", "replace").strip()
    t = threading.Thread(target=first_line, daemon=True)
    t.start()
    t.join(120)
    line = got.get("line", "")
    if not line.startswith("READY "):
        proc.kill()
        time.sleep(0.3)
        why = line[:200] or (_tag_log[-1] if _tag_log else "")
        raise TagError("The tagger's helper did not start" + (f": {why}" if why else "") +
                       ". Open Settings > Set up the tagger to see what it said.")
    threading.Thread(target=lambda: [None for _ in iter(proc.stdout.readline, b"")], daemon=True).start()
    with _tag_lock:
        _tag.update(proc=proc, port=int(line.split()[1]), token=token, key=key)


def tag_call(path, body):
    """Send one picture to the tagger's helper. -> (status, content type, body)."""
    e = tag_effective()
    if not e["ready"]:
        raise TagError("The tagger is not set up yet. Open Settings > Set up the tagger.")
    for attempt in (0, 1):
        tag_start(e)
        try:
            conn = http.client.HTTPConnection("127.0.0.1", _tag["port"], timeout=1800)
            conn.request("POST", path, body=body, headers={"X-Worker-Token": _tag["token"],
                                                           "Content-Type": "application/octet-stream"})
            r = conn.getresponse()
            out = r.read()
            conn.close()
            return r.status, r.getheader("Content-Type", "text/plain"), out
        except (OSError, http.client.HTTPException) as err:
            tag_stop()
            if attempt:
                raise TagError(f"The tagger's helper stopped answering ({err}). Look at the server's window for the reason.")


def tag_info():
    """{"loaded", "device", "stage", "seconds", "busy"} from the helper when it is running, else {}."""
    with _tag_lock:
        proc, port, token = _tag["proc"], _tag["port"], _tag["token"]
    if not proc or proc.poll() is not None:
        return {}
    try:
        conn = http.client.HTTPConnection("127.0.0.1", port, timeout=5)
        conn.request("GET", "/info", headers={"X-Worker-Token": token})
        out = json.loads(conn.getresponse().read())
        conn.close()
        return out
    except Exception:
        return {}


# ----- Datasetup's own set-up for the tagger: an environment in tag_env, the model in models/<TAG_MODEL>
def _tag_make_env(job):
    """Make tag_env: a Python environment with onnxruntime, the graphics-card build where there is an NVIDIA card."""
    job.update(step="Making a Python environment", detail="", percent=None)
    if os.path.isdir(TAG_ENV):
        shutil.rmtree(TAG_ENV, ignore_errors=True)     # left over from a set-up that did not finish
    try:
        _run_step([sys.executable, "-m", "venv", TAG_ENV], job)
    except SamError as err:
        raise TagError("This Python cannot make an environment (" + str(err)[:200] + "). Install Python "
                       "from python.org and start Datasetup with it, or use an existing installation.")
    py = next(p for p in (os.path.join(TAG_ENV, "Scripts", "python.exe"), os.path.join(TAG_ENV, "bin", "python"))
              if os.path.isfile(p))
    pip = [py, "-m", "pip", "install", "--disable-pip-version-check", "--progress-bar", "off"]
    job.update(step="Updating the installer", detail="")
    try:
        _run_step(pip + ["--upgrade", "pip"], job)
    except SamError:
        if job["cancel"]:
            raise
    gpu = sys.platform != "darwin" and has_nvidia()
    job.update(step="Installing onnxruntime: " + ("the NVIDIA (CUDA) build, with NVIDIA's libraries" if gpu
                    else "the processor build"), detail="")
    _run_step(pip + ["onnxruntime-gpu[cuda,cudnn]" if gpu else "onnxruntime", "numpy", "pillow"], job)
    info = tag_probe(py, fresh=True)
    if info.get("missing") or info.get("error"):
        raise TagError("The environment was made but does not work: " +
                       (info.get("error") or "missing " + ", ".join(info["missing"])))
    open(os.path.join(TAG_ENV, "ready.txt"), "w").close()


def _tag_setup(model, get):
    """Make the own set-up whole, then switch the tagger to it. `get` is the offered model to download and use;
    without one, a model the user named is kept and none is downloaded."""
    job = _tag_job
    try:
        named = tag_model_files(model) if model and not get else ("", "", "")
        keep_model = model if named[0] and named[1] else ""
        get = get or ("" if keep_model else (load_tag_config()["pick"] or TAG_MODEL))
        if get and get not in TAG_MODELS:
            raise TagError("That is not a model Datasetup offers.")
        own_dir = os.path.join(MODELS_DIR, get or TAG_MODEL)
        files = TAG_MODELS[get][1] if get else ()
        theirs = tag_effective().get("folder_python", "")          # a Python the user named, if it can run the tagger
        if theirs and (tag_probe(theirs).get("missing") or tag_probe(theirs).get("error")):
            theirs = ""
        need_env = not theirs and not tag_env_python()
        need_model = bool(get) and get not in tag_own_models()
        if _state["args"].test_sam:                         # the automated checks: go through the motions only
            for step in ("Making a Python environment", "Installing onnxruntime", "Downloading the model"):
                job.update(step=step, detail="", percent=None)
                for i in range(5):
                    if job["cancel"]:
                        raise TagError("Cancelled.")
                    job["percent"] = i * 20
                    time.sleep(0.12)
            if need_env:
                os.makedirs(os.path.join(TAG_ENV, "bin"), exist_ok=True)
                link = os.path.join(TAG_ENV, "bin", "python")
                if not os.path.exists(link):
                    os.symlink(sys.executable, link)
                open(os.path.join(TAG_ENV, "ready.txt"), "w").close()
            if need_model:
                os.makedirs(own_dir, exist_ok=True)
                for n in files:
                    open(os.path.join(own_dir, n), "wb").close()
        else:
            free = shutil.disk_usage(DATA).free / 2**30
            want = (4 if need_env else 0) + (2 if need_model else 0)
            if free < want:
                raise TagError(f"There is not enough free disk space: about {want} GB is needed and {free:.1f} GB is free.")
            if need_env:
                _tag_make_env(job)
            if need_model:
                url = "https://huggingface.co/" + TAG_MODELS[get][0] + "/resolve/main/"
                for n in sorted(files, key=lambda n: n.endswith(".onnx")):      # the small files first
                    if not os.path.isfile(os.path.join(own_dir, n)):
                        job.update(step="Downloading " + (get if n.endswith(".onnx") else "the model's list of tags"),
                                   detail="", percent=0 if n.endswith(".onnx") else None)
                        _download_model(url + n, os.path.join(own_dir, n), job)
        cfg = load_tag_config()
        save_tag_config({"folder": cfg["folder"] if theirs else "", "model": keep_model, "pick": get or cfg["pick"]})
        tag_stop()
        job.update(step="", detail="", percent=None, done=True)
    except SamError as err:
        job.update(error=str(err), percent=None)
    except Exception as err:
        import traceback
        traceback.print_exc()
        job.update(error=f"{type(err).__name__}: {err}", percent=None)
    finally:
        job.update(running=False, proc=None)


def tag_setup_start(model="", get=""):
    with _tag_lock:
        if not _tag_job["running"]:
            _tag_job.update(running=True, step="Starting", detail="", percent=None, error="", done=False, cancel=False)
            threading.Thread(target=_tag_setup, args=(clean_path(model), get), daemon=True).start()
    return tag_status()


def tag_cancel():
    _tag_job["cancel"] = True
    proc = _tag_job["proc"]
    if proc and proc.poll() is None:
        proc.terminate()


def tag_remove(only=""):
    """Delete the tagger's own set-up, finished or not, or just the one downloaded model `only`. A Python or model
    named in the settings is not touched."""
    if _tag_job["running"]:
        raise ValueError("The set-up is still running. Cancel it first.")
    if only and only not in TAG_MODELS:
        raise ValueError("That is not a model Datasetup offers.")
    tag_stop()
    time.sleep(0.5)
    failed = []
    for path in ([os.path.join(MODELS_DIR, only)] if only else tag_own_files()):
        if not os.path.isdir(path):
            continue
        try:
            shutil.rmtree(path)
        except OSError as err:
            failed.append(f"{path} ({err.strerror or err})")
    try:
        os.rmdir(MODELS_DIR)                       # only when nothing else is in it
    except OSError:
        pass
    _tag_probes.clear()
    _tag_job.update(step="", detail="", percent=None, error="", done=False)
    _tag_size.update(gb=0.0, at=0.0)
    if failed:
        raise ValueError("Some of it could not be deleted, probably because a program is still using it: " +
                         "; ".join(failed)[:400] + ". Close Datasetup, start it again and try once more.")
    return tag_status(probe=True)


# --------------------------------------------------------------------------------------------- erasing
# Filling in a marked part of a picture (a watermark, a signature) with the LaMa model. It needs a Python with
# onnxruntime, which is the tagger's (a named program's, or tag_env), and the model file, which is downloaded.
def eraser_status():
    e = tag_effective()
    fixed = e["kind"] != "engine"
    python = e.get("python", "")
    model = fixed or os.path.isfile(LAMA_FILE)
    job = {k: _tag_job[k] for k in ("running", "step", "detail", "percent", "error", "done")}
    return {"ready": bool(python and model), "python": bool(python), "model": bool(model), "mb": LAMA_MB, "job": job,
            "fixed": fixed, "own_python": bool(e.get("own_python")) and python == e.get("own_python")}


def _eraser_setup():
    """Fetch what erasing still lacks: the model, and, when no Python with onnxruntime is known, an environment."""
    job = _tag_job
    try:
        e = tag_effective()
        if _state["args"].test_sam:
            for step in (["Making a Python environment"] if not e.get("python") else []) + ["Downloading the erasing model"]:
                job.update(step=step, detail="", percent=None)
                for i in range(4):
                    if job["cancel"]:
                        raise TagError("Cancelled.")
                    job["percent"] = i * 25
                    time.sleep(0.12)
            if not e.get("python"):
                os.makedirs(os.path.join(TAG_ENV, "bin"), exist_ok=True)
                os.symlink(sys.executable, os.path.join(TAG_ENV, "bin", "python"))
                open(os.path.join(TAG_ENV, "ready.txt"), "w").close()
            os.makedirs(os.path.dirname(LAMA_FILE), exist_ok=True)
            open(LAMA_FILE, "wb").close()
        else:
            if not e.get("python"):
                _tag_make_env(job)
            if not os.path.isfile(LAMA_FILE):
                job.update(step="Downloading the erasing model", detail="", percent=0)
                _download_model(LAMA_URL, LAMA_FILE, job)
        tag_stop()
        job.update(step="", detail="", percent=None, done=True)
    except SamError as err:
        job.update(error=str(err), percent=None)
    except Exception as err:
        import traceback
        traceback.print_exc()
        job.update(error=f"{type(err).__name__}: {err}", percent=None)
    finally:
        job.update(running=False, proc=None)


def eraser_setup_start():
    with _tag_lock:
        if not _tag_job["running"]:
            _tag_job.update(running=True, step="Starting", detail="", percent=None, error="", done=False, cancel=False)
            threading.Thread(target=_eraser_setup, daemon=True).start()
    return eraser_status()


def eraser_remove():
    if _tag_job["running"]:
        raise ValueError("A set-up is still running. Cancel it first.")
    tag_stop()
    shutil.rmtree(os.path.dirname(LAMA_FILE), ignore_errors=True)
    return eraser_status()


def erase_call(body, grow, level):
    """Send a picture and its mask to the helper. -> (status, content type, body)."""
    e = tag_effective()
    if not eraser_status()["ready"]:
        raise TagError("Erasing is not set up yet. Press Set up in the Erase panel.")
    path = "/erase?" + urlencode({"model": LAMA_FILE, "grow": max(0, min(64, grow)), "level": max(1, min(9, level))})
    for attempt in (0, 1):
        tag_start(e)
        try:
            conn = http.client.HTTPConnection("127.0.0.1", _tag["port"], timeout=1800)
            conn.request("POST", path, body=body, headers={"X-Worker-Token": _tag["token"], "Content-Type": "application/octet-stream"})
            r = conn.getresponse()
            out = r.read()
            conn.close()
            return r.status, r.getheader("Content-Type", "text/plain"), out
        except (OSError, http.client.HTTPException) as err:
            tag_stop()
            if attempt:
                raise TagError(f"The helper stopped answering ({err}). Look at the server's window for the reason.")


def replace_image(rel, body, backup, sub=""):
    """Put a new PNG in the place of the picture `rel`. The picture as it was is first kept (see keep_copy), unless
    a copy is there already; without `backup` it is simply replaced. -> the new file's name."""
    image = inside(rel)
    stem, ext = os.path.splitext(os.path.basename(image))
    if ext.lower() not in IMG_EXT or is_mask_stem(stem) or not os.path.isfile(image):
        raise ValueError("That is not a picture in the open folder.")
    if not body.startswith(PNG_SIG):
        raise ValueError("The new picture must be a PNG.")
    folder, name = os.path.dirname(image), stem + ".png"
    out = os.path.join(folder, name)
    if out != image and os.path.exists(out):
        raise ValueError(f"{name} is already there, beside {os.path.basename(image)}.")
    tmp = out + ".part"
    with open(tmp, "wb") as f:
        f.write(body)
    if backup:
        keep_copy(image, sub, move=False)
    if out != image:
        os.remove(image)
    os.replace(tmp, out)
    return name


# --------------------------------------------------------------------------------------------- generating through ComfyUI
# For filling a marked part of a picture with something a diffusion model makes up. Datasetup runs no such model:
# it hands the picture, the mask and the prompt to the user's own ComfyUI, with a workflow the user built there and
# exported in API form, and fetches what comes out. The routes used are those ComfyUI documents (docs.comfy.org,
# "Server routes" and "API examples"): /upload/image, /prompt, /history/<id>, /view, /interrupt, /system_stats.
# Which node gets what is worked out from the workflow itself (comfy_roles): the Load Image node for the picture, the
# node the mask comes from, the text nodes behind the sampler's positive and negative inputs, every seed, and the
# node whose picture is wanted. The user can name a node for each in the panel (kept in local_comfy.json), and a
# node titled "Datasetup image", "Datasetup mask", "Datasetup prompt", "Datasetup negative", "Datasetup seed" or
# "Datasetup result" (or "MS ...", the older form) is taken for that. That LoadImage gives the picture first and
# its mask second, and what Load Image (as Mask) does with its channel, was read in ComfyUI's nodes.py; none of
# its code is used here.
_comfy = {"stop": False, "busy": False, "stage": "", "since": 0.0}
COMFY_TITLES = ("image", "mask", "prompt", "negative", "seed", "result")
# Workflows that come with Datasetup (the folder "workflows"), to use as they are or as a start for one's own.
COMFY_PRESETS = {"sdxl": ("SDXL", "inpaint_sdxl.json"), "moss": ("MOSS-Image", "inpaint_moss_image.json"),
                 "sdxl_lp": ("SDXL with LanPaint", "inpaint_sdxl_lanpaint.json"), "moss_lp": ("MOSS-Image with LanPaint", "inpaint_moss_image_lanpaint.json"),
                 "anima_lp": ("Anima with LanPaint", "inpaint_anima_lanpaint.json")}
# What the panel can set on the workflow's sampler in place of the exported value.
COMFY_SET = {"steps": int, "cfg": (int, float), "denoise": (int, float), "sampler_name": str, "scheduler": str}


def comfy_path(cfg):
    """The workflow file in use: one of Datasetup's own, or the user's."""
    return os.path.join(HERE, "workflows", COMFY_PRESETS[cfg["preset"]][1]) if cfg.get("preset") else cfg["workflow"]


def comfy_samplers(wf):
    """The nodes that sample: those with their own steps and cfg."""
    return [n for n, node in wf.items() if type((node.get("inputs") or {}).get("steps")) is int and isinstance(node["inputs"].get("cfg"), (int, float))]


def comfy_files(wf):
    """Where the workflow names a model file. -> [(key "node.input", node id, input name)]."""
    out = []
    for nid, node in wf.items():
        for k, v in (node.get("inputs") or {}).items():
            if isinstance(v, str) and k != "sampler_name" and (k.endswith("_name") or (k == "name" and "Loader" in str(node.get("class_type")))):
                out.append((f"{nid}.{k}", nid, k))
    return out


def _comfy_options(base, cls, name, cache):
    """The choices ComfyUI offers for one input of one kind of node (its /object_info route), or None."""
    if cls not in cache:
        try:
            cache[cls] = json.loads(comfy_call(base, "/object_info/" + quote(cls), timeout=15)).get(cls) or {}
        except (CapError, ValueError, AttributeError):
            cache[cls] = {}
    spec = None
    for part in ("required", "optional"):
        spec = spec or ((cache[cls].get("input") or {}).get(part) or {}).get(name)
    if isinstance(spec, list) and spec and isinstance(spec[0], list):
        return [str(x) for x in spec[0]]
    if isinstance(spec, list) and len(spec) > 1 and isinstance(spec[1], dict) and isinstance(spec[1].get("options"), list):
        return [str(x) for x in spec[1]["options"]]
    return None


def comfy_apply(wf, cfg):
    """Put the panel's sampler settings and model choices into the workflow."""
    for nid in comfy_samplers(wf):
        for k, v in cfg["set"].items():
            if k in wf[nid]["inputs"] and not _is_link(wf[nid]["inputs"][k]):
                wf[nid]["inputs"][k] = v
    for key, nid, name in comfy_files(wf):
        if cfg["models"].get(key):
            wf[nid]["inputs"][name] = cfg["models"][key]


def load_comfy_config():
    cfg = {"url": "http://127.0.0.1:8188", "workflow": "", "preset": "", "roles": {}, "set": {}, "models": {}}
    try:
        with open(COMFY_FILE, encoding="utf-8") as f:
            data = json.load(f)
        for k in ("url", "workflow", "preset"):
            if isinstance(data.get(k), str):
                cfg[k] = data[k]
        if cfg["preset"] not in COMFY_PRESETS:
            cfg["preset"] = ""
        if isinstance(data.get("set"), dict):
            cfg["set"] = {k: v for k, v in data["set"].items() if k in COMFY_SET and isinstance(v, COMFY_SET[k]) and not isinstance(v, bool)}
        if isinstance(data.get("models"), dict):
            cfg["models"] = {str(k): v for k, v in data["models"].items() if isinstance(v, str) and v}
        if isinstance(data.get("roles"), dict):
            cfg["roles"] = {r: str(v) for r, v in data["roles"].items() if r in COMFY_TITLES and isinstance(v, str) and v}
    except (OSError, ValueError, AttributeError):
        pass
    return cfg


def comfy_call(base, path, data=None, headers=None, timeout=60):
    """One call to ComfyUI. -> the answer's bytes. Raises CapError with the reason."""
    if urlparse(base).scheme not in ("http", "https"):
        raise CapError("ComfyUI's address must start with http:// or https://.")
    opener = urllib.request.build_opener() if cap_is_remote(base) else urllib.request.build_opener(urllib.request.ProxyHandler({}))
    req = urllib.request.Request(base + path, data=data, headers=dict({"User-Agent": "Datasetup"}, **(headers or {})))
    try:
        with opener.open(req, timeout=timeout) as r:
            return r.read()
    except urllib.error.HTTPError as err:
        text = err.read().decode("utf-8", "replace")[:4000]
        try:
            j = json.loads(text)
            parts = []
            e = j.get("error")
            if isinstance(e, dict):
                parts.append(str(e.get("message") or e.get("type") or ""))
            elif e:
                parts.append(str(e))
            for nid, ne in (j.get("node_errors") or {}).items():
                for one in (ne.get("errors") or [])[:2]:
                    parts.append(f"node {nid} ({ne.get('class_type', '?')}): {one.get('message', '')} {one.get('details', '')}".strip())
            text = "; ".join(p for p in parts if p) or text
        except (ValueError, AttributeError):
            pass
        raise CapError(f"ComfyUI answered {err.code}: {text.strip()[:500]}")
    except OSError as err:
        raise CapError(f"ComfyUI at {base} could not be reached ({getattr(err, 'reason', err)}). Is it running?")


def comfy_workflow(path):
    """Read the workflow file. -> (workflow, {}, [problems]); comfy_roles then says which node gets what."""
    problems, found = [], {}
    if not path:
        return None, found, ["Give the workflow file: your ComfyUI workflow, exported with Export (API)."]
    if not os.path.isfile(path):
        return None, found, [f"The workflow file {path} does not exist."]
    try:
        with open(path, encoding="utf-8-sig") as f:
            wf = json.load(f)
        assert isinstance(wf, dict) and wf
    except (OSError, ValueError, AssertionError):
        return None, found, ["The workflow file could not be read as JSON."]
    if "nodes" in wf and "links" in wf or not all(isinstance(v, dict) and "class_type" in v for v in wf.values()):
        return None, found, ["That file is a workflow as ComfyUI saves it, not one exported for the API. In ComfyUI use "
                             "the Workflow (or File) menu, Export (API), and give that file."]
    return wf, found, problems


COMFY_TEXT = ("text", "prompt", "string", "value", "text_g", "text_l")
COMFY_SEED = ("seed", "noise_seed")


def _is_link(v):
    return isinstance(v, list) and len(v) == 2 and isinstance(v[0], (str, int)) and isinstance(v[1], int)


def _comfy_label(wf, nid):
    node = wf[nid]
    return f"{str((node.get('_meta') or {}).get('title') or node.get('class_type') or '').strip()[:60]} (#{nid})"


def _comfy_text_node(wf, link, side, seen=None):
    """Follow a conditioning link back to the node that holds its text. -> node id or None."""
    seen = seen if seen is not None else set()
    nid = str(link[0])
    node = wf.get(nid)
    if not isinstance(node, dict) or nid in seen or len(seen) > 40:
        return None
    seen.add(nid)
    ins = node.get("inputs") or {}
    for n in COMFY_TEXT:
        if isinstance(ins.get(n), str):
            return nid
    for n in COMFY_TEXT:                                   # the text comes from another node, a primitive for example
        if _is_link(ins.get(n)):
            src = wf.get(str(ins[n][0]))
            if isinstance(src, dict) and any(isinstance((src.get("inputs") or {}).get(t), str) for t in COMFY_TEXT):
                return str(ins[n][0])
    for n in (side, "conditioning", "conditioning_1", "conditioning_to", "cond"):
        if _is_link(ins.get(n)):
            got = _comfy_text_node(wf, ins[n], side, seen)
            if got:
                return got
    return None


def comfy_roles(wf, chosen=None):
    """Which node gets what. -> (found {role: node id, or a list of ids for "seed"}, how {role: "chosen", "title"
    or "auto"}, choices {role: [node ids]}, problems). found["mask"] may be the same node as found["image"]."""
    chosen = chosen or {}
    found, how, problems = {}, {}, []
    ins = {nid: (node.get("inputs") or {}) for nid, node in wf.items()}
    kind = {nid: str(node.get("class_type") or "") for nid, node in wf.items()}
    used = {}                                              # node id -> the output slots something reads
    for nid in wf:
        for v in ins[nid].values():
            if _is_link(v):
                used.setdefault(str(v[0]), set()).add(v[1])
    loads = [nid for nid in wf if isinstance(ins[nid].get("image"), str)]
    texts = [nid for nid in wf if any(isinstance(ins[nid].get(t), str) for t in COMFY_TEXT) and nid not in loads]
    seeds = [nid for nid in wf if any(type(ins[nid].get(t)) is int for t in COMFY_SEED)]
    saves = [nid for nid in wf if kind[nid] in ("SaveImage", "PreviewImage") or "filename_prefix" in ins[nid]]
    choices = {"image": [n for n in loads if kind[n] != "LoadImageMask"], "mask": loads, "prompt": texts, "negative": texts,
               "seed": seeds, "result": saves}
    for role in COMFY_TITLES:                              # the user's choice in the panel, then a title
        c = chosen.get(role)
        if c == "-" and role not in ("image", "mask"):
            how[role] = "off"
        elif c in choices[role]:
            found[role], how[role] = ([c] if role == "seed" else c), "chosen"
    for nid, node in wf.items():
        title = str((node.get("_meta") or {}).get("title") or "").strip().lower()
        for role in COMFY_TITLES:
            if role not in how and any(title == p + role or title.startswith(p + role + " ") for p in ("datasetup ", "ms ")):
                found[role], how[role] = ([nid] if role == "seed" else nid), "title"
    # ---- the rest from how the nodes are joined
    masks = [n for n in loads if kind[n] == "LoadImageMask" or (kind[n] == "LoadImage" and 1 in used.get(n, ()))]
    pics = [n for n in loads if kind[n] == "LoadImage" and (0 in used.get(n, ()) or n not in masks)]
    if "mask" not in how:
        if len(masks) == 1 or found.get("image") in masks:     # of several, the mask of the picture's own node
            found["mask"], how["mask"] = (found["image"] if found.get("image") in masks else masks[0]), "auto"
        elif not masks:
            problems.append("The workflow reads no mask: the mask output of its Load Image node is not connected to anything, "
                            "and it has no Load Image (as Mask) node. Connect one in ComfyUI and export again.")
        else:
            problems.append("The workflow loads more than one mask. Choose under “Which node gets what” the one for Datasetup’s mask.")
    if "image" not in how:
        if len(pics) == 1:
            found["image"], how["image"] = pics[0], "auto"
        elif found.get("mask") in pics:                    # several pictures: the one whose own mask is used is the one to fill
            found["image"], how["image"] = found["mask"], "auto"
        elif not pics:
            problems.append("The workflow has no Load Image node for the picture.")
        else:
            problems.append("The workflow loads more than one picture. Choose under “Which node gets what” the one for Datasetup’s image.")
    if found.get("image") and found.get("image") == found.get("mask") and kind[found["image"]] != "LoadImage":
        problems.append("The picture and the mask cannot both go into that node. Choose another for one of them.")
    if "prompt" not in how or "negative" not in how:
        ends = sorted((n for n in wf if _is_link(ins[n].get("positive")) or (kind[n].endswith("Guider") and _is_link(ins[n].get("conditioning")))),
                      key=lambda n: "Sampler" not in kind[n])
        pos = next((t for t in (_comfy_text_node(wf, ins[n].get("positive") or ins[n].get("conditioning"), "positive") for n in ends) if t), None)
        neg = next((t for t in (_comfy_text_node(wf, ins[n]["negative"], "negative") for n in ends if _is_link(ins[n].get("negative"))) if t), None)
        if pos is None and len(texts) == 1 and texts[0] != found.get("negative"):
            pos = texts[0]
        if "prompt" not in how and pos:
            found["prompt"], how["prompt"] = pos, "auto"
        if "negative" not in how and neg and neg != found.get("prompt"):
            found["negative"], how["negative"] = neg, "auto"
    if "seed" not in how and seeds:
        found["seed"], how["seed"] = seeds, "auto"
    return found, how, choices, problems


def comfy_status(probe=False):
    cfg = load_comfy_config()
    base = cap_base(cfg["url"])
    wf, found, problems = comfy_workflow(comfy_path(cfg))
    how, choices = {}, {}
    if wf:
        found, how, choices, problems = comfy_roles(wf, cfg["roles"])
    first = (wf[comfy_samplers(wf)[0]]["inputs"] if wf and comfy_samplers(wf) else {})
    out = {"preset": cfg["preset"], "presets": [[k, v[0]] for k, v in COMFY_PRESETS.items()], "set": cfg["set"],
           "sampler": {k: first[k] for k in COMFY_SET if k in first and not _is_link(first[k])}, "options": {}, "models": [],
           "url": cfg["url"], "workflow": cfg["workflow"], "remote": cap_is_remote(cfg["url"]), "found": sorted(found),
           "nodes": len(wf) if wf else 0, "blend": bool(tag_effective().get("python")), "reached": None,
           "roles": {r: {"how": how.get(r, ""), "nodes": [_comfy_label(wf, n) for n in (found[r] if isinstance(found.get(r), list) else [found[r]] if r in found else [])]}
                     for r in COMFY_TITLES}, "chosen": cfg["roles"],
           "choices": {r: [[n, _comfy_label(wf, n)] for n in choices.get(r, [])] for r in COMFY_TITLES}}
    if probe and base:
        try:
            stats = json.loads(comfy_call(base, "/system_stats", timeout=6))
            out["reached"] = True
            out["version"] = str((stats.get("system") or {}).get("comfyui_version") or "")
            cache = {}
            if wf and comfy_samplers(wf):
                cls = str(wf[comfy_samplers(wf)[0]].get("class_type"))
                out["options"] = {k: o for k in ("sampler_name", "scheduler") for o in [_comfy_options(base, cls, k, cache)] if o}
            for cls in sorted({str(node.get("class_type")) for node in (wf or {}).values()}):
                # a kind of node this ComfyUI does not have: a custom node that is not installed, or a ComfyUI too old
                try:
                    known = bool(json.loads(comfy_call(base, "/object_info/" + quote(cls), timeout=15)).get(cls))
                except (CapError, ValueError, AttributeError):
                    known = True
                if not known:
                    problems.append(f"Your ComfyUI has no node called {cls}. " + ("Install LanPaint there (ComfyUI-Manager, search for LanPaint) and restart ComfyUI."
                                                                                   if cls.startswith("LanPaint") else "Install the custom node it belongs to, or update ComfyUI."))
            for key, nid, name in (comfy_files(wf) if wf else []):
                opts = _comfy_options(base, str(wf[nid].get("class_type")), name, cache)
                value = cfg["models"].get(key) or wf[nid]["inputs"][name]
                out["models"].append({"key": key, "label": _comfy_label(wf, nid), "input": name, "value": value, "own": wf[nid]["inputs"][name], "options": opts or []})
                if opts is not None and value not in opts:
                    problems.append(f"ComfyUI has no file named {value} for “{_comfy_label(wf, nid)}”. Choose the one to use under “Sampler and models”.")
        except (CapError, ValueError) as err:
            out["reached"] = False
            problems = [str(err) if isinstance(err, CapError) else "That address did not answer like ComfyUI."] + problems
    elif not base:
        problems = ["Give ComfyUI's address."] + problems
    out.update(ready=bool(base and wf and not problems), problems=problems, choose=any("Which node gets what" in t or "cannot both" in t for t in problems),
               pick=any("Sampler and models" in t for t in problems))
    return out


def comfy_use(body):
    try:
        new = json.loads(body.decode("utf-8") or "{}")
        assert isinstance(new, dict)
    except (ValueError, AssertionError):
        raise ValueError("The settings were not understood.")
    cfg = load_comfy_config()
    if "url" in new:
        cfg["url"] = str(new["url"] or "").strip()
    was = comfy_path(cfg)
    if "workflow" in new:
        cfg["workflow"] = clean_path(new["workflow"])
    if "preset" in new:
        cfg["preset"] = new["preset"] if new["preset"] in COMFY_PRESETS else ""
    if comfy_path(cfg) != was:
        cfg["roles"], cfg["set"], cfg["models"] = {}, {}, {}   # the choices belonged to the other workflow's nodes
    if isinstance(new.get("set"), dict):
        for k, v in new["set"].items():
            if k in COMFY_SET:
                cfg["set"].pop(k, None)
                try:
                    if v not in ("", None):
                        cfg["set"][k] = str(v) if COMFY_SET[k] is str else int(v) if COMFY_SET[k] is int else float(v)
                except (TypeError, ValueError):
                    pass
    if isinstance(new.get("models"), dict):
        for k, v in new["models"].items():
            cfg["models"].pop(str(k), None)
            if isinstance(v, str) and v:
                cfg["models"][str(k)] = v
    if isinstance(new.get("roles"), dict):
        for r, v in new["roles"].items():
            if r in COMFY_TITLES:
                cfg["roles"].pop(r, None)
                if isinstance(v, str) and v:
                    cfg["roles"][r] = v
    tmp = COMFY_FILE + ".part"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(cfg, f, indent=1)
    os.replace(tmp, COMFY_FILE)
    return comfy_status(probe=True)


def _multipart(fields, name, filename, data, ctype):
    boundary = "----Datasetup" + secrets.token_hex(12)
    out = []
    for k, v in fields.items():
        out.append(f'--{boundary}\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n{v}\r\n'.encode("utf-8"))
    out.append(f'--{boundary}\r\nContent-Disposition: form-data; name="{name}"; filename="{filename}"\r\n'
               f'Content-Type: {ctype}\r\n\r\n'.encode("utf-8") + data + b"\r\n")
    out.append(f"--{boundary}--\r\n".encode("utf-8"))
    return b"".join(out), "multipart/form-data; boundary=" + boundary


def _set_input(node, value, names):
    """Put `value` into the node's input of one of these names, or else its first input that holds text."""
    inputs = node.setdefault("inputs", {})
    for n in names:
        if n in inputs and not isinstance(inputs[n], list):
            inputs[n] = value
            return True
    for k, v in inputs.items():
        if isinstance(v, str) and isinstance(value, str):
            inputs[k] = value
            return True
    return False


def comfy_generate(body):
    """Body: 4 bytes and a JSON object {"prompt", "negative", "grow", "level", "blend", "ext"}, 4 bytes and the
    picture, then the mask (a PNG). -> (bytes of the result as a PNG, a note for the user or "")."""
    try:
        a = int.from_bytes(body[:4], "big")
        meta = json.loads(body[4:4 + a].decode("utf-8"))
        b = int.from_bytes(body[4 + a:8 + a], "big")
        image, mask = body[8 + a:8 + a + b], body[8 + a + b:]
        assert b > 0 and mask.startswith(PNG_SIG)
    except (ValueError, AssertionError):
        raise ValueError("Send the settings, the picture and the mask.")
    cfg = load_comfy_config()
    base = cap_base(cfg["url"])
    wf, found, problems = comfy_workflow(comfy_path(cfg))
    if wf:
        found, _how, _choices, problems = comfy_roles(wf, cfg["roles"])
        comfy_apply(wf, cfg)
    if not base or problems:
        raise CapError((problems or ["Give ComfyUI's address."])[0])
    if _comfy["busy"]:
        raise CapError("ComfyUI is still working on the last picture from Datasetup.")
    _comfy.update(busy=True, stop=False, stage="sending the picture", since=time.time())
    try:
        tag = secrets.token_hex(6)
        ext = str(meta.get("ext") or ".png").lower()
        ext = ext if ext in TYPES else ".png"
        names, box, send, send_mask = {}, None, image, mask
        helper = tag_effective()
        if meta.get("crop", True) and meta.get("blend", True) and helper.get("python"):
            # only the part around the marks goes to ComfyUI, so that it is worked on at its full size and not as a
            # small corner of a picture the workflow shrinks; the helper cuts it out and later puts it back
            _comfy["stage"] = "cutting out the marked part"
            tag_start(helper)
            conn = http.client.HTTPConnection("127.0.0.1", _tag["port"], timeout=600)
            conn.request("POST", "/cut?" + urlencode({"pad": max(0, min(4096, int(meta.get("pad") or 0))), "least": max(0, min(8192, int(meta.get("least") or 0)))}),
                         body=len(image).to_bytes(4, "big") + image + mask, headers={"X-Worker-Token": _tag["token"]})
            r = conn.getresponse()
            got = r.read()
            conn.close()
            if r.status != 200:
                raise CapError("The marked part could not be cut out: " + got.decode("utf-8", "replace")[:300])
            box = [int.from_bytes(got[i:i + 4], "big") for i in (0, 4, 8, 12)]
            a = int.from_bytes(got[16:20], "big")
            send, send_mask, ext = got[20:20 + a], got[20 + a:], ".png"
            _comfy["stage"] = "sending the picture"
        for role, data, e in (("image", send, ext), ("mask", send_mask, ".png")):
            form, ctype = _multipart({"type": "input", "overwrite": "true"}, "image", f"datasetup_{role}_{tag}{e}", data, TYPES[e])
            got = json.loads(comfy_call(base, "/upload/image", form, {"Content-Type": ctype}, timeout=120))
            names[role] = (got.get("subfolder") + "/" if got.get("subfolder") else "") + str(got.get("name") or "")
            if not names[role]:
                raise CapError("ComfyUI did not take the picture.")
        if found["mask"] == found["image"]:
            # one Load Image node gives the picture and, from its see-through part, the mask. It gets the picture, and
            # everything that read its mask reads a Load Image (as Mask) node added here for Datasetup's mask.
            extra = "datasetup_mask"
            while extra in wf:
                extra += "_"
            for node in wf.values():
                for k, v in (node.get("inputs") or {}).items():
                    if _is_link(v) and str(v[0]) == found["image"] and v[1] == 1:
                        node["inputs"][k] = [extra, 0]
            wf[extra] = {"class_type": "LoadImageMask", "inputs": {"image": names["mask"], "channel": "red"}, "_meta": {"title": "Datasetup mask"}}
        else:
            wf[found["mask"]].setdefault("inputs", {})["image"] = names["mask"]
        wf[found["image"]].setdefault("inputs", {})["image"] = names["image"]
        for role in ("prompt", "negative"):
            if role in found:
                text = str(meta.get("negative" if role == "negative" else "prompt") or "")
                both = [k for k in ("text_g", "text_l") if isinstance(wf[found[role]].get("inputs", {}).get(k), str)]
                for k in both:
                    wf[found[role]]["inputs"][k] = text
                if not both:
                    _set_input(wf[found[role]], text, ("text", "prompt", "string", "value"))
        seed = meta.get("seed")
        seed = seed if type(seed) is int and 0 <= seed < 2**64 else secrets.randbelow(2**48)
        for nid in found.get("seed") or []:
            for k in COMFY_SEED:
                if type(wf[nid].get("inputs", {}).get(k)) is int:
                    wf[nid]["inputs"][k] = seed
        client = secrets.token_hex(16)
        _comfy["stage"] = "queued in ComfyUI"
        got = json.loads(comfy_call(base, "/prompt", json.dumps({"prompt": wf, "client_id": client}).encode("utf-8"),
                                    {"Content-Type": "application/json"}))
        pid = str(got.get("prompt_id") or "")
        if not pid:
            raise CapError("ComfyUI did not take the workflow: " + json.dumps(got)[:300])
        entry = None
        while entry is None:
            if _comfy["stop"]:
                try:
                    comfy_call(base, "/interrupt", b"{}", {"Content-Type": "application/json"}, timeout=10)
                    comfy_call(base, "/queue", json.dumps({"delete": [pid]}).encode(), {"Content-Type": "application/json"}, timeout=10)
                except CapError:
                    pass
                raise CapError("Stopped.")
            if time.time() - _comfy["since"] > 3600:
                raise CapError("ComfyUI has not finished within an hour.")
            time.sleep(0.25 if _state["args"].test_sam or _state["args"].mock else 1.0)
            hist = json.loads(comfy_call(base, "/history/" + pid, timeout=30))
            entry = hist.get(pid)
            _comfy["stage"] = "ComfyUI is working"
        status = entry.get("status") or {}
        if status.get("status_str") == "error":
            why = ""
            for m in status.get("messages") or []:
                if isinstance(m, list) and len(m) > 1 and m[0] == "execution_error":
                    why = f"{m[1].get('node_type', '')}: {m[1].get('exception_message', '')}".strip()
            raise CapError("ComfyUI could not run the workflow" + (": " + why[:400] if why else ". Look at ComfyUI's window."))
        outputs = entry.get("outputs") or {}
        order = ([found["result"]] if found.get("result") in outputs else []) + list(outputs)
        pick = next((img for nid in order for img in (outputs[nid].get("images") or [])[-1:]), None)
        if not pick:
            raise CapError("The workflow made no picture. It needs a Save Image or Preview Image node at its end.")
        _comfy["stage"] = "fetching the result"
        result = comfy_call(base, "/view?" + urlencode({"filename": pick.get("filename", ""), "subfolder": pick.get("subfolder", ""),
                                                        "type": pick.get("type", "output")}), timeout=120)
        e = tag_effective()
        if meta.get("blend", True) and e.get("python"):
            _comfy["stage"] = "putting it into the picture"
            tag_start(e)
            conn = http.client.HTTPConnection("127.0.0.1", _tag["port"], timeout=600)
            payload = len(image).to_bytes(4, "big") + image + len(result).to_bytes(4, "big") + result + mask
            conn.request("POST", "/blend?" + urlencode(dict({"grow": max(0, min(64, int(meta.get("grow") or 0))),
                                                             "level": max(1, min(9, int(meta.get("level") or 6)))},
                                                            **({"box": ",".join(map(str, box))} if box else {}))),
                         body=payload, headers={"X-Worker-Token": _tag["token"]})
            r = conn.getresponse()
            out = r.read()
            conn.close()
            if r.status != 200:
                raise CapError("The result could not be put into the picture: " + out.decode("utf-8", "replace")[:300])
            back = (int.from_bytes(result[16:20], "big"), int.from_bytes(result[20:24], "big")) if result.startswith(PNG_SIG) else None
            return out, (f"ComfyUI was sent {box[2]} x {box[3]} pixels of the image" + (f" and worked on them at {back[0]} x {back[1]}." if back else ".")) if box else ""
        if not result.startswith(PNG_SIG):
            raise CapError("ComfyUI's picture is not a PNG. Save it as PNG in the workflow, or set up erasing or tagging "
                           "so that Datasetup can convert it.")
        size = (int.from_bytes(result[16:20], "big"), int.from_bytes(result[20:24], "big"))
        want = (int(meta.get("w") or 0), int(meta.get("h") or 0))
        if want[0] and size != want:
            raise CapError(f"ComfyUI's picture is {size[0]} x {size[1]} and the image is {want[0]} x {want[1]}. Make the "
                           "workflow keep the size, or set up erasing or tagging so that Datasetup can fit it.")
        return result, "The whole picture is ComfyUI's: Datasetup could not put only the marked part back."
    finally:
        _comfy.update(busy=False, stage="")


# --------------------------------------------------------------------------------------------- tag lists
# For the page's tag autocomplete: a list of known tags with their kind, how common they are and their other
# names, one "name,category,count,"alias,alias"" a line. The page reads and searches it; this server only fetches
# and keeps the files.
def taglists_status():
    return {"lists": {lid: {"have": os.path.isfile(os.path.join(LISTS_DIR, lid + ".csv")), "mb": mb,
                            "file": os.path.basename(path)} for lid, (path, mb) in TAG_LISTS.items()}}


_fetch = {"on": False, "got": 0, "total": 0}     # the small download in hand, for the page's "x of y MB"


def _fetch_into(url, f, limit, too_large, digest=None):
    """Read `url` into the open file `f`, keeping _fetch up to date as it arrives. More than `limit` bytes is a
    ValueError saying `too_large`."""
    req = urllib.request.Request(url, headers={"User-Agent": "Datasetup"})
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            _fetch.update(on=True, got=0, total=int(r.headers.get("Content-Length") or 0))
            while True:
                chunk = r.read(1 << 16)
                if not chunk:
                    break
                f.write(chunk)
                if digest:
                    digest.update(chunk)
                _fetch["got"] += len(chunk)
                if _fetch["got"] > limit:
                    raise ValueError(too_large)
    finally:
        _fetch["on"] = False


def taglist_get(lid):
    """Download one of the offered lists, unless it is there already."""
    if lid not in TAG_LISTS:
        raise ValueError("That is not a tag list Datasetup offers.")
    out = os.path.join(LISTS_DIR, lid + ".csv")
    if not os.path.isfile(out):
        os.makedirs(LISTS_DIR, exist_ok=True)
        test = os.environ.get("DATASETUP_TEST_TAGLISTS")     # for the automated checks: a folder standing in for the archive
        try:
            if test:
                shutil.copyfile(os.path.join(test, lid + ".csv"), out + ".part")
            else:
                with open(out + ".part", "wb") as f:
                    _fetch_into(LISTS_URL + TAG_LISTS[lid][0], f, 80 * 1024 * 1024,
                                "The list is far larger than expected, so it was not kept.")
        except OSError as err:
            raise ValueError(f"The tag list could not be downloaded ({getattr(err, 'reason', err)}). Check the internet connection.")
        os.replace(out + ".part", out)
    return taglists_status()


def taglist_remove(lid):
    if lid not in TAG_LISTS:
        raise ValueError("That is not a tag list Datasetup offers.")
    try:
        os.remove(os.path.join(LISTS_DIR, lid + ".csv"))
        os.rmdir(LISTS_DIR)                        # only when it is empty
    except OSError:
        pass
    return taglists_status()


# --------------------------------------------------------------------------------------------- what is known about tags
def know_status():
    return {"files": {kid: {"have": os.path.isfile(os.path.join(LISTS_DIR, kid + ext)), "mb": mb}
                      for kid, (_, mb, ext, _) in KNOW.items()}}


def know_get(kid):
    """Download one of the offered files, unless it is there already. It is kept only if it is the very file this
    was written for."""
    if kid not in KNOW:
        raise ValueError("That is not a file Datasetup offers.")
    url, mb, ext, sha = KNOW[kid]
    out = os.path.join(LISTS_DIR, kid + ext)
    if not os.path.isfile(out):
        os.makedirs(LISTS_DIR, exist_ok=True)
        test = os.environ.get("DATASETUP_TEST_TAGLISTS")     # for the automated checks: a folder standing in for the download
        try:
            if test:
                shutil.copyfile(os.path.join(test, kid + ext), out + ".part")
            else:
                h = hashlib.sha256()
                with open(out + ".part", "wb") as f:
                    _fetch_into(url, f, 80 * 1024 * 1024, "The file is far larger than expected, so it was not kept.", h)
                if h.hexdigest() != sha:
                    os.remove(out + ".part")
                    raise ValueError("The file that came is not the one Datasetup expects, so it was not kept.")
        except OSError as err:
            raise ValueError(f"The file could not be downloaded ({getattr(err, 'reason', err)}). Check the internet connection.")
        os.replace(out + ".part", out)
    return know_status()


def know_remove(kid):
    if kid not in KNOW:
        raise ValueError("That is not a file Datasetup offers.")
    for name in (kid + KNOW[kid][2], kid + ".tsv"):
        try:
            os.remove(os.path.join(LISTS_DIR, name))
        except OSError:
            pass
    return know_status()


def know_read(kid, path):
    """The text of a downloaded file, or of one of the user's own at `path`, for the page to read: a .gz is
    unpacked, and the dictionary (a Parquet file) is turned into lines of "tag<TAB>name<TAB>name"."""
    if kid:
        if kid not in KNOW:
            raise ValueError("That is not a file Datasetup offers.")
        full = os.path.join(LISTS_DIR, kid + KNOW[kid][2])
    else:
        full = clean_path(path)
        if not full.lower().endswith((".csv", ".txt", ".json", ".tsv", ".gz", ".parquet")):
            raise ValueError("A file of your own must be a .csv, .tsv, .txt, .json or .parquet file.")
    if not os.path.isfile(full):
        return None
    if os.path.getsize(full) > 80 * 1024 * 1024:
        raise ValueError("That file is too large.")
    if full.lower().endswith(".parquet"):
        made = os.path.join(LISTS_DIR, kid + ".tsv") if kid else ""
        if made and os.path.isfile(made) and os.path.getmtime(made) >= os.path.getmtime(full):
            with open(made, "rb") as f:
                return f.read()
        import tiny_parquet
        try:
            cols = tiny_parquet.read_columns(full, ["title", "other_names.list.element"])
        except (ValueError, KeyError, IndexError, struct.error) as err:
            raise ValueError(f"That file could not be read as a dictionary of tags ({err}).")
        data = "".join(t + "\t" + "\t".join(n.replace("\t", " ").replace("\n", " ") for n in names) + "\n"
                       for t, names in zip(cols["title"], cols["other_names.list.element"]) if t and names).encode("utf-8")
        if made:
            with open(made + ".part", "wb") as f:
                f.write(data)
            os.replace(made + ".part", made)
        return data
    with open(full, "rb") as f:
        data = f.read()
    if full.lower().endswith(".gz"):
        data = gzip.decompress(data)
        if len(data) > 200 * 1024 * 1024:
            raise ValueError("That file is too large.")
    return data


# --------------------------------------------------------------------------------------------- token counts
# The page counts tokens itself; this only hands it the vocabulary. CLIP's merge table comes with the SAM engine.
# T5's vocabulary is a SentencePiece model file, downloaded on request and read here into "piece<tab>score" lines.
def spiece_pieces(data):
    """The pieces of a SentencePiece model file with their scores, the ordinary and user-defined ones only."""
    def varint(i):
        v = s = 0
        while True:
            b = data[i]
            i += 1
            v |= (b & 127) << s
            s += 7
            if not b & 128:
                return v, i

    def fields(lo, hi):
        i = lo
        while i < hi:
            key, i = varint(i)
            num, wire = key >> 3, key & 7
            if wire == 0:
                v, i = varint(i)
                yield num, v
            elif wire == 2:
                n, i = varint(i)
                yield num, (i, i + n)
                i += n
            elif wire == 5:
                yield num, struct.unpack_from("<f", data, i)[0]
                i += 4
            elif wire == 1:
                i += 8
            else:
                raise ValueError("That is not a SentencePiece model.")

    out = []
    for num, v in fields(0, len(data)):
        if num != 1:                               # field 1 of the file: one piece
            continue
        piece, score, kind = "", 0.0, 1
        for n2, v2 in fields(*v):
            if n2 == 1:
                piece = data[v2[0]:v2[1]].decode("utf-8")
            elif n2 == 2:
                score = v2
            elif n2 == 3:
                kind = v2
        if kind in (1, 4) and piece and "\t" not in piece and "\n" not in piece:
            out.append((piece, score))
    return out


def tokens_read(kind):
    """What the page needs to count tokens of `kind`, as text, or None when it is not on this computer."""
    if kind == "clip":
        if not os.path.isfile(CLIP_MERGES):
            return None
        with open(CLIP_MERGES, "rb") as f:
            return f.read()
    if kind == "t5":
        path = os.path.join(TOK_DIR, "t5_spiece.model")
        if not os.path.isfile(path):
            return None
        with open(path, "rb") as f:
            try:
                pieces = spiece_pieces(f.read())
            except (IndexError, UnicodeDecodeError, struct.error):
                raise ValueError("The T5 vocabulary file is damaged. Delete the folder “tokenizers” and download it again.")
        return "".join(f"{p}\t{s!r}\n" for p, s in pieces).encode("utf-8")
    raise ValueError("That is not a tokenizer Datasetup knows.")


def tokens_get():
    """Download T5's vocabulary, unless it is there already."""
    out = os.path.join(TOK_DIR, "t5_spiece.model")
    if not os.path.isfile(out):
        os.makedirs(TOK_DIR, exist_ok=True)
        test = os.environ.get("DATASETUP_TEST_TAGLISTS")     # for the automated checks: a folder standing in for the download
        try:
            if test:
                shutil.copyfile(os.path.join(test, "t5_spiece.model"), out + ".part")
            else:
                wrong = "The file that arrived is not the T5 vocabulary Datasetup expects, so it was not kept."
                buf = io.BytesIO()
                _fetch_into(T5_URL, buf, 8 * 1024 * 1024, wrong)
                data = buf.getvalue()
                if hashlib.sha256(data).hexdigest() != T5_SHA256:
                    raise ValueError(wrong)
                with open(out + ".part", "wb") as f:
                    f.write(data)
        except OSError as err:
            raise ValueError(f"T5's vocabulary could not be downloaded ({getattr(err, 'reason', err)}). Check the internet connection.")
        os.replace(out + ".part", out)
    return {"ok": True}


def taglist_read(lid, path):
    """The bytes of a downloaded list, or of a list of the user's own at `path` (.csv or .txt)."""
    if lid:
        if lid not in TAG_LISTS:
            raise ValueError("That is not a tag list Datasetup offers.")
        full = os.path.join(LISTS_DIR, lid + ".csv")
    else:
        full = clean_path(path)
        if not full.lower().endswith((".csv", ".txt")):
            raise ValueError("A tag list of your own must be a .csv or .txt file.")
    if not os.path.isfile(full):
        return None
    if os.path.getsize(full) > 80 * 1024 * 1024:
        raise ValueError("That file is too large to be a tag list.")
    with open(full, "rb") as f:
        return f.read()


# --------------------------------------------------------------------------------------------- the captioner
# Captions are written by a vision-language model, reached in one of two ways, chosen in the page:
#   "server"  a program that answers in the OpenAI chat form (LM Studio, llama.cpp's server, KoboldCpp, Ollama, or
#             an online service): this server passes each picture and its instructions on to it
#   "llama"   a GGUF model and its projector file, run by a helper process (datasetup_caption_worker.py) under
#             the Python of a program that has llama-cpp-python. The helper answers in the same form.
class CapError(SamError):
    """The captioner cannot be used right now; the text says why, in words for the user."""


CAP_DEFAULT = {"mode": "server", "url": "http://127.0.0.1:1234", "key": "", "model": "", "folder": "", "gguf": "",
               "mmproj": "", "handler": "", "ctx": 16384, "gpu": -1, "batch": 0, "ubatch": 0, "checkpoints": -1, "image_tokens": 0, "threads": 0, "main_gpu": 0,
               "flash": "auto", "mmap": "auto", "mlock": False, "kqv": True, "swa": "auto", "log": False,
               "hf_folder": "", "hf_model": "", "device": "auto", "dtype": "auto"}
CAP_SAMPLING = {"top_p": (0.0, 1.0), "top_k": (0, 100000), "min_p": (0.0, 1.0), "typical_p": (0.0, 1.0),
                "repeat_penalty": (0.0, 10.0), "presence_penalty": (-2.0, 2.0), "frequency_penalty": (-2.0, 2.0),
                "seed": (0, 2**32 - 1), "mirostat_mode": (0, 2), "mirostat_tau": (0.0, 100.0), "mirostat_eta": (0.0, 10.0)}
_cap_job = {"running": False, "step": "", "detail": "", "percent": None, "error": "", "done": False, "cancel": False,
            "proc": None}
_cap_size = {"at": 0.0, "gb": 0.0}
_cap_lock = threading.Lock()
_cap = {"proc": None, "port": 0, "token": "", "key": None}
_cap_log = collections.deque(maxlen=30)
_cap_lines = collections.deque(maxlen=6000)      # the helper's latest lines, each with its number, for the live feed
_cap_said = [0]
_cap_probes = {}
_cap_seen = {"base": "", "models": [], "error": "", "at": 0.0}


def load_cap_config():
    cfg = dict(CAP_DEFAULT)
    try:
        with open(CAP_FILE, encoding="utf-8") as f:
            data = json.load(f)
        for k, v in CAP_DEFAULT.items():
            if type(data.get(k)) is type(v):
                cfg[k] = data[k]
    except (OSError, ValueError, AttributeError):
        pass
    if cfg["mode"] not in ("server", "llama", "hf"):
        cfg["mode"] = "server"
    return cfg


def save_cap_config(cfg):
    tmp = CAP_FILE + ".part"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump({k: cfg.get(k, v) for k, v in CAP_DEFAULT.items()}, f, indent=1)
    os.replace(tmp, CAP_FILE)


def cap_base(url):
    """The address as typed, made into the part before /v1: a missing http:// is added, a trailing /v1 dropped."""
    url = str(url or "").strip().rstrip("/")
    if url and "://" not in url:
        url = "http://" + url
    for tail in ("/chat/completions", "/models", "/v1"):
        if url.lower().endswith(tail):
            url = url[:-len(tail)].rstrip("/")
    return url


def cap_is_remote(url):
    """Whether the address is somewhere other than this computer or the local network."""
    host = (urlparse(cap_base(url)).hostname or "").lower()
    if not host or host == "localhost" or host.endswith((".local", ".lan", ".home")) or ("." not in host and ":" not in host):
        return False
    try:
        import ipaddress
        ip = ipaddress.ip_address(host)
        return not (ip.is_loopback or ip.is_private or ip.is_link_local)
    except ValueError:
        return True


# A caption can take minutes, and Stop should not have to wait for it. Each caption being written is noted here with
# the connections made for it, so that Stop can close them: a program's server stops writing when its caller goes.
_cap_calls = []
_cap_stopped = []
_cap_here = threading.local()


def _cap_track(sock):
    call = getattr(_cap_here, "call", None)
    if call is not None:
        call["socks"].append(sock)
        if call["stopped"]:
            _cap_hang_up(sock)


def _cap_hang_up(sock):
    try:
        sock.shutdown(socket.SHUT_RDWR)
    except OSError:
        pass


class _TrackedHTTP(http.client.HTTPConnection):
    def connect(self):
        super().connect()
        _cap_track(self.sock)


class _TrackedHTTPS(http.client.HTTPSConnection):
    def connect(self):
        super().connect()
        _cap_track(self.sock)


class _TrackedHTTPHandler(urllib.request.HTTPHandler):
    def http_open(self, req):
        return self.do_open(_TrackedHTTP, req)


class _TrackedHTTPSHandler(urllib.request.HTTPSHandler):
    def https_open(self, req):
        return self.do_open(_TrackedHTTPS, req, context=getattr(self, "_context", None))


def cap_caption_stop(run=""):
    """Stop the captions being written now. -> {"stopped": how many}. The connection is closed: a program's server,
    and Datasetup's own helper, stop writing when their caller goes. `run` is the name the page gave
    its run of captions: one of them that is on its way here but has not arrived is stopped when it does."""
    with _cap_lock:
        if run:
            _cap_stopped.append(str(run)[:64])
            del _cap_stopped[:-20]
        calls = list(_cap_calls)
        for call in calls:
            call["stopped"] = True
    if any(call["worker"] for call in calls):                # Datasetup's own helper: tell the model itself to break off,
        with _cap_lock:                                       # which also ends the reading of a picture that is under way
            proc, port, token = _cap["proc"], _cap["port"], _cap["token"]
        if proc and proc.poll() is None:
            try:
                conn = http.client.HTTPConnection("127.0.0.1", port, timeout=5)
                conn.request("POST", "/stop", body=b"", headers={"X-Worker-Token": token, "Content-Length": "0"})
                conn.getresponse().read()
                conn.close()
            except Exception:
                pass
    for call in calls:
        for sock in list(call["socks"]):
            _cap_hang_up(sock)
    return {"stopped": len(calls)}


# What the model is writing just now, for the page to show while it waits: the thinking and the caption so far.
_cap_live = {"n": 0, "began": 0.0, "first": 0.0, "pieces": 0, "thinking": "", "text": "", "done": True, "finish": "",
             "worker": False, "run": ""}


def cap_live(after=0):
    """-> what the page shows of the caption being written, or of the last one. `after` is the number of the last of
    the helper's lines the page has: only later ones are sent."""
    out = {k: _cap_live[k] for k in ("n", "run", "pieces", "thinking", "text", "done", "finish")}
    now = time.time()
    out["seconds"] = round((now if not _cap_live["done"] else _cap_live.get("ended", now)) - _cap_live["began"], 1) if _cap_live["began"] else 0
    took = (now if not _cap_live["done"] else _cap_live.get("ended", now)) - _cap_live["first"] if _cap_live["first"] else 0
    out["rate"] = round(_cap_live["pieces"] / took, 1) if took > 0.5 else 0
    out["wait"] = round(_cap_live["first"] - _cap_live["began"], 1) if _cap_live["first"] else 0
    out["worker"] = _cap_live["worker"]
    out["lines"] = [list(x) for x in list(_cap_lines) if x[0] > after][:1500] if _cap_live["worker"] else []      # [number, line]
    return out


def _cap_read_stream(r, on_piece):
    """Read an answer that comes in pieces (the OpenAI form's "data:" lines), telling `on_piece(thinking, text)` of
    each. -> the whole answer in the form an answer in one piece has."""
    text, think, finish, model = [], [], "", ""
    for raw in r:
        line = raw.decode("utf-8", "replace").strip()
        if not line.startswith("data:"):
            continue
        data = line[5:].strip()
        if data == "[DONE]":
            break
        try:
            j = json.loads(data)
        except ValueError:
            continue
        if not isinstance(j, dict):
            continue
        if j.get("error"):
            e = j["error"]
            raise CapError("The model's server answered: " + str(e.get("message") if isinstance(e, dict) else e)[:400])
        model = str(j.get("model") or model)
        for ch in j.get("choices") or []:
            d = ch.get("delta") or {}
            c, rs = d.get("content"), d.get("reasoning_content") or d.get("reasoning")
            if isinstance(c, list):
                c = "".join(str(p.get("text", "")) for p in c if isinstance(p, dict))
            c, rs = str(c or ""), str(rs or "") if not isinstance(rs, (dict, list)) else ""
            if c:
                text.append(c)
            if rs:
                think.append(rs)
            if c or rs:
                on_piece(rs, c)
            finish = str(ch.get("finish_reason") or finish)
    return {"choices": [{"message": {"content": "".join(text), "reasoning_content": "".join(think)}, "finish_reason": finish}],
            "model": model}


def cap_http(base, path, body=None, key="", token="", timeout=900, on_piece=None):
    """One call to an OpenAI-style server. -> the answer as a dict. Raises CapError with the reason. With `on_piece`,
    an answer that comes in pieces is read as it comes (see _cap_read_stream)."""
    if urlparse(base).scheme not in ("http", "https"):
        raise CapError("The server's address must start with http:// or https://.")
    headers = {"Accept": "application/json", "User-Agent": "Datasetup"}
    if key:
        headers["Authorization"] = "Bearer " + key
    if token:
        headers["X-Worker-Token"] = token
    data = None
    if body is not None:
        data = json.dumps(body).encode("utf-8")
        headers["Content-Type"] = "application/json"
    # An address on this computer or the local network is called directly, whatever proxy the system is set to use.
    track = (_TrackedHTTPHandler(), _TrackedHTTPSHandler())      # so that Stop can close the connection
    opener = urllib.request.build_opener(*track) if cap_is_remote(base) else urllib.request.build_opener(urllib.request.ProxyHandler({}), *track)
    try:
        with opener.open(urllib.request.Request(base + path, data=data, headers=headers), timeout=timeout) as r:
            if on_piece is not None and "event-stream" in str(r.headers.get("Content-Type", "")):
                return _cap_read_stream(r, on_piece)
            return json.loads(r.read().decode("utf-8", "replace"))
    except urllib.error.HTTPError as err:
        text = err.read().decode("utf-8", "replace")[:2000]
        try:
            j = json.loads(text)
            e = j.get("error", j)
            text = e.get("message") if isinstance(e, dict) else str(e)
        except (ValueError, AttributeError):
            pass
        raise CapError(f"The model's server answered {err.code}: {str(text or err.reason).strip()[:400]}")
    except ValueError:
        raise CapError("The model's server gave an answer that is not in the OpenAI form. Check the address.")
    except (OSError, http.client.HTTPException) as err:
        why = getattr(err, "reason", err)
        raise CapError(f"The model's server at {base} could not be reached ({why}). Is it running, with its server switched on?")


def cap_probe(python, fresh=False):
    """Ask `python` what llama-cpp-python it has. -> {"version", "handlers", "own_template", "error"}."""
    if _state["args"].test_sam:
        _cap_probes[python] = {"version": "test", "handlers": ["Llava15ChatHandler", "Qwen3VLChatHandler"], "own_template": True, "error": ""}
        return _cap_probes[python]
    if not fresh and python in _cap_probes:
        return _cap_probes[python]
    out = {"error": ""}
    try:
        r = subprocess.run([python, CAP_WORKER, "--list-handlers"], capture_output=True, timeout=180,
                           creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
        line = next((l for l in r.stdout.decode("utf-8", "replace").splitlines() if l.startswith("PROBE ")), None)
        if line:
            out = json.loads(line[6:])
            if out.get("error"):
                out["error"] = "it has no working llama-cpp-python (" + out["error"][:200] + ")"
            out.setdefault("error", "")
        else:
            out["error"] = (r.stderr.decode("utf-8", "replace").strip().splitlines() or ["it gave no answer"])[-1][:300]
    except subprocess.TimeoutExpired:
        out["error"] = "it did not answer within three minutes"
    except OSError as e:
        out["error"] = str(e)
    _cap_probes[python] = out
    return out


def cap_effective():
    cfg = load_cap_config()
    if _state["args"].mock:
        return {"kind": "mock", "ready": True, "python": sys.executable, "config": cfg}
    if cfg["mode"] == "server":
        base = cap_base(cfg["url"])
        return {"kind": "server", "ready": bool(base), "base": base, "config": cfg}
    if cfg["mode"] == "hf":
        folder = cfg["hf_folder"] if cfg["hf_folder"] and os.path.isdir(cfg["hf_folder"]) else ""
        sam_own = env_python()                    # the environment made for SAM has PyTorch and transformers too
        python = (find_python(folder) if folder else "") or sam_own
        model = cfg["hf_model"] if cfg["hf_model"] and os.path.isfile(os.path.join(cfg["hf_model"], "config.json")) else ""
        return {"kind": "hf", "ready": bool(python and model), "python": python, "folder": folder, "hf": model,
                "config": cfg, "own": bool(sam_own) and python == sam_own}
    folder = cfg["folder"] if cfg["folder"] and os.path.isdir(cfg["folder"]) else ""
    own = cap_env_python()
    python = (find_python(folder) if folder else "") or own
    gguf = cfg["gguf"] if cfg["gguf"] and os.path.isfile(cfg["gguf"]) else ""
    mmproj = cfg["mmproj"] if cfg["mmproj"] and os.path.isfile(cfg["mmproj"]) else ""
    return {"kind": "llama", "ready": bool(python and gguf and mmproj), "python": python, "folder": folder,
            "gguf": gguf, "mmproj": mmproj, "config": cfg, "own": bool(own) and python == own}


def cap_env_python():
    for rel in ("Scripts/python.exe", "bin/python"):
        full = os.path.join(CAP_ENV, *rel.split("/"))
        if os.path.isfile(full) and os.path.isfile(os.path.join(CAP_ENV, "ready.txt")):
            return full
    return ""


def cap_probe_hf(python, fresh=False):
    """Ask `python` what PyTorch and transformers it has. -> {"torch", "transformers", "device", "gpu", "error"}."""
    if _state["args"].test_sam:
        return {"torch": "test", "transformers": "test", "device": "cpu", "error": ""}
    key = "hf:" + python
    if not fresh and key in _cap_probes:
        return _cap_probes[key]
    out = {"error": ""}
    try:
        r = subprocess.run([python, CAP_WORKER, "--probe-hf"], capture_output=True, timeout=240,
                           creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
        line = next((l for l in r.stdout.decode("utf-8", "replace").splitlines() if l.startswith("PROBE ")), None)
        if line:
            out = json.loads(line[6:])
            if out.get("error"):
                out["error"] = "it lacks PyTorch or a recent transformers (" + out["error"][:200] + ")"
            out.setdefault("error", "")
        else:
            out["error"] = (r.stderr.decode("utf-8", "replace").strip().splitlines() or ["it gave no answer"])[-1][:300]
    except subprocess.TimeoutExpired:
        out["error"] = "it did not answer within four minutes"
    except OSError as e:
        out["error"] = str(e)
    _cap_probes[key] = out
    return out


def cap_models(base, key, fresh=False):
    """The models an OpenAI-style server offers, remembered for a while. -> ([ids], problem)."""
    if not fresh and _cap_seen["base"] == base and time.time() - _cap_seen["at"] < 30:
        return _cap_seen["models"], _cap_seen["error"]
    models, error = [], ""
    try:
        j = cap_http(base, "/v1/models", key=key, timeout=8)
        models = [str(m.get("id")) for m in (j.get("data") or []) if isinstance(m, dict) and m.get("id")]
    except CapError as err:
        error = str(err)
    _cap_seen.update(base=base, models=models, error=error, at=time.time())
    return models, error


_cap_ctx = {"for": None, "at": 0.0, "info": {}}


def _whole(v):
    try:
        v = int(v)
    except (TypeError, ValueError):
        return 0
    return v if 0 < v < 10**8 else 0


def cap_server_context(base, key, model, fresh=False):
    """How much context a program's server gives the model, where the program says. OpenAI's form has no word for
    it, so each program is asked in its own way: LM Studio (/api/v1/models), llama.cpp's server (/props) and Ollama
    (/api/show). -> {"value": tokens, "kind": "loaded" (what the model was loaded with) or "max" (the most the model
    can take)}, or {} when the server does not say. Remembered for a while."""
    if not fresh and _cap_ctx["for"] == (base, model) and time.time() - _cap_ctx["at"] < 30:
        return _cap_ctx["info"]
    info = {}
    try:                                                    # LM Studio
        j = cap_http(base, "/api/v1/models", key=key, timeout=4)
        found = [m for m in (j.get("models") or j.get("data") or []) if isinstance(m, dict)]
        loaded = [m for m in found if m.get("loaded_instances")]
        names = lambda m: [m.get("key"), m.get("id")] + [i.get("id") for i in (m.get("loaded_instances") or []) if isinstance(i, dict)]
        pick = next((m for m in found if model and model in names(m)), None) or (None if model else next(iter(loaded), None))
        if pick:
            inst = next((i for i in (pick.get("loaded_instances") or []) if isinstance(i, dict)), {})
            n = _whole((inst.get("config") or {}).get("context_length"))
            if n:
                info = {"value": n, "kind": "loaded"}
            elif _whole(pick.get("max_context_length")):
                info = {"value": _whole(pick.get("max_context_length")), "kind": "max"}
    except Exception:
        pass
    if not info:
        try:                                                # llama.cpp's server
            j = cap_http(base, "/props", key=key, timeout=4)
            n = _whole((j.get("default_generation_settings") or {}).get("n_ctx"))
            if n:
                info = {"value": n, "kind": "loaded"}
        except Exception:
            pass
    if not info and model:
        try:                                                # Ollama
            j = cap_http(base, "/api/show", body={"model": model}, key=key, timeout=4)
            n = max([_whole(v) for k, v in (j.get("model_info") or {}).items() if str(k).endswith(".context_length")] or [0])
            if n:
                info = {"value": n, "kind": "max"}
        except Exception:
            pass
    _cap_ctx.update({"for": (base, model), "at": time.time(), "info": info})
    return info


def cap_model_context(folder):
    """The most a safetensors model can hold, as its own files say. -> tokens, or 0 when they do not say."""
    def read(name):
        try:
            with open(os.path.join(folder, name), encoding="utf-8") as f:
                j = json.load(f)
            return j if isinstance(j, dict) else {}
        except (OSError, ValueError):
            return {}
    cfg = read("config.json")
    for part in [cfg] + [v for k, v in cfg.items() if isinstance(v, dict) and k in ("text_config", "llm_config", "language_config")]:
        n = _whole(part.get("max_position_embeddings"))
        if n:
            return n
    return _whole(read("tokenizer_config.json").get("model_max_length"))


def cap_status(probe=False):
    """Everything the page's "Set up the captioner" panel shows. The key itself is never sent to the page."""
    e = cap_effective()
    cfg, problems, notes = e["config"], [], []
    out = {"mode": cfg["mode"], "url": cfg["url"], "has_key": bool(cfg["key"]), "model": cfg["model"],
           "folder": cfg["folder"], "gguf": cfg["gguf"], "mmproj": cfg["mmproj"], "handler": cfg["handler"],
           "hf_folder": cfg["hf_folder"], "hf_model": cfg["hf_model"], "device": cfg["device"], "dtype": cfg["dtype"],
           "sam_env": bool(env_python()),
           "ctx": cfg["ctx"], "gpu": cfg["gpu"], "batch": cfg["batch"], "ubatch": cfg["ubatch"], "checkpoints": cfg["checkpoints"],
           "image_tokens": cfg["image_tokens"], "threads": cfg["threads"],
           "main_gpu": cfg["main_gpu"], "flash": cfg["flash"], "mmap": cfg["mmap"], "mlock": cfg["mlock"], "kqv": cfg["kqv"],
           "swa": cfg["swa"], "verbose": cfg["log"],     # "log" below is the helper's last lines
           "job": {k: _cap_job[k] for k in ("running", "step", "detail", "percent", "error", "done")},
           "own_exists": os.path.isdir(CAP_ENV), "own_ready": bool(cap_env_python()),
           "own_gb": cap_own_gb(fresh=probe) if os.path.isdir(CAP_ENV) else 0, "llama_version": LLAMA_VERSION, "own_version": cap_own_version(), "remote": cfg["mode"] == "server" and cap_is_remote(cfg["url"]),
           "models": [], "handlers": [], "log": list(_cap_log)[-12:]}
    if e["kind"] == "mock":
        out.update(fixed="stand-in model", ready=True, problems=[], notes=[], using="a stand-in model",
                   context={"value": cfg["ctx"], "kind": "set"})
        return out
    if e["kind"] == "server":
        if not e["base"]:
            problems.append("Give the address of the model's server.")
        elif probe or _cap_seen["base"] == e["base"]:
            models, error = cap_models(e["base"], cfg["key"], fresh=probe)
            out["models"] = models
            if error:
                problems.append(error)
            elif cfg["model"] and models and cfg["model"] not in models:
                notes.append(f"The server does not list a model named {cfg['model']}; it may still load it when asked.")
            elif not models:
                notes.append("The server is running but lists no model. Load one there.")
            if not error and not cap_is_remote(cfg["url"]):   # only a program on this computer or network is asked more
                out["context"] = cap_server_context(e["base"], cfg["key"], cfg["model"], fresh=probe)
        out["using"] = (cfg["model"] or (out["models"][0] if out["models"] else "the server's model")) + " at " + e["base"]
    elif e["kind"] == "hf":
        if cfg["hf_folder"] and not e["folder"]:
            problems.append(f"The folder {cfg['hf_folder']} does not exist.")
        elif not e["python"]:
            problems.append("No Python was found in that folder. Give the top folder of a program that has PyTorch and "
                            "transformers (a ComfyUI, for example)." if cfg["hf_folder"] else
                            "Give the folder of a program whose Python has PyTorch and transformers, such as a ComfyUI. "
                            "(Datasetup's own SAM set-up has them too, once it has been made.)")
        if cfg["hf_model"] and not e["hf"]:
            problems.append(f"{cfg['hf_model']} is not a model's folder: it has no config.json.")
        elif not cfg["hf_model"]:
            problems.append("Give the model's folder: the one that holds its config.json and safetensors files.")
        if e["python"] and (probe or "hf:" + e["python"] in _cap_probes):
            info = cap_probe_hf(e["python"], fresh=probe)
            if info.get("error"):
                problems.append(f"That Python cannot run the model: {info['error']}")
            else:
                out.update(runtime=f"transformers {info.get('transformers', '')}, PyTorch {info.get('torch', '')}",
                           hf_device=info.get("device", ""), gpu=info.get("gpu", ""))
        if e["own"]:
            notes.append("It runs with the Python environment Datasetup made for SAM.")
        live = cap_info()
        out.update(loaded=bool(live.get("loaded")), how=live.get("how", ""), uses_own=e["own"])
        out["using"] = os.path.basename(os.path.normpath(e["hf"] or cfg["hf_model"] or "no model"))
        if e["hf"] and cap_model_context(e["hf"]):
            out["context"] = {"value": cap_model_context(e["hf"]), "kind": "model"}
    else:
        if cfg["folder"] and not e["folder"]:
            problems.append(f"The folder {cfg['folder']} does not exist.")
        elif not cfg["folder"] and not e["python"]:
            problems.append("Give the folder of a program whose Python has llama-cpp-python, or let Datasetup set "
                            "up its own.")
        elif not e["python"]:
            problems.append("No Python was found in that folder. Give the program's top folder: the one that holds its "
                            "Python environment (a folder named venv, .venv or python_embeded).")
        elif cfg["folder"] and e["own"]:
            notes.append("No Python was found in that folder, so Datasetup's own is used.")
        out["uses_own"] = e["own"]
        # the own set-up was made without NVIDIA's libraries though there is an NVIDIA card: it can be put right
        out["own_needs_nvidia"] = bool(e["own"] and not _state["args"].test_sam and sys.platform != "darwin"
                                       and not cap_own_has_nvidia() and nvidia_cuda())
        for what, name in (("gguf", "model"), ("mmproj", "projector (mmproj)")):
            if cfg[what] and not e[what]:
                problems.append(f"The {name} file {cfg[what]} does not exist.")
            elif not cfg[what]:
                problems.append(f"Give the {name} file, a .gguf file.")
        if e["python"] and (probe or e["python"] in _cap_probes):
            info = cap_probe(e["python"], fresh=probe)
            if info.get("error"):
                problems.append(f"That Python cannot run the model: {info['error']}")
            else:
                out.update(handlers=info.get("handlers", []), runtime=info.get("version", ""),
                           own_template=bool(info.get("own_template")), devices=info.get("devices") or [])
                if info.get("gpu") is False and cfg["gpu"] != 0 and sys.platform != "darwin":
                    out["warnings"] = ["The graphics card will not be used: this llama-cpp-python can run on the processor only, "
                                       "which is many times slower."] + [str(x)[:500] for x in (info.get("gpu_why") or [])[:6]]
                    if out.get("own_needs_nvidia"):
                        out["warnings"].insert(1, "Datasetup's own set-up was made without NVIDIA's CUDA libraries. Press "
                                                  "\"Install NVIDIA's CUDA libraries\" below to add them.")
                if cfg["handler"] and cfg["handler"] not in out["handlers"]:
                    problems.append(f"That llama-cpp-python has no chat handler named {cfg['handler']}.")
        live = cap_info()
        out.update(loaded=bool(live.get("loaded")), how=live.get("how", ""))
        out["using"] = os.path.basename(e["gguf"] or cfg["gguf"] or "no model")
        out["context"] = {"value": cfg["ctx"], "kind": "set"}
    out.update(ready=e["ready"] and not problems, problems=problems, notes=notes)
    return out


def cap_use(body):
    """Remember the choices sent by the page (a JSON object), and say what was found. An API key is replaced only
    when a new one is sent; "clear_key" removes it."""
    try:
        new = json.loads(body.decode("utf-8") or "{}")
        assert isinstance(new, dict)
    except (ValueError, AssertionError):
        raise ValueError("The captioner's settings were not understood.")
    cfg = load_cap_config()
    for k in ("mode", "url", "model", "handler"):
        if k in new:
            cfg[k] = str(new[k] or "").strip()
    for k in ("folder", "gguf", "mmproj"):
        if k in new:
            cfg[k] = clean_path(new[k])
    for k, lo, hi in (("ctx", 1024, 262144), ("gpu", -1, 999), ("batch", 0, 65536), ("ubatch", 0, 65536),
                      ("checkpoints", -1, 256), ("image_tokens", 0, 65536), ("threads", 0, 512), ("main_gpu", 0, 64)):
        if k in new:
            try:
                cfg[k] = max(lo, min(hi, int(new[k] or 0)))
            except (TypeError, ValueError):
                pass
    for k in ("flash", "mmap", "swa"):
        if new.get(k) in ("auto", "on", "off"):
            cfg[k] = new[k]
    for k in ("mlock", "kqv", "log"):
        if isinstance(new.get(k), bool):
            cfg[k] = new[k]
    if isinstance(new.get("verbose"), bool):
        cfg["log"] = new["verbose"]
    if new.get("clear_key"):
        cfg["key"] = ""
    elif new.get("key"):
        cfg["key"] = str(new["key"]).strip()
    for k in ("hf_folder", "hf_model"):
        if k in new:
            cfg[k] = clean_path(new[k])
    if new.get("device") in ("auto", "cuda", "cpu", "mps"):
        cfg["device"] = new["device"]
    if new.get("dtype") in ("auto", "float16", "bfloat16", "float32"):
        cfg["dtype"] = new["dtype"]
    if cfg["mode"] not in ("server", "llama", "hf"):
        cfg["mode"] = "server"
    save_cap_config(cfg)
    with _cap_lock:
        held = _cap["key"]
    now = cap_effective()
    if held and (now["kind"] in ("server", "mock") or cap_key(now)[1][:-1] != held[:-1]):
        cap_stop()                                # only when the model would be loaded differently: it stays loaded otherwise
    return cap_status(probe=not new.get("quick"))


# ----- the captioner's helper process (the "llama" way)
def optional_status():
    """What each optional feature needs and how much of it is on this computer, in one answer, for the page's
    checklist. Nothing is probed or started for it."""
    tg, er, sm, cp = tag_status(), eraser_status(), sam_status(), cap_status()
    return {"lists": taglists_status()["lists"], "know": know_status()["files"],
            "t5": {"have": os.path.isfile(os.path.join(TOK_DIR, "t5_spiece.model")), "mb": 0.8},
            "tagger": {"ready": bool(tg.get("ready")), "fixed": bool(tg.get("fixed")), "python": bool(tg.get("python")),
                       "model": bool(tg.get("model")), "models": tg.get("models", []), "job": tg["job"]},
            "eraser": {"ready": bool(er.get("ready")), "python": bool(er.get("python")), "model": bool(er.get("model")),
                       "mb": er.get("mb", LAMA_MB), "job": er["job"]},
            "sam": {"ready": bool(sm.get("ready")), "fixed": bool(sm.get("fixed")), "own_exists": bool(sm.get("own_exists")),
                    "job": sm["job"]},
            "captioner": {"ready": bool(cp.get("ready")), "fixed": bool(cp.get("fixed")), "own_ready": bool(cp.get("own_ready")),
                          "own_exists": bool(cp.get("own_exists")), "job": cp.get("job") or {}}}


def models_held():
    """Which of the helpers are running, each holding its model: {"sam", "tagger", "captioner"}. The tagger's helper
    also runs the model that erases."""
    return {name: bool(held["proc"] and held["proc"].poll() is None)
            for name, held in (("sam", _worker), ("tagger", _tag), ("captioner", _cap))}


def models_unload(which):
    """Stop the helper that holds `which` model ("all" for every one), which frees its memory on the graphics card.
    It starts again, and loads the model again, when it is next needed. -> models_held()."""
    stops = {"sam": worker_stop, "tagger": tag_stop, "captioner": cap_stop}
    if which != "all" and which not in stops:
        raise ValueError("Which model to unload was not said.")
    for name, stop in stops.items():
        if which in ("all", name):
            stop()
    return models_held()


def cap_stop():
    with _cap_lock:
        proc, _cap["proc"], _cap["key"] = _cap["proc"], None, None
    if proc and proc.poll() is None:
        try:
            proc.terminate()
            proc.wait(timeout=5)
        except Exception:
            proc.kill()


def _cap_output(proc):
    for raw in iter(proc.stderr.readline, b""):
        line = raw.decode("utf-8", "replace").rstrip()
        if line:
            _cap_said[0] += 1
            _cap_log.append(line[:400])
            _cap_lines.append((_cap_said[0], line[:4000]))
            print("  [captioner] " + line, flush=True)


def cap_key(e, think="", effort=""):
    """-> (the loading choices as the helper is given them, what tells one way of starting the helper from another)."""
    cfg = e["config"]
    opts = json.dumps({k: cfg[k] for k in ("batch", "ubatch", "checkpoints", "image_tokens", "threads", "main_gpu", "flash", "mmap",
                                          "mlock", "kqv", "swa", "log")}, sort_keys=True)
    return opts, (e["kind"], e.get("python"), e.get("gguf"), e.get("mmproj"), e.get("hf"), cfg["handler"], cfg["ctx"], cfg["gpu"],
                  cfg["device"], cfg["dtype"], opts, f"{think}/{effort}")


def cap_start(e, think="", effort=""):
    cfg = e["config"]
    mock = e["kind"] == "mock" or _state["args"].test_sam
    opts, key = cap_key(e, think, effort)
    with _cap_lock:
        proc = _cap["proc"]
        if proc and proc.poll() is None and _cap["key"] == key:
            return
    cap_stop()
    cmd = [e["python"], CAP_WORKER, "--opts", opts]
    if think in ("on", "off"):
        cmd += ["--think", think]
    if effort:
        cmd += ["--effort", effort]
    if mock:
        cmd.append("--mock")
    elif e["kind"] == "hf":
        cmd += ["--hf", e["hf"]] + (["--device", cfg["device"]] if cfg["device"] != "auto" else []) \
               + (["--dtype", cfg["dtype"]] if cfg["dtype"] != "auto" else [])
    else:
        cmd += ["--model", e["gguf"], "--mmproj", e["mmproj"], "--ctx", str(cfg["ctx"]), "--gpu-layers", str(cfg["gpu"])]
        if cfg["handler"]:
            cmd += ["--handler", cfg["handler"]]
    token = secrets.token_urlsafe(24)
    env = dict(os.environ, DATASETUP_WORKER_TOKEN=token, PYTHONUNBUFFERED="1")
    try:
        _cap_log.clear()
        proc = subprocess.Popen(cmd, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.PIPE, env=env,
                                creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
    except OSError as err:
        raise CapError(f"The captioner's Python could not be started ({err}). Open Settings > Set up the captioner.")
    threading.Thread(target=_cap_output, args=(proc,), daemon=True).start()
    got = {}

    def first_line():
        got["line"] = proc.stdout.readline().decode("utf-8", "replace").strip()
    t = threading.Thread(target=first_line, daemon=True)
    t.start()
    t.join(120)
    line = got.get("line", "")
    if not line.startswith("READY "):
        proc.kill()
        time.sleep(0.3)
        why = line[:200] or (_cap_log[-1] if _cap_log else "")
        raise CapError("The captioner's helper did not start" + (f": {why}" if why else "") +
                       ". Open Settings > Set up the captioner to see what it said.")
    threading.Thread(target=lambda: [None for _ in iter(proc.stdout.readline, b"")], daemon=True).start()
    with _cap_lock:
        _cap.update(proc=proc, port=int(line.split()[1]), token=token, key=key)


def cap_info():
    with _cap_lock:
        proc, port, token = _cap["proc"], _cap["port"], _cap["token"]
    if not proc or proc.poll() is not None:
        return {}
    try:
        conn = http.client.HTTPConnection("127.0.0.1", port, timeout=5)
        conn.request("GET", "/info", headers={"X-Worker-Token": token})
        out = json.loads(conn.getresponse().read())
        conn.close()
        return out
    except Exception:
        return {}


# ----- Datasetup's own set-up for GGUF models: llama-cpp-python in cap_env. No model is downloaded
_nvidia_seen = {}


def nvidia_cuda():
    """The newest CUDA version the NVIDIA driver here supports, as (major, minor), or None without an NVIDIA card.
    (99, 0) stands for a card whose driver is there but does not say: nvidia-smi is not always where it can be found,
    and its words change, so the driver's own library counts as a card too. Looked for once."""
    if "cuda" in _nvidia_seen:
        return _nvidia_seen["cuda"]
    found = None
    system = os.path.join(os.environ.get("SystemRoot", r"C:\Windows"), "System32")
    tools = ["nvidia-smi"] + ([os.path.join(system, "nvidia-smi.exe"),
                               os.path.join(os.environ.get("ProgramFiles", r"C:\Program Files"), "NVIDIA Corporation", "NVSMI", "nvidia-smi.exe")]
                              if sys.platform == "win32" else ["/usr/bin/nvidia-smi"])
    for tool in tools:
        try:
            r = subprocess.run([tool], capture_output=True, timeout=20, creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
        except (OSError, subprocess.TimeoutExpired):
            continue
        m = re.search(rb"CUDA Version:\s*(\d+)\.(\d+)", r.stdout)
        if r.returncode == 0:
            found = (int(m.group(1)), int(m.group(2))) if m else (99, 0)
            break
    if not found:
        if sys.platform == "win32":
            driver = os.path.isfile(os.path.join(system, "nvcuda.dll"))
        else:
            import ctypes.util
            driver = bool(ctypes.util.find_library("cuda")) or any(os.path.exists(p) for p in (
                "/usr/lib/x86_64-linux-gnu/libcuda.so.1", "/usr/lib64/libcuda.so.1", "/usr/lib/wsl/lib/libcuda.so.1"))
        found = (99, 0) if driver else None
    _nvidia_seen["cuda"] = found
    return found


def cap_own_has_nvidia():
    """Whether Datasetup's own environment for GGUF models holds NVIDIA's libraries, as pip installs them."""
    import glob
    return any(os.path.isdir(p) for p in [os.path.join(CAP_ENV, "Lib", "site-packages", "nvidia")]
               + glob.glob(os.path.join(CAP_ENV, "lib", "python*", "site-packages", "nvidia")))


_llama_seen = {"at": 0.0, "list": [], "error": ""}


def llama_system(cuda="unasked"):
    """Which kind of ready-made llama-cpp-python suits this computer. -> {"py", "kind", "system", "tag", "cuda"};
    raises CapError when there is none."""
    py = f"cp{sys.version_info[0]}{sys.version_info[1]}"
    if not (3, 10) <= sys.version_info[:2] <= (3, 14):
        raise CapError(f"The ready-made llama-cpp-python is for Python 3.10 to 3.14, and Datasetup is running on "
                       f"{sys.version_info[0]}.{sys.version_info[1]}. Start Datasetup with a Python in that range, or "
                       "use a program that already has llama-cpp-python.")
    import platform
    machine = platform.machine().lower()
    if sys.platform == "darwin":
        if machine != "arm64":
            raise CapError("The ready-made llama-cpp-python for Macs is for Apple silicon only.")
        return {"py": py, "kind": "Metal", "system": "macos", "tag": "macosx_11_0_arm64", "cuda": None}
    if machine not in ("x86_64", "amd64") or not (sys.platform == "win32" or sys.platform.startswith("linux")):
        raise CapError("There is no ready-made llama-cpp-python for this kind of computer. Use a program that already has it.")
    cuda = nvidia_cuda() if cuda == "unasked" else cuda
    if cuda and cuda < (12, 4):
        raise CapError(f"The NVIDIA driver here supports CUDA {cuda[0]}.{cuda[1]} at most, and the ready-made "
                       "llama-cpp-python needs 12.4. Update the graphics driver and try again.")
    system, tag = ("win", "win_amd64") if sys.platform == "win32" else ("linux", "linux_x86_64")
    return {"py": py, "kind": "cu124" if cuda and cuda < (12, 8) else "cu128", "system": system, "tag": tag, "cuda": cuda}


LLAMA_TAGS = "https://github.com/JamePeng/llama-cpp-python.git/info/refs?service=git-upload-pack"


def llama_releases(fresh=False):
    """JamePeng's releases, remembered for ten minutes: [{"version", "kind", "system", "date"}], one for each
    release tag of the form v<version>-<kind>-<system>-<date>. They are read from the list of tags that GitHub
    gives any git client, which needs no account and has no hourly limit. Raises CapError when it cannot be read."""
    if not fresh and _llama_seen["list"] and time.time() - _llama_seen["at"] < 600:
        return _llama_seen["list"]
    try:
        test = os.environ.get("DATASETUP_TEST_RELEASES")      # for the automated checks: {"tags": [...], "wheels": [...]}
        if test:
            with open(test, encoding="utf-8") as f:
                text = "\n".join("refs/tags/" + t for t in json.load(f)["tags"])
        else:
            req = urllib.request.Request(LLAMA_TAGS, headers={"User-Agent": "git/2.40 (Datasetup)"})
            with urllib.request.urlopen(req, timeout=30) as r:
                text = r.read().decode("utf-8", "replace")
    except (OSError, ValueError, KeyError) as err:
        raise CapError(f"The list of versions could not be read from GitHub ({getattr(err, 'reason', err)}). "
                       f"The version tested with Datasetup ({LLAMA_VERSION}) can still be installed.")
    out = [{"version": m[0], "kind": m[1], "system": m[2], "date": m[3]}
           for m in sorted(set(re.findall(r"refs/tags/v(\d+\.\d+\.\d+)-(cu\d+|Metal)-(linux|win|macos)-(\d{8})(?![\w^])", text)))]
    _llama_seen.update(at=time.time(), list=out)
    return out


def _vkey(version):
    return tuple(int(x) for x in version.split("."))


def llama_address(rel, py, tag):
    """Where the wheel of one release is, for one Python and system, as JamePeng names his files."""
    plus = "" if rel["kind"] == "Metal" else "+" + rel["kind"]
    return (f"{LLAMA_URL}v{rel['version']}-{rel['kind']}-{rel['system']}-{rel['date']}/"
            f"llama_cpp_python-{rel['version']}{plus}-{py}-{py}-{tag}.whl")


def llama_exists(url):
    """Whether a file is really there to download."""
    test = os.environ.get("DATASETUP_TEST_RELEASES")
    if test:
        with open(test, encoding="utf-8") as f:
            return url in json.load(f).get("wheels", [])
    try:
        req = urllib.request.Request(url, method="HEAD", headers={"User-Agent": "Datasetup"})
        with urllib.request.urlopen(req, timeout=20) as r:
            return r.status == 200
    except OSError:
        return False


def llama_versions(fresh=False, most=8):
    """The newest versions that really have a ready-made build for this computer and this Python, newest first."""
    me = llama_system()
    mine = sorted((r for r in llama_releases(fresh) if r["kind"] == me["kind"] and r["system"] == me["system"]),
                  key=lambda r: (_vkey(r["version"]), r["date"]), reverse=True)
    newest = {}
    for r in mine:
        newest.setdefault(r["version"], r)
    found = []
    for version, r in list(newest.items())[:most]:
        if llama_exists(llama_address(r, me["py"], me["tag"])):
            found.append(version)
    return found


def llama_wheel(cuda="unasked", version=""):
    """Which of JamePeng's wheels to install. `version` is "" for the one tested with Datasetup, "latest", or a
    number such as "0.4.11". The build always matches this Python, this system and what the graphics driver
    supports. -> {"url", "version", "what", "nvidia": [pip packages]}; raises CapError when there is none."""
    me = llama_system(cuda)
    py, kind, system, tag = me["py"], me["kind"], me["system"], me["tag"]
    if version in ("", LLAMA_VERSION):
        version = LLAMA_VERSION
        url = llama_address({"version": version, "kind": kind, "system": system, "date": LLAMA_DATE}, py, tag)
    else:
        if version != "latest" and not re.match(r"^\d+\.\d+\.\d+$", version):
            raise CapError("That is not a version number.")
        mine = sorted((r for r in llama_releases() if r["kind"] == kind and r["system"] == system
                       and (version == "latest" or r["version"] == version)),
                      key=lambda r: (_vkey(r["version"]), r["date"]), reverse=True)
        url = ""
        for rel in mine[:6]:
            if llama_exists(llama_address(rel, py, tag)):
                url, version = llama_address(rel, py, tag), rel["version"]
                break
        if not url:
            raise CapError(f"There is no ready-made build of {'any version' if version == 'latest' else 'version ' + version} "
                           f"for Python {sys.version_info[0]}.{sys.version_info[1]} on this kind of computer.")
    if kind == "Metal":
        return {"url": url, "version": version, "what": "the Metal build", "nvidia": []}
    series = "12.8.*" if kind == "cu128" else "12.4.*"
    libs = [f"nvidia-cuda-runtime-cu12=={series}", f"nvidia-cublas-cu12=={series}"] + (["nvidia-nccl-cu12"] if system == "linux" else [])
    return {"url": url, "version": version,
            "what": f"the CUDA {series[:4]} build" + ("" if me["cuda"] else " (no NVIDIA card was found: it will run on the processor)"),
            "nvidia": libs if me["cuda"] else []}


def cap_own_version():
    """The version of llama-cpp-python in Datasetup's own environment, as noted when it was installed."""
    try:
        with open(os.path.join(CAP_ENV, "ready.txt"), encoding="utf-8") as f:
            return f.read().strip()
    except OSError:
        return ""


def _cap_setup(version=""):
    """Make Datasetup's own environment for GGUF models, or change the version of llama-cpp-python in it."""
    job = _cap_job
    try:
        ready = os.path.join(CAP_ENV, "ready.txt")
        if _state["args"].test_sam:                         # the automated checks: go through the motions only
            wheel = llama_wheel(None, version) if version else {"version": LLAMA_VERSION}
            for step in ("Making a Python environment", "Installing llama-cpp-python"):
                job.update(step=step, detail="", percent=None)
                for i in range(4):
                    if job["cancel"]:
                        raise CapError("Cancelled.")
                    job["percent"] = i * 25
                    time.sleep(0.12)
            os.makedirs(os.path.join(CAP_ENV, "bin"), exist_ok=True)
            link = os.path.join(CAP_ENV, "bin", "python")
            if not os.path.exists(link):
                os.symlink(sys.executable, link)
            with open(ready, "w", encoding="utf-8") as f:
                f.write(wheel["version"])
        else:
            wheel = llama_wheel("unasked", version)
            py = cap_env_python()
            if py and cap_own_version() == wheel["version"]:
                if wheel["nvidia"] and not cap_own_has_nvidia():      # already there, but without what lets it use the card
                    cap_stop()
                    job.update(step="Installing NVIDIA's CUDA libraries", detail="")
                    _run_step([py, "-m", "pip", "install", "--disable-pip-version-check", "--progress-bar", "off"] + wheel["nvidia"], job)
                    _cap_probes.clear()
            else:
                cap_stop()
                if not py:
                    free = shutil.disk_usage(DATA).free / 2**30
                    if free < 4:
                        raise CapError(f"There is not enough free disk space: about 4 GB is needed and {free:.1f} GB is free.")
                    job.update(step="Making a Python environment", detail="", percent=None)
                    if os.path.isdir(CAP_ENV):
                        shutil.rmtree(CAP_ENV, ignore_errors=True)
                    try:
                        _run_step([sys.executable, "-m", "venv", CAP_ENV], job)
                    except SamError as err:
                        raise CapError("This Python cannot make an environment (" + str(err)[:200] + "). Install Python "
                                       "from python.org and start Datasetup with it, or use a program that has llama-cpp-python.")
                    py = next(p for p in (os.path.join(CAP_ENV, "Scripts", "python.exe"), os.path.join(CAP_ENV, "bin", "python"))
                              if os.path.isfile(p))
                pip = [py, "-m", "pip", "install", "--disable-pip-version-check", "--progress-bar", "off"]
                if not os.path.isfile(ready):
                    job.update(step="Updating the installer", detail="")
                    try:
                        _run_step(pip + ["--upgrade", "pip"], job)
                    except SamError:
                        if job["cancel"]:
                            raise
                else:
                    os.remove(ready)                       # not whole again until the new version works
                job.update(step=f"Installing llama-cpp-python {wheel['version']}: " + wheel["what"], detail="")
                _run_step(pip + [wheel["url"]], job)
                if wheel["nvidia"]:
                    job.update(step="Installing NVIDIA's CUDA libraries", detail="")
                    _run_step(pip + wheel["nvidia"], job)
                info = cap_probe(py, fresh=True)
                if info.get("error"):
                    raise CapError("The environment was made but does not work: " + info["error"])
                with open(ready, "w", encoding="utf-8") as f:
                    f.write(wheel["version"])
        cfg = load_cap_config()
        cfg.update(mode="llama", folder="")                         # from now on: our own
        save_cap_config(cfg)
        cap_stop()
        _cap_probes.clear()
        job.update(step="", detail="", percent=None, done=True)
    except SamError as err:
        job.update(error=str(err), percent=None)
    except Exception as err:
        import traceback
        traceback.print_exc()
        job.update(error=f"{type(err).__name__}: {err}", percent=None)
    finally:
        job.update(running=False, proc=None)


def cap_setup_start(version=""):
    with _cap_lock:
        if not _cap_job["running"]:
            _cap_job.update(running=True, step="Starting", detail="", percent=None, error="", done=False, cancel=False)
            threading.Thread(target=_cap_setup, args=(version,), daemon=True).start()
    return cap_status()


def cap_versions():
    """For the page: the versions on offer for this computer, read from GitHub now."""
    try:
        return {"versions": llama_versions(fresh=True), "tested": LLAMA_VERSION}
    except CapError as err:
        return {"versions": [], "tested": LLAMA_VERSION, "error": str(err)}


def cap_cancel():
    _cap_job["cancel"] = True
    proc = _cap_job["proc"]
    if proc and proc.poll() is None:
        proc.terminate()


def cap_own_gb(fresh=False):
    def count():
        total = 0
        for root, _dirs, files in os.walk(CAP_ENV):
            for n in files:
                try:
                    total += os.lstat(os.path.join(root, n)).st_size
                except OSError:
                    pass
        _cap_size.update(gb=round(total / 1e9, 2), counting=False)
    if (fresh or time.time() - _cap_size["at"] > 120) and not _cap_size.get("counting"):
        _cap_size.update(at=time.time(), counting=True)
        threading.Thread(target=count, daemon=True).start()
    return _cap_size["gb"]


def cap_remove():
    """Delete the environment Datasetup made for GGUF models. Models and other programs are never touched."""
    if _cap_job["running"]:
        raise ValueError("The set-up is still running. Cancel it first.")
    cap_stop()
    time.sleep(0.5)
    if os.path.isdir(CAP_ENV):
        try:
            shutil.rmtree(CAP_ENV)
        except OSError as err:
            raise ValueError(f"It could not be deleted, probably because a program is still using it ({err.strerror or err}). "
                             "Close Datasetup, start it again and try once more.")
    _cap_probes.clear()
    _cap_job.update(step="", detail="", percent=None, error="", done=False)
    _cap_size.update(gb=0.0, at=0.0)
    return cap_status(probe=True)


def cap_caption(body):
    """One caption. `body` is JSON from the page: {"system", "user", "image" (a data: address), "max_tokens",
    "temperature", any of CAP_SAMPLING, "stop": [..], "think": "on" | "off", "effort": "low" | "high" | "xhigh"}. Settings that are not sent are left to
    the model. -> {"text", "thinking", "model", "finish", "ms"}; the text is as the model gave it."""
    try:
        req = json.loads(body.decode("utf-8"))
        image = str(req.get("image") or "")                  # none: a question in words only (translating)
        assert not image or image.startswith("data:image/")
    except (ValueError, KeyError, AssertionError):
        raise ValueError("Send the instructions and the picture as JSON.")
    e = cap_effective()
    if not e["ready"]:
        raise CapError("The captioner is not set up yet. Open Settings > Set up the captioner.")
    cfg = e["config"]
    messages = []
    if str(req.get("system") or "").strip():
        messages.append({"role": "system", "content": str(req["system"])})
    if image:
        messages.append({"role": "user", "content": [{"type": "image_url", "image_url": {"url": image}},
                                                     {"type": "text", "text": str(req.get("user") or "Describe this image.")}]})
    else:
        messages.append({"role": "user", "content": str(req.get("user") or "")})
    ask = {"messages": messages, "stream": True, "max_tokens": max(16, min(131072, int(req.get("max_tokens") or 8192))),
           "temperature": max(0.0, min(2.0, float(req.get("temperature") if req.get("temperature") is not None else 0.6)))}
    for k, (lo, hi) in CAP_SAMPLING.items():
        v = req.get(k)
        if isinstance(v, (int, float)) and not isinstance(v, bool):
            ask[k] = max(lo, min(hi, int(v) if isinstance(lo, int) else float(v)))
    stop = [str(x) for x in (req.get("stop") or []) if str(x)][:8] if isinstance(req.get("stop"), list) else []
    if stop:
        ask["stop"] = stop
    think = req.get("think") if req.get("think") in ("on", "off") else ""
    # how hard to think, for models that have levels of it; Off outranks it
    effort = req.get("effort") if req.get("effort") in ("low", "high", "xhigh") and think != "off" else ""
    began = time.time()
    call = {"socks": [], "stopped": False, "worker": e["kind"] != "server"}
    with _cap_lock:
        call["stopped"] = bool(req.get("run")) and str(req.get("run")) in _cap_stopped
        _cap_calls.append(call)
    _cap_live.update(n=_cap_live["n"] + 1, began=began, first=0.0, pieces=0, thinking="", text="", done=False, finish="",
                     worker=call["worker"], run=str(req.get("run") or "")[:64])
    mine = _cap_live["n"]

    def piece(think_part, text_part):
        if _cap_live["n"] != mine:
            return
        if not _cap_live["first"]:
            _cap_live["first"] = time.time()
        _cap_live["pieces"] += 1
        _cap_live["thinking"] += think_part
        _cap_live["text"] += text_part
    _cap_here.call = call
    try:
        if call["stopped"]:
            raise CapError("Stopped.")
        if e["kind"] == "server":
            model = cfg["model"] or (cap_models(e["base"], cfg["key"])[0] or [""])[0]
            if model:
                ask["model"] = model
            if think or effort:                        # llama.cpp's server reads this; others pass over it
                ask["chat_template_kwargs"] = dict({"enable_thinking": think == "on"} if think else {},
                                                   **({"reasoning_effort": effort} if effort else {}))
            if effort:                                 # the OpenAI form's own name for it
                ask["reasoning_effort"] = effort
            out = cap_http(e["base"], "/v1/chat/completions", ask, key=cfg["key"], on_piece=piece)
        else:
            model = os.path.basename(os.path.normpath(e.get("hf") or e.get("gguf") or "stand-in"))
            for attempt in (0, 1):
                if call["stopped"]:
                    raise CapError("Stopped.")
                cap_start(e, think, effort)
                try:
                    out = cap_http(f"http://127.0.0.1:{_cap['port']}", "/v1/chat/completions", ask, token=_cap["token"], timeout=1800,
                                   on_piece=piece)
                    break
                except CapError as err:
                    if "could not be reached" not in str(err) or attempt or call["stopped"]:
                        raise CapError(str(err).replace("The model's server", "The captioner's helper"))
                    cap_stop()
    except CapError:
        if call["stopped"]:
            return {"stopped": True, "text": "", "thinking": "", "model": "", "finish": "stopped", "ms": round((time.time() - began) * 1000)}
        raise
    finally:
        _cap_here.call = None
        with _cap_lock:
            _cap_calls.remove(call)
        if _cap_live["n"] == mine:
            _cap_live.update(done=True, ended=time.time(), finish="stopped" if call["stopped"] else _cap_live["finish"])
    try:
        choice = out["choices"][0]
        msg = choice.get("message") or {}
        text = msg.get("content")
        if isinstance(text, list):                 # some servers answer in parts
            text = "".join(str(p.get("text", "")) for p in text if isinstance(p, dict))
    except (KeyError, IndexError, TypeError, AttributeError):
        raise CapError("The model's server gave an answer with no caption in it.")
    return {"text": str(text or ""), "thinking": str(msg.get("reasoning_content") or msg.get("reasoning") or "")[:4000],
            "model": str(out.get("model") or model) if e["kind"] == "server" else model, "finish": str(choice.get("finish_reason") or ""),
            "ms": round((time.time() - began) * 1000)}


# --------------------------------------------------------------------------------------------- web
class Handler(BaseHTTPRequestHandler):
    server_version = "Datasetup/1.1"

    def log_message(self, fmt, *a):
        if "/api/file" not in (a[0] if a else ""):                # one line per picture would bury everything else
            sys.stderr.write("  %s\n" % (fmt % a))

    def _cors(self):
        """Only the SAM calls may come from another page (datasetup.html opened straight from disk)."""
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

    def _suffix(self):
        """Note the mask ending this page uses (the header X-Mask-Suffix, percent-encoded), if it is a usable one."""
        typed = unquote(self.headers.get("X-Mask-Suffix", ""))
        typed = typed if mask_suffix_ok(typed) else MASK_SUFFIX
        _req.suffix, _req.suffix_as_typed = typed.lower(), typed
        folder = unquote(self.headers.get("X-Mask-Dir", "")).strip()
        _req.mdir = folder if re.match(r'^(?!\.+$)[^\\/:*?"<>|]{1,40}$', folder) else ""     # may begin with a dot
        out = unquote(self.headers.get("X-Mask-Out", "")).strip()
        _req.mout = out if not _req.mdir and re.match(r'^[^\\/:*?"<>|.][^\\/:*?"<>|]{0,39}$', out) else ""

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
        self._suffix()
        q = {k: v[0] for k, v in parse_qs(url.query).items()}
        try:
            if url.path == "/health":
                e = effective()
                info = worker_info()
                return self._json({"ok": True, "sam": e["ready"], "loaded": bool(info.get("loaded")),
                                   "model": "mock" if e["kind"] == "mock" else os.path.basename(e["model"] or ""),
                                   "device": info.get("device", "?"), "stage": info.get("stage", ""),
                                   "seconds": info.get("seconds", 0)}, cors=True)
            if url.path in ("/", "/datasetup.html"):
                with _clients_lock:
                    _stop["at"] = None            # a page is loading (or reloading): do not stop under it
                page = os.path.join(HERE, "datasetup.html")
                if not os.path.isfile(page):
                    return self._text(404, "datasetup.html is not beside datasetup_server.py.")
                with open(page, "rb") as f:
                    html = f.read().decode("utf-8")
                info = json.dumps({"token": _state["token"], "folder": _state["folder"], "sam": effective()["ready"],
                                   "samSetup": True, "tagger": tag_effective()["ready"], "captioner": True, "settings": read_settings(),
                                   "test": bool(_state["args"].mock or _state["args"].test_sam), "os": sys.platform})
                tag = "<script>window.MS_SERVER=" + info.replace("</", "<\\/") + ";</script>"
                return self._send(200, html.replace("</head>", tag + "</head>", 1).encode("utf-8"),
                                  "text/html; charset=utf-8")
            if re.fullmatch(r"/lang/[a-z]{2}(-[a-z]+)?\.js", url.path):       # the page's words in another language
                path = os.path.join(HERE, "lang", url.path[6:])
                if not os.path.isfile(path):
                    return self._text(404, "That language file is not beside datasetup_server.py.")
                with open(path, "rb") as f:
                    return self._send(200, f.read(), "text/javascript; charset=utf-8")
            if url.path.startswith("/api/"):
                if not self._authorised():
                    return self._text(403, "Open the page from this server's own address.")
                if url.path == "/api/sam":
                    return self._json(sam_status(probe=q.get("probe") == "1"))
                if url.path == "/api/tagger":
                    return self._json(tag_status(probe=q.get("probe") == "1"))
                if url.path == "/api/captioner":
                    return self._json(cap_status(probe=q.get("probe") == "1"))
                if url.path == "/api/caption/live":
                    return self._json(cap_live(int(q.get("after", "0") or 0) if str(q.get("after", "0")).isdigit() else 0))
                if url.path == "/api/eraser":
                    return self._json(eraser_status())
                if url.path == "/api/models":
                    return self._json(models_held())
                if url.path == "/api/optional":
                    return self._json(optional_status())
                if url.path == "/api/comfy":
                    if q.get("progress") == "1":
                        return self._json({"busy": _comfy["busy"], "stage": _comfy["stage"],
                                           "seconds": round(time.time() - _comfy["since"]) if _comfy["busy"] else 0})
                    return self._json(comfy_status(probe=q.get("probe") == "1"))
                if url.path == "/api/fetching":
                    return self._json(dict(_fetch))
                if url.path == "/api/export":
                    return self._json(dict(_export))
                if url.path == "/api/recover/list":
                    return self._json(recover_list())
                if url.path == "/api/recover/get":
                    data = recover_get(q.get("rel", ""), q.get("kind", ""))
                    if data is None:
                        return self._text(404, "Nothing is kept for that.")
                    return self._send(200, data, "image/png" if q.get("kind") == "mask" else "text/plain; charset=utf-8")
                if url.path == "/api/sizes":
                    return self._json({"sizes": picture_sizes(q.get("sub") == "1", q.get("skip", ""))})
                if url.path == "/api/taglists":
                    return self._json(taglists_status())
                if url.path == "/api/know":
                    return self._json(know_status())
                if url.path == "/api/know/read":
                    data = know_read(q.get("id", ""), q.get("path", ""))
                    if data is None:
                        return self._text(404, "That file is not there.")
                    return self._send(200, data, "text/plain; charset=utf-8")
                if url.path == "/api/tokens":
                    data = tokens_read(q.get("kind", ""))
                    if data is None:
                        return self._text(404, "That vocabulary is not on this computer.")
                    return self._send(200, data, "text/plain; charset=utf-8")
                if url.path == "/api/taglist":
                    data = taglist_read(q.get("id", ""), q.get("path", ""))
                    if data is None:
                        return self._text(404, "That tag list is not there.")
                    return self._send(200, data, "text/plain; charset=utf-8")
                if url.path == "/api/list":
                    texts = [text_ext(t) for t in q.get("texts", "").split(",") if t][:8]
                    return self._json({"folder": _state["folder"], "entries": list_folder(q.get("sub") == "1", texts, q.get("skip", ""))})
                if url.path == "/api/ls":
                    return self._json({"names": list_names(q.get("dir", ""))})
                if url.path == "/api/text":
                    return self._json(read_text(q.get("rel", ""), q.get("ext", "")))
                if url.path == "/api/texts":
                    texts = [text_ext(t) for t in q.get("exts", "").split(",") if t][:8]
                    return self._json({"texts": read_all_texts(q.get("sub") == "1", texts, q.get("skip", ""))})
                if url.path == "/api/file":
                    full = inside(q.get("rel", ""), masks=True)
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
        self._suffix()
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
                    got = pick_path(q.get("start", ""), q.get("what", "dataset"))
                    return self._json({"unavailable": True} if got is None else {"cancelled": True} if got == "" else {"path": got})
                if url.path == "/api/sam/use":
                    self._body()
                    return self._json(sam_use(q.get("folder", ""), q.get("model", "")))
                if url.path == "/api/sam/setup":
                    self._body()
                    return self._json(setup_start(q.get("model", "")))
                if url.path == "/api/sam/remove":
                    self._body()
                    return self._json(own_remove())
                if url.path == "/api/sam/cancel":
                    self._body()
                    setup_cancel()
                    return self._json(sam_status())
                if url.path == "/api/tagger/use":
                    self._body()
                    return self._json(tag_use(q.get("folder", ""), q.get("model", "")))
                if url.path == "/api/tagger/setup":
                    self._body()
                    return self._json(tag_setup_start(q.get("model", ""), q.get("get", "")))
                if url.path == "/api/tagger/pick":
                    self._body()
                    return self._json(tag_pick(q.get("id", "")))
                if url.path == "/api/tagger/remove":
                    self._body()
                    return self._json(tag_remove(q.get("id", "")))
                if url.path == "/api/tagger/cancel":
                    self._body()
                    tag_cancel()
                    return self._json(tag_status())
                if url.path == "/api/eraser/setup":
                    self._body()
                    return self._json(eraser_setup_start())
                if url.path == "/api/eraser/cancel":
                    self._body()
                    tag_cancel()
                    return self._json(eraser_status())
                if url.path == "/api/eraser/remove":
                    self._body()
                    return self._json(eraser_remove())
                if url.path == "/api/erase":                 # a picture and a mask in, the picture with those places filled out
                    code, ctype, out = erase_call(self._body(), int(q.get("grow", 6) or 0), int(q.get("level", 6) or 6))
                    return self._send(code, out, ctype)
                if url.path == "/api/reveal":                # show one of the open folder's files in the file manager
                    self._body()
                    if self.client_address[0] not in ("127.0.0.1", "::1", "::ffff:127.0.0.1"):
                        return self._text(403, "The file manager opens on the computer the server runs on, so this "
                                               "works only from that computer.")
                    if q.get("ext"):
                        folder, name, _ = text_path(q.get("rel", ""), q["ext"])
                        return self._json(reveal(os.path.join(folder, name)))
                    return self._json(reveal(inside(q.get("rel", ""), masks=True)))
                if url.path == "/api/comfy/use":
                    return self._json(comfy_use(self._body()))
                if url.path == "/api/comfy/stop":
                    self._body()
                    _comfy["stop"] = True
                    return self._json({"ok": True})
                if url.path == "/api/generate":              # a picture, a mask and a prompt in; ComfyUI's filling out
                    out, note = comfy_generate(self._body())
                    self.send_response(200)
                    self.send_header("Content-Type", "image/png")
                    self.send_header("Content-Length", str(len(out)))
                    self.send_header("X-MS-Note", note.encode("ascii", "replace").decode())
                    self.send_header("Cache-Control", "no-store")
                    self.end_headers()
                    return self.wfile.write(out)
                if url.path == "/api/replace":
                    return self._json({"name": replace_image(q.get("rel", ""), self._body(), q.get("backup") == "1", q.get("bakdir", ""))})
                if url.path == "/api/export":
                    want = json.loads(self._body().decode("utf-8") or "{}")
                    return self._json(export_dataset(want.get("dest", ""), want.get("where", ""), want.get("name", ""), bool(want.get("sub")),
                                                     [text_ext(t) for t in want.get("texts", [])], str(want.get("skip", "")), q.get("force") == "1",
                                                     flat=bool(want.get("flat")), fill=bool(want.get("fill")), remake=want.get("remake")))
                if url.path == "/api/export/put":
                    return self._json(export_put(q.get("rel", ""), q.get("what", ""), self._body()))
                if url.path == "/api/recover/put":
                    return self._json(recover_put(q.get("rel", ""), q.get("kind", ""), self._body()))
                if url.path == "/api/recover/del":
                    self._body()
                    return self._json(recover_del(q.get("rel", ""), q.get("kind", "")))
                if url.path == "/api/recover/clear":
                    self._body()
                    return self._json(recover_clear())
                if url.path == "/api/tokens/get":
                    self._body()
                    return self._json(tokens_get())
                if url.path == "/api/taglist/get":
                    self._body()
                    return self._json(taglist_get(q.get("id", "")))
                if url.path == "/api/taglist/remove":
                    self._body()
                    return self._json(taglist_remove(q.get("id", "")))
                if url.path == "/api/know/get":
                    self._body()
                    return self._json(know_get(q.get("id", "")))
                if url.path == "/api/know/remove":
                    self._body()
                    return self._json(know_remove(q.get("id", "")))
                if url.path == "/api/captioner/use":
                    return self._json(cap_use(self._body()))
                if url.path == "/api/captioner/setup":
                    self._body()
                    return self._json(cap_setup_start(q.get("version", "")))
                if url.path == "/api/captioner/versions":
                    self._body()
                    return self._json(cap_versions())
                if url.path == "/api/captioner/cancel":
                    self._body()
                    cap_cancel()
                    return self._json(cap_status())
                if url.path == "/api/captioner/remove":
                    self._body()
                    return self._json(cap_remove())
                if url.path == "/api/captioner/unload":      # let go of the model, to free the graphics card
                    self._body()
                    cap_stop()
                    return self._json(cap_status())
                if url.path == "/api/models/unload":         # let go of one helper's model, or of them all
                    self._body()
                    return self._json(models_unload(q.get("which", "")))
                if url.path == "/api/caption/stop":          # Stop: let go of the caption being written
                    self._body()
                    return self._json(cap_caption_stop(q.get("run", "")))
                if url.path == "/api/caption":               # a picture and its instructions in, a caption out
                    return self._json(cap_caption(self._body()))
                if url.path == "/api/tag":                   # a picture in, the tagger's tags for it out
                    body = self._body()
                    if not body:
                        return self._text(400, "Send the picture as the request body.")
                    code, ctype, out = tag_call("/tag?floor=" + str(float(q.get("floor", 0.05) or 0.05)), body)
                    return self._send(code, out, ctype)
                if url.path == "/api/open":
                    return self._json({"folder": set_folder(q.get("path", ""))})
                if url.path == "/api/settings":
                    write_settings(self._body())
                    return self._json({"ok": True})
                if url.path == "/api/unmask":
                    self._body()
                    return self._json({"kept": delete_mask(q.get("rel", ""), q.get("backup") == "1", q.get("bakdir", ""))})
                if url.path == "/api/text":
                    return self._json(write_text(q.get("rel", ""), q.get("ext", ""), self._body(), q.get("backup") == "1", q.get("bakdir", "")))
                if url.path == "/api/deflate":               # the page asks for a PNG's data to be packed at a chosen level
                    level = max(1, min(9, int(q.get("level", "6") or 6)))
                    return self._send(200, zlib.compress(self._body(), level), "application/octet-stream")
                if url.path == "/api/new":
                    return self._json(new_file(q.get("rel", ""), self._body()))
                if url.path == "/api/discard":
                    self._body()
                    return self._json(discard_file(q.get("rel", "")))
                if url.path == "/api/move":
                    self._body()
                    return self._json(move_file(q.get("from", ""), q.get("to", "")))
                if url.path == "/api/mask":
                    return self._json({"mask": write_mask(q.get("rel", ""), self._body(), q.get("backup") == "1", q.get("bakdir", ""))})
                return self._text(404, "Not found")
            if not sam_call:
                return self._text(404, "Not found")
            body = self._body()
            if not body:
                return self._text(400, "Send the picture as the request body.", cors=True)
            code, ctype, out = worker_call(url.path + ("?" + url.query if url.query else ""), body)
            self._send(code, out, ctype, cors=True)
        except ValueError as e:
            self._text(400, str(e), cors=sam_call)
        except SamError as e:                        # SAM is not set up, or its helper could not start
            self._text(503, str(e), cors=sam_call)
        except Exception as e:                       # the page shows this text to the user
            import traceback
            traceback.print_exc()
            self._text(500, f"{type(e).__name__}: {e}", cors=sam_call)


def main():
    p = argparse.ArgumentParser(description="Datasetup's local server: folder access for any browser, and SAM.")
    p.add_argument("--folder", default="", help="the dataset folder to edit (for browsers that cannot open one)")
    p.add_argument("--sam", default="", help="the folder of a program that already runs SAM 3.1 (ComfyUI, Fizgig, ...): "
                   "its Python and model file are used. Only applies until a choice is saved from the page")
    p.add_argument("--fizgig", default="", help="the same as --sam (the older name)")
    p.add_argument("--sam-module", default="", help="a Python file with load(model_path) for another SAM install")
    p.add_argument("--model", default="", help="path to the SAM model file (with --sam-module, the adapter's model)")
    p.add_argument("--test-sam", action="store_true", help=argparse.SUPPRESS)   # for the automated checks
    p.add_argument("--host", default="127.0.0.1")
    p.add_argument("--port", type=int, default=8765)
    p.add_argument("--open", action="store_true", help="open the page in the default browser")
    p.add_argument("--keep-running", action="store_true", help="do not stop when the last Datasetup page closes")
    p.add_argument("--mock", action="store_true", help="no model: SAM calls return a fixed shape, for testing")
    args = p.parse_args()
    _state["args"] = args
    if args.sam_module and not os.path.isfile(args.sam_module):
        sys.exit(f"The adapter file was not found: {args.sam_module}")
    first = args.sam or args.fizgig
    if first and not args.sam_module and not args.mock and not os.path.isfile(SAM_FILE):
        cfg = {"folder": os.path.abspath(first), "model": os.path.abspath(args.model) if args.model else ""}
        save_sam_config(cfg)                  # a folder given on the command line is the starting choice
    atexit.register(worker_stop)
    atexit.register(tag_stop)
    atexit.register(cap_stop)
    threading.Thread(target=worker_keepalive, daemon=True).start()
    if args.folder:
        try:
            set_folder(args.folder)
        except ValueError as e:
            sys.exit(str(e))

    httpd = ThreadingHTTPServer((args.host, args.port), Handler)
    url = f"http://{args.host}:{args.port}/"
    print(f"Datasetup is at {url}   (Ctrl+C to stop)", flush=True)
    print(f"Folder: {_state['folder'] or 'none yet - choose it with Open folder in the page'}", flush=True)
    e = effective()
    print("SAM: " + (f"on ({e['source']}); the model loads the first time the page asks for a mask" if e["ready"]
                     else "not set up yet - in the page: Settings > Set up SAM"), flush=True)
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
        print("It stops by itself when you close Datasetup in the browser.", flush=True)
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\nStopped.")
    httpd.server_close()
    worker_stop()
    tag_stop()
    cap_stop()


if __name__ == "__main__":
    main()
