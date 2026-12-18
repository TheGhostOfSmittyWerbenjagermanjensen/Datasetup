# Datasetup: development notes and handoff

How the project is put together, how it is tested, and what has and has not been verified.

## Branches

- `main` is the released state. Development happens on `claude/dev` and reaches `main` by pull request.
- Never commit `__pycache__/`, `local_settings.json`, `local_settings.bat` or anything in `tests/data*`.

## The tags-and-captions work: where it stands

`claude/tags-and-captions` (off `main` at v1.3.0) carried the second workspace and everything listed below, and
was merged to `main` on 2026-12-08 **without a release**: the README badge was left at 1.3.0 on purpose, so that
the release workflow made none. The rename from **Mask Studio** to **Datasetup** followed as a change of its own
(2026-12-09), with the badge raised to **2.0.0**, the owner's choice for the first release under the new name.
Mockups agreed with the
owner are the Artifact "Tag and caption workspace mockups" (third row is the layout that was built).

Done:

- Workspace switch; Tags and Caption boxes (endings in Settings), save options, per-box undo, highlight groups.
- Image list as list or grid, multi-select, the bar and side-by-side view of the selected images, the text filter.
- Right panel: This image / Selected / Bulk; Dataset tags as chips (Ctrl-click for several).
- Alt-drag of tags, the one-per-line view, redundant-tag underlines with per-image and listed exceptions.
- Crop (exact numbers, linked across a selection, originals folder, restore, all-or-nothing), own colour picker,
  top bar icons that drop key hints and then words, `askText` dialog.
