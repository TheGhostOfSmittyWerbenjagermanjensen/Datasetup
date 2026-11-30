# Mask Studio

![Version](https://img.shields.io/badge/version-1.1.0-8f73d6)
![License](https://img.shields.io/badge/license-MIT-blue)

**A mask editor for image datasets.** Point it at a folder of images and paint, fill, clean up and detect masks
for all of them without loading files one at a time. It runs in your browser, on your own computer.

Masks are saved beside their images as `name-masklabel.png`, the naming that OneTrainer, Fizgig and other LoRA
trainers read. White is trained, black is not, and grey levels count for part.

![The editor: the image list, the tools, and a mask being painted in red over a figure's yellow coat, inside a selection box](docs/images/editor.png)

*A mask half made: the head is masked already, and the brush is painting the coat. Masked areas are tinted red.*

## Contents

- [What it does](#what-it-does)
- [Get it](#get-it)
- [Start it](#start-it)
- [First steps](#first-steps)
- [Layout](#layout)
- [Tools](#tools)
- [Selecting where actions and SAM apply](#selecting-where-actions-and-sam-apply)
- [The action wheel](#the-action-wheel)
- [Keys](#keys)
- [Settings and defaults](#settings-and-defaults)
- [SAM 3.1 (optional)](#sam-31-optional)
- [What is kept, and for how long](#what-is-kept-and-for-how-long)
- [Opening a folder through the server](#opening-a-folder-through-the-server)
- [Files it writes](#files-it-writes)
- [Closing](#closing)
- [Privacy protections and exact values](#privacy-protections-and-exact-values)
- [Credits](#credits) and [License](#license)

## What it does

- **Works through a whole folder.** Every image is listed with its mask; move between them with A and D. Each
  image keeps its unsaved edits and its own undo history while you work on the others.
- **Painting tools:** brush and eraser with size, softness, strength and grey level; fill by mask value or by
  image colour; lasso with freehand, straight-line and curved outlines.
- **Actions on the mask:** grow, shrink, smooth edges, fill holes, remove specks, blur, threshold, invert, and
  copying a mask from one image to another.
- **Selections:** limit those actions, and SAM, to a box, an outline, or mask areas you click.
- **An action wheel** at the pointer for the actions you use most, with your own layout.
- **SAM 3.1 detection (optional):** click an object, or describe it in words. Mask Studio can use a SAM 3.1
  that is already on your computer, or set one up itself.
- **Your keys and defaults:** every key can be changed, and every setting is remembered.

## Get it

- **Download:** take `Mask-Studio-v<version>.zip` from the
  [latest release](https://github.com/TheGhostOfSmittyWerbenjagermanjensen/Mask-Studio/releases/latest) and
  unpack it anywhere.
- **Or with Git:** `git clone https://github.com/TheGhostOfSmittyWerbenjagermanjensen/Mask-Studio.git`, and
  `git pull` later to update.

Nothing is installed. To remove Mask Studio, delete its folder.

## Start it

There are two ways to run it. Both edit the same files in the same way.

| | Open the page directly | Use the local server |
|---|---|---|
| What you do | Open `mask-studio.html` in the browser | Run the launcher for your system (below) |
| Needs | A browser that can open folders (below) | [Python](https://www.python.org/downloads/) 3.8 or newer |
| Works in | Chrome, Edge, Opera and most Chromium browsers | Every browser |
| SAM | Only by connecting to a server you started separately | Yes |

If in doubt, use the server: it works everywhere and is needed for SAM.

### By browser

Listed roughly by how widely each is used on desktop computers.

| Browser | Open the page directly | Notes |
|---|---|---|
| Chrome | Yes | |
| Edge | Yes | |
| Safari | No | Use the server. Safari cannot open a folder for a page. |
| Firefox | No | Use the server. Firefox cannot open a folder for a page. |
| Opera | Yes | |
| Brave | After one setting | Go to `brave://flags/#file-system-access-api`, set it to Enabled and relaunch. Or use the server. |
| Vivaldi, Arc and other Chromium browsers | Usually | If **Open folder…** says the browser cannot do it, use the server. |

Mask Studio has been used most in Chrome, Edge, Firefox and Brave. Safari, Opera and the others should behave
as the table says but have had less testing; if one does not, the server is the fallback.

The first time a page opens a folder directly, the browser asks for permission to view and then to edit the
files in it. Both are needed.

### By operating system

**Windows.** Double-click `Start Mask Studio.bat`. It starts the server and opens
`http://127.0.0.1:8765/` in your default browser. Dragging a dataset folder onto the `.bat` opens that folder
straight away. If no Python is found, it asks once for the path of a `python.exe` you already have (one inside
a ComfyUI folder will do) and remembers it in `local_settings.bat`.

**macOS.** In Terminal, from the Mask Studio folder:

```bash
./start-mask-studio.sh
```

macOS has no Python until you install one: from [python.org](https://www.python.org/downloads/), or with
`xcode-select --install`, or with Homebrew (`brew install python`).

**Linux.** The same script:

```bash
./start-mask-studio.sh
```

Most distributions come with Python 3. The folder window that **Open folder…** shows needs `python3-tk`,
`zenity` or `kdialog`; without any of them the page asks for the path as text instead.

**Any system, by hand:**

```bash
python mask_studio_server.py --open
```

Add `--folder "path/to/your/set"` to open a folder straight away, `--port 9000` to use another port, and
`--help` for the rest. Use `python3` where `python` is not found.

The server listens on your own computer only (`127.0.0.1`) and stops by itself when you close Mask Studio.

## First steps

1. Press **Open folder…** and choose the folder with your images. Sub-folders can be included under Settings.
2. Pick an image in the list. Its mask, if it has one, is shown in red over the picture.
3. Paint with the **Brush** (B); right-click erases. **Fill** (G) floods an area. The wheel zooms, and holding
   Space while dragging moves the view.
4. Tidy the result with the panel on the right: **Grow**, **Smooth**, **Fill holes** and so on.
5. Press **Ctrl+S** to save, or **Save all** for every changed mask. Then **D** for the next image.

Masks are written as 8-bit greyscale PNG beside their images. Rest the pointer on any control for a one-line
description of what it does.

## Layout

![The top bar with the tools, and under it the options of the tool in use](docs/images/toolbar.png)

- **Top bar:** files, undo, the tools, image navigation, the view mode, Keys, Settings and Exit.
- **Options bar** (under it): the settings of the tool you are using, and nothing else.
- **Left:** the images in the folder, with a tag for those that have a mask and those with unsaved changes.
  The box above the list filters by name or by state.
- **Right panel:** actions on the mask: the whole of it, or only what you have selected. Its top line says
  which.
- **Bottom line:** the image and mask size, the pointer's position and the mask value under it, and memory use.

## Tools

- **Brush, eraser:** size, softness, strength and grey level; lighten-only and darken-only modes.
- **Fill:** by mask value or by image colour (a fuzzy select that fills), with a threshold you can keep adjusting
  after the click, optional feather, a contiguous switch, and an option to stop at existing mask.
- **Lasso:** outline an area to fill it. Freehand (drag), straight lines or a smooth curve (click points, then
  Enter or double-click). Anti-aliasing can be switched off, and a feather softens the edge. Starting with
  the right mouse button erases the area instead.
- **Grow / shrink:** by a pixel count, with a soft or hard new edge.
- **Smooth edges:** evens out jagged outlines, dents and bumps (typical of SAM masks) without growing the mask.
- **Copy mask between images:** copy one image's mask and paste it onto another, resized to fit, as a
  replacement or combined with what is there. "Paste the previous image's mask" does it in one step.
- **Clean up:** *Fill holes* fills enclosed holes and gaps up to a width you set, such as the dots Fill leaves
  along a brushed border. The hole and the faint grey ring around it are raised to the level of the solid mask
  around them, so a hole in a white area becomes plain white (and a hole in an evenly grey area becomes that
  grey). Faint grey dimples enclosed in the mask are raised in the same way. The ring is followed no further
  than the set width from the hole, and never closer to the outside of the mask than to the hole, so a soft
  outer edge stays soft. *Remove specks* deletes isolated dots and thin
  lines up to that width, such as stray patches from SAM. Larger holes and larger areas are left as they are.
- **Empty masks are not saved:** saving a wholly black mask writes no file. If the image already had a mask
  file, it is removed (kept as `.bak` when that setting is on), so a cleared image is simply an image without
  a mask.
- **Whole mask:** blur, black-and-white threshold, invert, clear, fill. *Delete file* removes the image's mask
  file from the folder, so the image has no mask at all. It asks first, and keeps a `.bak` copy when that
  setting is on and no `.bak` exists yet.
- **SAM click:** see below.

## Selecting where actions and SAM apply

By default the right panel's actions, and SAM, use the whole mask. The **Select** tool limits them:

- **Box, freehand outline, straight lines, smooth curve:** draw the area. Hold Shift to add another. Drag
  inside a selection to move it, drag its handles to resize it, and drag a curve's points to reshape it.
- **Clicking mask areas:** click a connected masked area to select all of it, with no outline to draw.
  Shift-click adds or removes areas. Grow, shrink, smooth, blur and Fill holes then act on those areas alone,
  even where they grow past their old edges.
- **Invert selection** swaps to everything else. **Erase inside** and **Fill inside** clear or fill it.
- Esc, right-click, or the ✕ on the panel's top line drops the selection.

The selection limits the panel's actions and SAM. Brush, eraser, fill and lasso still paint anywhere.

## The action wheel

<img src="docs/images/wheel.png" alt="The action wheel open over an image, with Grow highlighted and its amount in the centre" width="460">

Hold **Q** with the pointer over the image and a ring of eight actions opens around it. Move towards one and
let go of the key to run it; let go in the centre, or press Esc, to cancel. Once the places are familiar it
works without looking: hold, flick, release.

- **Amounts:** while Grow, Shrink, Smooth, Fill holes, Remove specks or Blur is highlighted, the mouse wheel
  changes its pixel amount, shown in the centre.
- **Layers:** the wheel has two layers to begin with. While it is open, Tab (or the mouse wheel with nothing
  highlighted, a right-click, or a number key) moves between them.
- **A quick tap** of Q instead of a hold leaves the wheel open, to click an action with the mouse.
- **Your own wheel:** **Keys → Customise the action wheel…** shows each layer as a grid laid out like the
  wheel. Choose any action for any place, leave places empty, and add up to four layers. The wheel is kept with
  your other settings, and Q can be changed to another key under Keys.

<img src="docs/images/wheel-editor.png" alt="The wheel's editor: each layer as a grid of choices laid out like the wheel" width="420">

## Keys

These are the defaults, chosen to sit under the left hand while the right holds the mouse. **Keys** in the top
bar lists them all and lets you change any of them.

| Key | Action |
|---|---|
| B / E / X | Brush, eraser, switch between the two |
| G / V / W / S / T | Fill, select, lasso, SAM click, pan |
| 1 / 2, or Ctrl+wheel | Smaller / larger brush |
| Wheel over a number field that has focus | Raise or lower the number (Shift: by ten) |
| 3 / 4, or Shift+wheel | Harder / softer brush |
| A / D | Previous / next image |
| Tab | Next view mode |
| Q (hold) | The action wheel: see below |
| C, or the eye button | Show or hide the mask |
| F | Fit to window |
| Shift+D / Shift+A / Shift+S | Grow, shrink, smooth edges |
| Shift+F / Shift+R | Fill holes, remove specks |
| Shift+V / Ctrl+X | Invert the selection, erase inside it |
| Shift+W | Detect from words |
| Esc | Clear the selection |
| Ctrl+Z, Ctrl+Y | Undo, redo |
| Ctrl+S, Ctrl+Shift+S | Save this mask, save all |
| Ctrl+C / Ctrl+V / Ctrl+Shift+V | Copy mask, paste, paste the previous image's mask |
| Wheel, Space-drag, middle-drag | Zoom, pan |
| Right-click | The opposite of the tool: erase with the brush, fill with black, remove with SAM click |
| Shift-click | Straight line from the last brush point |
| Enter / Backspace / Esc, while placing outline points | Close the shape, remove the last point, cancel |

The right-hand keys from earlier versions still work unless you give them to something else: `[` `]` `{` `}`,
L, H, M, R, `=`, `-`, the arrow keys, PageUp / PageDown and Ctrl+Enter.

## Settings and defaults

Every setting, and every changed key, is remembered between sessions. Under **Settings** you can save the
current values as your own defaults and reset everything to them, or to the original values. To reset less:
double-click a setting's name for that one, **↺ Reset** on the options bar for the current tool, or **↺** on a
panel group.

When the page is served by `mask_studio_server.py`, settings are also kept in `local_settings.json` beside it,
so they survive a browser that clears its storage. Opened directly from disk, they live in the browser only.

## SAM 3.1 (optional)

A web page cannot run the model, so Mask Studio's server does, in a helper process of its own. SAM needs two
things on your computer: a Python that has PyTorch, and the SAM 3.1 model file
(`sam3.1_multiplex_fp16.safetensors`, the same file ComfyUI and Fizgig use). The server itself still needs
nothing installed.

Start Mask Studio through its server, then open **Settings → Set up SAM…**. The panel also opens by itself the
first time you pick the SAM click tool. There are two ways to give SAM what it needs.

<img src="docs/images/sam-setup.png" alt="The Set up SAM panel: a program folder, a model file, and Mask Studio's own set-up" width="440">

### Use an existing installation (the usual way)

If a program on this computer already runs SAM 3.1, point Mask Studio at it and nothing has to be downloaded.

Give the **top folder of that program**: the folder that holds both its Python environment and its models.

| Program | Folder to give | What Mask Studio finds in it |
|---|---|---|
| ComfyUI, portable build | The folder that contains `python_embeded` and `ComfyUI` | `python_embeded\python.exe`, and the model under `ComfyUI\models` |
| ComfyUI, installed by hand or with `comfy-cli` | The `ComfyUI` folder, with its `venv` or `.venv` inside | That environment's Python, and the model under `models` |
| ComfyUI inside Stability Matrix | Usually `Data\Packages\ComfyUI` in your Stability Matrix folder | Its `venv`. Models shared between packages usually live in `Data\Models`: put the model file's path in **Model file** if it is not found |
| ComfyUI Desktop | Its base folder (usually the one holding `.venv` and `models`) | `.venv`, and the model under `models` |
| Fizgig | The folder that holds `fizgig.py` | `venv`, and the model under `user_data\models` |
| Anything else with PyTorch | The folder that holds its `venv`, `.venv` or `env` | That Python; give the model file's path in **Model file** |

On macOS and Linux the same folders apply; the Python is found at `venv/bin/python` and so on.

Mask Studio starts SAM with that program's Python and reads its model file. It installs nothing there and
changes nothing there. The panel then says what it found, or what is missing:

- **No Python was found:** the folder is not the program's top folder. Go up a level, or pick the folder that
  has `venv`, `.venv` or `python_embeded` in it.
- **No model file was found:** the model is kept somewhere else (a shared models folder, for example). Put the
  file's own path in **Model file**.
- **That Python is missing what SAM needs:** the program does not have PyTorch, torchvision, transformers,
  safetensors, numpy, Pillow and SciPy (or OpenCV). Choose another program, or use Mask Studio's own set-up.

The choice is remembered in `local_sam.json` beside the server (Git ignores it). From the command line,
`--sam "C:\ComfyUI"` gives the same folder; it applies until a choice has been saved from the page.

### Let Mask Studio set it up

For a computer with no such program. **Set up inside Mask Studio** makes a Python environment in a folder named
`sam_env` beside the server, installs PyTorch and a few packages into it, and downloads the model into
`models`. It fetches only what is still missing, so with a model file already named in the panel it sets up the
Python only.

- With an NVIDIA card this is about 5 GB (PyTorch about 3 GB, the model 1.75 GB) and takes several minutes.
  Without one, a smaller processor-only PyTorch is installed and SAM works but is slow (tens of seconds a
  click).
- It needs an internet connection, and the Python that runs the server must be a full Python 3.9 or newer
  from python.org or similar, not one embedded in another program.
- Progress is shown in the panel, and it can be cancelled; an interrupted model download carries on from where
  it stopped.
- To remove it, delete the `sam_env` and `models` folders.

The model is downloaded from Comfy-Org on Hugging Face. It is Meta's, under Meta's SAM License, and is not
part of Mask Studio.

When both exist, an existing installation you have named is used in preference to Mask Studio's own.

### Limiting SAM to a selection

SAM sometimes cannot tell where a small detail ends. Make a selection around the detail with the **Select**
tool (any shape, or clicked mask areas): SAM click and Detect from words then work inside it only.

SAM itself takes a rectangular picture, so it is sent the rectangle around your selection, and what it finds is
then kept only where the selection is. Two effects follow: nothing outside the selection can be marked, and a
small detail reaches the model at a larger size. Parts of the image inside that rectangle but outside your
shape are still visible to SAM, so they can influence what it finds, even though they are never marked.

With a selection, "Replace mask" and "Keep only overlap" change the inside of the selection and leave the rest
of the mask alone. The selection's handles can be dragged while SAM click is the active tool. Esc drops it.

### Keeping SAM click to one area

When SAM marks stray patches away from what you clicked, tick **Click: one connected area** on the SAM
options bar. Only the area joined to your click is kept. **Bridge gaps** sets how strictly: 0 keeps only
pixels that touch; a higher number also keeps pieces up to that many pixels away. **Fill holes** closes
enclosed holes in what SAM finds, for clicks and for words.

**Stop at** sets a wall that SAM click will not cross. When SAM cannot find where a feature ends, paint a
line along that edge with the brush or lasso, then click inside: the new area stops at your line, even a
one-pixel one.

- **Mask I painted:** only what you drew with the brush, lasso or fill in this session counts as a wall.
  Earlier SAM results do not, so follow-up clicks can keep filling in the same feature.
- **Any existing mask:** everything already masked is a wall, including earlier SAM results and masks loaded
  from disk.

### When SAM misses part of a feature

- **Shift-click** another spot on the same feature. This does not start a new search: the last answer is taken
  back and SAM is asked again with every point so far, which usually gives one fuller result. Ctrl+Shift-click
  marks a spot to leave out (Shift+right-click does the same, except in Firefox, which always opens its own
  menu for that combination). The points are shown as green and red dots, and the whole thing is one undo step.
- **Fill holes** (Clean up) closes patches left inside a result. Click the area with Select → "Clicking mask
  areas" first to limit it to that feature, and raise the size as needed.
- **Fuzzy fill:** the Fill tool with *Sample: Image colours* fills outward from where you click through
  similar colours, like a fuzzy select that fills. Right after a fill, change **Threshold** and the same fill
  is redone with the new value, so you can scroll it up or down until the area is right. **Stop at existing
  mask** keeps it from running past borders you painted.

### Other SAM installations

For a model other than SAM 3.1, or an installation Mask Studio cannot use as above, give the server an
adapter: one Python file that knows how to load and call your installation.

```bat
python mask_studio_server.py --sam-module my_adapter.py --model "C:\models\my_sam_file"
```

Run that with the Python environment your SAM installation uses. The adapter defines one function:

```python
def load(model_path):
    """Load the model once and return an object with the two methods below."""
    return MySegmenter(model_path)

class MySegmenter:
    def masks(self, image, prompts, threshold=0.5):
        # image: uint8 numpy array (H, W, 3), RGB.  prompts: list of short phrases.
        # Return a list of {"prompt": <the phrase>, "mask": <bool array (H, W)>}, any number per phrase.
        ...

    def point_mask(self, image, points):
        # points: list of (x, y, label) in image pixels; label 1 = this object, 0 = not this.
        # Return one bool array (H, W).
        ...
```

`--mock` starts the server with a fake model that returns fixed shapes, to check the page and server are
talking.

Do not run SAM while a training run is using the same GPU.

## What is kept, and for how long

- Every image you visit keeps its edits and its undo/redo history while the page is open, saved or not.
- Closing or reloading the page discards unsaved edits. The browser asks first.
- If total memory passes the limit in Settings, the oldest history of images not on screen is dropped first.
  Unsaved masks themselves are never dropped.

## Opening a folder through the server

In server mode, **Open folder…** shows this computer's own folder window (the server opens it, since the
browser cannot). If no such window can be shown, the page asks for the path as text instead; Shift-click
**Open folder…** to type or paste a path directly.

## Files it writes

- `name-masklabel.png` beside `name.jpg` (or whatever the image is).
- `name-masklabel.png.bak`: a copy of the mask as it was before this tool first overwrote it. Turn this
  off under Settings. Trainers ignore `.bak` files.

Nothing else is written in the folder you open, and nothing outside it. Beside the server itself, Mask Studio
keeps your settings (`local_settings.json`), your SAM choice (`local_sam.json`) and, only if you ask for its own
SAM set-up, the folders `sam_env` and `models`.

## Closing

- **Exit** offers to save unsaved masks, then stops the server; its window closes by itself.
- Closing the tab or the browser also stops the server, a few seconds after the last Mask Studio tab is gone.
  A reload does not. If there is unsaved work, the browser asks before the tab closes; it can only offer
  "leave" or "stay", so use **Exit** when you want to be offered a save.
- Both the question about unsaved masks and the automatic stop can be turned off under **Settings → Closing**.
  `--keep-running` on the server's command line also disables the automatic stop.

## Privacy protections and exact values

Brave and Firefox can add slight noise to pictures a page reads back from a canvas. Mask Studio reads and
writes PNG masks with its own code, so mask values stay exact. A mask stored as something other than PNG
(WebP, JPEG) is read through the canvas and may be off by a level or two in those browsers; saving it once
here rewrites it as PNG.

## Credits

Mask Studio was designed, directed and tested by
[TheGhostOfSmittyWerbenjagermanjensen](https://github.com/TheGhostOfSmittyWerbenjagermanjensen), and written by
[Claude](https://claude.com/claude-code), Anthropic's AI model, working to that direction.

## License

Mask Studio is released under the [MIT License](LICENSE).

The `sam_engine` folder is the exception. It holds the code that runs SAM 3.1, taken from Fizgig's port of
ComfyUI's SAM 3 support, and is under the **GNU General Public License v3.0** (see
[`sam_engine/LICENSE`](sam_engine/LICENSE) and [`sam_engine/README.md`](sam_engine/README.md)). It runs in a
process of its own. If you pass on a copy of Mask Studio that includes that folder, the GPL's terms apply to it.

The toolbar icons are from [Lucide](https://lucide.dev) and keep their own licences: the ISC License, and the MIT
License for the icons that derive from Feather. Both are reproduced in full in
[`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md) and at the top of `mask-studio.html`, so the page can be
passed on by itself.
