# Mask Studio

A mask editor for folders of image and `-masklabel.png` pairs (the naming Fizgig and OneTrainer use).

## Start

1. Open `mask-studio.html` in Chrome or Edge.
2. Press **Open folder…**, choose the dataset folder, and allow editing when the browser asks.
3. Edit. **Ctrl+S** saves the current mask; **Save all** saves every unsaved one.

Masks are written beside their images as 8-bit greyscale PNG. White is trained, black is not.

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

## What is kept, and for how long

- Every image you visit keeps its edits and its undo/redo history while the page is open, saved or not.
- Closing or reloading the page discards unsaved edits. The browser asks first.
- If total memory passes the limit in Settings, the oldest history of images not on screen is dropped first.
  Unsaved masks themselves are never dropped.

## Files it writes

- `name-masklabel.png` beside `name.jpg` (or whatever the image is).
- `name-masklabel.png.bak`: a copy of the mask as it was before this tool first overwrote it. Turn this
  off under Settings. Fizgig ignores `.bak` files.

## SAM 3.1 (optional)

The page cannot run the model itself, so a small helper does, using Fizgig's own SAM 3.1 code and model file.

1. Open `Start SAM helper.bat` in Notepad, set `FIZGIG` to your Fizgig folder, save, and double-click it.
   Or run:
   ```bat
   "C:\path\to\Fizgig\venv\Scripts\python.exe" mask_studio_sam_server.py --fizgig "C:\path\to\Fizgig"
   ```
   Add `--model "C:\path\to\sam3.1_multiplex_fp16.safetensors"` if it says the model was not found.
2. In the page, open **SAM 3.1 helper** and press **Check connection**.
3. Use **Detect from words**, or the **SAM click** tool.

The helper listens on this computer only and writes no files. Do not run it while Fizgig is training,
since both would use the GPU.