- Auto-tagging (the owner's "phase 2"), see [The tagger](#the-tagger) below.
- Auto-captioning (their "phase 3"): see [The captioner](#the-captioner) below.

Agreed with the owner but not built yet, in the order discussed:

1. Later, not ruled out: taggers that are not published as ONNX (see [The tagger](#the-tagger)); writing masks into images as
   transparency (both ai-toolkit and kohya accept `alpha_mask`), should a separate mask file prove awkward.

Small things left open: none recorded. The owner once reported `name-crop.caption` left behind after Restore and
later thought it a misreading; the crop suite checks that nothing of a crop stays beside a restored image.

One check in `sel.js` ("a point lying on a resize handle...") used to fail now and then, always with the point
at 65,137 instead of 60,140. The likely cause was the test and not the editor: it pressed the mouse button before
the image had been re-seated after the tool's options bar changed height, so the point was grabbed a few pixels
off-centre and kept that offset. The test now waits first. If it fails again, that explanation was wrong.

## Files

| File | What it is |
|---|---|
| `datasetup.html` | The whole editor in one file, no dependencies. **Built** from `src/` by `build.py`: do not edit it by hand |
| `src/`, `build.py` | The page's source in parts, and the script that joins them (see [How the page is organised](#how-the-page-is-organised)) |
| `datasetup_server.py` | Optional local server: folder access for browsers without it, SAM set-up, settings storage |
| `tiny_parquet.py` | A small reader for Parquet files, used by the server for the tag dictionary |
| `lang/`, `src/lang/` | The interface in other languages: the built files the page loads, and their sources |
| `workflows/` | The ComfyUI inpainting workflows that come with Datasetup, in API form |
| `datasetup_sam_worker.py` | The process that holds the SAM model; started by the server |
| `datasetup_tag_worker.py` | The process that holds the tagging model (onnxruntime); started by the server |
| `datasetup_caption_worker.py` | The process that holds a GGUF vision-language model (llama-cpp-python); started by the server |
| `sam_engine/` | The SAM 3.1 code (GPL-3.0, third party) and its tokenizer |
| `Start Datasetup.bat` | Windows launcher for the server. Reads `local_settings.bat` (git-ignored) for a Python path |
| `README.md` | User documentation. Keep it in step with every feature change |
| `THIRD_PARTY_NOTICES.md` | Lucide icon licence (ISC, some icons MIT) |
| `start-datasetup.sh` | macOS and Linux launcher for the server |
| `docs/` | The full guide (`guide.md`) and the SAM page (`sam.md`), which hold the detail the README leaves out; the README's pictures (`images/`), and the two scripts that make them: `sample_images.py` draws a picture set, `screenshots.js` photographs the interface |
| `tests/` | Playwright suites, test data generator, `run_all.sh` |

## How the page is organised

`datasetup.html` is one file so that it opens straight from disk and can be passed on by itself, but it is
**built**: its source is the parts in `src/`, and `build.py` joins them.

```bash
python build.py            # write datasetup.html from src/
python build.py --check    # exit with 1 if datasetup.html is not what src/ gives
```

- **Change the parts, never `datasetup.html`.** Then build, and commit the parts and the built file together.
  The built file stays in the repository so that a clone or a download works without building. The checks on
  GitHub run `build.py --check`, and `tests/run_all.sh` builds before it tests.
- `src/page.html` is the markup, with the licence notices at its top and two marker lines where the rest goes.
  `src/style.css` is the styles. `src/js/` has one file per part of the program.
- The build only joins: no bundler, no minifying, nothing to install. Each part starts with an SPDX licence
  line, which is left out of the page. Everything ends up in one `<script>`, so all parts share their names as
  one file would; there are no imports.
- The order of the script files is the list `PARTS` in `build.py`. It matters where a part uses, as it loads,
  something another part makes. A new file goes after what it needs and before `wiring.js`, which starts
  everything. A file in `src/js` that is not in the list stops the build.
- **Names are shared by all parts.** A function defined in two parts would quietly replace the first (this
  happened once: the captioner's `cpShow` replaced the colour picker's). The build now refuses that. Before
  choosing a prefix for a new part's names and element ids, search `src/` for it.

| Part (`src/js/`) | What is in it |
|---|---|
| `settings` | `FACTORY`, the stored settings, binding of the controls |
| `messages` | toast and the busy message |
| `folder`, `filelist` | the two storage backends, scanning a folder, the image list |
| `documents`, `history`, `view` | PNG decoding and mask loading, undo and redo, drawing the canvas |
| `brush`, `fill`, `lasso`, `shapes`, `selection` | the paint tools; boxes and outlines; where actions apply |
| `cleanup`, `morphology`, `copymask` | fill holes and specks; distance transform, grow, shrink, smooth, blur; copy and paste |
| `save` | PNG writing and saving |
| `inpaint` | the Inpaint brush and erasing from the image |
| `sam` | SAM calls and its set-up panel |
| `pointer` | choosing tools, pointer events on the canvas |
| `texts`, `colourpicker` | the tag and caption boxes, highlight groups; the colour picker |
| `list`, `bulk`, `autotag`, `redundant`, `movetags` | list or grid, selection and filter; Selected, Bulk and Dataset tags; auto-tagging; redundant tags; moving tags |
| `crop` | cropping |
| `keys`, `wheel` | keyboard, the action wheel |
| `complete` | tag autocomplete |
| `caption` | auto-captioning and its set-up panel (listed after `autotag` in the build) |
| `uistate`, `closing`, `tips`, `wiring` | enabling of buttons, leaving, tooltips, and the start-up that connects everything |

Things that are easy to get wrong:

- **Two ways to reach the folder.** `fsBackend` uses the browser's File System Access API (Chrome, Edge, Brave
  with `brave://flags/#file-system-access-api`). `httpBackend` talks to the server (Firefox). `MS` is
  `window.MS_SERVER`, injected by the server into the page it serves; it is null when the file is opened
  directly. Everything must work in both.
- **Never read mask values back from a canvas.** Brave and Firefox add privacy noise to canvas readback. Masks
  are decoded by `decodePngMask` and written by `encodeGrayPng`; outlines are filled by `rasterPolygon`. A canvas
  is used only for display, thumbnails, the JPEG sent to SAM, and image-colour sampling for Fill.
- **A document (`doc`)** is one image's state: `mask` (Uint8Array, `w`×`h`), `undo`/`redo`, `stateId`/`savedId`
  (dirty when they differ), `sel`, `manual`, `samQ`, `view`. Documents stay in `docs` when you switch image, so
  unsaved edits and history survive. `bmp`, `rgba` and `samBlob` are dropped when leaving an image.
- **Every mask change goes through `commit(d, before, hint, paint)`**, which finds the changed rectangle, stores
  it (run-length packed) and updates the overlay. `paint` is true for hand tools (brush, eraser, lasso, fill)
  and sets `d.manual`; any other change clears that mark on the pixels it touches. `manual` is part of undo.
- **Panel actions are pure functions** `(mask, W, H) -> new mask`, run through `applyPure(d, pure, spreads)`,
  which applies the selection. `spreads` is true for actions that move edges (grow, shrink, smooth, blur, fill
  holes): with a mask-area selection these run on the selected areas alone and are laid back over the rest.
- **Selection (`doc.sel`)** is null, `{type:'region', shapes, inv, cov}` or `{type:'objects', cov}`. Shapes are
  `{kind:'rect', x0,y0,x1,y1}` or `{kind:'free'|'poly'|'spline', pts}`; `selectionCov` rasterises them on demand
  (set `cov = null` after editing a shape). The selection limits panel actions and SAM, not the paint tools.
- **Fill up to the mask.** `doFill` passes the flood (`floodSelect`) through `solidSelect` when `fillSolid` is on
  and the click adds mask: the fill climbs any faded edge beside it (never downhill, never onto pixels at or above
  the fill level), then takes in fainter leftovers lying wholly within `cleanPx` of it. Feather is then applied
  outward only (the larger of the fill and its blur), so it cannot thin the fill where it meets the mask.
- **Two workspaces.** `ws` is `'masks'` or `'tags'` (`setWorkspace`); `body.tags` hides the mask tools, options
  bar and panel and shows `#tpanel`. In the tags workspace the canvas draws the image alone, the tool is forced to
  pan (the previous one is restored on leaving), and only the keys in `TAGS_KEYS` act.
- **Erasing from the image** (`src/js/inpaint.js`, `erase` in `datasetup_tag_worker.py`). The Inpaint brush
  paints `doc.inp`, a layer beside the mask with no undo; `inpArea` gives that layer or, when it is empty, the
  selection. The page sends the image file's own bytes and the area as a PNG (never canvas pixels: privacy noise
  would end up in the written image) to `/api/erase`; the helper does all pixel work with Pillow and numpy.
  `hole_groups` splits the marks into groups, and each is cut out with its surroundings, brought to 512 x 512
  for LaMa, and blended back with a soft seam; nothing farther than a few pixels from a mark changes. The result
  is held as `inpPending` (its PNG bytes, and the original bitmap for comparing) until Keep, which calls
  `backend.replaceImage`. When the ending changes (a JPEG becomes a PNG) `inpRename` moves everything keyed by
  the image's `rel` to the new one, so that other images' unsaved work is not disturbed by a reload. Navigation
  is blocked while a result is pending. The model's set-up shares the tagger's job state and environment
  (`_tag_make_env`).
- **Generating through ComfyUI** (`comfy_generate` in the server, the `gn…` functions in `inpaint.js`). The
  server reads the user's exported workflow afresh each time, works out which node gets what (`comfy_roles`: the
  user's choice kept in `local_comfy.json`, then a title such as `Datasetup image` or the older `MS image`, then
  the connections: the Load Image node whose outputs are used, the text behind the sampler's `positive` and
  `negative` inputs, every `seed`), uploads the image file and the mask with `/upload/image`,
  queues the workflow with `/prompt`, polls `/history/<id>` (no WebSocket, so the server stays standard library
  only), fetches the picture with `/view`, and has the helper's `/blend` put only the marked place into the
  original. The mask is an RGBA PNG, white and see-through where to fill, so that both Load Image (mask from
  alpha) and Load Image (as Mask) read it. When one Load Image node gives both picture and mask, the copy sent gets
  an added `LoadImageMask` node and the links to that node's second output are pointed at it. The routes follow
  docs.comfy.org. That Load Image gives the picture first and the mask second, and how Load Image (as Mask) reads
  its channel, were read in ComfyUI's `nodes.py` (GPL-3.0); none of its code is used.
  With `crop` in the request (the setting `gnCrop`), the helper's `/cut` returns the part around the marks,
  widened by `gnPad`, made to hold at least a square of `gnLeast` a side and no thinner than 1:2, and
  `/blend?box=` puts the result back there; ComfyUI never sees the rest. The toast after a run says what was sent.
  `workflows/` holds the workflows that come with Datasetup (`COMFY_PRESETS`); the release zip takes the folder.
  The panel's sampler values and model choices (`comfy_apply`, kept per workflow in `local_comfy.json`) go into
  every node that has its own `steps` and `cfg`, and into inputs that name a model file (`comfy_files`); their
  lists come from ComfyUI's `/object_info/<class>`. The seed is the page's (`gnSeed`, `gnSeedMode`), moved before
  each run. After generating, the strokes stay (`inpTake(…, keep)`) but are not drawn while the result waits
  (`inpPending.hide`, cleared when they change), and every run starts from `inpPending.genFrom`, the picture before
  anything was generated. The status call asks ComfyUI about each kind of node in the workflow (`/object_info/<class>`)
  and names one it does not have; three of the workflows need the LanPaint custom node, whose node and input names
  were read in its repository (GPL-3.0; none of its code is used). Strokes have their own undo (`inpNote`, `inpStep`), which `undo()` uses while the
  Inpaint tool is chosen. `S.inpShape` chooses brush, box or lasso (`inpFill` marks a polygon); `inpFromSel` copies
  the selection's coverage into the strokes.
  `tests/gen.js` runs a stand-in ComfyUI. **It has never been run against a real ComfyUI.**
- **Tag autocomplete** (`src/js/complete.js`). `TC_BOXES` names the boxes it works in. `tcToken` finds the tag
  being typed (last comma or line break to the caret, with nothing after it in that tag), `tcFind` gathers
  suggestions (the dataset's tags from `tagCounts`, then each wanted list by prefix, then by alias, then by
  substring), `tcAccept` writes one (through `setTagText` in the Tags box, so it is an undo step). The keydown
  listener is on the capture phase so that it runs before the boxes' own Enter and Esc handling. Lists are parsed
  into parallel arrays (`parseTagList`); a list is already in order of popularity, so the first matches found are
  the best. The server only fetches and serves the files (`/api/taglist…`, `tag_lists`); the combined choice
  loads Danbooru's and e621's files separately, as the archive's author asks, and never the pre-merged one.
  With the real lists (370,000 tags) a search takes under 50 ms.
- **Where masks are kept.** `maskLane()` says where (setting `maskWhere`): '' beside the image, the name of a
  folder inside the image's folder (`maskDir()`, which may begin with a dot), or `@` and an ending for the folder
  beside the open one (`maskOut()`; server only, `outsideOk()`). A path that begins with `@ending/` is resolved by
  the server's `inside(rel, masks=True)` inside that folder (`mask_root`), where the open folder's sub-folders are
  repeated; only reading, listing, writing a new file, moving and taking back accept such a path. `relOf(e, sub,
  name)` builds the page's side of it. `maskDir()` is the folder of masks or '' when masks
  are not in one; `maskSuffix()` the ending used then; `maskNameFor(stem)` the name of a new mask. Every
  request to the server carries both (`X-Mask-Suffix`, `X-Mask-Dir`, `X-Mask-Out`); the handler notes them in a thread-local
  (`_suffix`, read by `msuf()` and `mdir()`), and `mask_find`, `mask_name` and `is_mask_stem` answer from them, so
  the listing, saving and deleting of masks follow the page that asked. In a folder a mask shares its name with
  its image, so files are handled in **lanes** (`fileLanes`, `laneIn`, `filesOf(stem, names, lane)` in `crop.js`):
  the image's own folder and the folder of masks, each moved to the same lane in the originals, the duplicates
  or the backups (`originals/masks`, and `_mask_backups` on the server). `cropFs` takes folder paths more than one
  deep (`subHandle`). `maskPlaceChanged()` runs when a setting changes: it refuses with unsaved changes or a
  folder name already in use, offers to move the open folder's masks (taken back if one fails), and lists the
  folder again. Suite `mname.js`, and checks at the end of `test.js` for the browser-opened route. ai-toolkit's
  loader was read to learn its lookup (`toolkit/dataloader_mixins.py`, MIT: `mask_path` + the image's name +
  .jpg/.jpeg/.png/.webp, and `os.walk` over the image folder skipping dot-folders).
- **What the trainers were seen to do (2026-12-10).** Each trainer's own dataset code was run on a processor over
  folders exported here: ai-toolkit's `AiToolkitDataset` (with a stand-in for the model, as its own
  `testing/test_bucket_dataloader.py` does) and kohya's `library.dataset.glob_images`, the function its
  ControlNet dataset pairs masks with. Seen: ai-toolkit reads every sub-folder as images, so an unexported
  working folder gives it the originals, backups, duplicates and masks as training images, and a plain `masks`
  folder inside is trained on; `.masks` and a folder beside are not. It finds captions from `.txt` or `.caption`
  and a mask only at the top of `mask_path`, also for images in sub-folders, hence the export's "one folder for
  all masks". kohya does not read sub-folders, accepts a `.png` mask for a `.jpg` image, and asserts that every
  image has a mask, hence the export's white masks. **No training run was made with either**: no graphics card,
  and no model was downloaded.
