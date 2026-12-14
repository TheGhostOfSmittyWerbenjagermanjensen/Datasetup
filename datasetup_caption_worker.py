# SPDX-License-Identifier: MIT
"""Datasetup's caption worker: the process that holds a vision-language model for writing captions.

Datasetup's server starts this file with the Python of a program that has llama-cpp-python (for example a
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

It can instead load a model kept as safetensors files (a folder as published on Hugging Face), with PyTorch and
the transformers library, in the way transformers documents for image-text-to-text models: AutoProcessor and
AutoModelForImageTextToText, the model's own chat template, then generate(). Code that a model's folder brings
along is never run (trust_remote_code stays off), so models that need their own code are not supported.

It is started by the server, not by hand:

    python datasetup_caption_worker.py --model model.gguf --mmproj mmproj.gguf [--handler Name] [--ctx 16384]
                                         [--think on|off] [--opts '{"n_batch": 1024, "flash": "on", ...}']
    python datasetup_caption_worker.py --hf model_folder [--device cuda|cpu|mps] [--dtype float16|bfloat16|float32]
    python datasetup_caption_worker.py --mock

It prints one line, "READY <port>", and then answers on 127.0.0.1:<port> only, and only requests that carry the
token the server gave it (environment variable DATASETUP_WORKER_TOKEN):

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
TOKEN = os.environ.get("DATASETUP_WORKER_TOKEN", "")
QUIET = 60                               # seconds without a word from the server before this worker stops
_lock = threading.Lock()                 # one request on the model at a time
_state = {"llm": None, "args": None, "stage": "waiting", "since": time.time(), "heard": time.monotonic(), "busy": 0,
          "how": "", "nvidia": []}
# Which chat handler suits which model, for versions of llama-cpp-python that need one named. Looked for in the
# model's file name, the first that matches; the names are those in llama-cpp-python's README.
GUESSES = (("qwen3.5", "Qwen35ChatHandler"), ("qwen3.6", "Qwen35ChatHandler"), ("qwen3.8", "GenericMTMDChatHandler"),
           ("qwen3", "Qwen3VLChatHandler"),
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
        params = handler_params(cls)
        if "clip_model_path" in params or "mmproj_path" in params:
            out[name] = cls
    return out


def handler_params(cls):
    """What a chat handler can be given: its own arguments and, as newer handlers pass the rest on, its parents'."""
    out = {}
    for k in getattr(cls, "__mro__", (cls,)):
        if k is object:
            continue
        try:
            for name, p in inspect.signature(k.__init__).parameters.items():
                out.setdefault(name, p)
        except (TypeError, ValueError):
            pass
    return out


def find_nvidia():
    """Let llama.cpp find NVIDIA's libraries where pip puts them (site-packages/nvidia/...), as Datasetup's own
    set-up installs them. Harmless when there are none."""
    import glob
    import site
    roots = [os.path.join(d, "nvidia") for d in site.getsitepackages() if os.path.isdir(os.path.join(d, "nvidia"))]
    if sys.platform == "win32":
        for root in roots:                             # every folder under it that holds libraries, wherever a version puts them
            for d in sorted({os.path.dirname(f) for f in glob.glob(os.path.join(root, "**", "*.dll"), recursive=True)}):
                try:
                    os.add_dll_directory(d)
                    os.environ["PATH"] = d + os.pathsep + os.environ.get("PATH", "")
                    _state["nvidia"].append(d)
                except OSError:
                    pass
        # Loaded here by their full paths, each before what needs it: llama.cpp's graphics-card part then finds them
        # already in the process, whatever way Windows would have searched for them.
        import ctypes
        for pattern in ("cudart64_*.dll", "cublasLt64_*.dll", "cublas64_*.dll"):
            for d in _state["nvidia"]:
                for lib in sorted(glob.glob(os.path.join(d, pattern))):
                    try:
                        ctypes.WinDLL(lib)
                    except OSError as e:
                        say(f"{os.path.basename(lib)} could not be loaded: {e}")
    elif sys.platform.startswith("linux"):
        import ctypes
        for name in ("libcudart.so.*", "libcublasLt.so.*", "libcublas.so.*", "libnccl.so.*"):   # each before what needs it
            for root in roots:
                for lib in sorted(glob.glob(os.path.join(root, "*", "lib", name))):
                    try:
                        if os.path.dirname(lib) not in _state["nvidia"]:
                            _state["nvidia"].append(os.path.dirname(lib))
                        ctypes.CDLL(lib, mode=ctypes.RTLD_GLOBAL)
                    except OSError:
                        pass


