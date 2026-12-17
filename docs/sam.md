# Datasetup: SAM 3.1

**English** · [Español](sam.es.md) · [日本語](sam.ja.md) · [简体中文](sam.zh.md)

The [README](../README.md#sam-31-integration-optional) has the short version. This page has the rest.

- [Requirements](#requirements)
- [Using an existing installation](#using-an-existing-installation)
- [Automatic set-up](#automatic-set-up)
- [Using SAM](#using-sam)
- [Limiting SAM to a selection](#limiting-sam-to-a-selection)
- [Keeping SAM click to one area](#keeping-sam-click-to-one-area)
- [Improving detection](#improving-detection)
- [Other SAM installations](#other-sam-installations)

## Requirements

A web page cannot run the model, so Datasetup's server does, in a helper process of its own. SAM needs two
things on your computer: a Python that has PyTorch, and the SAM 3.1 model file
(`sam3.1_multiplex_fp16.safetensors`, the same file ComfyUI and Fizgig use). The server itself still needs
nothing installed.

Start Datasetup through its server, then open **Settings → AI tools → Set up SAM**. The panel also opens by itself the
first time you pick the SAM click tool. There are two ways to give SAM what it needs.

<img src="images/sam-setup.png" alt="The Set up SAM panel: a program folder, a model file, and Datasetup's own set-up" width="440">

## Using an existing installation

If a program on this computer already runs SAM 3.1, point Datasetup at it and nothing has to be downloaded.

Give the **top folder of that program**: the folder that holds both its Python environment and its models.

| Program | Folder to give | What Datasetup finds in it |
|---|---|---|
| ComfyUI, portable build | The folder that contains `python_embeded` and `ComfyUI` | `python_embeded\python.exe`, and the model under `ComfyUI\models` |
| ComfyUI, installed by hand or with `comfy-cli` | The `ComfyUI` folder, with its `venv` or `.venv` inside | That environment's Python, and the model under `models` |
| ComfyUI inside Stability Matrix | Usually `Data\Packages\ComfyUI` in your Stability Matrix folder | Its `venv`. Models shared between packages usually live in `Data\Models`: put the model file's path in **Model file** if it is not found |
| ComfyUI Desktop | Its base folder (usually the one holding `.venv` and `models`) | `.venv`, and the model under `models` |
| Fizgig | The folder that holds `fizgig.py` | `venv`, and the model under `user_data\models` |
| Anything else with PyTorch | The folder that holds its `venv`, `.venv` or `env` | That Python; give the model file's path in **Model file** |

On macOS and Linux the same folders apply; the Python is found at `venv/bin/python` and so on.

Datasetup starts SAM with that program's Python and reads its model file. It installs nothing there and
changes nothing there. The panel then says what it found, or what is missing:

- **No Python was found:** the folder is not the program's top folder. Go up a level, or pick the folder that
  has `venv`, `.venv` or `python_embeded` in it.
- **No model file was found:** the model is kept somewhere else (a shared models folder, for example). Put the
  file's own path in **Model file**.
- **That Python is missing what SAM needs:** the program does not have PyTorch, torchvision, transformers,
  safetensors, numpy, Pillow and SciPy (or OpenCV). Choose another program, or use Datasetup's own set-up.

The choice is remembered in `local_sam.json` beside the server (Git ignores it). From the command line,
`--sam "C:\ComfyUI"` gives the same folder; it applies until a choice has been saved from the page.

## Automatic set-up

For a computer with no such program. **Set up inside Datasetup** makes a Python environment in a folder named
`sam_env` beside the server, installs PyTorch and a few packages into it, and downloads the model into
`models`. It fetches only what is still missing.

- **Size:** about 5 GB with an NVIDIA card (PyTorch about 3 GB, the model 1.75 GB), and several minutes.
- **Without an NVIDIA card:** a smaller processor-only PyTorch is installed. SAM works but is slow, tens of
  seconds a click.
- **Needs:** an internet connection, and a full Python 3.9 or newer running the server (from python.org or
  similar, not one embedded in another program).
- **Progress** is shown in the panel. It can be cancelled, and an interrupted model download carries on from
  where it stopped.
- **To remove it,** press **Remove Datasetup's own set-up** in the same panel. It appears whenever any of
  the set-up is on disk, finished or not, and says how much space it frees. Another program's folder is never
  touched.

### The model's licence

The model is downloaded from Comfy-Org on Hugging Face. It is Meta's and is not part of Datasetup. It comes
under Meta's [SAM License](https://github.com/facebookresearch/sam3/blob/main/LICENSE), which is not an open-source
licence. Among other things it forbids military, weapons, nuclear and espionage uses, and requires that copies be
passed on only under the same licence. Datasetup shows this before it downloads the model.
[`THIRD_PARTY_NOTICES.md`](../THIRD_PARTY_NOTICES.md) has a fuller summary.

### Switching between the two

- Pressing **Set up inside Datasetup** switches SAM to Datasetup's own set-up once it is complete, even if
  another program's folder was in use. Until then, and if you cancel, that program stays in use.
- With a model file named in **Model file**, only the Python environment is made and no model is downloaded.
- Once the own set-up exists, the same button reads **Use Datasetup's own set-up** and switches at once.
- To go back to another program, put its folder in **Program folder** and press **Apply**.

## Using SAM

- **SAM click** (S): click an object and it is applied to the mask as **Result** says. With the usual "Add to
  mask" that adds it. A right-click does the opposite: it removes, or adds when Result is "Subtract from mask".
- **Detect from words:** on the SAM click options bar, type what to mask in **Mask these** (for example
  `person, red dress`), optionally what to leave out, and press **Detect** (Shift+W, "Detect from words" in the list of keys).
- **Confidence** sets how sure SAM must be before something found from words is kept.
- **Result** chooses what happens to the mask, for clicks and for words alike: add to it, subtract from it,
  replace it, or keep only the overlap.

The first use after starting loads the model, which takes a few seconds. While you wait, the message at the
top of the image says what SAM is doing and for how long.

### Troubleshooting

Open **Settings → AI tools → Set up SAM** and unfold **What SAM's helper last said**. It shows the last lines the SAM
process wrote: the step it reached, or the error that stopped it. The same lines appear in the server's window,
marked `[SAM]`.

## Limiting SAM to a selection

SAM sometimes cannot tell where a small detail ends. Make a selection around the detail with the **Select**
tool: SAM click and Detect from words then work inside it only.

- Nothing outside the selection can be marked.
- SAM is sent the rectangle around your selection, so a small detail reaches the model at a larger size.
- Parts of the image inside that rectangle but outside your shape are still seen by SAM, so they can influence
  what it finds, even though they are never marked.
- "Replace mask" and "Keep only overlap" change the inside of the selection and leave the rest alone.
- The selection's handles can be dragged while SAM click is the active tool. Esc drops it.

## Keeping SAM click to one area

These are on the SAM click options bar.

- **One connected area** keeps only the area joined to your click, for when SAM marks stray patches
  elsewhere.
- **Bridge gaps** sets how strictly: 0 keeps only pixels that touch; a higher number also keeps pieces up to
  that many pixels away.
- **Fill holes** closes enclosed holes in what SAM finds, for clicks and for words.

### Stopping at a border you paint

**Stop at** sets a wall that SAM click will not cross. When SAM cannot find where a feature ends, paint a line
along that edge with the brush or lasso, then click inside. The new area stops at your line, even a one-pixel
one.

- **Mask I painted:** only what you drew with the brush, lasso or fill in this session is a wall. Earlier SAM
  results are not, so follow-up clicks can keep filling in the same feature.
- **Any existing mask:** everything already masked is a wall, including earlier SAM results and masks loaded
  from disk.

## Improving detection

### Add points to the same click

**Shift-click** another spot on the same feature. The last answer is taken back and SAM is asked again with
every point so far, which usually gives one fuller result.

- **Ctrl+Shift-click** marks a spot to leave out.
- Shift+right-click does the same, except in Firefox, which always opens its own menu for that combination.
- The points are shown as green and red dots, and the whole thing is one undo step.
- **Without a key:** switch on **Collect points** on the bar. A left click then places a "this" point and a
  right click a "not this" point, and SAM waits. **Run**, beside the switch, asks once with all of them, and the
  ✕ takes the points away.

### Close what is left

- **Fill holes** (Clean up) closes patches left inside a result. To limit it to one feature, first click that
  area with Select in "Clicking mask areas" mode.
- **Fill** with *Sample: Image colours* fills outward from a click through similar colours. Change
  **Threshold** right after and the same fill is redone, so you can adjust it until the area is right.

## Other SAM installations

For a model other than SAM 3.1, or an installation Datasetup cannot use as above, give the server an
adapter: one Python file that knows how to load and call your installation.

```bat
python datasetup_server.py --sam-module my_adapter.py --model "C:\models\my_sam_file"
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

Do not run SAM while a training run is using the same GPU. **Unload the model**, in this panel and under
Settings → AI tools, frees the graphics card without closing Datasetup.
