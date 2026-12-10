# Third-party notices

Datasetup itself is under the MIT License (see `LICENSE`). The parts below come from other projects and keep
their own licences.

## SAM 3.1 engine (`sam_engine/`): GPL-3.0

The code in `sam_engine/` runs the SAM 3.1 model. It is taken from [Fizgig](https://github.com/shootthesound/Fizgig)
(commit `e0c55f4`, `src/fizgig/sam3/`), which ported it from [ComfyUI](https://github.com/comfyanonymous/ComfyUI)'s
SAM 3 support (commit `2035799`). Copyright (C) comfyanonymous and the ComfyUI contributors. It is under the GNU
General Public License v3.0, not Datasetup's MIT licence; the full text is in `sam_engine/LICENSE`, and
`sam_engine/README.md` lists where each file comes from and what was changed.

`sam_engine/clip_tokenizer/` is the tokenizer of OpenAI's CLIP ViT-L/14. Copyright (c) 2021 OpenAI, MIT License
(`sam_engine/clip_tokenizer/LICENSE`).

**An open question about where this code comes from.** ComfyUI publishes its SAM 3 code under the GPL-3.0 and the
files carry no notice from Meta. Meta's own SAM 3 code is under the SAM License, which says that works derived from
it may be distributed only under that licence. Whether ComfyUI's code is an independent implementation or derives
from Meta's has not been established here. Datasetup relies on ComfyUI's GPL-3.0 declaration, as Fizgig does.
Anyone for whom this matters should check it for themselves.

## SAM 3.1 model (not distributed with Datasetup)

The model file (`sam3.1_multiplex_fp16.safetensors`) is Meta's. It is not in this repository or in any release.
When a user asks Datasetup to set SAM up, their computer downloads it from Comfy-Org on Hugging Face, or
Datasetup reads the copy another program already has.

It is under Meta's **SAM License** (last updated 19 November 2025), which is not an open-source licence. Its full
text is at https://github.com/facebookresearch/sam3/blob/main/LICENSE. In summary, and not as a substitute
for reading it:

- It allows using, copying, modifying and passing on the model, but only under the same licence and with a copy of
  it.
- It forbids uses subject to the International Traffic in Arms Regulations and end uses prohibited by trade
  controls, including military or warfare purposes, nuclear industries or applications, espionage, and the
  development or use of guns or illegal weapons.
- Use must comply with applicable law, including trade controls and privacy and data protection law.
- Published research that used it must acknowledge it.
- Meta may end the licence for a breach, and may amend its terms.

## The tagger: its models and what runs them (not distributed with Datasetup)

Auto-tagging runs a model with a Python package. Neither is in this repository or in any release. A user's
computer downloads them only when the user asks for one in the tagger's panel, which names the model, its source
and its licence first; or Datasetup uses copies another program already has.

The models Datasetup offers to download, all from Hugging Face, with the licence each model card declares:

| Model | Publisher | Licence |
|---|---|---|
| `wd-eva02-large-tagger-v3`, `wd-vit-large-tagger-v3`, `wd-swinv2-tagger-v3`, `wd-convnext-tagger-v3`, `wd-vit-tagger-v3` | SmilingWolf | Apache-2.0 |
| `wd-v1-4-moat-tagger-v2`, `wd-v1-4-swinv2-tagger-v2`, `wd-v1-4-convnextv2-tagger-v2`, `wd-v1-4-convnext-tagger-v2`, `wd-v1-4-vit-tagger-v2` | SmilingWolf | Apache-2.0 |
| `pixai-tagger-v0.9-onnx`, an ONNX conversion of PixAI's `pixai-tagger-v0.9` | deepghs (model by PixAI) | Apache-2.0 |
| `joytag` | fancyfeast | Apache-2.0 |
| `idolsankaku-eva02-large-tagger-v1`, `idolsankaku-swinv2-tagger-v1` | deepghs | Apache-2.0 |
| `camie-tagger-v2` | Camais03 | GPL-3.0 |

Most were trained on Danbooru images and their tags; the IdolSankaku models on photographs. Datasetup can also
run a copy of `Z3D-E621-Convnext` that a user already has, but does not offer to download it: it was published
without a licence.

What runs them:

- **onnxruntime** (or **onnxruntime-gpu**), by Microsoft, from PyPI: **MIT License**. With it pip installs its
  own dependencies, such as numpy, each under its own licence, and Pillow is installed beside it.
- **NVIDIA's CUDA and cuDNN libraries**, only on a computer with an NVIDIA card, where the graphics-card build
  is installed as `onnxruntime-gpu[cuda,cudnn]`. pip fetches them from PyPI under **NVIDIA's own proprietary
  licence terms**, which are not open-source licences. The PyTorch build that the SAM set-up installs on such a
  computer brings NVIDIA libraries of the same kind.

`datasetup_tag_worker.py`, which loads the model, is Datasetup's own code under the MIT License. What the
model of each kind expects of a picture was taken from its model card or its publisher's documentation and
checked against the real model; no code of any of those projects is included.

## The captioner: models and what runs them (not distributed with Datasetup)

Captions are written by a vision-language model that the user provides and runs: through a program of their own
that has a server (LM Studio and the like), or as GGUF files run with **llama-cpp-python** (MIT License). Datasetup
never downloads a model for this, and each model keeps its own licence.

llama-cpp-python is either the one another program on the computer already has, or, only when the user presses
**Set up inside Datasetup** in the captioner's panel, which names what follows first:

- **llama-cpp-python**, JamePeng's ready-made build (version 0.4.10), from
  https://github.com/JamePeng/llama-cpp-python/releases : **MIT License**. It contains llama.cpp (MIT License).
  pip installs its dependencies with it (numpy, Pillow, jinja2, diskcache, typing-extensions), each under its
  own licence.
- **NVIDIA's CUDA runtime libraries** (`nvidia-cuda-runtime-cu12`, `nvidia-cublas-cu12`, and on Linux
  `nvidia-nccl-cu12`), from PyPI, only on a computer with an NVIDIA card: **NVIDIA's own proprietary licence
  terms**, which are not open-source licences.

None of these is in this repository or in any release.

A model kept as safetensors files is run with the **PyTorch** and **transformers** that another program on the
user's computer already has, or that Datasetup's SAM set-up installed. Nothing further is installed for it. `datasetup_caption_worker.py`, which loads a GGUF model, is Datasetup's own code under the
MIT License; how it calls llama-cpp-python follows that project's README.

## The erasing model (not distributed with Datasetup)

Erasing something from an image uses **LaMa** ("Resolution-robust Large Mask Inpainting with Fourier
Convolutions", by Suvorov and others at Samsung AI Center and partners; https://github.com/advimman/lama), which
is under the **Apache License 2.0**. Datasetup uses the ONNX form of its big-lama model published by Carve,
https://huggingface.co/Carve/LaMa-ONNX (`lama_fp32.onnx`), also declared Apache-2.0. The file is not in this
repository or in any release: a user's computer downloads it when the user asks, after being told what it is. It
runs with the onnxruntime described under the tagger. How the model is given a picture follows that model card;
cutting a large picture into pieces around the marked places and putting them back is Datasetup's own code.

## ComfyUI (not distributed with Datasetup, and not required)

**Generate** sends a picture, a mask and a prompt to a ComfyUI that the user runs, over ComfyUI's documented HTTP
routes, with a workflow the user made there. ComfyUI (GPL-3.0), its custom nodes such as LanPaint (GPL-3.0) and
the models they load are separate programs and files on the user's computer; nothing of them is in this
repository, and Datasetup contains no code from them.

## T5's vocabulary for token counts (not distributed with Datasetup)

Token counts for T5 need its vocabulary: the file `spiece.model` of Google's T5 v1.1
(https://huggingface.co/google/t5-v1_1-xxl), under the **Apache License 2.0**. It is not in this repository or in
any release. A user's computer downloads it only when the user asks for it in Settings, which says first what it
is. The counting itself (`src/js/tokens.js`, and the reading of the file in `datasetup_server.py`) is Datasetup's
own code under the MIT License, written from the published descriptions of byte-pair encoding and of
SentencePiece's unigram model. Token counts for CLIP read `sam_engine/clip_tokenizer/merges.txt`, listed above.

## Tag lists for autocomplete (not distributed with Datasetup)

Tag autocomplete can use a list of Danbooru's or e621's tags. The lists are not in this repository or in any
release. A user's computer downloads one only when the user asks for it in Settings, which says first what it is.
They come from DraconicDragon's archive, https://github.com/DraconicDragon/dbr-e621-lists-archive
(`tag-lists/danbooru/danbooru_2026-10-01_pt20-ia-dd.csv` and `tag-lists/e621/e621_2026-10-01_pt20-ia-ed.csv`),
which is released into the public domain under **the Unlicense**. The tags, their counts and their aliases were
gathered by that project from Danbooru and e621.

## Lucide icons

The icons in `datasetup.html` are from [Lucide](https://lucide.dev) (lucide-static 1.84.0). In the page's source they are in `src/page.html`, which carries the notices that end up at the top of the built page, and in `src/js/colourpicker.js` and `src/js/wheel.js`. Lucide is
under the ISC License; some of its icons, including eight used here (chevron-down, chevron-left, chevron-right, maximize, move, plus, power, x),
derive from the Feather project and are under the MIT License. Lucide's licence file, in full: One of them was changed here: the "no mask" switch of the image list is Lucide's `venetian-mask` with a line drawn through it.

```
ISC License

Copyright (c) 2026 Lucide Icons and Contributors

Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted, provided that the above
copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.

---

The following Lucide icons are derived from the Feather project:

airplay, alert-circle, alert-octagon, alert-triangle, aperture, arrow-down-circle, arrow-down-left, arrow-down-right, arrow-down, arrow-left-circle, arrow-left, arrow-right-circle, arrow-right, arrow-up-circle, arrow-up-left, arrow-up-right, arrow-up, at-sign, calendar, cast, check, chevron-down, chevron-left, chevron-right, chevron-up, chevrons-down, chevrons-left, chevrons-right, chevrons-up, circle, clipboard, clock, code, columns, command, compass, corner-down-left, corner-down-right, corner-left-down, corner-left-up, corner-right-down, corner-right-up, corner-up-left, corner-up-right, crosshair, database, divide-circle, divide-square, dollar-sign, download, external-link, feather, frown, hash, headphones, help-circle, info, italic, key, layout, life-buoy, link-2, link, loader, lock, log-in, log-out, maximize, meh, minimize, minimize-2, minus-circle, minus-square, minus, monitor, moon, more-horizontal, more-vertical, move, music, navigation-2, navigation, octagon, pause-circle, percent, plus-circle, plus-square, plus, power, radio, rss, search, server, share, shopping-bag, sidebar, smartphone, smile, square, table-2, tablet, target, terminal, trash-2, trash, triangle, tv, type, upload, x-circle, x-octagon, x-square, x, zoom-in, zoom-out

The MIT License (MIT) (for the icons listed above)

Copyright (c) 2013-present Cole Bemis

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
