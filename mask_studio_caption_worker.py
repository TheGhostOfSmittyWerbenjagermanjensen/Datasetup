# SPDX-License-Identifier: MIT
"""Mask Studio's caption worker: the process that holds a vision-language model for writing captions.

Mask Studio's server starts this file with the Python of a program that has llama-cpp-python (for example a
ComfyUI that runs GGUF language models), and sends it one picture and its instructions at a time. Keeping the model
in a process of its own means the server itself needs nothing installed.

It loads a GGUF model and the matching projector file (the "mmproj", which lets the model see pictures). How that is
done differs between versions of llama-cpp-python, so this file looks at the installed one and uses what it has,
as its README describes:

    a chat handler the user named        Llama(model_path=..., chat_handler=ThatHandler(...))
    else one that suits the model        the same, with a handler guessed from the model's file name
    else, in newer versions              Llama(model_path=..., mmproj_path=...): the model's own chat template.
                                         If that template turns out not to place the picture, the generic
                                         handler is tried once instead
    else, in older versions              the generic handler

It is started by the server, not by hand:

    python mask_studio_caption_worker.py --model model.gguf --mmproj mmproj.gguf [--handler Name] [--ctx 8192]
                                         [--think on|off] [--opts '{"n_batch": 1024, "flash": "on", ...}']
    python mask_studio_caption_worker.py --mock

It prints one line, "READY <port>", and then answers on 127.0.0.1:<port> only, and only requests that carry the
token the server gave it (environment variable MASK_STUDIO_WORKER_TOKEN):

    GET  /info                    what is loaded, what it is doing now, and the chat handlers this Python offers
    GET  /v1/models               the one model, in the form OpenAI-style servers use
    POST /v1/chat/completions     an OpenAI-style request without streaming -> an OpenAI-style answer

The server asks /info every few seconds. When nothing has been heard from it for a while, this worker stops too.
"""
import argparse
import inspect
import json
import os
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse

MAX_BODY = 96 * 1024 * 1024
TOKEN = os.environ.get("MASK_STUDIO_WORKER_TOKEN", "")
QUIET = 60                               # seconds without a word from the server before this worker stops
_lock = threading.Lock()                 # one request on the model at a time
_state = {"llm": None, "args": None, "stage": "waiting", "since": time.time(), "heard": time.monotonic(), "busy": 0,
          "how": ""}
# Which chat handler suits which model, for versions of llama-cpp-python that need one named. Looked for in the
# model's file name, the first that matches; the names are those in llama-cpp-python's README.
GUESSES = (("qwen3.5", "Qwen35ChatHandler"), ("qwen3.6", "Qwen35ChatHandler"), ("qwen3", "Qwen3VLChatHandler"),
           ("qwen2", "Qwen25VLChatHandler"), ("gemma-4", "Gemma4ChatHandler"), ("gemma4", "Gemma4ChatHandler"),
           ("gemma-3", "Gemma3ChatHandler"), ("gemma3", "Gemma3ChatHandler"), ("minicpm-v-4.5", "MiniCPMv45ChatHandler"),
           ("minicpm-v-4_5", "MiniCPMv45ChatHandler"), ("minicpm", "MiniCPMv26ChatHandler"), ("glm-4.6", "GLM46VChatHandler"),
           ("glm-4.1", "GLM41VChatHandler"), ("lfm2.5", "LFM25VLChatHandler"), ("lfm2", "LFM2VLChatHandler"),
           ("moondream", "MoondreamChatHandler"), ("nanollava", "NanoLlavaChatHandler"),
           ("llava-v1.6", "Llava16ChatHandler"), ("llava-1.6", "Llava16ChatHandler"), ("llava", "Llava15ChatHandler"))
GENERIC = ("MTMDChatHandler", "GenericMTMDChatHandler")
# What a request may set, beyond the messages. Only those the installed llama-cpp-python knows are passed on.
SAMPLING = ("max_tokens", "temperature", "top_p", "top_k", "min_p", "typical_p", "repeat_penalty", "presence_penalty",
            "frequency_penalty", "seed", "stop", "mirostat_mode", "mirostat_tau", "mirostat_eta")


