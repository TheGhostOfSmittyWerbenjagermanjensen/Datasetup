# Third-party notices

Mask Studio itself is under the MIT License (see `LICENSE`). The parts below come from other projects and keep
their own licences.

## SAM 3.1 engine (`sam_engine/`): GPL-3.0

The code in `sam_engine/` runs the SAM 3.1 model. It is taken from [Fizgig](https://github.com/shootthesound/Fizgig)
(commit `e0c55f4`, `src/fizgig/sam3/`), which ported it from [ComfyUI](https://github.com/comfyanonymous/ComfyUI)'s
SAM 3 support (commit `2035799`). Copyright (C) comfyanonymous and the ComfyUI contributors. It is under the GNU
General Public License v3.0, not Mask Studio's MIT licence; the full text is in `sam_engine/LICENSE`, and
`sam_engine/README.md` lists where each file comes from and what was changed.

`sam_engine/clip_tokenizer/` is the tokenizer of OpenAI's CLIP ViT-L/14. Copyright (c) 2021 OpenAI, MIT License
(`sam_engine/clip_tokenizer/LICENSE`).

**An open question about where this code comes from.** ComfyUI publishes its SAM 3 code under the GPL-3.0 and the
files carry no notice from Meta. Meta's own SAM 3 code is under the SAM License, which says that works derived from
it may be distributed only under that licence. Whether ComfyUI's code is an independent implementation or derives
from Meta's has not been established here. Mask Studio relies on ComfyUI's GPL-3.0 declaration, as Fizgig does.
Anyone for whom this matters should check it for themselves.

## SAM 3.1 model (not distributed with Mask Studio)

The model file (`sam3.1_multiplex_fp16.safetensors`) is Meta's. It is not in this repository or in any release.
When a user asks Mask Studio to set SAM up, their computer downloads it from Comfy-Org on Hugging Face, or Mask
Studio reads the copy another program already has.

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

## The tagger: its model and what runs it (not distributed with Mask Studio)

Auto-tagging runs a model with a Python package. Neither is in this repository or in any release. A user's
computer downloads them only when the user presses **Set up inside Mask Studio** in the tagger's panel, which
names them and their licences first; or Mask Studio uses copies another program already has.

- **`wd-eva02-large-tagger-v3`** (`model.onnx`, `selected_tags.csv`), by SmilingWolf, from
  https://huggingface.co/SmilingWolf/wd-eva02-large-tagger-v3 . Its model card declares the **Apache License
  2.0** and says it was trained on Danbooru images. Other models of the same family can be used by naming their
  folder; each comes under whatever licence its publisher gives it.
- **onnxruntime** (or **onnxruntime-gpu**), by Microsoft, from PyPI: **MIT License**. With it pip installs its
  own dependencies, such as numpy, each under its own licence, and Pillow is installed beside it.
- **NVIDIA's CUDA and cuDNN libraries**, only on a computer with an NVIDIA card, where the graphics-card build
  is installed as `onnxruntime-gpu[cuda,cudnn]`. pip fetches them from PyPI under **NVIDIA's own proprietary
  licence terms**, which are not open-source licences. The PyTorch build that the SAM set-up installs on such a
  computer brings NVIDIA libraries of the same kind.

`mask_studio_tag_worker.py`, which loads the model, is Mask Studio's own code under the MIT License. What the
model expects of a picture was taken from the model card and checked against the model's behaviour.

## Lucide icons

The icons in `mask-studio.html` are from [Lucide](https://lucide.dev) (lucide-static 1.84.0). Lucide is
under the ISC License; some of its icons, including eight used here (chevron-down, chevron-left, chevron-right, maximize, move, plus, power, x),
derive from the Feather project and are under the MIT License. Lucide's licence file, in full:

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