def gpu_look(llama_cpp):
    """What llama.cpp can run on, once its backends are loaded. -> (the devices it names, whether a graphics card is
    among them or None when that cannot be told, lines saying what there is to say about a missing one)."""
    import ctypes
    seen, found, lines = [], None, []
    try:
        from llama_cpp import _ggml as g
        for i in range(int(g.ggml_backend_dev_count())):
            dev = g.ggml_backend_dev_get(i)
            name = (g.ggml_backend_dev_name(dev) or b"").decode("utf-8", "replace")
            what = (g.ggml_backend_dev_description(dev) or b"").decode("utf-8", "replace")
            free, total = ctypes.c_size_t(0), ctypes.c_size_t(0)
            try:
                g.ggml_backend_dev_memory(dev, ctypes.byref(free), ctypes.byref(total))
            except Exception:
                pass
            seen.append(f"{name} ({what}" + (f", {free.value / 2**30:.1f} of {total.value / 2**30:.1f} GB free" if total.value else "") + ")")
        found = any(not s.upper().startswith("CPU") for s in seen)
    except Exception as e:
        lines.append(f"The devices llama.cpp can run on could not be listed: {e}")
    if found:
        return seen, True, lines
    try:                                             # no graphics card among them: what is there, and does it load?
        lib = os.path.join(os.path.dirname(llama_cpp.__file__), "lib")
        parts = sorted(f for f in os.listdir(lib) if f.lower().startswith(("ggml-", "libggml-")) and "cpu" not in f.lower()
                       and not f.lower().startswith(("ggml-base", "libggml-base", "ggml-rpc", "libggml-rpc"))
                       and f.lower().endswith((".dll", ".so", ".dylib")))
        if not parts:
            lines.append("This llama-cpp-python is a build for the processor only: it has no graphics-card part.")
        for f in parts:
            try:
                (ctypes.WinDLL if sys.platform == "win32" else ctypes.CDLL)(os.path.join(lib, f))
                lines.append(f"{f} loads when asked for by itself, yet llama.cpp found no graphics card with it.")
            except OSError as e:
                lines.append(f"{f} does not load: {e}")
        why = missing_gpu_libraries()
        if why:
            lines.append(why)
        lines.append("NVIDIA's libraries were looked for in: " + ("; ".join(_state["nvidia"]) or "nowhere, as this Python has no nvidia folder in its site-packages"))
    except Exception as e:
        lines.append(f"The graphics-card parts could not be looked at: {e}")
    return seen, found, lines


def gpu_report(llama_cpp):
    """Say what gpu_look() found. -> whether a graphics card is among the devices."""
    seen, found, lines = gpu_look(llama_cpp)
    say("llama.cpp can run on: " + ("; ".join(seen) or "nothing it names"))
    for line in lines:
        say("  " + line)
    return found


def missing_gpu_libraries():
    """On Windows, with an NVIDIA build of llama-cpp-python: which of NVIDIA's libraries it needs cannot be loaded,
    in words for the user. "" when that cannot be told."""
    if sys.platform != "win32":
        return ""
    try:
        import ctypes
        import llama_cpp
        version = str(getattr(llama_cpp, "__version__", ""))
        if "+cu" not in version:
            return ""
        major = "13" if "+cu13" in version else "12"
        gone = []
        for name in (f"cudart64_{major}.dll", f"cublas64_{major}.dll", f"cublasLt64_{major}.dll"):
            try:
                ctypes.WinDLL(name)
            except OSError:
                gone.append(name)
        if gone:
            return ("NVIDIA's CUDA libraries could not be loaded (" + ", ".join(gone) + "). In Datasetup's own set-up, remove it "
                    "and set it up again; in another program's Python, that program has to have them installed.")
        return "NVIDIA's CUDA libraries load, so the graphics-card part of llama-cpp-python itself did not: turn on llama.cpp's own log to see why."
    except Exception:
        return ""


def think_args(params, think, effort=""):
    """How a handler or Llama() is told to let the model think or not, and how hard, if this version can be told at
    all. Off outranks an effort: a template that knows both refuses them together."""
    out = {}
    for_template = {"reasoning_effort": effort} if effort in ("low", "high", "xhigh") and think != "off" else {}
    if think in ("on", "off"):
        if "enable_thinking" in params:
            out["enable_thinking"] = think == "on"
        else:
            for_template["enable_thinking"] = think == "on"
    if for_template and "extra_template_arguments" in params:
        out["extra_template_arguments"] = for_template
    return out