def say(text):
    try:
        print(text, file=sys.stderr, flush=True)
    except Exception:
        pass


def stage(text):
    _state["stage"], _state["since"] = text, time.time()
    say(text)


def handlers():
    """The chat handlers for pictures that the installed llama-cpp-python has: {name: class}."""
    out = {}
    try:
        from llama_cpp import llama_chat_format as fmt
    except Exception:
        return out
    for name in dir(fmt):
        cls = getattr(fmt, name)
        if not (inspect.isclass(cls) and name.endswith("ChatHandler")):
            continue
        try:
            params = inspect.signature(cls.__init__).parameters
        except (TypeError, ValueError):
            continue
        if "clip_model_path" in params or "mmproj_path" in params:
            out[name] = cls
    return out


def find_nvidia():
    """Let llama.cpp find NVIDIA's libraries where pip puts them (site-packages/nvidia/...), as Mask Studio's own
    set-up installs them. Harmless when there are none."""
    import glob
    import site
    roots = [os.path.join(d, "nvidia") for d in site.getsitepackages() if os.path.isdir(os.path.join(d, "nvidia"))]
    if sys.platform == "win32":
        for root in roots:
            for d in glob.glob(os.path.join(root, "*", "bin")):
                try:
                    os.add_dll_directory(d)
                    os.environ["PATH"] = d + os.pathsep + os.environ.get("PATH", "")
                except OSError:
                    pass
    elif sys.platform.startswith("linux"):
        import ctypes
        for name in ("libcudart.so.*", "libcublasLt.so.*", "libcublas.so.*", "libnccl.so.*"):   # each before what needs it
            for root in roots:
                for lib in sorted(glob.glob(os.path.join(root, "*", "lib", name))):
                    try:
                        ctypes.CDLL(lib, mode=ctypes.RTLD_GLOBAL)
                    except OSError:
                        pass


def think_args(params, think):
    """How a handler or Llama() is told to let the model think or not, if this version can be told at all."""
    if think not in ("on", "off"):
        return {}
    want = think == "on"
    if "enable_thinking" in params:
        return {"enable_thinking": want}
    if "extra_template_arguments" in params:
        return {"extra_template_arguments": {"enable_thinking": want}}
    return {}


def make_handler(cls, mmproj, think):
    params = inspect.signature(cls.__init__).parameters
    key = "mmproj_path" if "mmproj_path" in params else "clip_model_path"
    return cls(**{key: mmproj}, **({"verbose": False} if "verbose" in params else {}), **think_args(params, think))


def load_options(takes, opts):
    """The loading choices from the page, as arguments this version of Llama() accepts."""
    out = {}
    for key, name in (("batch", "n_batch"), ("threads", "n_threads"), ("main_gpu", "main_gpu")):
        if isinstance(opts.get(key), int) and opts[key] > 0 and name in takes:
            out[name] = opts[key]
    for key, name in (("mlock", "use_mlock"), ("kqv", "offload_kqv")):
        if isinstance(opts.get(key), bool) and name in takes:
            out[name] = opts[key]
    if opts.get("mmap") in ("on", "off") and "use_mmap" in takes:
        out["use_mmap"] = opts["mmap"] == "on"
    if opts.get("flash") in ("on", "off"):
        on = opts["flash"] == "on"
        if "flash_attn" in takes:
            out["flash_attn"] = on
        elif "flash_attn_type" in takes:           # an enumeration there: automatic -1, off 0, on 1
            kind = type(takes["flash_attn_type"].default)
            try:
                out["flash_attn_type"] = kind(1 if on else 0)
            except Exception:
                out["flash_attn_type"] = 1 if on else 0
    return out


