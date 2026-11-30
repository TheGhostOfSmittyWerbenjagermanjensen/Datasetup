# Mask Studio

![Version](https://img.shields.io/badge/version-1.0.0-8f73d6)
![License](https://img.shields.io/badge/license-MIT-blue)

A mask editor for folders of image and `-masklabel.png` pairs (the naming Fizgig and OneTrainer use).

Brush, eraser, fill, grow/shrink, blur, grey levels, optional SAM 3.1 detection, and per-image undo history
that survives switching between images.

## Start

There are two ways to run it. Both edit the same files in the same way.

| | Open the page directly | Use the local server |
|---|---|---|
| Browsers | Chrome, Edge, Brave (see below) | Any, including Firefox |
| Needs | Nothing | Python 3.8 or newer |
| How | Open `mask-studio.html`, press **Open folder…** | Run `Start Mask Studio.bat` |

**Brave:** go to `brave://flags/#file-system-access-api`, set it to Enabled, and relaunch. Or use the server.

**Firefox:** use the server. Double-click `Start Mask Studio.bat`: it opens `http://127.0.0.1:8765/` in your
default browser, and you choose the dataset folder there with **Open folder…**. (Dragging a folder onto the
`.bat` opens that folder straight away.) Without the `.bat`:

```bat
python mask_studio_server.py --folder "D:\Datasets\my_set" --open
```

**Ctrl+S** saves the current mask; **Save all** saves every unsaved one. Masks are written beside their images
as 8-bit greyscale PNG. White is trained, black is not.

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
| Q, or the eye button | Show or hide the mask |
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

## Layout

- **Top bar:** files, undo, the tools, image navigation, the view mode, Keys and Settings.
- **Options bar** (under it): the settings of the tool you are using, and nothing else.
- **Right panel:** actions on the mask: the whole of it, or only what you have selected. Its top line says which.
- **Settings:** mask colour and opacity, memory, backups, closing, and the SAM server address.

Rest the pointer on any control for a one-line description.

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

## Settings and defaults

Every setting, and every changed key, is remembered between sessions. Under **Settings** you can save the
current values as your own defaults and reset everything to them, or to the original values. To reset less:
double-click a setting's name for that one, **↺ Reset** on the options bar for the current tool, or **↺** on a
panel group.

When the page is served by `mask_studio_server.py`, settings are also kept in `local_settings.json` beside it,
so they survive a browser that clears its storage. Opened directly from disk, they live in the browser only.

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
  grey). Faint grey dimples enclosed in the mask are raised in the same way. The ring is followed no further than the set width from the hole, and never closer to the outside of
  the mask than to the hole, so a soft outer edge stays soft. *Remove specks* deletes isolated dots and thin
  lines up to that width, such as stray patches from SAM. Larger holes and larger areas are left as they are.
- **Empty masks are not saved:** saving a wholly black mask writes no file. If the image already had a mask
  file, it is removed (kept as `.bak` when that setting is on), so a cleared image is simply an image without
  a mask.
- **Whole mask:** blur, black-and-white threshold, invert, clear, fill. *Delete file* removes the image's mask
  file from the folder, so the image has no mask at all. It asks first, and keeps a `.bak` copy when that setting is on and no `.bak` exists yet.
- **SAM click:** see below.

## What is kept, and for how long

- Every image you visit keeps its edits and its undo/redo history while the page is open, saved or not.
- Closing or reloading the page discards unsaved edits. The browser asks first.
- If total memory passes the limit in Settings, the oldest history of images not on screen is dropped first.
  Unsaved masks themselves are never dropped.

## Opening a folder through the server

In server mode, **Open folder…** shows this computer's own folder window (the server opens it, since the
browser cannot). If no such window can be shown, the page asks for the path as text instead; Shift-click
**Open folder…** to type or paste a path directly.

## Closing

- **Exit** offers to save unsaved masks, then stops the server; its window closes by itself.
- Closing the tab or the browser also stops the server, a few seconds after the last Mask Studio tab is gone.
  A reload does not. If there is unsaved work, the browser asks before the tab closes; it can only offer
  "leave" or "stay", so use **Exit** when you want to be offered a save.
- Both the question about unsaved masks and the automatic stop can be turned off under **Settings → Closing**.
  `--keep-running` on the server's command line also disables the automatic stop.

## Files it writes

- `name-masklabel.png` beside `name.jpg` (or whatever the image is).
- `name-masklabel.png.bak`: a copy of the mask as it was before this tool first overwrote it. Turn this
  off under Settings. Fizgig ignores `.bak` files.

Nothing else is written, and nothing outside the folder you open.

## SAM 3.1 (optional)

A web page cannot run the model, so the local server does. The server needs a Python that has PyTorch, and
code that can load the model. The page talks to it at `http://127.0.0.1:8765` whichever way you opened the page.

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

### With Fizgig

The first time `Start Mask Studio.bat` runs, it asks for your Fizgig folder and saves the answer in
`local_settings.bat` beside it. That file is yours: Git ignores it, so updating Mask Studio never touches it.
Delete it to be asked again. The server then runs on Fizgig's Python and uses Fizgig's SAM 3.1 code and model.
Without the `.bat`:

```bat
"C:\Fizgig\venv\Scripts\python.exe" mask_studio_server.py --fizgig "C:\Fizgig"
```

Add `--model "C:\path\to\sam3.1_multiplex_fp16.safetensors"` if it says the model was not found.

### Other SAM installations

The server does not depend on Fizgig. Give it an adapter: one Python file that knows how to load and call
your installation.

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

No adapter for another program ships with Mask Studio yet. `--mock` starts the server with a fake model that
returns fixed shapes, to check the page and server are talking.

Do not run SAM while a training run is using the same GPU.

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

The toolbar icons are from [Lucide](https://lucide.dev) and keep their own licences: the ISC License, and the MIT
License for the icons that derive from Feather. Both are reproduced in full in
[`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md) and at the top of `mask-studio.html`, so the page can be
passed on by itself.