- **Sub-folders.** `subfoldersChanged()` lists the folder again when the setting is switched. The rules are in the
  guide's "Sub-folders" section; the one place that looks beyond the listing is `maskPlaceChanged`, which lists
  the folder once more as it was, with sub-folders, to find every mask to move.
- **Export** (`src/js/export.js`, `export_dataset` in the server). The arrow joined to Save all (`#saveSplit`,
  `#bSaveMore`, `#saveMenu`) opens a menu with one item. Through the server the copying is the server's: it lists
  the folder as the page does, plans every copy, reports a destination that holds something unless `force`, and
  then copies file by file (progress at `GET /api/export`). In a folder the browser opened, `exRunHere` copies
  through file handles into a folder from `showDirectoryPicker`. `EX_FOR` holds what each named trainer needs (the dialog's "For the trainer"), which fills the
  boxes that are otherwise shown only for "set it myself". The place for masks is the dialog's own and need
  not be the setting's; `flat` puts sub-folders' masks in the one folder at the top, and `fill` writes a white
  mask (`white_png`, sized by `picture_size`) for an image that has none. Suite `exp.js`.
  **Repeats** (`exRepDir`): for kohya and "set it myself", a number of repeats makes the page export into
  `N_name` inside the destination, the folder name sd-scripts' `generate_dreambooth_subsets_config_by_subdirs`
  reads (checked in its source; that path sets no `conditioning_data_dir`, so masks still need a config file).
  **Smaller images and other formats** are the page's work in both modes, since the server cannot read pictures:
  `exTodo` names the images that need it (sizes from the overview's `ov.sizes`, awaited by `exSizes`), `exRemake`
  draws one (`exDraw` halves in steps, then a canvas writes the file) and `exMaskAt` resamples its mask. With the
  server, those images go in the request as `remake`; the server leaves them out of its copying, remembers where
  each belongs (`_export_later`) and takes them at `POST /api/export/put` (`what=image|mask`, or `asis` when the
  browser could not read the picture, which copies the original after all).
- **The list's switches** (`filelist.js`). `filt` is the set of switches that are on; `filtOffered(k)` says which the
  workspace has, `filtOn(k)` whether one is on and offered, and `kindOptions()` shows the row (`#fChips`), the
  line naming those that are on (`#fSumRow`) and nothing else. `applyFilter` asks `filtOn` for each. Tests set
  them with `Datasetup.setFilters([...])` or by clicking.
- **Rename and number** (`src/js/rename.js`), all in the page, through the same `cropFs` moves as cropping and
  duplicates. `renPlan` gives each image its new stem; `renMoves` lists every file to move (`filesOf` per lane, in
  the folder itself and in those of backups and crop originals) and refuses what would collide or adopt a stray
  file; `renRun` moves them, by way of spare names (`~renN~name`) when a new name is still another image's, and
  takes everything back if a move fails. The last renaming's pairs are in `localStorage` (`datasetup.renamed`,
  with `folderKey()`), which is what "Undo the last renaming" reads. Suite `ren.js`.
- **Tag implications** (`src/js/implies.js`). The server fetches the offered files (`KNOW`: a fixed revision and
  a SHA-256 each; `/api/know`, `/api/know/get|remove|read`), unpacks a `.gz`, and hands the text over; the page
  parses it (`impParse`: the sites' CSV, JSON, or arrow lines) into `imp.map`. `impOf` follows chains, `impMarks`
  gives the implied tags of one image, and `redundancy()` reports them as kind `implied` beside its own kinds, so
  the marks, the menu and the dismissed pairs (`redunOk`, `redunHere`) are shared. `tiny_parquet.py` is a small
  Parquet reader in plain Python for the tag dictionary, which is only published in that form; it was checked
  against pyarrow on all of that file's rows. Suite `imp.js`.
- **Translations** (`src/js/translate.js`). The dictionary is `KNOW["ja"]`, a Parquet file the server turns into
  lines of tag and names with `tiny_parquet` (`/api/know/read?id=ja`, cached beside it); `tr.dict` and `tr.rev`
  hold it both ways. The user's model is reached through `/api/caption` without a picture (`cap_caption` then
  sends words only); `trTags` asks for thirty tags at a time and keeps the answers in `tr.memo` (`localStorage`).
  Bulk's Translate writes a second file with `backend.writeText` under an ending such as `.zh.txt` (which
  `text_ext` now allows), or goes through `applyBulk`. Suite `tr.js`, with a small Parquet file in
  `tests/fixtures` and a stand-in model server; it runs under `--test-sam` so that the server does not put its
  own stand-in captioner in the way. Not tried with a real model.