def make_handler(cls, mmproj, think, image_tokens=0, loud=False, effort=""):
    params = handler_params(cls)
    key = "mmproj_path" if "mmproj_path" in params else "clip_model_path"
    picture = {"image_max_tokens": image_tokens} if image_tokens > 0 and "image_max_tokens" in params else {}
    return cls(**{key: mmproj}, **({"verbose": bool(loud)} if "verbose" in params else {}), **think_args(params, think, effort), **picture)


# Put before a model's own chat template when that template cannot place a picture. Such a template writes out the
# whole list a message with a picture is made of, brackets, quotes and all, and the model reads that around its
# picture. The preface turns each such message into plain text first: the picture's address on a line of its own,
# where llama-cpp-python then puts the picture, and the words after it.
PICTURE_PREFACE = (
    "{%- set dsu = namespace(msgs=[]) -%}"
    "{%- for m in messages -%}"
    "{%- if m['content'] is string or m['content'] is none or m['content'] is not iterable -%}{%- set dsu.msgs = dsu.msgs + [m] -%}"
    "{%- else -%}{%- set one = namespace(text='') -%}"
    "{%- for p in m['content'] -%}"
    "{%- if p is mapping and p.get('type') == 'image_url' -%}{%- set u = p['image_url'] -%}"
    "{%- set one.text = one.text + (u['url'] if u is mapping else u) + '\n' -%}"
    "{%- elif p is mapping and 'text' in p -%}{%- set one.text = one.text + p['text'] -%}"
    "{%- elif p is string -%}{%- set one.text = one.text + p -%}{%- endif -%}"
    "{%- endfor -%}{%- set dsu.msgs = dsu.msgs + [{'role': m['role'], 'content': one.text}] -%}{%- endif -%}"
    "{%- endfor -%}{%- set messages = dsu.msgs -%}")


def tidy_template(llm):
    """With the model's own chat template: try it on a message with a picture, and where it writes the message out as
    a list instead of placing the picture, put PICTURE_PREFACE before it. -> whether that was done."""
    handler = getattr(llm, "chat_handler", None)
    template = (getattr(llm, "metadata", None) or {}).get("tokenizer.chat_template")
    held = getattr(handler, "chat_format", "x")          # llama-cpp-python hands the handler the model's template, or none
    if handler is None or not template or held not in (None, template):
        return False                                 # no template to look at, or another was chosen
    from jinja2.sandbox import ImmutableSandboxedEnvironment
    try:
        from llama_cpp.llama_chat_format import Jinja2ChatFormatter as F
        env = ImmutableSandboxedEnvironment(trim_blocks=True, lstrip_blocks=True,
                                            extensions=[F.IgnoreGenerationTags, "jinja2.ext.loopcontrols"])
        env.filters["tojson"], env.globals["raise_exception"], env.globals["strftime_now"] = F.tojson, F.raise_exception, F.strftime_now
    except Exception:
        env = ImmutableSandboxedEnvironment(trim_blocks=True, lstrip_blocks=True)
    address, words = "data:image/png;base64,DSUPICTURE", "DSUWORDS"
    sample = [{"role": "system", "content": "DSURULES"},
              {"role": "user", "content": [{"type": "image_url", "image_url": {"url": address}}, {"type": "text", "text": words}]}]

    def written(text):
        return env.from_string(text).render(messages=sample, add_generation_prompt=True, bos_token="", eos_token="")
    try:
        plain = written(template)
    except Exception as e:
        say(f"The model's own chat template could not be tried on a sample message ({type(e).__name__}: {e}); it is left as it is.")
        return False
    if "'image_url'" not in plain and '"image_url"' not in plain and "'type'" not in plain:
        return False                                 # it places the picture itself
    try:
        better = written(PICTURE_PREFACE + template)
    except Exception as e:
        say(f"The model's own chat template writes a picture message out as a list, and the preface for that could not be used ({type(e).__name__}: {e}).")
        return False
    if better.count(address) != 1 or words not in better or "'type'" in better or "image_url" in better:
        say("The model's own chat template writes a picture message out as a list, and the preface for that did not put it right; "
            "choosing a chat handler by name may give a cleaner prompt.")
        return False
    handler.chat_format = PICTURE_PREFACE + template
    change = getattr(handler, "_change_chat_template", None)
    if callable(change):                             # the handler made its template ready when it was made: do so again
        change(handler.chat_format)
    return True


