# Datasetup

![Version](https://img.shields.io/badge/version-2.28.0-8f73d6)
![License](https://img.shields.io/badge/license-MIT-blue)

**English** · [Español](README.es.md) · [日本語](README.ja.md) · [简体中文](README.zh.md)

**Tags, captions and masks for image training sets.** Point it at a folder of images and write, tag, caption and
mask all of them without loading files one at a time. It runs in your browser, on your own computer.

Everything is kept as plain files beside your images, the way trainers read them:

- **Tags and captions** as text files: `name.txt` and `name.caption` unless you choose other endings.
- **Masks** as `name-masklabel.png`, which OneTrainer and Fizgig read, or in a folder under the image's own
  name, which ai-toolkit and kohya's scripts read. White is trained, black is not, and grey counts for part.

![The Tags & captions workspace: the image list, the image, and its tags and caption at the right, with tags coloured by group](docs/images/tags.png)

*Tags & captions: each image's tags and caption beside it, with token counts and the words of your own groups coloured.*

![The Masks workspace: the tools, and a mask being painted in red over a figure's yellow coat, inside a selection box](docs/images/editor.png)

*Masks: the head is masked already, and the brush is painting the coat. Masked areas are tinted red.*

## Contents

- [Features](#features)
- [Installation](#installation)
- [Running Datasetup](#running-datasetup)
- [Quick start](#quick-start)
- [Interface overview](#interface-overview)
- [Tags and captions](#tags-and-captions): editing, bulk changes, auto-tagging and auto-captioning
- [Masks](#masks): the tools, selections, erasing and the action wheel
- [SAM 3.1 integration (optional)](#sam-31-integration-optional)
- [Managing the dataset](#managing-the-dataset): filtering, duplicates, cropping, renaming and exporting
- [Keyboard shortcuts](#keyboard-shortcuts)
- [Documentation](#documentation): the full guide and the SAM page

## Features

**Tags & captions** (the workspace Datasetup opens in)

- **[Edit tags and captions beside the image](docs/guide.md#tags-and-captions)**, with tag autocomplete from Danbooru or e621, live token counts
  for CLIP or T5, and colour highlighting for groups of words you choose.
- **[Edit many images at once](docs/guide.md#bulk):** add, remove, replace or reorder tags across the selected images or the whole
  dataset.
- **[Auto-tag](docs/guide.md#auto-tagging) (optional)** with a tagger model: WD, JoyTag, PixAI, Camie and others.
- **[Auto-caption](docs/guide.md#auto-captioning) (optional)** with a vision-language model running on your own computer: through LM Studio or
  a similar program, or from a GGUF or safetensors model file.
- **Spot unnecessary tags:** tags that likely repeat each other are underlined, and so are tags already implied
  by another (`animal ears` beside `cat ears`). Implied tags can be removed or added across the dataset
  ([redundant tags](docs/guide.md#redundant-tags), [implied tags](docs/guide.md#implied-tags)).
- **[Convert tag names](docs/guide.md#converting-tag-names-between-danbooru-and-e621)** between Danbooru's and e621's conventions, with a preview of every change.
- **[Translate tags and captions](docs/guide.md#translations):** see what a tag means in another language, or write translated tags and
  captions for models trained on prompts in two languages.

**Masks**

A mask marks which parts of an image training should focus on. Datasetup saves it as a separate image file.

- **[Paint by hand](docs/guide.md#mask-tools):** brush and eraser with adjustable size, softness and strength; fill an area by colour; or
  trace an outline with the lasso.
- **[Detect objects automatically](docs/sam.md) (optional):** click an object or describe it in words, and SAM 3.1 masks it.
- **[Clean up a mask](docs/guide.md#clean-up):** grow, shrink, smooth edges, fill holes, remove specks, blur, threshold or invert it, or
  copy it from another image.
- **[Work on one area only](docs/guide.md#selections):** draw a selection to limit the clean-up actions and SAM to that area.
- **[Remove unwanted parts of an image](docs/guide.md#erasing-from-the-image-inpainting) (optional):** paint over a watermark or stray object and have it filled
  in, either by the LaMa model or by your own ComfyUI workflow.
- **[Action wheel](docs/guide.md#action-wheel):** a pop-up menu at the pointer for the actions you use most, which you can rearrange.

**Managing the dataset**

- **Browse a whole folder:** every image is listed with its tags, caption and mask. Each image keeps its
  unsaved edits and its own undo history while you work on others.
- **[Filter](docs/guide.md#filtering) and [sort](docs/guide.md#sorting):** find images by name, by tags or words (with OR, NOT and wildcards), or by condition,
  such as no caption, unsaved, or over the token limit. Sort by name, date, size, tag count or caption length.
- **[Dataset overview](docs/guide.md#dataset-overview):** a summary of what each image has, image sizes against your training resolution,
  aspect-ratio buckets, tag usage and token lengths. Each figure links to the images behind it.
- **[Find duplicates](docs/guide.md#duplicate-detection):** identical files, the same picture resized or re-saved, and near-duplicates. Extras are
  moved to a folder, never deleted.
- **[Crop](docs/guide.md#cropping)** one image or many with the same rectangle. The originals are kept.
- **[Rename and number](docs/guide.md#rename-and-number)** images together with their tag, caption and mask files. It can be undone.
- **[Export for training](docs/guide.md#exporting-for-training):** a clean copy of the dataset, optionally resized or converted, with masks placed
  where your trainer expects them.
- **[Show a file in your file manager](docs/guide.md#showing-a-file-in-the-file-manager):** right-click an image to open File Explorer, Finder or your Linux file
  manager with the image, its tags file, its caption file or its mask selected.
- **[Crash recovery](docs/guide.md#crash-recovery):** if the browser crashes or the tab is closed, unsaved tags, captions and masks are
  offered again the next time the folder is opened.

Datasetup's own texts can be shown in English, Spanish, Japanese or Simplified Chinese. Every keyboard shortcut
can be changed, and every setting is remembered. The optional features download what
they need only when you ask, or use a program you already have.

## Installation

- **Download:** take `Datasetup-v<version>.zip` from the
  [latest release](https://github.com/TheGhostOfSmittyWerbenjagermanjensen/Datasetup/releases/latest) and
  unpack it anywhere.
- **Or with Git:** `git clone https://github.com/TheGhostOfSmittyWerbenjagermanjensen/Datasetup.git`, and
  `git pull` later to update.

Nothing is installed. To remove Datasetup, delete its folder.

## Running Datasetup

There are two ways to run it. Both edit the same files in the same way.

| | Open the page directly | Use the local server |
|---|---|---|
| What you do | Open `datasetup.html` in the browser | Run the launcher for your system (below) |
| Needs | A browser that can open folders (below) | [Python](https://www.python.org/downloads/) 3.8 or newer |
| Works in | Chrome, Edge, Opera and most Chromium browsers | Every browser |
| SAM, auto-tagging, auto-captioning, erasing, token counts, the downloaded tag lists (suggestions, implied tags, translations), showing a file in the file manager | No (SAM only by connecting to a server started separately) | Yes |

If in doubt, use the server: it works everywhere and is needed for every optional part. Editing tags, captions
and masks, the filters, duplicates, cropping and export work both ways.

### Browser support

Listed roughly by how widely each is used on desktop computers.

| Browser | Open the page directly | Notes |
|---|---|---|
| Chrome | Yes | |
| Edge | Yes | |
| Safari | No | Use the server. Safari cannot open a folder for a page. |
| Firefox | No | Use the server. Firefox cannot open a folder for a page. |
| Opera | Yes | |
| Brave | After one setting | Go to `brave://flags/#file-system-access-api`, set it to Enabled and relaunch. Or use the server. |
| Vivaldi, Arc and other Chromium browsers | Usually | If **Open** says the browser cannot do it, use the server. |

Datasetup has been used most in Chrome, Edge, Firefox and Brave. Safari, Opera and the others should behave
as the table says but have had less testing; if one does not, the server is the fallback.

The first time a page opens a folder directly, the browser asks for permission to view and then to edit the
files in it. Both are needed.

### Platform notes

**Windows.** Double-click `Start Datasetup.bat`. It starts the server and opens
`http://127.0.0.1:8765/` in your default browser. Dragging a dataset folder onto the `.bat` opens that folder
straight away. If no Python is found, it asks once for the path of a `python.exe` you already have (one inside
a ComfyUI folder will do) and remembers it in `local_settings.bat`.

**macOS.** In Terminal, from the Datasetup folder:

```bash
./start-datasetup.sh
```

macOS has no Python until you install one: from [python.org](https://www.python.org/downloads/), or with
`xcode-select --install`, or with Homebrew (`brew install python`).

**Linux.** The same script:

```bash
./start-datasetup.sh
```

Most distributions come with Python 3. The folder window that **Open** shows needs `python3-tk`,
`zenity` or `kdialog`; without any of them the page asks for the path as text instead.

**Any system, by hand:**

```bash
python datasetup_server.py --open
```

Add `--folder "path/to/your/set"` to open a folder straight away, `--port 9000` to use another port, and
`--help` for the rest. Use `python3` where `python` is not found.

The server listens on your own computer only (`127.0.0.1`) and stops by itself when you close Datasetup.

## Quick start

The first time Datasetup starts through its server, a list of **Optional features** opens: the tag lists for
suggestions, auto-tagging, erasing, SAM and the rest, each with its size and whether it is on this computer
already. Tick what you want and press **Set up selected items**, or close it and set things up later. It stays
under **Settings → General → Optional features**.

1. Press **Open** and choose the folder with your images. Sub-folders can be included under Settings.
2. Pick an image in the list. Datasetup opens in **Tags & captions**: the image's tags and caption are at the
   right, to write or change. As you type a tag, suggestions come from the tags your dataset already uses, and
   from Danbooru's or e621's list once you have downloaded it.
3. To change many images at once, select them with the tick boxes on their thumbnails (or Ctrl-click, Shift-click
   or Ctrl+A) and use the **Selected** and **Bulk** tabs. **Auto-tag** and **Auto-caption** fill in tags and
   captions with a model, once each is set up (see below).
4. For masks, press **Masks** at the top left. The image's mask, if it has one, is shown in red over the picture.
5. Paint with the **Brush** (B); right-click erases. **Fill** (G) floods an area. Tidy the mask with the panel on
   the right: **Grow**, **Smooth**, **Fill holes** and so on. The wheel zooms, and holding Space while dragging
   moves the view.
6. Press **Ctrl+S** to save, or **Save all** for everything changed. Then **D** for the next image.

Rest the pointer on any control for a one-line description of what it does.

## Interface overview

![The top bar in the Tags & captions workspace](docs/images/toolbar-tags.png)

*The top bar in Tags & captions.*

![The top bar in the Masks workspace with the tools, and under it the options of the tool in use](docs/images/toolbar.png)

*The top bar in Masks, with the tools and, under it, the options of the tool in use.*

- **Top bar:** the two workspaces, Open, Save and Save all (its arrow holds Export), undo, the mask tools while
  in Masks, image navigation, Fit, Crop, the view mode, Keys, Settings and Exit.
- **Options bar** (Masks only): the settings of the tool you are using, and nothing else.
- **Left:** the images in the folder, as a list or a grid, with a badge for what each has and what is unsaved.
  Above the list are the filters.
- **Right panel:** in Tags & captions, the tags and caption with their tabs; in Masks, actions on the mask, the
  whole of it or only what you have selected.
- **Bottom line:** the image and mask size, the pointer's position and the mask value under it, and memory use.

## Tags and captions

The right panel has five tabs:

| Tab | What it is for |
|---|---|
| **This image** | The tags and the caption of the image on screen, with highlight groups and the dataset's tags below |
| **Selected** | The tags that several selected images share, and those only some have |
| **Bulk** | Add, remove, replace or move tags across the selected images or all of them |
| **Auto-tag** | Suggestions from a tagger model, to take one by one or all together |
| **Auto-caption** | Captions written by a vision-language model, with your own prompt |

<img src="docs/images/bulk.png" alt="The Bulk tab: which images and which files it applies to, then rows to add, remove, replace and move tags, tidy them, and convert or translate them" width="420">

*The Bulk tab, with three images selected.*

- **Select several images** with the tick boxes on their thumbnails, or Ctrl-click, Shift-click or Ctrl+A; **All selected** shows them side by side.
- **Token counts** sit beside the tag and word counts, for CLIP (SD 1.5, SDXL, Illustrious) or T5 (Flux, SD3),
  with a mark in the text where each run of 75 CLIP tokens ends.
- **Tags that may be redundant** are underlined: `dress` beside `red dress`.

- **Implied tags** are underlined too (`animal ears` beside `cat ears`), and tag names can be
  [converted](docs/guide.md#converting-tag-names-between-danbooru-and-e621) between Danbooru and e621 or
  [translated](docs/guide.md#translations).

More in the [full guide](docs/guide.md#tags-and-captions).

### Auto-tagging (optional)

A tagger model looks at each image and suggests tags, which you take one by one or all together. Nothing is
written until you save.

- **Models:** WD v3 and WD 1.4, PixAI, JoyTag, Idolsankaku and Camie can be downloaded from the panel; others of
  the same kinds work from a folder you name.
- **Set-up:** **Settings → AI tools → Set up the tagger**. Use a program on this computer whose Python has
  `onnxruntime`, or let Datasetup make its own environment. It needs Datasetup's server.

More in the [full guide](docs/guide.md#auto-tagging).

### Auto-captioning (optional)

A vision-language model writes each image's caption from your instructions and the image's tags.
Datasetup does not include a model; it uses one you run yourself.

- **Three ways to reach a model:** a program with a server (LM Studio, llama.cpp's server, KoboldCpp, Ollama), a
  GGUF file, or a safetensors model.
- **Set-up:** **Settings → AI tools → Set up the captioner**. It needs Datasetup's server.

More in the [full guide](docs/guide.md#auto-captioning).

## Masks

A mask is a greyscale image the size of the picture: white is trained, black is not, and grey counts for part.
In the **Masks** workspace it is shown in red over the image. Paint it with the tools, let
[SAM](#sam-31-integration-optional) detect an object, then tidy the result with the panel on the right.

### Mask tools

| Tool | What it does |
|---|---|
| **Brush**, **Eraser** | Paint or remove mask, with size, softness, strength and grey level |
| **Fill** | Flood an area, by mask value or by image colour |
| **Lasso** | Outline an area to fill it: freehand, straight lines or a smooth curve |
| **Select** | Limit the panel's actions and SAM to an area |
| **SAM click** | Click an object to mask it (needs [SAM](#sam-31-integration-optional)) |
| **Inpaint** | Mark a place in the image itself to erase or regenerate (see [Erasing from the image](#erasing-from-the-image-optional)) |
| **Pan** | Move the view |

The panel on the right acts on the mask as a whole, or on your selection:

- **Grow / shrink** the outline by a number of pixels.
- **Smooth edges** to even out jagged outlines.
- **Fill holes** and **Remove specks** to clean up small faults.
- **Copy** a mask from one image and paste it onto another.
- **Blur**, **Threshold**, **Invert**, **Clear**, **Fill all**, and **Delete file**.

Each tool's options are described in the [full guide](docs/guide.md#mask-tools).

### Selections

By default the panel's actions, and SAM, use the whole mask. The **Select** tool limits them to an area.

- **Draw it:** a box, a freehand outline, straight lines or a smooth curve. The **New / Add** switch, or Shift,
  adds another.
- **Or click it:** in "Clicking mask areas" mode, click a masked area to select all of it.
- **Adjust it:** drag inside to move, drag the handles to resize.
- **Drop it:** Esc, or the ✕ on the panel's top line.
- **See it:** selections have a moving dashed outline; its colour can be changed under Settings.

The selection never limits the painting tools. More in the [full guide](docs/guide.md#selections).

### Erasing from the image (optional)

The **Inpaint** tool changes the picture itself, not the mask: paint over a watermark, a signature or a stray
object, and it is filled in to match its surroundings.

<img src="docs/images/inpaint.png" alt="The Inpaint tool in use: green strokes over the sun, and the tool's bar with Erase, Generate and Clear strokes" width="640">

*The sun marked for erasing. The green strokes are not the mask and are never saved.*

- **Erase** fills the marked place with the LaMa model. The first time, Datasetup asks and then downloads it
  (208 MB), and makes a small Python environment for it if the tagger's is not there. It is good at plain
  surroundings such as sky, walls and fabric.
- **Generate** sends the marked place to your own ComfyUI, with a prompt and a workflow you built there, for
  cases LaMa cannot handle. Workflows for SDXL, MOSS-Image and Anima come with Datasetup, three of them for the
  LanPaint sampler, and the seed, the sampler's values and the model files can be set from Datasetup.
- **Nothing is written** until you press **Keep**; the original goes to the backups.

More in the guide: [erasing](docs/guide.md#erasing-from-the-image-inpainting) and
[generating through ComfyUI](docs/guide.md#generating-in-the-marked-area-through-comfyui).

### Action wheel

<img src="docs/images/wheel.png" alt="The action wheel open over an image, with Grow highlighted and its amount in the centre" width="460">

Hold **Q** over the image and a ring of eight actions opens at the pointer. Move towards one and let go to run
it. Let go in the centre, or press Esc, to cancel.

The mouse wheel changes the highlighted action's amount, and **Keys → Customise the action wheel** sets which
action sits where. Layers, the quick tap and the editor are in the [full guide](docs/guide.md#action-wheel).

## SAM 3.1 integration (optional)

SAM masks an object from a click, or from a few words describing it. It needs a Python with PyTorch and the
SAM 3.1 model file on your computer. Start Datasetup through its server and open **Settings → AI tools → Set up SAM**.

<img src="docs/images/sam-setup.png" alt="The Set up SAM panel: a program folder, a model file, and Datasetup's own set-up" width="440">

There are two ways to give SAM what it needs:

1. **Use an existing installation.** If ComfyUI, Fizgig or another program on this computer already runs
   SAM 3.1, give its top folder: the one holding both its Python environment and its models. Nothing is
   downloaded, and nothing there is changed.
2. **Let Datasetup set it up.** One button makes a Python environment and downloads the model into
   Datasetup's own folder. With an NVIDIA card this is about 5 GB. The model is Meta's and comes under Meta's SAM
   License, which restricts some uses; Datasetup shows its terms before downloading.

The panel says what it found, or what is missing. [The SAM page](docs/sam.md) covers which folder to give for
each program, what the messages mean, and how to get better results from SAM click.

## Managing the dataset

### Filtering, overview and duplicates

<img src="docs/images/filters.png" alt="The filters above the image list: a name box, a row of icon switches with two switched on and named in a line under them, and the box for tags or words" width="300">

The chart button above the list opens an **overview** of the whole set. Its counts are links to the images in
question.

<img src="docs/images/overview.png" alt="The overview panel: counts of what each image has, image sizes against the training size, bucket shapes, the most used tags and token lengths" width="560">

Three things narrow the list, and they work together:

- **Filter by name.**
- **A row of switches:** no tags file, no caption file, unsaved, over the token limit, and duplicates; in Masks,
  with mask, no mask and unsaved. Any number can be on, and a line under the row names them.
- **Filter by tags or words:** `red dress, -hat` finds images with the first and without the second.

![Three copies of one picture side by side, each with its size and what belongs to it, and the buttons to put the others away](docs/images/duplicates.png)

*Duplicates: a set's images side by side. One is proposed to keep; the others are moved into a `duplicates` folder
with their tags, captions and masks.*

The list can also be sorted by name, date, size, number of tags or caption length. More in the guide:
[filtering](docs/guide.md#filtering), [sorting](docs/guide.md#sorting), [the overview](docs/guide.md#dataset-overview)
and [duplicates](docs/guide.md#duplicate-detection).

### Cropping

**Crop**, in the top bar of both workspaces, cuts the image on screen, or all the selected ones, with one
rectangle. The mask is cut to match, the tags and caption are copied, and the originals are moved into an
`originals` folder; nothing is deleted.

<img src="docs/images/crop.png" alt="Cropping: a rectangle with handles over the image, and a bar with its position, size and shape as exact numbers" width="520">

More in the [full guide](docs/guide.md#cropping).

### Rename and number

The arrow on **Save all** has **Rename and number**, which gives the images one name and a running number in
the order of the list, such as `meadow_001.jpg`. Tags, captions, masks and backups are renamed with their image,
and it can be undone. More in the [full guide](docs/guide.md#rename-and-number).

### Exporting for training

<img src="docs/images/save-menu.png" alt="The arrow on the Save all button, open, with Export for training in its menu" width="420">

The arrow on **Save all** opens **Export for training**. It copies the images with their tags, captions and
masks into another folder, leaves out the `originals`, `backups` and `duplicates` folders, and puts the masks where
the trainer you name looks for them: OneTrainer, Fizgig, ai-toolkit or kohya's scripts. On the way the images can
be made no larger than your training size, and written in one format; their masks follow. Nothing in the open
folder changes.

<img src="docs/images/export.png" alt="The export dialog: the destination folder, the trainer the copy is for with what to tell it, and a count of what will be copied" width="420">

Some trainers, ai-toolkit among them, read every folder inside the image folder as images, which is what the
export is for. More in the guide: [exporting](docs/guide.md#exporting-for-training) and
[where masks are kept](docs/guide.md#where-masks-are-kept).

### Keeping your work safe

- **Backups:** before a mask or text file is first changed, a copy is kept
  ([guide](docs/guide.md#backups)).
- **Crash recovery:** unsaved tags, captions and masks are offered again after a crash or a closed tab
  ([guide](docs/guide.md#crash-recovery)).
- **Show in the file manager:** right-click an image to open its folder with one of its files selected
  ([guide](docs/guide.md#showing-a-file-in-the-file-manager)).

## Keyboard shortcuts

The defaults sit under the left hand while the right holds the mouse. **Keys** in the top bar lists them all
and lets you change any of them.

| Key | Action |
|---|---|
| B / E / X | Brush, eraser, switch between the two |
| G / W / V / S / I / T | Fill, lasso, select, SAM click, inpaint, pan |
| 1 / 2, or Alt+wheel or Ctrl+wheel | Smaller / larger brush |
| 3 / 4, or Shift+wheel | Harder / softer brush |
| A / D | Previous / next image |
| F | Fit the image to the window |
| Q (hold) | The action wheel |
| C | Show or hide the mask |
| Ctrl+Z, Ctrl+Y | Undo, redo |
| Ctrl+S, Ctrl+Shift+S | Save this image, save all |
| Wheel, Space-drag | Zoom, pan |
| Right-click | The opposite of the tool: erase with the brush, remove with SAM click |

While the caret is in a text box the letter keys type, so there only Ctrl+S, Ctrl+Z and their like act, and
Page Up and Page Down change image. The [full list](docs/guide.md#keyboard-shortcuts) has the rest.

## Documentation

- [The full guide](docs/guide.md): tags and captions in depth, auto-tagging and auto-captioning, every tool's
  options, all the keys, settings, what is saved and where, and the privacy protections.
- [SAM 3.1](docs/sam.md): set-up in detail, and working with SAM.
- [Development notes](DEVELOPMENT.md): how it is built and tested.
- [Security policy](SECURITY.md).

## Credits

Datasetup was designed, directed and tested by
[TheGhostOfSmittyWerbenjagermanjensen](https://github.com/TheGhostOfSmittyWerbenjagermanjensen), and written by
[Claude](https://claude.com/claude-code), Anthropic's AI model, working to that direction.

## License

Datasetup is released under the [MIT License](LICENSE).

The `sam_engine` folder is the exception. It holds the code that runs SAM 3.1, taken from Fizgig's port of
ComfyUI's SAM 3 support, and is under the **GNU General Public License v3.0** (see
[`sam_engine/LICENSE`](sam_engine/LICENSE) and [`sam_engine/README.md`](sam_engine/README.md)). It runs in a
process of its own. If you pass on a copy of Datasetup that includes that folder, the GPL's terms apply to it.

SAM, auto-tagging, auto-captioning, erasing, the T5 token count and tag autocomplete use models, lists and
Python packages that are not part of Datasetup. Your computer fetches them
only when you ask, and each keeps its owner's licence; [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md) lists
them.

The toolbar icons are from [Lucide](https://lucide.dev) and keep their own licences: the ISC License, and the MIT
License for the icons that derive from Feather. Both are reproduced in full in
[`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md) and at the top of `datasetup.html`, so the page can be
passed on by itself.
