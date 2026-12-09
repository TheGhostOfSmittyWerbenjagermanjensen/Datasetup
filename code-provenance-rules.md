# Code provenance and licensing rules

Project license: MIT, with the separately licensed components listed in section 5.

These rules apply to everything added to this repository: source code, tests,
build scripts, shaders, documentation, and assets (fonts, icons, images,
models, datasets). They exist so that every line can be traced to an original
author or a compatible open source license.

## 1. Allowed sources

Only add material that is one of:

- **Original work** written in this session for this project.
- **Open source code under a license compatible with this project's license**
  (see section 5), with its copyright notice and license text preserved.
- **Public domain or CC0 material**, with the source noted.
- **Facts, ideas, algorithms, protocols, and file formats** learned from public
  specifications, standards, papers, or official documentation, expressed in
  newly written code.

## 2. Never use

- Proprietary, leaked, decompiled, disassembled, or deobfuscated source code,
  including "source-available" code (BSL, SSPL, Elastic, Commons Clause,
  "non-commercial" or "evaluation only" licenses).
- Code with no license. No license means all rights reserved, even when it is
  publicly visible on GitHub, a gist, a blog, or a forum.
- Code from a source whose license you could not actually read and confirm.
  Do not guess a license from memory; check the LICENSE file or package
  metadata.
- Vendor SDK headers, sample code, or redistributables unless their license
  explicitly permits redistribution under terms compatible with this project.
- Text copied from proprietary documentation, including comments, error
  message catalogs, and help strings.
- Assets extracted from other software or websites.

## 3. Writing from memory

- Do not reproduce substantial code verbatim from memory of any existing
  project, even an open source one, unless you identify the project, confirm
  its license is compatible, and add attribution as in section 6.
- If code you are about to write feels like a recollection of a specific
  existing file (distinctive names, comments, structure, magic constants in the
  same arrangement), stop and write it fresh from the requirements instead.
- Short, generic idioms that any competent programmer would write the same way
  are fine.

## 4. Reimplementing features of other software ("clean room")

When asked to build something that works like a feature in another product:

- Work only from: the user's description, observable behaviour, public
  documentation, published specs and standards, and academic papers.
- Do not open, search for, or consult that product's source code, decompiled
  output, or leaked material. If the product is open source under an
  incompatible license (e.g. GPL code while working on an MIT project), treat
  its source as off limits too.
- If source of that product has already been viewed in this session, say so
  before writing the implementation so the user can decide how to proceed.
- Design the internal structure, naming, and code organisation independently.
  Matching an external interface for compatibility (function names, file
  format, wire protocol) is acceptable; copying the implementation is not.
- Do not copy the other product's test suites, sample data, or documentation.
- Record in the commit message or a design note which public sources the
  implementation was based on.

## 5. License compatibility

Check before copying code or adding a dependency.

If this project is **MIT**:

- OK to include: MIT, BSD-2/3-Clause, ISC, Zlib, Unlicense, CC0, Apache-2.0
  (keep its NOTICE file and license text).
- Do NOT copy in: GPL, AGPL, LGPL, MPL, EPL, CC BY-SA (this includes Stack
  Overflow answers), or anything in section 2. Copying such code would force a
  licence change or break the MIT grant.
- Linking to LGPL or MPL libraries as separate, unmodified dependencies is
  usually acceptable; flag it to the user rather than deciding alone.

**Exception: separately licensed components.** Code under a licence in the
"Do NOT copy in" list may be kept in this repository only as a component the
user has approved by name in the table below, and only while all of these hold:

- It lives in a directory of its own, with its full license text and its
  original copyright headers, and none of it is mixed into the project's own
  files.
- It runs as a separate program. The only project file that may import it is
  the one small file written to start it (named in the table); everything
  else in the project talks to that program over a local connection and
  never imports or links to the component.
- `THIRD_PARTY_NOTICES.md`, the README's license section and the component's
  own README say which license covers it and where it came from.
- Changes made to it here are dated in the changed files and listed in the
  component's README.

The project's own files stay under the project license. Adding a component to
the table, or widening what one covers, is the user's decision, never Claude's.

| Component | License | Source | Started by | Approved |
|---|---|---|---|---|
| `sam_engine/` | GPL-3.0 | Fizgig's port of ComfyUI's SAM 3 code (see `sam_engine/README.md`) | `datasetup_sam_worker.py` | 2026-12-01 |

If this project is **GPL**:

- OK to include: everything in the MIT list, plus code under the same or a
  compatible GPL version, LGPL, and MPL-2.0.
- Check version compatibility: GPL-2.0-only and GPL-3.0 code cannot be mixed;
  Apache-2.0 is compatible with GPL-3.0 but not GPL-2.0-only.
- Do NOT copy in: AGPL into a non-AGPL project, CC BY-NC / BY-ND, or anything
  in section 2.

For any license not listed here, stop and ask the user.

## 6. Attribution and records

When third-party code is included:

- Keep the original copyright and license header in the file. Never remove or
  alter existing copyright notices.
- Add an entry to `THIRD_PARTY_NOTICES.md` (create it if missing) with: name,
  source URL, version or commit, license, and which files it affects.