def stated_effort(template):
    """Some models (Qwen4 is one) are told how much to think by a line that opens the prompt, "Reasoning effort is
    set to high.", which their template writes itself. Some files carry a shortened template that writes that line
    only when no instructions are given, and has no switch for it: with instructions the model is told nothing and
    thinks or not as it happens. -> the level such a template names (the line then has to be put back by hand), or
    "" for a template that has a switch, or no such line at all."""
    import re
    if not template or "reasoning_effort" in template or "enable_thinking" in template:
        return ""
    m = re.search(r"Reasoning effort is set to ([a-z]+)\.", template)
    return m.group(1) if m else ""


def with_effort(messages, level, think, effort=""):
    """`messages` with the model's own effort line put back ahead of the instructions, as its full template has it:
    in a system message of its own, first. Off says "off", the word the full template uses; a chosen effort is said
    in place of the template's own."""
    if not level or not messages or messages[0].get("role") != "system" or "Reasoning effort is set to" in str(messages[0].get("content")):
        return messages
    return [{"role": "system", "content": f"Reasoning effort is set to {'off' if think == 'off' else effort or level}."}] + list(messages)


THINK_MARKS = ("<think>", "</think>")


def show_think_marks(llm):
    """Some models (Qwen4 is one) mark the end of their thinking with a control token, and llama-cpp-python leaves
    control tokens out of the text it returns: the thinking then runs straight into the caption with nothing between
    them. Where a thinking mark is such a token, the model's tokenizer is wrapped so that the mark is written out as
    text, which the page then takes away with the thinking before it. -> the marks that were hidden.
    (That the mark is a hidden token in Qwen4 is said in the Qwen4 chat example of JamePeng's llama-cpp-python.)"""
    hidden = {}
    for mark in THINK_MARKS:
        try:
            ids = llm.tokenize(mark.encode(), add_bos=False, special=True)
            if len(ids) == 1 and not llm.detokenize(ids).strip():
                hidden[ids[0]] = mark.encode()
        except Exception:
            pass
    inner = getattr(llm, "tokenizer_", None)
    if not hidden or inner is None:
        return []

    class Shown(type(inner)):
        def __init__(self):                        # the tokenizer it stands in for is already made
            self.__dict__.update(inner.__dict__)

        def detokenize(self, tokens, prev_tokens=None, special=False):
            if special or not any(t in hidden for t in tokens):
                return inner.detokenize(tokens, prev_tokens, special)
            out, start = bytearray(), 0
            for i, t in enumerate(tokens):
                if t in hidden:
                    out += inner.detokenize(tokens[start:i]) + hidden[t]
                    start = i + 1
            return bytes(out + inner.detokenize(tokens[start:]))

    llm.tokenizer_ = Shown()
    return [m.decode() for m in hidden.values()]