class MockModel:
    """Stands in for the model with --mock: its "caption" repeats what it was sent, so the checks can see it."""

    def create_chat_completion(self, messages=None, max_tokens=None, temperature=None, top_p=None, top_k=None, min_p=None,
                               typical_p=None, repeat_penalty=None, presence_penalty=None, frequency_penalty=None,
                               seed=None, stop=None, mirostat_mode=None, mirostat_tau=None, mirostat_eta=None):
        given = {k: v for k, v in locals().items() if k not in ("self", "messages") and v is not None}
        self.last = given
        system = " ".join(m["content"] for m in messages if m["role"] == "system" and isinstance(m["content"], str))
        text, pictures = [], 0
        for m in messages:
            if m["role"] == "user":
                for part in (m["content"] if isinstance(m["content"], list) else [{"type": "text", "text": m["content"]}]):
                    if part.get("type") == "text":
                        text.append(part["text"])
                    elif part.get("type") == "image_url":
                        pictures += 1
        body = f"<think>pondering</think>A stand-in caption. System: {system} | User: {' '.join(text)} | pictures: {pictures}"
        if "echo settings" in system:
            body += " | settings: " + json.dumps(given, sort_keys=True) + " | think: " + (_state["args"].think or "auto") \
                    + " | opts: " + (_state["args"].opts or "{}")
        return {"choices": [{"message": {"role": "assistant", "content": body}, "finish_reason": "stop"}],
                "usage": {"completion_tokens": 12}}


def model(fallback=False):
    """The loaded model: read from disk the first time it is needed, then kept. `fallback` loads it again with the
    generic chat handler, after the model's own template did not work."""
    if _state["llm"] is not None and not fallback:
        return _state["llm"]
    args = _state["args"]
    if args.mock:
        _state["llm"], _state["how"] = MockModel(), "stand-in"
        _state["stage"] = "ready"
        return _state["llm"]
    stage("starting llama-cpp-python")
    find_nvidia()
    import llama_cpp
    from llama_cpp import Llama
    have = handlers()
    takes = inspect.signature(Llama.__init__).parameters
    try:
        opts = json.loads(args.opts or "{}")
    except ValueError:
        opts = {}
    common = {"model_path": args.model, "n_ctx": args.ctx, "n_gpu_layers": args.gpu_layers, "verbose": False}
    common.update(load_options(takes, opts))
    name = args.handler
    if name and name not in have:
        raise ValueError(f"This llama-cpp-python has no chat handler named {name}. It has: {', '.join(sorted(have)) or 'none'}.")
    if not name:
        low = os.path.basename(args.model).lower()
        name = next((h for key, h in GUESSES if key in low and h in have), "")
        if not name and (fallback or "mmproj_path" not in takes):
            name = next((h for h in GENERIC if h in have), "")
            if not name:
                raise ValueError("This llama-cpp-python needs a chat handler chosen for the model, and none could be "
                                 "told from the file name. Choose one under Chat handler.")
    if fallback and _state["llm"] is not None:
        old, _state["llm"] = _state["llm"], None
        try:
            old.close()
        except Exception:
            pass
    stage(f"loading the model from {args.model}" + (f" with {name}" if name else ""))
    if name:
        llm = Llama(chat_handler=make_handler(have[name], args.mmproj, args.think), **common)
        _state["how"] = name
    else:
        extra = think_args({"extra_template_arguments": 1}, args.think)
        if extra and "chat_handler_kwargs" in takes:
            common["chat_handler_kwargs"] = extra
        llm = Llama(mmproj_path=args.mmproj, **common)
        _state["how"] = "the model's own chat template"
    _state["llm"] = llm
    stage(f"ready ({_state['how']}; llama-cpp-python {getattr(llama_cpp, '__version__', '?')})")
    return llm


def answer(req):
    """One chat completion. Settings this version of llama-cpp-python does not know are left out."""
    llm = model()
    takes = inspect.signature(llm.create_chat_completion).parameters
    keep = {k: req[k] for k in SAMPLING if req.get(k) is not None and k in takes}
    messages = req.get("messages") or []
    try:
        return llm.create_chat_completion(messages=messages, **keep)
    except Exception as e:
        own = _state["how"] == "the model's own chat template"
        if not (own and "media marker" in str(e)):
            raise
        say("The model's own chat template did not place the picture; loading it again with the generic handler.")
        return model(fallback=True).create_chat_completion(messages=messages, **keep)


