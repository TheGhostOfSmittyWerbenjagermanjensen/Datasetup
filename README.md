# Mask Studio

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

**Firefox:** use the server. Double-click `Start Mask Studio.bat` and paste your dataset folder's path when it
asks (or drag the folder onto the `.bat`). It opens `http://127.0.0.1:8765/` in your default browser. Without
the `.bat`:

```bat
python mask_studio_server.py --folder "D:\Datasets\my_set" --open
```

**Ctrl+S** saves the current mask; **Save all** saves every unsaved one. Masks are written beside their images
as 8-bit greyscale PNG. White is trained, black is not.

## Keys

| Key | Action |
|---|---|
| B / E / G / K / H | Brush, eraser, fill, SAM click, pan |
| Right-click | The opposite of the tool: erase with the brush, fill with black, remove with SAM click |
| Shift-click | Straight line from the last brush point |
| [ and ] | Brush size |
| { and } | Brush softness |
| Wheel | Zoom at the cursor |
| Space-drag, middle-drag | Pan |
| F | Fit to window |
| Tab | Cycle the view (colour over image, dim outside, mask only, image only) |
| PageUp / PageDown | Previous / next image |
| Ctrl+Z, Ctrl+Y, Ctrl+Shift+Z | Undo, redo |
| Ctrl+C / Ctrl+V | Copy this image's mask / paste it onto the image you are on |

## Tools

Rest the pointer on any control for a one-line description.

- **Brush, eraser:** size, softness, strength and grey level; lighten-only and darken-only modes.
- **Fill:** by mask value or by image colour, with a threshold, optional feather, and a contiguous switch.
- **Grow / shrink:** by a pixel count, with a soft or hard new edge.
- **Smooth edges:** evens out jagged outlines, dents and bumps (typical of SAM masks) without growing the mask.
- **Copy mask between images:** copy one image's mask and paste it onto another, resized to fit, as a
  replacement or combined with what is there. "Paste the previous image's mask" does it in one step.
- **Adjust whole mask:** blur, black-and-white threshold, invert, clear, fill.

## What is kept, and for how long

- Every image you visit keeps its edits and its undo/redo history while the page is open, saved or not.
- Closing or reloading the page discards unsaved edits. The browser asks first.
- If total memory passes the limit in Settings, the oldest history of images not on screen is dropped first.
  Unsaved masks themselves are never dropped.

## Files it writes

- `name-masklabel.png` beside `name.jpg` (or whatever the image is).
- `name-masklabel.png.bak`: a copy of the mask as it was before this tool first overwrote it. Turn this
  off under Settings. Fizgig ignores `.bak` files.

Nothing else is written, and nothing outside the folder you open.

## SAM 3.1 (optional)

A web page cannot run the model, so the local server does. The server needs a Python that has PyTorch, and
code that can load the model. The page talks to it at `http://127.0.0.1:8765` whichever way you opened the page.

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
