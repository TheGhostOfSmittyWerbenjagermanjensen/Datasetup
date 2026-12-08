# SPDX-License-Identifier: MIT
"""Mask Studio's caption worker: the process that holds a vision-language model for writing captions.

Mask Studio's server starts this file with the Python of a program that has llama-cpp-python (for example a
ComfyUI that runs GGUF language models), and sends it one picture and its instructions at a time. Keeping the model
in a process of its own means the server itself needs nothing installed.

It loads a GGUF model and the matching projector file (the "mmproj", which lets the model see pictures). How that is
done differs between versions of llama-cpp-python, so this file looks at the installed one and uses what it has,
as its README describes:

    newer versions (JamePeng's builds)   Llama(model_path=..., mmproj_path=...): the model's own chat template is used
    older versions                       Llama(model_path=..., chat_handler=SomeChatHandler(clip_model_path=...)):
                                         the handler has to suit the model, and is guessed from the file name
    either, when the user names one      the chat handler of that name

It is started by the server, not by hand:

    python mask_studio_caption_worker.py --model model.gguf --mmproj mmproj.gguf [--handler Name] [--ctx 8192]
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
GENERIC = ("GenericMTMDChatHandler", "MTMDChatHandler")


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


def make_handler(cls, mmproj):
    params = inspect.signature(cls.__init__).parameters
    key = "mmproj_path" if "mmproj_path" in params else "clip_model_path"
    return cls(**{key: mmproj}, **({"verbose": False} if "verbose" in params else {}))


class MockModel:
    """Stands in for the model with --mock: its "caption" repeats what it was sent, so the checks can see it."""

    def create_chat_completion(self, messages=None, **kw):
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
        return {"choices": [{"message": {"role": "assistant", "content": body}, "finish_reason": "stop"}],
                "usage": {"completion_tokens": 12}}


def model():
    """The loaded model: read from disk the first time it is needed, then kept."""
    if _state["llm"] is not None:
        return _state["llm"]
    args = _state["args"]
    if args.mock:
        _state["llm"], _state["how"] = MockModel(), "stand-in"
        _state["stage"] = "ready"
        return _state["llm"]
    stage("starting llama-cpp-python")
    import llama_cpp
    from llama_cpp import Llama
    have = handlers()
    takes = inspect.signature(Llama.__init__).parameters
    common = {"model_path": args.model, "n_ctx": args.ctx, "n_gpu_layers": args.gpu_layers, "verbose": False}
    name = args.handler
    if name and name not in have:
        raise ValueError(f"This llama-cpp-python has no chat handler named {name}. It has: {', '.join(sorted(have)) or 'none'}.")
    if not name and "mmproj_path" not in takes:           # an older version: a handler must be named, so guess it
        low = os.path.basename(args.model).lower()
        name = next((h for key, h in GUESSES if key in low and h in have), "") or next((h for h in GENERIC if h in have), "")
        if not name:
            raise ValueError("This llama-cpp-python needs a chat handler chosen for the model, and none could be told "
                             "from the file name. Choose one under Chat handler.")
    stage(f"loading the model from {args.model}" + (f" with {name}" if name else ""))
    if name:
        llm = Llama(chat_handler=make_handler(have[name], args.mmproj), **common)
        _state["how"] = name
    else:
        llm = Llama(mmproj_path=args.mmproj, **common)
        _state["how"] = "the model's own chat template"
    _state["llm"] = llm
    stage(f"ready ({_state['how']}; llama-cpp-python {getattr(llama_cpp, '__version__', '?')})")
    return llm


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
            keep = {k: req[k] for k in ("max_tokens", "temperature", "top_p", "stop", "seed") if req.get(k) is not None}
            with _lock:
                out = model().create_chat_completion(messages=req.get("messages") or [], **keep)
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
