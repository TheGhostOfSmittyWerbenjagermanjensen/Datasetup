# SAM 3.1 engine (GPL-3.0)

The code in this folder runs the SAM 3.1 model for Datasetup. It is **not** covered by Datasetup's MIT licence:
it is under the **GNU General Public License v3.0**, whose full text is in `LICENSE` in this folder.

## Where it comes from

- `sam.py`, `tracker.py`, `detector.py`, `_comfy.py` and `segment.py` are taken from
  [Fizgig](https://github.com/shootthesound/Fizgig) (commit `e0c55f4`, `src/fizgig/sam3/`), which ported them from
  [ComfyUI](https://github.com/comfyanonymous/ComfyUI)'s SAM 3 support (commit `2035799`: `comfy/ldm/sam3/`,
  `comfy/supported_models.py`, `comfy/text_encoders/sam3_clip.py`, `comfy_extras/nodes_sam3.py`).
  Copyright (C) comfyanonymous and the ComfyUI contributors. Each file's header says where it came from.
- Changed for Datasetup on 2026-11-30 (it was called Mask Studio then, which is the name the notice at the top
  of each file gives): the imports are relative to this folder, the tokenizer is read from
  `clip_tokenizer/` here, `tqdm` is optional, and the text encoder's weights also load with transformers 5
  (which names them without the `text_model.` prefix). Nothing else was changed.
- `clip_tokenizer/` is the tokenizer of OpenAI's CLIP ViT-L/14 (`openai/clip-vit-large-patch14`), as ComfyUI ships
  it. Copyright (c) 2021 OpenAI, MIT License (text in `clip_tokenizer/LICENSE`).

## An open question

ComfyUI publishes this code under the GPL-3.0, and the files carry no notice from Meta. Meta's own SAM 3 code is
under the SAM License, which says that works derived from it may be distributed only under that licence. Whether
ComfyUI's code is an independent implementation or derives from Meta's has not been established here. Datasetup
relies on ComfyUI's GPL-3.0 declaration, as Fizgig does.

## How Datasetup uses it

`datasetup_sam_worker.py` (in the folder above) loads this code in a process of its own, and Datasetup's server
talks to that process over a local connection. Datasetup's own files stay under the MIT licence. Anyone who
passes on a copy of Datasetup that includes this folder must also follow the GPL-3.0 for it: keep this folder's
`LICENSE` and notices, and make this source available, as it is here.

## The model file

The SAM 3.1 weights (`sam3.1_multiplex_fp16.safetensors`) are not part of this repository. They are Meta's, under
Meta's SAM License (see `THIRD_PARTY_NOTICES.md` in the folder above for a summary and the link), and are downloaded
by the user or found in an existing installation.