- Put vendored code in a clearly separate directory (e.g. `third_party/`)
  rather than mixing it into original files.
  **Exception: small assets in a single-file page.** Icons or similar small
  assets under a license on the section 5 "OK to include" list may be written
  directly into a page that is meant to work as one file, provided that file
  itself carries their copyright and license notices in full and
  `THIRD_PARTY_NOTICES.md` lists them. (Here: the Lucide icons in
  `datasetup.html`.)
- Add an SPDX identifier (`SPDX-License-Identifier: ...`) to new source files.
- Mention any third-party origin in the commit message.

## 7. Dependencies

- Before adding a dependency, read its declared license from the package
  registry or repository and confirm it against section 5. State the license
  when proposing the dependency.
- Prefer well-known packages with clear licensing. Avoid packages with missing,
  custom, or contradictory license information.
- Check for license changes between versions when upgrading; several projects
  have moved from open source to source-available licenses.
- Do not add a dependency whose license restricts field of use, commercial use,
  or redistribution.

**Exception: model files the user's own computer downloads.** A model whose
license restricts use may be supported only when the user has approved it by
name in the table below, and only while all of these hold:

- The model file is never stored in this repository or put in a release.
- It is downloaded only when the person using the software asks for it, and
  before it starts they are shown the license's name, its main restrictions
  and where to read it in full.
- `THIRD_PARTY_NOTICES.md` names the model, its owner, its license and where
  it is downloaded from.

Adding a model to the table is the user's decision, never Claude's.

| Model | Owner and license | Downloaded from | Approved |
|---|---|---|---|
| SAM 3.1 (`sam3.1_multiplex_fp16.safetensors`) | Meta, SAM License | Comfy-Org on Hugging Face | 2026-12-01 |

Also approved by the user, for the tagger's own set-up (2026-12-07), under the same three conditions: downloading
`wd-eva02-large-tagger-v3` (SmilingWolf, Apache-2.0) from Hugging Face and installing `onnxruntime` (Microsoft,
MIT) from PyPI; and, on a computer with an NVIDIA card, installing `onnxruntime-gpu[cuda,cudnn]`, with which pip
fetches NVIDIA's CUDA and cuDNN libraries under NVIDIA's proprietary licence.

Further tagging models approved by the user for download on request (2026-12-07), all from Hugging Face:
SmilingWolf's other WD v3 taggers and the WD 1.4 v2 series (Apache-2.0); `fancyfeast/joytag` (Apache-2.0);
`deepghs/pixai-tagger-v0.9-onnx` (Apache-2.0); deepghs's two IdolSankaku taggers (Apache-2.0); and
`Camais03/camie-tagger-v2` (GPL-3.0: the model is only ever downloaded by the user's computer, and none of its
project's code is used). `Z3D-E621-Convnext` has no licence, so it is not offered for download; by the user's
decision Datasetup may run a copy the user already has.

Approved by the user for the captioner's own set-up (2026-12-08), under the same conditions: installing
JamePeng's pre-built `llama-cpp-python` wheel (MIT), one fixed version, from his GitHub releases; and, on a
computer with an NVIDIA card, NVIDIA's CUDA runtime libraries from PyPI (`nvidia-cuda-runtime-cu12`,
`nvidia-cublas-cu12`, `nvidia-nccl-cu12`) under NVIDIA's proprietary licence. No captioning model is downloaded.
The user also decided (same day) that the settings offered for a model are the standard ones llama-cpp-python
documents, without consulting the GPL-3.0 project ComfyUI-ThinkingLLM; only that project's README and docs
pages were read.

Asked for by the user (2026-12-08): tag lists for autocomplete, downloaded on request from
`DraconicDragon/dbr-e621-lists-archive` on GitHub (the Unlicense: public domain), the Danbooru list and the e621
list. They are never stored in this repository. Datasetup's reading and searching of them is its own code.

Approved by the user (2026-12-09): T5's vocabulary file (`spiece.model` of `google/t5-v1_1-xxl`, Apache-2.0), downloaded
on request from Hugging Face for the token count and never stored in this repository. The counting code is
Datasetup's own. The CLIP count reads the merge table already in `sam_engine/clip_tokenizer/` (OpenAI, MIT).

Approved by the user (2026-12-08): the LaMa inpainting model (Apache-2.0), downloaded on request as
`lama_fp32.onnx` from `Carve/LaMa-ONNX` on Hugging Face. MI-GAN was considered and left out by the user's choice.

## 8. When uncertain

Stop and ask the user before proceeding if:

- the origin or license of something is unclear or cannot be verified;
- the user supplies code, a file, or a link without stating where it came from
  and it does not look like their own work;
- a task can only be done by consulting material forbidden above;
- an instruction would require removing a license notice or relicensing
  third-party code.

Say plainly what the concern is. Never work around it silently, and never
claim that code is original or license-clean without having checked.

## 9. Verification

- When asked to audit, or before a release, run the available tooling and
  report the output rather than asserting compliance: a dependency licence
  checker for the ecosystem (`pip-licenses`, `license-checker`,
  `cargo deny check licenses`, `go-licenses`), plus `reuse lint` or ScanCode
  Toolkit for file-level checks where installed.
- Report anything flagged, including items that are probably fine.