def load_options(takes, opts):
    """The loading choices from the page, as arguments this version of Llama() accepts."""
    out = {}
    for key, name in (("batch", "n_batch"), ("ubatch", "n_ubatch"), ("threads", "n_threads"), ("main_gpu", "main_gpu")):
        if isinstance(opts.get(key), int) and opts[key] > 0 and name in takes:
            out[name] = opts[key]
    if isinstance(opts.get("checkpoints"), int) and opts["checkpoints"] >= 0 and "ctx_checkpoints" in takes:
        out["ctx_checkpoints"] = opts["checkpoints"]     # 0 makes none; left out, llama-cpp-python decides
    for key, name in (("mlock", "use_mlock"), ("kqv", "offload_kqv")):
        if isinstance(opts.get(key), bool) and name in takes:
            out[name] = opts[key]
    if opts.get("mmap") in ("on", "off") and "use_mmap" in takes:
        out["use_mmap"] = opts["mmap"] == "on"
    if opts.get("swa") in ("on", "off") and "swa_full" in takes:
        out["swa_full"] = opts["swa"] == "on"
    if opts.get("log") is True:                    # llama.cpp's own account of the loading and of each caption
        out["verbose"] = True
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
                               seed=None, stop=None, mirostat_mode=None, mirostat_tau=None, mirostat_eta=None, stream=False):
        given = {k: v for k, v in locals().items() if k not in ("self", "messages", "stream") and v is not None}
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
        if "take a minute" in system:                # for the checks: a caption that is long in coming
            time.sleep(6)
        body = f"<think>pondering</think>A stand-in caption. System: {system} | User: {' '.join(text)} | pictures: {pictures}"
        if "echo settings" in system:
            body += " | settings: " + json.dumps(given, sort_keys=True) + " | think: " + (_state["args"].think or "auto") \
                    + " | opts: " + (_state["args"].opts or "{}") + " | effort: " + (_state["args"].effort or "auto")
        if stream:                                   # in a few pieces, a moment apart
            def pieces():
                step = max(1, len(body) // 4)
                for i in range(0, len(body), step):
                    time.sleep(0.5 if "slowly" in system else 0)
                    yield {"choices": [{"delta": {"content": body[i:i + step]}, "finish_reason": None}]}
                yield {"choices": [{"delta": {}, "finish_reason": "stop"}]}
            return pieces()
        return {"choices": [{"message": {"role": "assistant", "content": body}, "finish_reason": "stop"}],
                "usage": {"completion_tokens": 12}}


class HfModel:
    """A safetensors model run by transformers, answering in the same form as llama-cpp-python does."""

    def __init__(self, args):
        stage("starting PyTorch")
        import torch
        stage("starting transformers")
        import transformers
        from transformers import AutoModelForImageTextToText, AutoProcessor
        self.torch = torch
        device = args.device
        if device not in ("cuda", "cpu", "mps"):
            device = ("cuda" if torch.cuda.is_available() else
                      "mps" if getattr(torch.backends, "mps", None) is not None and torch.backends.mps.is_available() else "cpu")
        dtype = {"float16": torch.float16, "bfloat16": torch.bfloat16, "float32": torch.float32}.get(args.dtype)
        if dtype is None:
            dtype = torch.bfloat16 if device == "cuda" else torch.float32
        stage(f"loading the model on {device}, from {args.hf}")
        self.processor = AutoProcessor.from_pretrained(args.hf, local_files_only=True, trust_remote_code=False)
        self.model = AutoModelForImageTextToText.from_pretrained(args.hf, local_files_only=True, trust_remote_code=False,
                                                                 **{("dtype" if _newer(transformers.__version__, 4, 56) else "torch_dtype"): dtype})
        self.model.to(device)
        self.model.eval()
        self.device, self.think, self.effort = device, args.think, args.effort
        _state["how"] = f"transformers {transformers.__version__} on {device}"

    def create_chat_completion(self, messages=None, max_tokens=None, temperature=None, top_p=None, top_k=None,
                               typical_p=None, repeat_penalty=None, seed=None, stop=None, **ignored):
        torch = self.torch
        chat = []
        for m in messages or []:
            parts = m["content"] if isinstance(m["content"], list) else [{"type": "text", "text": str(m["content"])}]
            out = []
            for part in parts:
                if part.get("type") == "image_url":
                    out.append({"type": "image", "image": data_image(part["image_url"]["url"])})
                elif part.get("type") == "text":
                    out.append({"type": "text", "text": part["text"]})
            chat.append({"role": m["role"], "content": out})
        extra = {"enable_thinking": self.think == "on"} if self.think in ("on", "off") else {}
        if self.effort and self.think != "off":
            extra["reasoning_effort"] = self.effort
        inputs = self.processor.apply_chat_template(chat, add_generation_prompt=True, tokenize=True, return_dict=True,
                                                    return_tensors="pt", **extra)
        inputs = inputs.to(self.model.device)
        for k, v in list(inputs.items()):          # pictures must be in the model's number type; token ids must not
            if hasattr(v, "is_floating_point") and v.is_floating_point():
                inputs[k] = v.to(self.model.dtype)
        gen = {"max_new_tokens": int(max_tokens or 400)}
        if temperature is not None and float(temperature) <= 0:
            gen["do_sample"] = False
        else:
            gen["do_sample"] = True
            for name, value in (("temperature", temperature), ("top_p", top_p), ("top_k", top_k), ("typical_p", typical_p)):
                if value is not None:
                    gen[name] = int(value) if name == "top_k" else float(value)
        if repeat_penalty is not None:
            gen["repetition_penalty"] = float(repeat_penalty)
        if stop:
            gen["stop_strings"], gen["tokenizer"] = list(stop), self.processor.tokenizer
        if seed is not None:
            torch.manual_seed(int(seed))
        with torch.inference_mode():
            out = self.model.generate(**inputs, **gen)
        new = out[0][inputs["input_ids"].shape[-1]:]
        text = self.processor.decode(new, skip_special_tokens=True)
        for word in stop or []:
            if text.endswith(word):
                text = text[:-len(word)]
        return {"choices": [{"message": {"role": "assistant", "content": text},
                             "finish_reason": "length" if len(new) >= gen["max_new_tokens"] else "stop"}],
                "usage": {"completion_tokens": int(len(new))}}


def _newer(version, major, minor):
    try:
        a, b = (int(x) for x in version.split(".")[:2])
        return (a, b) >= (major, minor)
    except ValueError:
        return True


def data_image(url):
    """A picture sent as a data: address, as an upright RGB picture; a see-through one is laid on white."""
    import base64
    import io
    from PIL import Image, ImageOps
    if not url.startswith("data:"):
        raise ValueError("Pictures must be sent as data: addresses.")
    with Image.open(io.BytesIO(base64.b64decode(url.split(",", 1)[1]))) as im:
        im = ImageOps.exif_transpose(im)
        if im.mode in ("RGBA", "LA", "PA") or (im.mode == "P" and "transparency" in im.info):
            rgba = im.convert("RGBA")
            im = Image.alpha_composite(Image.new("RGBA", rgba.size, (255, 255, 255, 255)), rgba)
        return im.convert("RGB")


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
    if args.hf:
        _state["llm"] = HfModel(args)
        stage(f"ready ({_state['how']})")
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
    # "-1 for all" is what the page promises. Newer llama-cpp-python reads -1 as "choose for me", which can leave the
    # whole model on the processor, and wants "all" said outright; older versions know only the number.
    layers = "all" if args.gpu_layers < 0 and hasattr(Llama, "_parse_n_gpu_layers") else args.gpu_layers
    common = {"model_path": args.model, "n_ctx": args.ctx, "n_gpu_layers": layers, "verbose": False}
    common.update(load_options(takes, opts))
    image_tokens = opts["image_tokens"] if isinstance(opts.get("image_tokens"), int) else 0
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
    if name in GENERIC and "mmproj_path" in takes and "chat_format" in handler_params(have[name]) \
            and handler_params(have[name])["chat_format"].default is inspect.Parameter.empty:
        name = ""            # this version makes the generic handler itself, from the model's own template, given the projector
    _state["effort"] = ""
    if fallback and _state["llm"] is not None:
        old, _state["llm"] = _state["llm"], None
        try:
            old.close()
        except Exception:
            pass
    stage(f"loading the model from {args.model}" + (f" with {name}" if name else ""))
    began = time.time()
    if name:
        llm = Llama(chat_handler=make_handler(have[name], args.mmproj, args.think, image_tokens, common.get("verbose"), args.effort), **common)
        _state["how"] = name
    else:
        extra = think_args({"extra_template_arguments": 1}, args.think, args.effort)
        if image_tokens > 0:
            extra["image_max_tokens"] = image_tokens
        if extra and "chat_handler_kwargs" in takes:
            common["chat_handler_kwargs"] = extra
        llm = Llama(mmproj_path=args.mmproj, **common)
        _state["how"] = "the model's own chat template"
        try:
            if tidy_template(llm):
                say("The model's own chat template writes a message with a picture out as a list. It is given a preface "
                    "that makes plain text of the message first, so that the model reads only the picture and your words.")
        except Exception as e:
            say(f"The model's own chat template could not be tried: {e}")
        _state["effort"] = stated_effort((getattr(llm, "metadata", None) or {}).get("tokenizer.chat_template"))
        if _state["effort"]:
            say(f"This file's chat template tells the model its reasoning effort only when no instructions are given. "
                f"Datasetup puts that line back ahead of your instructions: \"Reasoning effort is set to {'off' if args.think == 'off' else args.effort or _state['effort']}.\"")
    _state["llm"] = llm
    try:
        shown = show_think_marks(llm)
        if shown:
            say(f"This model's thinking marks ({', '.join(shown)}) are control tokens; they are written out so that the thinking can be told from the caption.")
    except Exception as e:
        say(f"The model's thinking marks could not be looked at: {e}")
    try:                                             # what a slow model's owner would look at first
        gpu = llama_cpp.llama_supports_gpu_offload()
    except Exception:
        gpu = None
    seen = gpu_report(llama_cpp)
    if seen is False:
        gpu = False
    say(f"Loaded in {time.time() - began:.0f} s. llama-cpp-python {getattr(llama_cpp, '__version__', '?')}; this build "
        + ("can" if gpu else "cannot" if gpu is False else "may or may not") + " use the graphics card; "
        + ", ".join(f"{k}={v}" for k, v in sorted(common.items()) if k not in ("model_path", "verbose")))
    if gpu is False and args.gpu_layers != 0:
        why = missing_gpu_libraries()
        say("WARNING: the graphics card is NOT used: the model runs on the processor, which is many times slower. "
            + (why or "This llama-cpp-python was built without graphics-card support, or its graphics-card part did not load."))
        _state["how"] += "; on the processor only, the graphics card is not used"
    stage(f"ready ({_state['how']}; llama-cpp-python {getattr(llama_cpp, '__version__', '?')})")
    return llm


def answer(req, stream=False):
    """One chat completion. Settings this version of llama-cpp-python does not know are left out. With `stream`,
    -> (True, the pieces as they are written, the first already asked for so that what goes wrong at the start is
    raised here); otherwise, or where the model cannot give pieces, -> (False, the whole answer)."""
    llm = model()
    ready(llm)
    takes = inspect.signature(llm.create_chat_completion).parameters
    anything = any(p.kind == p.VAR_KEYWORD for p in takes.values())
    keep = {k: req[k] for k in SAMPLING if req.get(k) is not None and (k in takes or anything)}
    messages = with_effort(req.get("messages") or [], _state.get("effort"), _state["args"].think, _state["args"].effort)
    stream = stream and "stream" in takes

    def ask(m):
        if not stream:
            return False, m.create_chat_completion(messages=messages, **keep)
        import itertools
        pieces = iter(m.create_chat_completion(messages=messages, stream=True, **keep))
        first = next(pieces, None)
        prompt_end(m)
        return True, (pieces if first is None else itertools.chain([first], pieces))
    try:
        return ask(llm)
    except Exception as e:
        own = _state["how"] == "the model's own chat template"
        if not (own and "media marker" in str(e)):
            raise
        say("The model's own chat template did not place the picture; loading it again with the generic handler.")
        m = model(fallback=True)
        ready(m)
        return ask(m)


def prompt_end(llm):
    """Say how the prompt the model was given ends, once it has begun to write: whether its thinking was opened for
    it, closed for it or left to it is decided there, by the chat template, and cannot be seen any other way."""
    try:
        n = int(llm.n_tokens)
        ids = [int(t) for t in llm.input_ids[max(0, n - 40):n] if int(t) >= 0]
        try:
            tail = llm.detokenize(ids, special=True)
        except TypeError:
            tail = llm.detokenize(ids)
        tail = tail.decode("utf-8", "replace") if isinstance(tail, bytes) else str(tail)
        say(f"The model holds {n} tokens as it starts to write. The prompt ends, and its answer begins: {json.dumps(tail[-160:], ensure_ascii=False)}")
    except Exception:
        pass


def ready(llm):
    """Make a loaded model ready for a new caption: take back a Stop that was asked for earlier, and empty what it
    holds from the caption before. llama-cpp-python lowers its stop flag only when it starts to
    write, which comes after the picture is read: left up, the flag breaks off the reading of the next picture
    and every caption after a Stop fails until the model is loaded again."""
    flag, event = getattr(llm, "_native_abort_flag", None), getattr(llm, "_abort_event", None)
    try:
        if flag is not None:
            flag.value = False
        if event is not None:
            event.clear()
    except Exception as e:
        say(f"Could not clear an earlier Stop: {e}")
    # Each caption starts from nothing. llama-cpp-python otherwise keeps what the model held for the caption before
    # and carries on from wherever the new prompt stops matching it: for the same image and words that is all of it,
    # the picture and what followed. Nothing is gained by that here but the short instructions, and a caption that
    # was stopped part-way, or the same image asked for again, is then written from what was left behind.
    reset = getattr(llm, "reset", None)
    if callable(reset) and hasattr(llm, "n_tokens"):
        try:
            reset()
        except Exception as e:
            say(f"Could not clear what the model held from the caption before: {e}")


class Handler(BaseHTTPRequestHandler):
    server_version = "DatasetupCaptionWorker/1.0"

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
            name = "stand-in" if args.mock else os.path.basename(os.path.normpath(args.hf or args.model))
            return self._send(200, json.dumps({"object": "list", "data": [{"id": name, "object": "model"}]}).encode())
        if path == "/api/v1/models" and _state["args"].mock:    # as LM Studio answers, for the checks
            return self._send(200, json.dumps({"models": [{"key": "stand-in", "max_context_length": 32768, "loaded_instances": [
                {"id": "stand-in", "config": {"context_length": 6144}}]}]}).encode())
        self._error(404, "Not found")

    def do_POST(self):
        if not self._allowed():
            return self._error(403, "Not allowed.")
        _state["heard"] = time.monotonic()
        _state["busy"] += 1
        try:
            if urlparse(self.path).path == "/stop":      # Stop: break off what the model is doing, the reading of a picture too
                llm = _state["llm"]
                abort = getattr(llm, "abort", None)
                if callable(abort):
                    abort()
                return self._send(200, json.dumps({"stopped": callable(abort)}).encode("utf-8"))
            if urlparse(self.path).path != "/v1/chat/completions":
                return self._error(404, "Not found")
            n = int(self.headers.get("Content-Length", "0") or 0)
            if n <= 0 or n > MAX_BODY:
                return self._error(400, "The request is empty or too large.")
            req = json.loads(self.rfile.read(n))
            with _lock:
                live, out = answer(req, bool(req.get("stream")))
                if live:                             # the pieces go out as they are written, in the OpenAI form
                    self.send_response(200)
                    self.send_header("Content-Type", "text/event-stream")
                    self.send_header("Cache-Control", "no-cache")
                    self.end_headers()
                    try:
                        for piece in out:
                            self.wfile.write(b"data: " + json.dumps(piece).encode("utf-8") + b"\n\n")
                            self.wfile.flush()
                            _state["heard"] = time.monotonic()
                        self.wfile.write(b"data: [DONE]\n\n")
                    except OSError:                  # the server let go (Stop): nothing more is written
                        say("The caption was stopped.")
                        close = getattr(out, "close", None)
                        if close:
                            close()
                    return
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
    p = argparse.ArgumentParser(description="Datasetup's caption worker (started by datasetup_server.py).")
    p.add_argument("--model", default="", help="path to the model's .gguf file")
    p.add_argument("--mmproj", default="", help="path to its projector (mmproj) .gguf file")
    p.add_argument("--handler", default="", help="the name of a llama-cpp-python chat handler, when one must be named")
    p.add_argument("--ctx", type=int, default=16384, help="context length in tokens")
    p.add_argument("--gpu-layers", type=int, default=-1, help="layers to put on the graphics card; -1 for all")
    p.add_argument("--hf", default="", help="a folder holding a safetensors model, to run with transformers instead")
    p.add_argument("--device", default="", help="with --hf: cuda, cpu or mps; chosen automatically when not given")
    p.add_argument("--dtype", default="", help="with --hf: float16, bfloat16 or float32")
    p.add_argument("--probe-hf", action="store_true", help="print what PyTorch and transformers this Python has, and stop")
    p.add_argument("--think", default="", help="on or off: let the model think before answering, where it can be told")
    p.add_argument("--effort", default="", choices=("", "low", "high", "xhigh"), help="how hard to think, for models that have levels of it")
    p.add_argument("--opts", default="", help="more loading choices, as JSON: batch, threads, main_gpu, mlock, kqv, mmap, flash")
    p.add_argument("--mock", action="store_true", help="no model: answer with what was sent, for testing")
    p.add_argument("--list-handlers", action="store_true", help="print the chat handlers this Python has, and stop")
    args = p.parse_args()
    _state["args"] = args
    if args.probe_hf:
        try:
            import torch
            import transformers
            from transformers import AutoModelForImageTextToText, AutoProcessor  # noqa: F401
            out = {"torch": torch.__version__, "transformers": transformers.__version__,
                   "device": "cuda" if torch.cuda.is_available() else
                   "mps" if getattr(torch.backends, "mps", None) is not None and torch.backends.mps.is_available() else "cpu"}
            if out["device"] == "cuda":
                out["gpu"] = torch.cuda.get_device_name(0)
        except Exception as e:
            out = {"error": f"{type(e).__name__}: {e}"}
        print("PROBE " + json.dumps(out))
        return
    if args.list_handlers:
        try:
            find_nvidia()
            import llama_cpp
            from llama_cpp import Llama
            out = {"version": getattr(llama_cpp, "__version__", "?"), "handlers": sorted(handlers()),
                   "own_template": "mmproj_path" in inspect.signature(Llama.__init__).parameters}
            try:                                     # which devices it can run on, with its backends loaded as Llama() loads them
                from llama_cpp import _ggml as g
                llama_cpp.llama_backend_init()
                lib = os.path.join(os.path.dirname(llama_cpp.__file__), "lib")
                if os.path.isdir(lib) and hasattr(g, "ggml_backend_load_all_from_path"):
                    import ctypes
                    g.ggml_backend_load_all_from_path(ctypes.c_char_p(lib.encode("utf-8")))
                seen, found, lines = gpu_look(llama_cpp)
                out.update(devices=seen, gpu=found, gpu_why=lines)
            except Exception as e:
                out.update(devices=[], gpu=None, gpu_why=[f"{type(e).__name__}: {e}"])
        except Exception as e:
            out = {"error": f"{type(e).__name__}: {e}"}
        print("PROBE " + json.dumps(out))
        return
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