class Handler(BaseHTTPRequestHandler):
    server_version = "MaskStudioCaptionWorker/1.0"

    def log_message(self, fmt, *a):
        pass

    def _send(self, code, body, ctype="application/json"):
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _error(self, code, msg):
        self._send(code, json.dumps({"error": {"message": msg}}).encode("utf-8"))

    def _allowed(self):
        import secrets
        given = self.headers.get("X-Worker-Token", "") or self.headers.get("Authorization", "")[7:]
        return bool(TOKEN) and secrets.compare_digest(given, TOKEN)

    def do_GET(self):
        if not self._allowed():
            return self._error(403, "Not allowed.")
        _state["heard"] = time.monotonic()
        path = urlparse(self.path).path
        if path == "/info":
            info = {"loaded": _state["llm"] is not None, "stage": _state["stage"], "how": _state["how"],
                    "seconds": round(time.time() - _state["since"]), "busy": _state["busy"] > 0}
            return self._send(200, json.dumps(info).encode())
        if path == "/v1/models":
            args = _state["args"]
            name = "stand-in" if args.mock else os.path.basename(args.model)
            return self._send(200, json.dumps({"object": "list", "data": [{"id": name, "object": "model"}]}).encode())
        self._error(404, "Not found")

    def do_POST(self):
        if not self._allowed():
            return self._error(403, "Not allowed.")
        _state["heard"] = time.monotonic()
        _state["busy"] += 1
        try:
            if urlparse(self.path).path != "/v1/chat/completions":
                return self._error(404, "Not found")
            n = int(self.headers.get("Content-Length", "0") or 0)
            if n <= 0 or n > MAX_BODY:
                return self._error(400, "The request is empty or too large.")
            req = json.loads(self.rfile.read(n))
            with _lock:
                out = answer(req)
            self._send(200, json.dumps(out).encode("utf-8"))
        except ValueError as e:
            if _state["llm"] is None:
                _state["stage"] = f"could not load: {e}"[:300]
            self._error(400, str(e))
        except Exception as e:                       # the page shows this text to the user
            import traceback
            say(traceback.format_exc())
            if _state["llm"] is None:
                _state["stage"] = f"could not load: {type(e).__name__}: {e}"[:300]
            self._error(500, f"{type(e).__name__}: {e}")
        finally:
            _state["busy"] -= 1
            _state["heard"] = time.monotonic()


def watch_parent():
    while True:
        time.sleep(5)
        if _state["busy"] <= 0 and time.monotonic() - _state["heard"] > QUIET:
            say("The server has gone quiet: stopping.")
            os._exit(0)


def main():
    p = argparse.ArgumentParser(description="Mask Studio's caption worker (started by mask_studio_server.py).")
    p.add_argument("--model", default="", help="path to the model's .gguf file")
    p.add_argument("--mmproj", default="", help="path to its projector (mmproj) .gguf file")
    p.add_argument("--handler", default="", help="the name of a llama-cpp-python chat handler, when one must be named")
    p.add_argument("--ctx", type=int, default=8192, help="context length in tokens")
    p.add_argument("--gpu-layers", type=int, default=-1, help="layers to put on the graphics card; -1 for all")
    p.add_argument("--think", default="", help="on or off: let the model think before answering, where it can be told")
    p.add_argument("--opts", default="", help="more loading choices, as JSON: batch, threads, main_gpu, mlock, kqv, mmap, flash")
    p.add_argument("--mock", action="store_true", help="no model: answer with what was sent, for testing")
    p.add_argument("--list-handlers", action="store_true", help="print the chat handlers this Python has, and stop")
    args = p.parse_args()
    _state["args"] = args
    if args.list_handlers:
        try:
            import llama_cpp
            from llama_cpp import Llama
            out = {"version": getattr(llama_cpp, "__version__", "?"), "handlers": sorted(handlers()),
                   "own_template": "mmproj_path" in inspect.signature(Llama.__init__).parameters}
        except Exception as e:
            out = {"error": f"{type(e).__name__}: {e}"}
        print("PROBE " + json.dumps(out))
        return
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