- **Converting tag names** (`src/js/convert.js`). `convIndex` turns an autocomplete list into name and
  other-name maps; `convOne` finds a tag's name on the other site and says whether it is sure (the target site
  lists the name itself, or the link is mutual) or a guess (found only through the source site's other names);
  `convMine` reads the user's pairs. The table's ticked rows become one `applyBulk` step. Tried on the real
  lists: of Danbooru's 5,000 most used tags, 2,968 are the same on e621, 680 convert as sure and 198 as guesses.
  Suite `conv.js`.
- **The text filter's language** (`parseQuery`, `textMatch` in `src/js/list.js`): conditions (commas) hold
  alternatives (`|`, `OR`) of terms (`AND`), each term possibly absent (`-`, `NOT`) or a pattern (`*`, `?`,
  made a regular expression by `wildRe`). Quoted text is masked out before the splitting, so nothing in it counts.
- **The order of the list** (`src/js/sort.js`). `sortApply` sorts `state.entries` itself and re-appends the
  rows, so indexes everywhere follow; it waits for what the order needs (`exSizes` for date and sizes, which
  `/api/sizes` gives with the file's date as a fourth number, or `loadAllTexts`). Called when the setting
  changes and at the end of `loadListing`.
- **Languages** (`src/js/i18n.js`, `src/lang/`). The page is English; `lang/<code>.js` (built by `build.py` from
  `src/lang/<code>.json`, and checked by `build.py --check`) holds a translation for each text of the page and for
  each tooltip. At load, before anything is added to the page, `langCollect` notes every text written in
  `page.html`: an element whose children are only text and plain inline tags is one text (its inner HTML, spaces
  collapsed, is the key), other text nodes and the attributes `placeholder`, `aria-label` and `title` are texts
  of their own. `langApply` puts the translation where the text is still what was last put there, so what the
  program has written since is never overwritten. Tooltips go through `tipText(key, english)`.
  **Text built in JavaScript** goes through `lt('text')`, `ltf('text with {place}', { place })` or
  `ltn(n, 'one {n} thing', '{n} things')`; the English text itself is the key, and it must be a plain literal,
  because `tests/lang_msgs.js` collects these literals from the source (`ltx('text')` marks one kept in a table,
  to be shown with `lt(TABLE[k])`). Write whole sentences, never pieces: other languages order words otherwise.
  A text that English builds from several counts fills noun phrases made with `ltn` into a sentence made with
  `ltf`. When the language changes, `langRefresh` calls the functions in `LANG_REDRAW`, which draw the parts of
  the page the program writes; add a new such function there. The server's own messages are not translated.
  **When you add or change a text in `page.html`, a tooltip, or a text in JavaScript:** run the server and `node tests/lang.js --write`
  (with the server running as the suites start it) to bring `src/lang/keys.json` up to date, add the translation
  to each `src/lang/<code>.json` (the glossaries beside them say which words were chosen), and run `python
  build.py`. Suite `lang.js` fails while a text has no translation, or one has lost its markup. Mark an element
  `data-notr` to keep it out. The server serves `/lang/<code>.js` without the token, as it does the page.
- **Settings in sections** (`src/js/sections.js`). Each `<section data-sec data-name>` in `#popSettings` is one
  section; `wireSections` makes the list of them. `secShow` shows one, `secFind` filters across all of them by the
  words in `#setQ` (label, tooltip, aria-label), hiding with the class `sHide` so as not to disturb rows that other
  code shows and hides by style. `secReveal(id or key)` opens the section a control is in; tests use it before
  touching a control (`Datasetup.secReveal`). A new setting goes into a section; `ui.js` checks that none is outside.
- **Recovery** (`src/js/recover.js`). `recSweep` runs every 3 s: for each unsaved mask (`isDirty`) and text
  (`text !== saved`) whose state differs from what was last put aside (`rec.sig`), `recStore.put`; for each that
  is no longer unsaved, `recStore.del`. `recStore` is the server (`/api/recover/{put,del,list,get,clear}`, files
  under `recovery/` in the data folder, one sub-folder per image folder, with an `index.json`) or IndexedDB
  (`datasetup-recovery`, keyed by `folderKey()`). `recCheck` runs at the end of `loadListing` and asks once per
  folder; "Not now" marks the copies as held so the sweep leaves them. `recForget` clears them when the user
  chooses to drop unsaved work. Under the test server (`MS.test`) it is off unless the address has `?recover=1`,
  so other suites are not asked. Settings are also sent on `pagehide` if a change is still waiting.
- **The overview** (`src/js/overview.js`). `ovGather` fills `ov.sizes` (rel -> width, height, bytes): through the
  server in one call (`/api/sizes`, `picture_size` reading each file's first bytes), else `ovHeaderSize` on the
  start of each file, else by decoding. `ovArea()` is the training size as an area (a side squared, or megapixels
  of 1024 × 1024); `ovBucket` gives a shape. `ovRender` draws the panel from what is known and is called again as
  more arrives. Its links call `ovGo`, which sets the filters; the four that are its own (`FILT_OV`: `small`,
  `odd`, `thin`, `rare`) show in the row of switches only while on. `folderKey()` says which folder is open, so
  that what is remembered for one folder is dropped when another is opened; duplicate finding uses it too.
- **Duplicates** (`src/js/dupes.js`). The switch `dupes` (Tags & captions only, since a set is shown through
  the selection) makes `applyFilter` call `dupReady()`, which starts `dupScan()` for images not yet described and
  otherwise groups them (`dupGroup`, joined pairwise, so a chain of near copies is one set). `dupDescribe` gives
  a hash of the bytes, a 256-bit difference hash of the picture shrunk to 17 x 16, sixteen mean colours, and the
  same for the mirrored picture; `dupRelation` judges a pair (`DUP_NEAR`, `DUP_FAR` bits apart, `DUP_COLOUR`).
  `dupArrange` moves the rows of the list under headings and back; `dupDress` adds the bar and the facts to the
  side-by-side view; `dupAway` moves files with `cropFs.move`, with the same take-back as cropping. Descriptions
  are kept for the session by `rel` and dropped when another folder is opened or an image is replaced. The
  thresholds come from a trial on drawn pictures and their altered copies (resized, re-saved, brightened, greyed,
  watermarked: at most 18 bits apart; 3% cropped: 23 to 38; unlike pictures: 40 and more). **They have not been
  tried on a real dataset.**
- **Token counts** (`src/js/tokens.js`). `clipCount` is byte-pair encoding with CLIP's merge table
  (`sam_engine/clip_tokenizer/merges.txt`, served by `/api/tokens?kind=clip`); `t5Count` is a best-path search
  over the pieces of T5's SentencePiece model, which the server downloads on request (`/api/tokens/get`, checked
  against a pinned SHA-256, kept in `tokenizers`) and reads with `spiece_pieces` into "piece, tab, score" lines.
  The switch `long` ("Over the token limit", offered while a tokenizer is on) makes
  `applyFilter` call `tokLongReady()` and `tokOver(e)`, which counts both texts of an image against `tokLimit()`
  and keeps each count with the text it was made for; `updateRow` shows the counts, and `tokEdited` applies the
  filter again half a second after an edit. `tokNote` adds the count to the info lines of the two boxes, and `clipRuns` gives the places where a further
  run of 75 CLIP tokens begins, which `renderBackEl` draws as zero-width marks (`.trun`). Both functions were compared with the reference
  libraries (transformers' CLIPTokenizer, sentencepiece) on 418 texts with no difference; the suite `tok.js`
  holds ten of the CLIP texts with their reference counts, and a small made-up model for T5, since the real one
  is not in the repository. The file ends with a `module.exports` line so that it can be loaded in node for such
  a comparison.
- **Backups.** `bakSub()` is the name of the folder that copies go to, or '' for the older `name.bak` beside the
  file (`S.bakWhere`, `S.bakDir`). It is never the crop originals folder, where the same names would meet. The fs
  backend copies with `keepCopy`; the server with `keep_copy`, given the folder as `bakdir`. Both skip a copy that
  exists. Listing skips the folder (`skipDirs`). Cropping still carries `.bak` files that lie beside an image;
  copies in the folder stay where they are, under the original's name.
- **Text files** live in `texts` (rel -> `{tags, caption}`), each `{text, saved, exists, loaded, undo, redo}`,
  read on first view (`loadTexts`) and written only by `saveTexts`. Dirty is `text !== saved`; use `entryDirty(e)`
  where either a mask or a text may be unsaved. Both backends have `readText`/`writeText` (server: `/api/text`),
  and the folder listing says which files exist (`e.has`). Empty text removes the file.
- **A text box is two layers:** a see-through `<textarea>` over a `.tback` div holding the same text with the
  highlight words wrapped in coloured spans (`renderBack`). The two must share font, padding, wrapping and
  scrollbar gutter exactly, or the colours drift off the words; `tests/tags.js` checks this.
- **The pop-up text box** (`src/js/bigtext.js`). `BIG_FIELDS` names the larger text boxes; each gets a wrapper
  (`.haxbtn`) and a button in its corner. `bigOpen` moves the box itself into `#bigText` and leaves a `.bighole` in
  its place, so its colours, suggestions, menu and Undo are the ones it has. `OVSB` (in the same part) says whether
  the browser draws scroll bars over the content; `--sb` in the style sheet is the room kept for them.
- **Finding in one box** (`src/js/find.js`). Ctrl+F in a `.haxbtn` box, or the magnifier button `findButtons` puts
  above it, opens `#findBar` joined to the box. Matches are painted by a layer (`.fmarks`) laid over the box that
  holds the same text in the same type (`findFit` copies the box's type and padding). Esc in the bar is taken
  before `keys.js` sees it.
- **Letting go of a model** (`src/js/unload.js`, `models_held` and `models_unload` in the server). Every
  `button.eject` names the helper it stops in `data-which`; the buttons are dimmed from `/api/models`, asked every
  few seconds while one is in view.
- **Mouse ways of the Masks bars** (`src/js/nokeys.js`): `selAdd` (New / Add), `straight`, `samCollect` with the
  points in `doc.samPend`, and `placingShow`, which swaps a bar's hint for the three buttons while a shape is
  placed and holds the bar's height meanwhile.
- **Optional features and hints** (`src/js/optional.js`, `optional_status` in the server). `OPT` is the list: for
  each item how much is left to fetch, its state from one call to `/api/optional`, the licence line for the
  question, and what to run, which is the same call its own panel makes (jobs are waited for with `optJob`).
  The list opens by itself at the start unless `S.optHide` is set or the server runs for the checks
  (`MS.test`; `?optional=1` asks for it there). `HINTS` are the one-line hints: where each goes (`#hintTags`,
  `#hintAuto`), when it applies and what its button does; `S.hintOff` holds those hidden for good. A new
  download belongs in both lists. `#optAll` ticks or clears every item that is not installed; its two labels
  are both in the markup, one hidden, because "Select all" is already a text of the page.
- **Questions open beside the click** (`askPlace` in `src/js/closing.js`): the first button comes to just under
  where the mouse last went down, when that was within a second and a half; otherwise the middle of the window.
- **Text sizes** (`SIZES` and `applySizes` in `src/js/colourpicker.js`): a part's setting is the size of its main
  text in pixels, and the part is scaled by CSS `zoom` in proportion to the size it is made at.
- **Choosing several images.** `picked` is a Set of rels (Tags & captions only; `manyPicked()`); the image on
  screen (`state.cur`) is always in it, and `gotoIndex` resets it when asked for an image outside it. `stepImage`
  steps through `picked` when there are several. `paintPicked` keeps the rows, the bar over the image and the
  side-by-side view (`#selGrid`) in step.
- **The text filter** needs every text file: `loadAllTexts` reads them once (`/api/texts` in one request on the
  server), guarded by `textsEra` against a folder change. `entry.hide` says whether the filters hide an image.
- **Bulk edits** all go through `applyBulk(label, entries, kind, fn, sure)`, where `fn(text)` returns the new
  text or the same string when it has nothing to do (see `tagFns`, `capFns`). It changes `T.text` only, pushes one
  entry on each text's own undo and one on `bulkUndo`, and `bulkStep` reverses the whole action. Tags are compared
  by `normText` (lower case, underscore as space). `showPanels()` redraws the panel, debounced.
- **Where a tag is on screen** comes from `tagRects()`: ranges over the `.tback` copy's text nodes, never from
  the textarea. Alt-drag (`tagDragStart`) and the one-per-line view (`renderLines`) both end in the same text,
  set through `setTagText` / `commitLines` so that it is one undo step.
- **The image area** can have bars over its top (`#selBar`, `#cropBar`); `setInset` measures them and `fitFor`
  fits the image under them. `resize` draws at once, in the ResizeObserver's own callback: setting a canvas's
  size empties it, and leaving the redraw to the next frame shows a blank one.
- **PNG files written here** (crops and masks) go through `pngPack`: the adaptive filter per row, then deflate, by the
  server at `S.pngLevel` (`/api/deflate`) when there is one, else by the browser at its fixed level.
- **Crop** (`cropApply`) never deletes: it moves the source image and its files into `cropSub()` and writes
  `stem-crop.*`. It is all or nothing: check every image first (problems are listed, some can be forced), make
  every output in memory, then move and write while keeping a list of steps that is undone in reverse on failure.
  File work goes through `cropFs` (`names`, `write`, `move`, `discard`), which is the same for both backends
  (server: `/api/ls`, `/api/new`, `/api/move`, none of which replaces a file; `/api/discard` removes only a file
  `/api/new` wrote in this run). PNGs are cut by `cropPng` without
  a canvas; other formats use a canvas only where `canvasExact()` holds. The rectangle is in image pixels and is
  applied to other sizes as fractions. Both backends skip the originals folder when listing sub-folders.
- **Redundant tags** are judged by `redundancy(tags)`: `sure` (a tag's words end a longer tag) or `maybe` (the
  longer tag only adds an intensifier, or the two differ by values of one of `SCALES`, or by colour for the nouns
  in `COLOUR_OF`; those three are read by `readScales()` from the settings `redunScales`, `redunColours` and
  `redunColourOf`). Only `sure` is ever removed automatically. Dismissed pairs are in `S.redunOk`, and those for
  one image in `S.redunHere`; `rekeyHere(was, now)` moves an image's entries when a crop, a restore or an erase
  renames it. The one-per-line view marks its rows with `markLines()`.
- **Questions that need typing** use `askText`, not the browser's `prompt`.
- **Chips never change size** on hover or when chosen, and a click on one only chooses it; what is done with it
  is a named button in the bar below. Keep it so.
- **The top bar** drops its key hints (`header.snug`), then its words (`header.tight`), when its buttons would
  wrap (`fitHeader`). Words in the bar go in `<span class="lbl">`.
- **Colours are chosen in `#cp`** (`openColorPicker(anchor, hex, onInput)`), never an `<input type=color>`. A
  setting's swatch is a `button.swatch[data-color=key]`. The picker was written for this project: do not copy
  ComfyUI's or Region Genie's, which are GPL.
- **The image's place** (`view`) is re-seated by `reseat` when the stage changes size: refitted if it was fitted,
  otherwise shifted so it stays put relative to the middle. Tests that resize the window must wait for it.
- **SAM** is sent the rectangle around the selection (`samArea`) as a JPEG; the answer is clipped to the
  selection, tidied (`tidyFound`: connected area, gap bridging, walls, fill holes) and merged (`combine`).
  Shift-click re-asks with all points so far and replaces the previous answer (`doc.samQ`).
- **Settings**: `FACTORY` (original values) < `USER` (saved defaults) < `S` (current). Stored in localStorage
  and, in server mode, in `local_settings.json`. A new setting needs: a `FACTORY` entry, a control with
  `data-k`, an entry in `TIPS`, and usually an entry in `TOOL_KEYS` or a card's `data-keys` so Reset finds it.
- **Keys**: `ACTIONS` (id, label, default), `ALT_KEYS` (extra keys that work while unassigned), `RUN` (what each
  does). Defaults must be reachable with the left hand. Every control needs a tooltip; the suites check this.
- **Action wheel**: `S.wheel` is a list of layers, each eight action ids clockwise from the top (`''` = empty).
  Ids come from `ACTIONS` or `WHEEL_EXTRA`. It opens on key down (`wheelOpen`), swallows every other key while
  open (`wheelKey`), and runs on key up (`wheelRelease`). `S.wheelPrev` and `S.wheelNext` are the layer keys:
  plain key names that apply only while the wheel is open, so they may duplicate normal keys.
- **Layout**: top bar, an options bar showing only the active tool's group (`.og[data-for]`), right panel of
  whole-mask actions. The panel must fit without scrolling at 1366×768 (checked in `ui.js` and `sel.js`).

## The server

Standard library only: the server needs nothing installed. Endpoints:

- `/`: the page, with `MS_SERVER = {token, folder, sam, samSetup, settings}` injected.
- `/api/list`, `/api/file`, `/api/mask`, `/api/unmask`, `/api/open`, `/api/pick`, `/api/settings`: folder access.
  All need the `X-MS-Token` header and get no CORS headers, so only the served page can use them. Paths are
  confined to the open folder.
- `/api/sam`, `/api/sam/use`, `/api/sam/setup`, `/api/sam/cancel`: SAM set-up, same token rule.
- `/api/tagger`, `/api/tagger/use`, `/api/tagger/setup`, `/api/tagger/cancel`, `/api/tagger/remove`, and
  `/api/tag` (a picture in, `{"tags": [[name, probability, kind], ...]}` out): the tagger, same token rule.
- `/health`, `/text`, `/point`: SAM, CORS-enabled for a page opened from disk. `/point` takes several points.
- `/ping`, `/bye`, `/forget`: page presence. The server stops itself a few seconds after the last page leaves
  (`--keep-running` disables this). A reload must not stop it.
- `DATASETUP_TEST_PICK` stands in for the folder dialog in tests.
- `/api/reveal` shows one of the open folder's files in the system's file manager (the shell's `SHOpenFolderAndSelectItems` with Explorer's `/select` as its fallback, `open -R`,
  or the desktop's `FileManager1.ShowItems` with `xdg-open` of the folder as the fallback). It answers only requests
  from this computer. `DATASETUP_TEST_REVEAL` names a file that is told the path instead, in tests.

## SAM

The model never runs in the server. `datasetup_sam_worker.py` holds it in a process of its own, started on the
first SAM call with whichever Python `effective()` chooses. The server asks it `/info` every ten seconds; when
that stops for a minute the worker exits. Do not go back to watching standard input for this: on Windows a thread
blocked on a pipe can stall other programs the process starts, and a first version that did so hung on a real
Windows machine. The worker's `stage` (what it is doing) and its last lines of output reach the page through
`/health` and `/api/sam`. The server forwards `/text` and `/point` to it over a loopback connection with a one-time token.

- **Which Python and model** (`effective()`): the Python found in the folder saved in `local_sam.json`, else
  Datasetup's own (`sam_env`, valid once `ready.txt` is in it); the model named in `local_sam.json`, else one
  found under that folder (`find_model`), else `models/<name>`. `--mock` and `--sam-module` bypass all of this.
- **Existing installations** are recognised by where their Python sits (`PY_PLACES`). `probe_python` starts that
  Python once to see what it has (`NEEDS`); results are cached per path.
- **Own set-up** (`_setup`, a background thread) builds what is missing of Datasetup's own environment and
  model whatever else is configured, and on success clears the saved folder so SAM runs from it. Steps: `venv`, PyTorch from the CUDA 12.8 index when `nvidia-smi`
  finds a card, the other packages, then the model with a resumable download. `_job` is what the page polls.
- **`sam_engine/`** is third-party GPL-3.0 code (Fizgig's port of ComfyUI's SAM 3). Keep changes to it minimal,
  dated in each file's header and listed in `sam_engine/README.md`. Datasetup's own files stay MIT and only
  the worker imports it.
- `--test-sam` (hidden) is for `tests/sam.js`: probes succeed without PyTorch, the worker answers with fixed
  shapes, and the own set-up only goes through the motions. `DATASETUP_DATA` moves `local_sam.json`, `sam_env`
  and `models` out of the repository folder.

## The tagger

- **Shape:** a copy of SAM's arrangement with its own state, so that nothing of SAM's had to change:
  `tag_effective()` decides the Python and the model, `tag_start` / `tag_call` run `datasetup_tag_worker.py`,
  `_tag_setup` makes `tag_env` and downloads into `models/wd-eva02-large-tagger-v3`. The choice is in
  `local_tagger.json`. `_run_step` and `_download_model` take the job they report to, and are shared.
- **The worker** returns every tag at or above a floor (0.05) with its probability and kind (`g`, `c`, `r`), and
  always all four ratings. The page keeps those per image in `sugg` and applies thresholds, options and the
  Leave out list itself (`suggFor`), which is why moving a slider needs no new run.
- **Kinds of model:** `read_model` in the worker tells the kind from the list of tags beside the `.onnx` file
  and returns how that kind wants its picture (the table is in the worker's opening comment). Each was taken from
  the model card or the publisher's documentation and checked with the real model on a processor:
  WD and IdolSankaku by which channel order gives the right hair and eye colours; PixAI by reproducing the
  probabilities printed in deepghs's model card for their sample picture; JoyTag from its README; Camie from its
  metadata file, where the colour of the padding is not stated and was found to make almost no difference (white
  is used); Z3D by the colour test. Kinds a model has beyond general, character and rating come back under
  their own names (`artist`, `copyright`, `meta`, `year`, `lore`) and the page offers a tick box for each.
- **Models on offer** are the table `TAG_MODELS` in the server (repository, files, size, licence, a line of
  description). Each is downloaded to `models/<id>`; `local_tagger.json` holds `pick`, the one in use. A model the
  user names takes precedence until a downloaded one is picked. Adding a model to the table needs the owner's
  approval and a line in `code-provenance-rules.md` and `THIRD_PARTY_NOTICES.md`.
- **Why ONNX only:** an ONNX file carries the network itself, so one small runtime runs every model. A
  safetensors or PyTorch tagger also needs its architecture's Python code (timm, or the project's own), a PyTorch
  install of several GB, and a licence check of that code. Every tagger asked for so far is published as ONNX;
  RedRocket's JTP taggers (e621) are the known exception and are not supported.
- **Left out:** `S.atSkip` (the Leave out box, for every image) and `S.atSkipHere` (per image, keyed like the
  redundancy exceptions by folder and file; `rekeyHere` keeps them through a rename made here). `suggFor(e, left)` fills `left` with what
  they suppressed, which is what the "Left out" chips show.
- **Graphics card:** the worker prefers CUDA, then DirectML, then Core ML, then the processor, and calls
  `onnxruntime.preload_dlls()` first so the NVIDIA libraries pip installed are found. If the model cannot be
  loaded on the card it falls back to the processor and says so in its log.
- **Applying** goes through `applyBulk`, so it shares the bulk actions' undo and unsaved handling.
- **Tests:** `auto.js` runs the server with `--test-sam`: the worker answers `--mock` with fixed tags and the own
  set-up only goes through the motions.

## The captioner

- **Three ways to a model**, chosen in `local_caption.json` (`mode`): `server`, an OpenAI-style address the
  server calls with `cap_http`; `llama`, a GGUF model in `datasetup_caption_worker.py`; and `hf`, a safetensors
  folder in the same worker (`--hf`, class `HfModel`: `AutoProcessor`, `AutoModelForImageTextToText`, the model's
  chat template, `generate`, with `trust_remote_code` off). The worker answers in the OpenAI form either way, so
  `cap_caption` builds one request for all three. For `hf` the Python is a named program's, else the one made
  for SAM (`sam_env`), which already has PyTorch and transformers; nothing is installed for it. The page never calls the model itself: no CORS setting is
  needed in LM Studio, and an API key stays on the server's side (`cap_status` reports only `has_key`).
- **The worker adapts to the installed llama-cpp-python.** In order: the chat handler the user named; one
  guessed from the model's file name (`GUESSES`); the model's own chat template, where `Llama()` takes
  `mmproj_path` (JamePeng's builds); the generic `MTMDChatHandler`. If the model's own template fails to place the
  picture ("media marker mismatch", seen with SmolVLM), the model is loaded once more with the generic handler.
  `--list-handlers` reports what a Python has; the panel offers those names.
- **Settings.** Per caption: the page sends only the boxes that are filled (`acSampling`), the server clamps
  them (`CAP_SAMPLING`), and the worker passes on those the installed `create_chat_completion` accepts. Loading
  choices are in `local_caption.json` and go to the worker as `--opts`; `load_options` maps them to whatever
  this version of `Llama()` calls them (flash attention is a flag in old builds and an enumeration in new ones).
  Thinking is `--think`: a template argument where the handler or `Llama()` takes one. For servers it is sent as
  `chat_template_kwargs`, which llama.cpp's server reads.
- **Own set-up** (`_cap_setup`): a venv in `cap_env` and one pinned wheel of JamePeng's (`LLAMA_VERSION`,
  `LLAMA_DATE`; `llama_wheel` builds the address from the system, the Python version and the CUDA version the
  driver reports through `nvidia-smi`: the 12.8 build from 12.8 up, the 12.4 build below, Metal on Apple
  silicon). His CUDA wheels need `cudart`, `cublas` and, on Linux, `nccl`; these come from NVIDIA's pip packages,
  and `find_nvidia` in the worker makes them findable before `llama_cpp` is imported. Without a card the same
  wheel runs on the processor. To move the tested version to a newer release, change the two constants and
  check that the addresses still exist. The user can also pick another version: `llama_releases` reads the
  release tags from the list GitHub gives any git client (`LLAMA_TAGS`; no account, no hourly limit, and reachable
  from the developer's session, unlike GitHub's API), `llama_address` builds a wheel's address from a tag, and
  `llama_versions` keeps the newest eight whose wheel for this system and Python really answers. Checked live on
  2026-12-08: for 0.4.10 every one of cu124, cu126, cu128, cu130, cu131, cu132 on Windows and Linux has wheels for
  Python 3.10 to 3.14. `DATASETUP_TEST_RELEASES` stands in for GitHub in tests. `ready.txt` in `cap_env`
  records the version installed.
- **Addresses:** `cap_base` forgives a missing `http://` and a trailing `/v1`. `cap_is_remote` decides whether
  the page warns; local addresses are called without the system's proxy.
- **The page** (`src/js/caption.js`): `acPrompts` fills `{tags}`, `{caption}`, `{name}`; `stripThink` removes a
  model's thinking; `capNew` holds captions waiting for review. A run without review changes the caption text as
  it goes and records one bulk undo step at the end.
- **Tests:** `cap.js` runs the server with `--test-sam` (the GGUF way answers with a stand-in) and starts the
  worker itself in `--mock` mode as the "program with a server", with a key.

## Testing

```bash
cd tests && bash run_all.sh
```

Needs Node with Playwright and Chromium, and Python with Pillow and numpy. The script prints one line per suite
with its number of passed checks, and a last line with the totals; no count is kept in this file, because it
changes with every feature. `regen.py` builds the data. The suites drive the real page with mouse and keyboard and
read results through `window.Datasetup`, which exists for that purpose.

Working rules that have proved their worth:

- For a small change, run only the suites it could affect, not all of them; say which were run. Run everything
  (`bash run_all.sh`) for changes that reach across the page (the history, settings, key handling, saving, the
  server), before a pull request, and whenever unsure. The checks on GitHub run all of them on every pull
  request in any case.
- When a check fails, first ask whether the check itself is wrong. Several failures were mistakes in the test's
  geometry or setup, not in the editor. Say so plainly when that happens.
- A new control changes the expected lists in `ui.js` (visible options per tool) and the tooltip checks.
- Look at a screenshot after layout changes.
- `fit.js` is the layout suite. At 1920×1080 and 1366×768, through every tab, tool, pop-up and Settings section, it
  fails when something runs out of its column or the window, a number box or drop-down cuts its longest value, two
  controls touch, text is squeezed beside unused room, anything lies where a scroll bar drawn over the content
  would cover it, text is drawn at a size outside the five, or buttons in one row differ in height. A new panel or
  row is covered without being named; a new pop-up should be opened once by hand all the same.
- The checks on GitHub draw text a little wider than most computers do. `DATASETUP_TEST_FONT="DejaVu Sans"` before
  `fit.js` or `nokeys.js` draws the page in that font here, to find what only fails there. Leave slack in a row.

## Checks on GitHub

`.github/workflows/tests.yml` runs on every pull request and every push to `main`: a `syntax` job (Python, the
page's script, the test scripts, the launcher's line endings) and an `editor` job (`tests/run_all.sh`). Do not run
two copies of `run_all.sh` at once on one machine: they share port 8765 and one keeps the other's server alive.

## Releases

The version is the badge at the top of `README.md`. Raise it in the same pull request as the change it describes:
the last number for fixes (1.0.0 to 1.0.1), the middle number for new features or changed behaviour (1.0.1 to
1.1.0), and the first number only for a change that breaks how existing masks, settings or launch commands work.
Changes to tests, workflows or documentation alone do not need a new version.

`.github/workflows/release.yml` does the rest. After a merge to `main` that touches `README.md`, it reads the
version from the badge and, when no release of that version exists, makes the tag `v<version>` and a GitHub
release carrying `Datasetup-v<version>.zip` (the page, the server, the SAM worker and engine, the tagger worker, the launcher, the
README, the licence and the third-party notices) and its SHA-256. No tag is pushed by hand. It can also be run from the Actions tab.

## What has not been verified

Report these honestly whenever they are relevant:

- Nothing has been run in Firefox or Brave by the developer; only headless Chromium. Both are reported to work in everyday use,
  including server mode in Firefox.
- SAM 3.1 has been run by the developer on a processor only (Linux, PyTorch 2.15, transformers 5): the own
  set-up from start to finish, and click, multi-point and text detections through both routes, on a drawn test
  picture.
- Confirmed by the owner on Windows with an NVIDIA card: SAM click through a Fizgig folder and through a ComfyUI
  folder (about ten seconds for the first click, which loads the model).
- Confirmed by the owner on Windows (Python 3.11, NVIDIA card): the own set-up from start to finish, with the
  CUDA 12.8 build of PyTorch. The developer cannot reach `download.pytorch.org` from the cloud session, so that
  download has never been run there.
- Confirmed by the owner on Windows (2026-12-10): renaming Datasetup's own folder keeps a working SAM 3.1 own
  set-up, since the environments are found beside the server at each start. The tagger's and the captioner's
  environments are built the same way but have not been tried after a rename.
- `Start Datasetup.bat` cannot be run by the developer. The owner uses it daily on Windows; its prompt for a
  `python.exe` when none is found has not been seen by anyone. `start-datasetup.sh` has been run on Linux only,
  not on a Mac.
- The system folder dialog (`/api/pick`) cannot be shown in the cloud session; the owner uses it on Windows.
- The tagger has been run by the developer on a processor only (Linux, onnxruntime 1.32): one real model of
  every kind (eva02-large v3, moat v2, IdolSankaku swinv2, PixAI, JoyTag, Camie v2, Z3D), and the own set-up
  once from start to finish with `wd-vit-tagger-v3`. Never run by anyone: the graphics-card build
  (`onnxruntime-gpu[cuda,cudnn]`, CUDA, DirectML, Core ML), and anything of it on Windows or a Mac. The other
  models on offer were not downloaded; their files and sizes were read from Hugging Face.
- The captioner has been run by the developer with one small real model (SmolVLM-500M as GGUF) on a processor,
  on Linux: with llama-cpp-python 0.3.38 built from PyPI and with JamePeng's 0.4.9 and 0.4.10 wheels; through the
  GGUF way and, by pointing it at the worker, the server way; and the own set-up once from start to finish
  (without a card, so NVIDIA's libraries were not part of that run; they were installed separately once and the
  worker loaded with them present). Never run by anyone: LM Studio, KoboldCpp, Ollama or an online service; a
  graphics card; Windows or a Mac (the Windows wheel was only opened to read which NVIDIA libraries it needs);
  thinking on or off with a model that thinks; the chat handlers for particular model families.
- Generating through ComfyUI has only been run against the stand-in in `tests/gen.js`. A real ComfyUI, a real
  workflow and LanPaint have not been tried by the developer. The owner has run the two workflows in `workflows/`
  in a real ComfyUI (SDXL at denoise 0.70, MOSS-Image at 0.80), before the panel's sampler and model controls existed.
- Erasing has been run by the developer with the real LaMa model on a processor (about 3 seconds for one marked
  place, 10 for three on a 1280 x 1490 picture), through the helper directly. The download through the set-up
  button has not been run for real, nor a graphics card.
- The safetensors way has been run by the developer with one small real model (SmolVLM-256M) on a processor
  (PyTorch 2.15, transformers 5.27). Never run: a graphics card, bfloat16 or float16, a large model, Windows, or
  an older transformers (the `torch_dtype` spelling for versions before 4.56 is untested).
- Safari and Opera have not been tried by anyone.

## Known limits and loose ends

- Hand-painted marks (`manual`) exist for the session only; a mask loaded from disk has none.
- Grow/shrink/smooth round a mask with many grey levels to 12 levels in the changed fringe.
- Closing a tab with unsaved work can only show the browser's own leave/stay prompt; Exit offers a save.
- Recovery copies are put aside every 3 s, so the last moments before a crash can be missing; undo history,
  selections and an unapplied crop are not kept.
- An earlier cause was never found for the page once not opening when the launcher got an empty folder answer;
  the launcher no longer asks, so it should not recur.

## Licensing

`code-provenance-rules.md` sets what may be added to this repository and how it is recorded. Read it before
adding code, assets or dependencies from anywhere else. It lists the approved exceptions: `sam_engine/` (GPL-3.0,
run as a separate program), the Lucide icons inlined in the page, and the models and packages a user's computer downloads on request (the
SAM 3.1 model, the tagger's model, onnxruntime and NVIDIA's libraries), which are never stored here. New source files start with an `SPDX-License-Identifier: MIT` line. Before a release, scan with ScanCode
Toolkit (installed outside the repository; `scancode-results.json` is git-ignored) and report what it flags.

## Conventions

The general lessons behind these, as rules that do not depend on this project's history, are in
[`GUIDELINES.md`](GUIDELINES.md).

- Edit the page in `src/`, run `python build.py`, and commit the built `datasetup.html` with the parts.
- Keep the documentation in step with every feature change. The README is the short version: what it is, how to
  start, and one short entry per feature. Options, edge cases and explanations go in `docs/guide.md` or
  `docs/sam.md`. Keep bullets to a line or two; split a long one into a subsection.
- Default keys should be reachable with the left hand, every control has a tooltip, and the layout must not need
  scrolling at 1366×768.
- State plainly what was and was not tested.
