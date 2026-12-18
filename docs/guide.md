# Datasetup: the full guide

**English** · [Español](guide.es.md) · [日本語](guide.ja.md) · [简体中文](guide.zh.md)

Everything the [README](../README.md) leaves out. For SAM, see [sam.md](sam.md).

- [The image list](#the-image-list)
  - [Image list views](#image-list-views)
  - [Selecting multiple images](#selecting-multiple-images)
  - [Filtering](#filtering)
  - [Sorting](#sorting)
  - [Unsaved badges](#unsaved-badges)
  - [Showing a file in the file manager](#showing-a-file-in-the-file-manager)
- [Tags and captions](#tags-and-captions)
  - [Right panel tabs](#right-panel-tabs)
  - [Editing](#editing)
  - [Tag autocomplete](#tag-autocomplete)
  - [Token counts](#token-counts)
  - [Moving tags](#moving-tags)
  - [A tag's menu](#a-tags-menu)
  - [Highlight groups](#highlight-groups)
  - [Selected](#selected)
  - [Bulk](#bulk)
  - [Dataset tags](#dataset-tags)
  - [Redundant tags](#redundant-tags)
  - [Implied tags](#implied-tags)
  - [Converting tag names between Danbooru and e621](#converting-tag-names-between-danbooru-and-e621)
  - [Translations](#translations)
  - [Saving](#saving)
- [Auto-tagging](#auto-tagging)
- [Auto-captioning](#auto-captioning)
- [Freeing the graphics card](#freeing-the-graphics-card)
- [Mask tools](#mask-tools)
  - [Brush and eraser](#brush-and-eraser)
  - [Fill](#fill)
  - [Lasso](#lasso)
  - [Select, SAM click and Pan](#select-sam-click-and-pan)
  - [Grow, shrink and smooth](#grow-shrink-and-smooth)
  - [Clean up](#clean-up)
  - [Copy a mask between images](#copy-a-mask-between-images)
  - [Whole mask](#whole-mask)
  - [Empty masks are not saved](#empty-masks-are-not-saved)
- [Selections](#selections)
  - [Drawing a selection](#drawing-a-selection)
  - [Reshaping a lines or curve selection](#reshaping-a-lines-or-curve-selection)
  - [Selecting mask areas](#selecting-mask-areas)
  - [How a selection is shown](#how-a-selection-is-shown)
  - [Acting on a selection](#acting-on-a-selection)
- [Erasing and generating](#erasing-and-generating)
  - [Erasing from the image (inpainting)](#erasing-from-the-image-inpainting)
  - [Generating in the marked area (through ComfyUI)](#generating-in-the-marked-area-through-comfyui)
- [Action wheel](#action-wheel)
  - [Layers](#layers)
  - [Customisation](#customisation)
- [Managing the dataset](#managing-the-dataset)
  - [Dataset overview](#dataset-overview)
  - [Duplicate detection](#duplicate-detection)
  - [Cropping](#cropping)
  - [Rename and number](#rename-and-number)
  - [Exporting for training](#exporting-for-training)
- [Files and safety](#files-and-safety)
  - [Where masks are kept](#where-masks-are-kept)
  - [Sub-folders](#sub-folders)
  - [Backups](#backups)
  - [Crash recovery](#crash-recovery)
  - [Memory and session data](#memory-and-session-data)
- [Reference](#reference)
  - [Keyboard shortcuts](#keyboard-shortcuts)
  - [Settings](#settings)
  - [Optional features and hints](#optional-features-and-hints)
  - [Choosing a colour](#choosing-a-colour)
  - [Server mode, exiting and privacy](#server-mode-exiting-and-privacy)

## The image list

The switch at the left of the top bar changes between **Tags & captions** and **Masks**. Both work on the same
folder and the same list of images. Datasetup opens in Tags & captions the first time, and afterwards in
whichever you used last. A link can name the one to open in: add `?ws=masks` or `?ws=tags` to the page's
address.

### Image list views

The two buttons at the top of the left column switch between a list and a grid of thumbnails, in either
workspace. In the grid, the slider beside them sets the thumbnail size. Drag the column's right edge to make it
wider; a wide column stays a list until you press the grid button.

Thumbnails are made once and kept in memory until another folder is opened; nothing is written to disk. Those
out of sight are made ahead of time, for up to 1,000 images, so that scrolling finds them ready. If reading the
whole folder is slow, as on a network drive, switch this off under Settings → Display.

### Selecting multiple images

In Tags & captions, several images can be chosen together:

- The **tick box** on an image's thumbnail, or **Ctrl-click**, adds it to the selection or takes it out. Two buttons
  above the list select every image and go back to one. **Shift-click** selects a range. **Ctrl+A**
  selects every image the list is showing. A plain click, or Esc, goes back to one image.
- The image on screen is always one of the selected. A bar above it says which, and its arrows and the arrow
  keys step through the selected images only.
- **All selected** shows them side by side, as large as lets them all fit. Click one to open it on its own.

### Filtering

<img src="images/filters.png" alt="The filters above the image list: a name box, a row of icon switches with two switched on and named in a line under them, and the box for tags or words" width="300">

Three things narrow the image list, and they work together: an image is listed only if it passes all of them.

- **Filter by name** keeps the images whose file names hold what you type.
- **The row of small switches** under it. Any number can be on at once; those that are on are filled, and a line
  under the row names them, with an × that switches them all off. In Tags & captions: no tags file, no caption
  file, unsaved changes, over the token limit (while tokens are counted), and duplicates, which is set apart
  because it also groups the list into sets. In Masks: with mask, no mask, unsaved changes. Rest the pointer on a
  switch to see which it is. The number at the end of the row is how many images are listed, of how many.
- **Filter by tags or words**, described next.

The box "Filter by tags or words" shows only the images whose tags or caption hold what you type. Unsaved edits
count, and nothing is written.

- Separate conditions with commas: `red dress, smile`. **All** needs every condition; **Any** needs one.
- A minus in front means the term must be absent: `red dress, -hat`. The word `NOT` does the same: `NOT hat`.
  An absent term holds whether All or Any is chosen.
- `|` between terms, or the word `OR`, means either will do: `red dress | blue dress, smile` finds smiling
  images with either dress.
- The word `AND` joins terms inside such a choice, and binds tighter than OR:
  `red dress AND hat OR blue dress AND scarf`.
- `*` stands for any run of characters and `?` for exactly one: `* hair` finds every tag that ends in " hair",
  `blue*` every tag that begins with "blue", `?girl` finds `1girl`.
- `OR`, `AND` and `NOT` count only in capitals; written small they are ordinary words.
- Double quotes take what is inside as written, a comma, these words and the two signs included:
  `"a portrait, indoors"`, `"rock AND roll"`.
- Any words can be typed, not only tags, and nothing is completed or replaced as you type.
- Letter case never matters, and a space and an underscore count as the same.

The menu beside All / Any sets how a term must match:

| Setting | `hat` finds |
|---|---|
| Whole tags | the tag `hat`, and the word "hat" in a caption |
| Whole words | also the tag `red hat` |
| Any part | also `that` |

### Sorting

The button with two arrows above the list sets the order: by **name** (as the folder is read), **date changed**
(oldest first), **image size** in pixels, **file size**, **number of tags**, or **caption length**, each from
the smallest up; **Reversed** turns it round. Images that are equal stay in the order of their names. The
button is filled while an order other than by name is chosen, and the choice is kept for the next time.

Everything that goes through the list follows the order: A and D, a range chosen with Shift, and the numbers
given by [Rename and number](#rename-and-number). The orders by tags and by caption take the texts as they are
when the order is chosen; an image does not move while you edit it. Choose the order again to bring it up to
date.

### Unsaved badges

Under an image's name, a green badge (`mask`, `tags`, `caption`) means that file exists and is saved. An orange
badge with a dot means that item has unsaved changes. The other workspace's items appear only while they are
unsaved, so an unsaved mask is visible from Tags & captions and unsaved text from Masks.

### Showing a file in the file manager

Right-click an image in the list or the grid to show one of its files in your system's file manager (File
Explorer, Finder, or the one your Linux desktop uses), with the file selected. The menu lists the files that
exist: the image, its tags file, its caption file and its mask.

- The same menu opens from the file name above the Tags or Caption box, from the image's name in the status bar,
  and from a tile when several images are shown side by side.
- A tags or caption file that has not been saved yet is not offered.
- It needs the server, and works only on the computer the server runs on. On Linux, a file manager that cannot
  be told which file to select opens the folder instead.
- Hold Shift while right-clicking for the browser's own menu.

## Tags and captions

Each image can have two text files beside it, named after the image:

- **Tags** in `name.txt`: a list separated by commas.
- **Caption** in `name.caption`: a description in sentences.

Both endings can be changed under Settings. The list shows which images have which file, and its filter can show
only the images with no tags file or no caption file.

### Right panel tabs

The switch at the top of the right panel chooses what it shows:

- **This image:** the tags and caption of the image on screen.
- **Selected:** what the selected images share and where they differ. The panel turns to this by itself when
  you select more than one image.
- **Bulk:** add, remove and replace across many images.
- **Auto-tag:** let a tagging model suggest tags (see [Auto-tagging](#auto-tagging)).
- **Auto-caption:** let a vision-language model write captions (see [Auto-captioning](#auto-captioning)).

Everything in Selected, Bulk, Auto-tag and Auto-caption changes the text in memory, exactly as typing would: the images become unsaved,
nothing is written until you save, and each action is one step for Undo.

- Drag the bars between the sections to resize them, and the panel's left edge to make it wider. Double-click
  a bar or an edge to put it back to its usual size. The bar above the Highlight section works in every tab: it
  shares the room between the tab and Highlight.

### Editing

- Each file has its own plain text box. Type, paste and select as in any text box.
- The Caption box has the browser's own spelling check, with red lines under words the browser does not know. It
  cannot be taught your tags: right-click a word to add it to the browser's dictionary, or switch the check off
  under Settings → Tags and captions → **Check spelling in the Caption box**. The Tags box is never checked.
- The small **⤢** button in the top right corner of a text box opens it in the **pop-up text box**: a window that
  floats over the page, to be dragged by its bar and sized by its corner (the size is remembered). It is the same
  box, with its colours, suggestions, menu and Undo, and the image and panels stay in use beside it. Esc, the ✕
  or the button again puts it back. Every box that can hold a lot of text has the button: the instructions for
  the captioner, the lists in Settings and the prompts for ComfyUI among them.
- **Ctrl+F** with the cursor in one of these text boxes, or the magnifier button above the box, opens a **find bar** joined to the box's lower edge, which
  searches that box alone (anywhere else, Ctrl+F is still the browser's search of the page). Every match is marked
  and counted; Enter or F3 goes to the next, Shift+Enter to the one before, **Aa** matches capitals exactly, and Esc
  closes the bar. With the box open in the pop-up text box, the bar sits under it there.
- Ctrl+Z and Ctrl+Y undo and redo in the box you are typing in. Like masks, each image keeps its unsaved text
  and its undo history while you look at others.
- Page Up and Page Down move to the previous and next image without leaving the box.
- The copy button above a box copies all of it.

### Tag autocomplete

While you type a tag, a short list of tags that begin with it appears under it. It works in the Tags box, in
"Tags in all", and in Bulk's Add, Remove, Replace and To front boxes (for tags, not captions). The filter is left
alone: nothing is suggested there.

- **Nothing is filled in by itself.** Keep typing and the list follows; a tag that is in no list is fine.
- **Tab** or **Enter** puts the highlighted suggestion in place of what you typed, the up and down arrows choose another, a
  click works too, and Esc puts the list away. After the last tag in a box that takes several, a comma is added so
  you can type the next. A tag typed from its first letter straight in front of another one (`tag1, |tag2`) gets
  suggestions too, and is set apart with a comma when you take one; typing inside a tag that is already there
  suggests nothing.
- **Where suggestions come from.** Tags your dataset already uses come first, with the number of images they are
  on. After them come the tags of a general list, the most common first, coloured by kind (character, copyright,
  artist, meta, species). A tag is also found by its other names: typing `longhair` suggests `long hair`.
- **Settings** has everything: suggestions on or off; the list (Danbooru's, Danbooru's and e621's, e621's, a
  file of your own, or your dataset's tags only); the key that takes a suggestion (Tab, Enter, either, or the
  right arrow); and whether tags from a list are written with spaces or underscores. Tags from your own dataset
  are always written as your dataset has them.
- **The Danbooru and e621 lists are not part of Datasetup.** Download the one you chose (5.6 MB and 3.8 MB) with
  the button under Settings → Tag help, from the [Optional features](#optional-features-and-hints) list, or from
  the hint that appears under the Tags box when you first type a tag without one. They come from DraconicDragon's
  archive on GitHub, which is released into the public domain, and are kept in `tag_lists` beside the server. Until
  then, and when Datasetup runs without its server, suggestions come from your dataset's tags only.
- **A list of your own** is a `.csv` or `.txt` file: one tag a line, or lines of
  `tag,category,count,"other names"` as Danbooru-style autocomplete lists have.

### Token counts

Beside the number of tags and the number of words, each box shows how many **tokens** its text is to the text
encoder of the model you train. Choose which in Settings, under Tags and captions:

- **CLIP**, for Stable Diffusion 1.5, SDXL and the models built on them (Illustrious, Pony, NoobAI). With the
  server it needs no download. CLIP reads 75 tokens at a time, and many trainers join up to three such runs (225 tokens). Past
  75 the count says how many runs the text takes, such as `119 tokens · 2 of 3 runs`, and a thin orange mark in
  the text shows where each new run begins: a tag cut by a mark is split between two runs.
- **T5**, for Flux, SD3, Chroma and others. Its vocabulary is one file of 0.8 MB that Settings offers to download
  (Google's T5 v1.1 from Hugging Face, Apache License 2.0), kept in `tokenizers` beside the server.
- **Off**.

**Mark counts above** sets the number past which a count turns orange, separately for each (225 and 512 at
first; 0 never marks). Set 75 for CLIP if your trainer cuts there instead of joining runs. The counts leave out the start and end markers that a trainer adds. They are exact: checked
against the tokenizers trainers use, on tags, sentences, signs and other scripts. Tokens are counted only when
Datasetup runs through its server, which hands the page the vocabulary.

**Finding the long ones.** **Over the token limit**, one of the switches under "Filter by name", lists only the images
whose tags or caption count above the limit set for the tokenizer in use. Each row says which text is over, and
by how much: `tags 241`. Unsaved edits count, so an image you trim to within the limit leaves the list a moment
later. It can be combined with the other filters. The switch is there only while tokens are being counted.

### Moving tags

- **In the box:** hold Alt and drag a tag to another place. A bar shows where it will land: before a tag when
  you are over its first half, after it over its second. With text selected, every tag the selection touches
  moves together. Esc cancels. The tags are then written with one separator between them.
- **Without a key:** select one or more whole tags and drag the selection, as you would drag text anywhere. It
  lands between tags in the same way, with the commas put right. A selection inside one tag is still moved as plain
  text, for rewording a tag.
- **One per line:** the button beside the copy button shows the same tags as a list, one line each. Drag a line
  by its grip to move it; held at the top or bottom edge, the list scrolls. Type in a line to change the tag, press Enter for a new line after it, and empty a line
  to remove it. The last line adds tags; a comma splits what you type into several. The button switches back.

Each is one step for Undo.

### A tag's menu

Right-click a tag, in the Tags box or in the one-per-line view, for what can be done with that tag:

- **Remove from this image.**
- **Remove from the selected images**, when several are selected; **from the listed images**, when a filter
  narrows the list; or **from all images in the folder**. It first says how many images have the tag and asks.
  It is one step for Undo, in any tab, and nothing is written until you save.
- **Never suggest** puts the tag on the list of tags never suggested: the tagger's results leave it out, and so
  do the suggestions while you type. The tag stays in the images that have it. The same entry then reads
  **Suggest again**. This is a setting, so Undo does not take it back.
- On an underlined tag, the choices for the pair come first (see [Redundant tags](#redundant-tags)), then these.
- The chips on the **Selected** and **Dataset tags** tabs open the same menu, without "this image".
- The list itself is under Settings → Tag help → **Tags never suggested**: add to it, edit it, or **Clear the
  list**. It is the tagger's **Leave out** list.
- **Cut**, **Copy** and **Paste** act on the text selected in the box, as in the browser's own menu. With nothing
  selected, Cut and Copy take the tag you clicked.
- Hold Shift while right-clicking for the browser's own menu.

### Highlight groups

A group is a named list of words with a colour. Its words are coloured wherever they appear, in the tags and in
the caption, so that a review can go by colour: clothing in one, hair in another, words that should never be
there in a third.

- The **+** button adds one. There is no limit on their number, and each has its own colour: click its swatch
  to change it.
- A group's words take one line until you click into them, then the box opens to show them all and shuts again
  when you leave. The arrow beside a group keeps it open; the two buttons at the top open or shut every group.
- Drag the corner of a word box to give it a height of your own. It keeps that height until the group is shut.
- A word is matched whole, in any letter case, with a space and an underscore counting as the same: `long hair`
  also colours `Long_Hair`, but `hat` does not colour `hats`.
- Drag a group by the grip at its left to move it up or down; with the keyboard on the grip, the up and down
  arrows do the same.
- The tick box switches a group off without losing its words.
- Groups are kept with your settings.

### Selected

- **Tags in all** is a text box listing the tags every selected image has. Type a tag and press Enter to add it
  to all of them; delete one to remove it from all; change one to rename it in place. Esc abandons the edit.
- **Tags in some** shows the rest as chips, each with the number of selected images that have it. Clicking a
  chip only chooses it, and clicking others chooses them too (a second click lets one go, and the ✕ on the bar all). A bar then appears with buttons: add to the images that
  lack them, remove from those that have them, rename (one tag only), or filter the list by them. Each button
  says how many images it would change; the cross chooses none.

### Bulk

<img src="images/bulk.png" alt="The Bulk tab: which images and which files it applies to, then rows to add, remove, replace and move tags, tidy them, and convert or translate them" width="420">

- **Apply to** the selected images, the images the list is showing, or all of them.
- **In** the tag files or the caption files.
- **Add** at the end, at the start, or straight after a tag you name (only in images that have that tag).
- **Remove** and **Replace**. A tag can be replaced by several, which take its place.
- **To front** moves tags, such as a trigger word, to the front of every image that has them.
- **Remove duplicate tags**, and **Remove redundant tags** (see below).
- **Implied:** **Remove implied tags** and **Add implied tags**, across the same images (see [Implied tags](#implied-tags)).
- **Names:** **Convert tag names** between Danbooru's and e621's (see [Converting tag names](#converting-tag-names-between-danbooru-and-e621)).
- **Language:** **Translate** the tags or captions (see [Translations](#translations)).

An action that would change more than one image first says how many and asks. A tag matches whatever its letter
case, and with a space and an underscore counting as the same. A tag file is only rewritten when the action
really changes it.

### Dataset tags

The **Dataset tags** tab at the bottom of the panel lists every tag in the folder as a chip with the number of
images it is on, with a search box and two orders. Choose a chip to add it to the selected images, filter by it,
rename it everywhere, or remove it everywhere.

### Redundant tags

In the Tags box, and in its one-per-line view, wavy underlines mark tags worth a second look:

- **Red:** a longer tag of the same image already says it, such as `dress` beside `red dress`.
- **Orange:** two tags that may say the same thing. Either one is a stronger form of the other (`long hair`
  beside `very long hair`), or they give one thing two values of the same scale (`medium hair` beside `long
  hair`, or two hair colours). Both can be right, for instance with two people in the picture.

Right-click a marked tag to remove it, remove the other one, say **both are right in this image**, or choose
**never underline this pair** for every image. (Shift with the right-click gives the browser's own menu.)
Settings lists the pairs never to underline, one to a line as `first tag | second tag`, where you can add,
change and delete them; it can also switch the underlining off and forget the per-image choices. Those are kept
with Datasetup's settings, not in the dataset, and follow an image when cropping or erasing renames it.

The scales are yours to change, in Settings under the list of pairs: one scale to a line (`short, medium, long`),
the words taken as colours, and the words before which two colours count (`hair`, `eyes` and so on, so that two
dresses of different colours are not marked). A button brings the built-in ones back.

**Remove redundant tags** in Bulk removes the red ones only. The orange ones are always left to you.

### Implied tags

On the sites the tags come from, some tags imply others: `cat ears` implies `animal ears`, and a character
implies the series it is from. Training rarely needs both: the narrower tag carries the wider one, and a LoRA
trained with both can come to want both in the prompt. So an implied tag that stands beside the tag implying it
is underlined with green dots.

- **Right-click** the tag for what to do: remove it, remove the other, say that both are right in this image,
  or never mark that pair again. These are the same choices as for a redundant tag.
- **Bulk → Implied → Remove implied tags** takes them out of the selected, filtered or all images. Pairs you
  have said are fine are left. **Add implied tags** does the opposite, for training with every implied tag
  written out: it adds the ones an image lacks, at the end.
- **Whose implications:** Settings → Tag help → **Tag implications** offers Danbooru's (21,241 implications, as
  of June 2024), e621's (52,868, as of May 2025), both, or a file of your own. The server fetches a list once,
  when you ask, and keeps it; nothing about your images is sent. Tags the sites have added since those dates
  have no implications here.
- **A file of your own** can be lines such as `cat ears -> animal ears`, a CSV with the columns
  `antecedent_name` and `consequent_name`, or a JSON object of `"tag": ["implied", …]`. Opened as a file,
  without the server, only this is on offer.
- Implications are followed along a chain: `kitsune` implies `fox ears`, which implies `animal ears`.
- **Under the Tags box, list implied tags the image does not have** (off to begin with) shows the missing ones
  as buttons that add them.

### Converting tag names between Danbooru and e621

The two sites name many things alike and some differently: `thighhighs` on Danbooru is `thigh highs` on e621,
`large breasts` is `big breasts`. **Bulk → Names → Convert tag names** renames a dataset's tags from one
site's names to the other's, in the images Bulk applies to.

- **What it goes by:** the two tag lists that autocomplete uses, each with its tags' other names. If they are
  not on the computer yet, you are asked before they are fetched.
- **The table** shows every tag that would change, the name it would get and how many images it is in, most
  used first. Every ticked row is converted; untick what you do not want. A box finds a tag, and two buttons
  tick or untick all.
- **Sure and guessed:** a row is ticked to begin with when the other site itself lists the tag's name as
  another name for one of its tags, or when each site lists the other's name. A row found only through the
  tag's other names on its own site is marked **a guess** and left unticked, because those names are often
  wider or narrower words. Some sure rows lose detail all the same, where the other site has no such tag and
  sends the name to a wider one (`multiple girls` becomes `female` on e621): look the table over.
- **What stays:** tags that are the same on both sites, and tags the other site does not know. The line under
  the table says how many of the latter there are.
- **Pairs of your own** (Settings → Tag help → **Converting tag names**) come first: one to a line, Danbooru's
  name on the left, `a = b` for both ways, `a > b, c` only towards e621, `a < b` only towards Danbooru. Two are
  there to begin with (`1girl > female`, `1boy > male`); change them and add what you find useful.
- It is one step for Undo, and nothing is written until you save.

### Translations

There are two uses, and both are set up under Settings → Tag help → **Translations**.

**As a help in reading and finding tags.** Choose a source for "Show what tags mean":

- **From the Japanese dictionary:** Japanese names for about 151,000 of Danbooru's tags (36,000 general tags,
  the rest characters and series). The server fetches it once, when you ask (6.9 MB, from p1atdev's dataset on
  Hugging Face, October 2024). The names come from Danbooru's wiki, with gaps filled in by a language model and
  no review by a person, so some are off.
- **From my own language model:** the model set up for captions is asked, once for each tag, in the language
  you name. **Translate this folder's tags now** asks for all of them at once; what it answers is kept in the
  browser's storage.

Then resting the pointer on a tag in the Tags box shows what it is called, and the suggestions while typing show
it beside each tag. With the dictionary, typing Japanese finds the tag, which is written in its own name. Your
tag files are not changed by any of this.

**As text for training.** Some models take prompts in two languages (Qwen-Image, Z-Image, Kolors, HunyuanDiT,
HunyuanImage 2.1, Wan and CogView4 say so for English and Chinese). Whether captions in the second language help
a LoRA is not settled: no model's authors and no trainer's documentation say which language to caption in, and no
comparison was found. **Bulk → Language → Translate** makes it possible to try:

- It translates the tags or the captions (Bulk's "In") of the images Bulk applies to, into the language you
  name, with the language model set up for captions. Tags the dictionary has can be taken from it instead.
- **A second file for each image** (the usual choice): `name.zh.txt` beside `name.txt`, or `name.zh.caption`.
  Your own text is not touched. Point the trainer at one ending or the other, or at both as two datasets. These
  files are written at once, and one that is there already is replaced.
- **A second line in the same file** (captions only): for trainers that take one line of a caption file at
  random (kohya's scripts with `enable_wildcard`, OneTrainer, SimpleTuner).
- **In place of the text:** as an unsaved change that Undo takes back.
- It needs the server, and a language model that answers questions in words alone. Each caption is one
  question; tags go thirty to a question, and a tag is asked for only once.

### Saving

Nothing is written until you save, and looking through images never changes or creates a file. Ctrl+S saves the
image on screen; Save all saves every image with unsaved changes, masks included.

When a tag file is saved it is tidied, and the box then shows exactly what was written:

- one separator (`, `) between tags, with a line break counting as a comma;
- no spaces at the ends of a tag, and no empty tags;
- a tag that appears twice is kept only where it first appears.

A caption loses only the space at its ends. Each of these can be changed under Settings, and **Save tags and
captions exactly as typed** turns all of it off. A box saved empty removes its file.

## Auto-tagging

A tagging model looks at each picture and says how sure it is of every tag it knows. The model runs in a helper
process of the server, as SAM does, so auto-tagging needs Datasetup to be started through its server.

**The models.** Datasetup runs tagging models in ONNX form. It can download these:

| Model | Good for | Size | Licence |
|---|---|---|---|
| WD v3: `wd-eva02-large-tagger-v3`, `wd-vit-large-tagger-v3`, `wd-swinv2-tagger-v3`, `wd-convnext-tagger-v3`, `wd-vit-tagger-v3` (SmilingWolf) | Drawn and anime-style pictures, Danbooru tags. The large ones are the most accurate, the small ones the quickest | 0.4 to 1.3 GB | Apache-2.0 |
| WD 1.4 v2: `moat`, `swinv2`, `convnextv2`, `convnext`, `vit` (SmilingWolf) | The same, older (tags up to early 2023) | 0.3 to 0.5 GB | Apache-2.0 |
| `pixai-tagger-v0.9` (PixAI, in deepghs's ONNX form) | Danbooru tags, strong on characters; gives no rating | 1.3 GB | Apache-2.0 |
| `joytag` (fancyfeast) | Danbooru-style tags, also trained on photographs. One list: no separate characters or rating | 0.4 GB | Apache-2.0 |
| `idolsankaku-eva02-large-tagger-v1`, `idolsankaku-swinv2-tagger-v1` (deepghs) | Real-world photographs of people | 0.4 to 1.2 GB | Apache-2.0 |
| `camie-tagger-v2` (Camais03) | 70,527 Danbooru tags, with artists, copyrights and years as well | 0.8 GB | GPL-3.0 |

Any other model of these kinds works when you name its folder, for example an older WD tagger. So does
**Z3D-E621-Convnext** (e621 tags) if you have a copy: Datasetup does not offer to download it, because it was
published without a licence. A model's kind is told from the list of tags beside it: `selected_tags.csv`,
`tags-selected.csv`, `top_tags.txt`, or a file named like the model and ending `-metadata.json`.

**Setting it up** (Settings → AI tools → **Set up the tagger**, or **Set up** on the Auto-tag tab). Two things are needed,
and each can be yours or one Datasetup fetches:

- **A Python that has `onnxruntime`.** Give the top folder of a program whose Python has it (the folder holding
  its `venv`, `.venv` or `python_embeded`). Nothing is installed or changed there.
- **A model.** Give the folder that holds the `.onnx` file and its list of tags, or the `.onnx` file itself.
- **Or let Datasetup fetch them.** Choose a model in the list; the line under it says what it is, where it comes
  from and its licence. The button beside it downloads the model into `models` beside the server and, when you
  have named no Python, makes a Python environment in `tag_env`. With an NVIDIA card it installs the
  graphics-card build of onnxruntime, which brings NVIDIA's CUDA and cuDNN libraries with it (about 1 GB more).
  Without one the model runs on the processor, a second or two an image.
- **Several models** can be downloaded. The same button switches to one that is already there, **Delete this
  model** removes one, and **Remove Datasetup's own set-up** removes them all with the environment. With more
  than one, the Auto-tag tab shows a **Model** list to switch between them; results are dropped on a switch,
  because they belong to the model that gave them. To combine two models, run one, press Add new tags, switch,
  and do the same again.
- **The licences:** each model keeps its publisher's licence, shown in the list and asked about before a
  download. onnxruntime is Microsoft's, under the MIT License. NVIDIA's libraries come under NVIDIA's own licence
  terms. None of them is part of Datasetup.

**Running it.** On the **Auto-tag** tab:

- **Images** chooses what the tagger looks at, and what the Apply buttons change: this image, the selected
  images, the images the list is showing, or all.
- **Run the tagger** looks at the chosen images that have no results yet. Once they all have, it offers to run
  again. A bar shows progress, and **Stop** ends the run after the image in hand. The first image takes longer
  because the model is loaded. Running writes nothing: results are kept in memory until the folder is closed.
- **General** and **Character** are how sure the tagger must be before a tag is suggested. Characters have their
  own, higher threshold because a wrong name does more harm than a missing one. Moving either re-sorts the
  results at once; the tagger does not run again.
- **Include** character names, and the image's rating (written as `rating:general` and so on). A model that
  has further kinds of tag (Camie's artists, copyrights, years and meta tags, for example) gets a tick box for
  each once it has run; they are off until ticked and use the General threshold.
- **Write** tags with spaces instead of underscores (faces such as `^_^` keep theirs), and brackets as `\(` and
  `\)` for trainers that need that.
- **Leave out** lists tags that are never suggested, for any image. It is an ordinary text box: take a tag out
  to have it suggested again. Settings shows the same list in a larger box.

**Comparing.** For the image on screen, the tab shows two sets of chips:

- **Suggested for this image:** tags the tagger is sure enough of that the tag file does not have, characters
  first, then the rest from most to least sure, each with its percentage.
- **In the file, not suggested:** tags of the file the tagger does not give at these thresholds, with its
  percentage where it has one. These are either things only you know (a trigger word, a name) or possible
  mistakes.

A click chooses a chip, and clicks on others choose them too. Buttons then act on the chosen tags:

- **Add to this image**, or **Remove from this image** for tags of the file.
- **Not for this image** leaves a suggestion out of this image only. Add new tags and Replace tags skip it here.
- **Never suggest** puts it in Leave out, for every image.
- **Filter by** adds it to the filter of the image list.

Suggestions that are being left out are shown in a third set, **Left out**, each marked "always" or "this image".
Choose one and press **Suggest again** to take it off its list. Settings has a button that forgets every "Not for
this image" at once.

**Applying.** **Add new tags** adds, at the end, the suggestions each image does not have yet. **Replace tags**
leaves each image with exactly the tagger's tags. Both apply to the chosen images that have results, ask first
when that is more than one, change nothing on disk until you save, and are one step for Undo.

## Auto-captioning

A vision-language model (one that can look at a picture) writes each image's caption from your instructions and
the image's tags. Datasetup does not include a model: it uses one you run yourself. It needs Datasetup to be
started through its server.

**Reaching your model** (Settings → AI tools → **Set up the captioner**, or **Set up** on the Auto-caption tab). There
are three ways:

- **A program's server:** LM Studio, llama.cpp's server, KoboldCpp, Ollama, or anything else that answers
  in the OpenAI chat form. Load a vision model there and switch its server on (in LM Studio: the switch at the
  top left of the Model Server page, which older versions call Developer), then give its address, usually `http://127.0.0.1:1234` for LM Studio. Leave **Model** empty
  to use what the server has loaded, or pick one of the names it lists. An **API key** is only for servers that
  ask for one; it is kept in `local_caption.json` beside Datasetup's server and is never shown again.
- **A GGUF file:** for a model you have as files. Give the top folder of a program whose Python has
  `llama-cpp-python` (a ComfyUI with GGUF language-model nodes, for example), the model's `.gguf` file, and its
  projector file, usually named `mmproj…gguf`; they can be on different drives. Datasetup runs the model in a
  helper process with that Python and changes nothing there. **Chat handler** is best left on Automatic: newer
  builds of llama-cpp-python use the model's own template, and older ones are given a handler chosen from the
  model's file name. If the captions come out as nonsense, pick the handler for your model's family by name.
  **Context** and **Layers on the graphics card** are passed to the model as they are. **Advanced** holds the
  other loading choices: batch and micro-batch size, the most tokens a picture may take, context checkpoints, the full sliding-window cache, llama.cpp's own log, threads, which graphics card, flash attention, memory-mapping, locking in
  memory, and whether the attention cache stays on the card.
- **A safetensors model:** for a model kept as a folder of safetensors files, as published on Hugging Face. Give
  the top folder of a program whose Python has PyTorch and a recent `transformers` (a ComfyUI, for example) and
  the model's folder, the one that holds `config.json`. If Datasetup's own SAM set-up exists, the program
  folder may be left empty: that environment has both. **Run on** and **Number type** can be left on Automatic
  (the graphics card when PyTorch can use it, in bfloat16; otherwise the processor, in float32). Models that only
  work with code of their own ("trust remote code") are not supported: Datasetup never runs code that a model's
  folder brings along. Of the Advanced settings, this way uses Top P, Top K, Typical P, the repeat penalty, the
  seed, stop sequences and Thinking; the others belong to llama.cpp and are ignored.

**Datasetup's own llama-cpp-python**, for the GGUF way when no program on the computer has it:

- **Set up inside Datasetup** makes a Python environment in `cap_env`
  beside the server and installs JamePeng's ready-made build of llama-cpp-python into it (MIT License, from his
  releases on GitHub, about 220 MB). With an NVIDIA card it also installs NVIDIA's CUDA runtime libraries (about
  700 MB, under NVIDIA's own licence terms); without one the model runs on the processor. It needs Datasetup to
  be running on Python 3.10 to 3.14, and downloads no model. **Remove Datasetup's own set-up** deletes it.
- **Which version, and what fits together.** The version installed is the one Datasetup was tested with, not
  whatever is newest. **Check for updates** asks GitHub which versions have a build for your computer, and the list
  beside it then lets you install one of those instead, or go back; a newer version may be needed for a newer
  model but has not been tried with Datasetup. Whatever the version, the build is chosen to fit: it is the one
  made for the Python that Datasetup is running on and for your system, in the CUDA 12.8 variant when your
  graphics driver supports that and the 12.4 variant when it is older, with NVIDIA's runtime libraries of the
  same series installed beside it. A driver older than CUDA 12.4, or a Python outside 3.10 to 3.14, is refused
  with the reason. No CUDA toolkit needs to be installed on the computer.

An address that is not this computer or your local network is allowed, for online services, but the panel says
so and the first run asks first: each image, its tags and your instructions are sent there.

**The instructions.**

- **Instructions** is the system prompt: what the model is told before it sees the image. **Request** is the
  short message sent with each image.
- In either, `{tags}` becomes the image's tags as they are now in Datasetup (saved or not), `{caption}` its
  present caption, and `{name}` its file name.
- The model is given the tags only where `{tags}` is written. Leave it out and the caption is written from the
  picture alone.
- **Default** brings back the instructions Datasetup starts with.

**The other settings.**

- **Images:** this image, the selected images, the images the list is showing, or all.
- **If captioned:** leave images that already have a caption (they are not sent to the model), replace the
  caption, or add the new one after it.
- **Max tokens** is the most the model may write, in tokens. A model that thinks before it answers needs room for
  that as well; its thinking (a `<think>` block) is removed from the caption. The default, 8192, leaves room for
  that, and a caption that ends sooner is not made longer.
- **Temperature**: 0 gives the same caption every time, higher values vary more.
- **Context** is everything the model holds for one caption: the instructions, the picture, its thinking and the
  caption. It has to be larger than Max tokens, and Datasetup warns when it is not. For a GGUF file that Datasetup
  runs, the box sets it (16384 to begin with); changing it loads the model again. For a program's server it shows
  what the program says the model was loaded with, or the most the model can take, and is changed in that
  program: LM Studio, llama.cpp's server and Ollama say, and others may not, in which case nothing is shown. For
  a safetensors model it shows the most the model can take, which is fixed.
- **Model loading** holds, for a model that Datasetup runs itself, the same loading choices as **Set up**: the
  chat handler, the layers on the graphics card and the rest for a GGUF file, or the device and number type for a
  safetensors model. The two are kept in step, and a change loads the model again with the next caption. Where the
  model's files are is set in **Set up** only. The heading counts and names the choices that are off their defaults,
  each is outlined, and **Reset all** puts them back.
- **On one line** (on to begin with) joins what the model writes into a single line: line breaks and blank lines
  between paragraphs become single spaces. Most trainers read a caption file as one line.
- **Picture** is the size the image is sent at. Smaller is quicker and uses less of the model's context.
- **Advanced** holds the rest of what llama.cpp lets you set for each caption: Top P, Top K, Min P, Typical P,
  the repeat, presence and frequency penalties, a seed, Mirostat with its tau and eta, stop sequences, and
  **Thinking** (as the model decides, off, or on) and **Reasoning effort** (low, high or extra high, for models
  that have levels of it, such as Qwen4; others pass over it, and Thinking set to off outranks it). A box left empty is not sent at all, so the model or its server
  uses its own default; the heading says how many are set and, under the pointer, which; each of those is outlined, and **Reset all**
  empties them. A server that does not know a setting ignores it or
  says so. With a GGUF file, changing Thinking loads the model again, and whether a model obeys it depends on
  the model and the build of llama-cpp-python. Some models (Qwen4 is one) are told how much to think by a line
  that opens the prompt, and some GGUF files leave that line out once instructions are given; Datasetup then puts it
  back, and says so in the Live feed.

**Where the captions go.**

- Normally each caption goes straight into its image's caption as it arrives. It is unsaved text like any other
  edit, and the whole run is one step for Undo.
- **Save each as it is written** writes that image's text files to disk at once, so a long run cannot be lost.
  Unsaved tags of that image are saved with it.
- **Review before applying** holds the captions instead. The one for the image on screen appears in a box of its
  own, where it can be edited; **Use as caption** (or **Replace caption**), **Add to caption** and **Discard**
  act on it, and **Apply all** takes in every caption that is waiting in the chosen images.
- A bar shows progress and **Stop** ends the run at once, without finishing the caption in hand. The first image takes longer when the
  model has to be loaded.
- The **Live feed**, under the button, shows what the captioner does and writes as it happens: for each image,
  what the helper says while it loads a model Datasetup runs and reads the picture, then the thinking, the
  caption, the wait for the first token and a rough count of tokens a second. Nothing is taken away until you
  press **Clear**. The ⤢ in its corner opens it in the pop-up text box, to watch a long run.

## Freeing the graphics card

A model stays on the graphics card once it has been used, until its helper is stopped. Each model Datasetup runs
itself can be let go of without closing Datasetup, for example before a training run:

- **The captioner:** ⏏ beside **Set up** in the Auto-caption tab, or **Unload the model** in its set-up panel.
- **The tagger and the model that erases**, which share a helper: ⏏ beside **Set up** in the Auto-tag tab or on
  the Inpaint tool's bar, or **Unload the model** in the tagger's set-up panel.
- **SAM:** **Unload the model** in SAM's set-up panel and under Settings → AI tools.

A button is dimmed while its model is not loaded, and the model loads again the next time it is needed. A
model that another program holds (LM Studio, ComfyUI) is unloaded in that program.

## Mask tools

### Brush and eraser

Size, softness, strength and grey level. **Blend** can be set to lighten only or darken only. Right-click
paints the opposite, and Shift-click draws a straight line from the last point. The **Straight lines** button at
the end of the bar does that for every click while it is on, so a run of clicks draws a line of several pieces.

### Fill

- **Sample: Mask** fills the connected area of similar mask value.
- **Sample: Image colours** fills outward through similar colours, like a fuzzy select that fills.
- **Threshold** can be changed right after a click: the same fill is redone with the new value, so you can
  scroll it up or down until the area is right.
- **Feather** softens the edge, **Contiguous** off fills every matching area, and **Stop at existing mask**
  keeps a fill from running past borders you painted.
- **Fill up to the mask** (on by default) makes one click fill an enclosed area completely. The fill runs up the
  faded edge of a brushed border and takes in stray holes and pixels along a rough edge, so no faint seam is left
  between the fill and the mask around it. Feather then softens the fill outward only.

### Lasso

Outline an area to fill it.

- **Freehand:** drag.
- **Straight lines** or **smooth curve:** click the points, then Enter or double-click to close. While points are
  being placed, the bar shows **Close shape**, **Undo point** (Backspace) and **Cancel** (Esc) in place of its hint.
- Anti-aliasing can be switched off, and a feather softens the edge.
- Starting with the right mouse button erases the area instead.

### Select, SAM click and Pan

- **Select** (V) limits the panel's actions and SAM to an area; see [Selections](#selections).
- **SAM click** (S) masks the object you click; see [the SAM page](sam.md).
- **Pan** (T) moves the view. Holding Space while dragging does the same from any tool.

### Grow, shrink and smooth

- **Grow / shrink** move the outline by a pixel count, with a soft or hard new edge.
- **Smooth edges** evens out jagged outlines, dents and bumps (typical of SAM masks) without growing the mask.
  **Edge fade** sets how soft the smoothed edge is; 0 gives a hard edge.

### Clean up

Both act on things up to the width you set, and leave anything larger exactly as it is.

- **Fill holes** fills enclosed holes and gaps, such as the dots Fill leaves along a brushed border.
- **Remove specks** deletes isolated dots and thin lines, such as stray patches from SAM.

How Fill holes chooses the fill:

- The hole, and the faint grey ring around it, are raised to the level of the solid mask around them. A hole in
  a white area becomes plain white; a hole in an evenly grey area becomes that grey.
- Faint grey dimples enclosed in the mask are raised in the same way.
- The ring is followed no further than the set width from the hole, and never closer to the outside of the mask
  than to the hole, so a soft outer edge stays soft.

### Copy a mask between images

Copy one image's mask and paste it onto another, resized to fit. **Paste as** chooses whether it replaces the
mask there or is combined with it. **Paste previous** pastes the previous image's mask in one step.

### Whole mask

Blur, black-and-white threshold, invert, clear, and fill.

**Delete file** removes the image's mask file from the folder, so the image has no mask at all. It asks first,
and keeps a copy when backups are on and none exists yet (see [Backups](#backups)).

### Empty masks are not saved

Saving a wholly black mask writes no file. If the image already had a mask file, it is removed (a copy is kept
when backups are on), so a cleared image is simply an image without a mask.

## Selections

By default the right panel's actions, and SAM, use the whole mask. The **Select** tool limits them. The
selection never limits the painting tools: brush, eraser, fill and lasso still paint anywhere.

### Drawing a selection

- **Box, freehand outline, straight lines, smooth curve:** draw the area.
- **New / Add** on the bar says what a shape you draw does: New makes it the selection, Add joins it to the
  selection. Holding Shift flips whichever is chosen. With Add on, a click inside a shape starts another one;
  only the handles move the first.
- Drag inside a selection to move it, and drag its handles to resize it.
- Drag a curve's points to reshape it.

### Reshaping a lines or curve selection

Shapes made with **Straight lines** or **Smooth curve** keep their points, shown as small circles.

- **Move a point:** drag its circle.
- **Add a point:** press on the outline where you want it. The new point is already held, so keep dragging to
  place it.
- **Remove a point:** right-click it and choose **Remove this point**, or Alt-click it. A shape keeps at least
  three.

The square resize handles sit just outside the shape, so they never cover a point or the outline.

### Selecting mask areas

In "Clicking mask areas" mode, click a connected masked area to select all of it, with no outline to draw.

- An area is what is joined at half strength or more. Two areas whose faint soft edges only touch are separate,
  and each takes its own soft edge with it.

- Shift-click, or a click with **Add** chosen on the bar, adds or removes areas.
- Grow, shrink, smooth, blur and Fill holes then act on those areas alone, even where they grow past their old
  edges.

### How a selection is shown

- Outlines, and mask areas picked by clicking, are drawn in the selection colour. If it is too close to the
  picture's own colours, change it under **Settings → Display**.
- With **Moving outline** on (the default), selections have a dashed outline that moves, as in image editors,
  so their edge stands out on any picture. Turn it off there for a still outline.
- **Handle size**, in the same place, makes the square and round handles larger and easier to take hold of.

### Acting on a selection

- **Invert selection** swaps to everything else.
- **Erase inside** and **Fill inside** clear or fill it.
- Esc, a right-click with the Select tool anywhere but on a point of an outline, or the ✕ on the panel's top
  line drops it.

## Erasing and generating

### Erasing from the image (inpainting)

<img src="images/inpaint.png" alt="The Inpaint tool in use: green strokes over the sun, and the tool's bar with Erase, Generate and Clear strokes" width="640">

Everything above changes the mask. This changes the picture itself: something you mark, such as a watermark, a
signature or a line of text, is removed and filled in to match its surroundings. A model named LaMa does the
filling. It needs Datasetup to be started through its server.

- **Setting it up, once.** **Set up** on the Inpaint bar (or the first press of **Erase**) asks, then downloads the model (208 MB; LaMa is under the
  Apache License 2.0, and the file is the ONNX form published by Carve on Hugging Face) into `models` beside the
  server. It runs with the same onnxruntime as [auto-tagging](#auto-tagging): if that is not set up yet, a Python
  environment for it is made as well. The small cross beside the state deletes the model again.
- **Marking what should go.** Choose the **Inpaint** tool (I) and paint over it. The strokes are green and sit
  on a layer of their own: they are not the mask and are not saved. Right-click takes paint away; Shift-click, or
  the **Straight lines** button, draws a straight line from the last point; **Clear strokes** empties the layer.
  The first three buttons on the bar choose how to mark: **Brush**, **Box** (drag a rectangle) or **Lasso** (drag
  around an area, which is closed and filled when you let go); with the right button each takes its shape away.
  **From selection** turns the current selection into strokes, so an outline, a curve or an area picked with SAM
  can be used and then added to. The brush's size follows 1 / 2 and Alt+wheel or Ctrl+wheel, as the mask brush's does. While the Inpaint tool is
  chosen, **Undo** and **Redo** work on the strokes, one stroke, shape or clearing at a time, and leave the mask alone.
  Without any strokes, the **selection** is what gets erased, so a box, an outline or an area picked with SAM
  works too.
- **Erase** (on the Inpaint tool's bar, or Shift+I from any tool) fills the marked places. The first time takes
  longer while the model loads. **Grow** is how far the erased area reaches beyond what you marked, to take in the
  soft rim of a watermark.
- **Nothing is written yet.** A bar over the image offers **Hold for original**, **Discard** and **Keep**.
  While it is there you can mark and erase more on top. Another image cannot be opened until you keep or
  discard.
- **Keep** writes the picture as `name.png` in the image's place, whatever format it had, after asking. The image
  as it was is kept with the [backups](#backups); with backups off it is replaced. The mask, tags and caption
  stay with the image. Only the marked places and a few pixels around them differ from the original.
- **What to expect.** LaMa is good at plain or regular surroundings: sky, walls, fabric, flat colour. It cannot
  invent detail, so something large over a face or a complicated pattern comes out as a smear. Each group of marks
  is worked on at 512 by 512 pixels, so a very large marked area is filled in less sharply than a small one.

### Generating in the marked area (through ComfyUI)

For what Erase cannot rebuild, such as a watermark across a face or a detailed pattern, the marked place can be
filled by a diffusion model instead. Datasetup runs no such model. It hands the job to **your own ComfyUI**, with
a workflow you built there, so the model, the sampler (LanPaint, for example) and every setting are yours.

**Five workflows come with Datasetup**, for a quick start. Choose one under **ComfyUI and the workflow** in the
panel, and no file of your own is needed; the model files they name can be changed to yours under **Sampler and
models**. All scale what they are sent to about one megapixel before filling. They are in the folder `workflows`
beside Datasetup: drop one onto ComfyUI's window to open it and make your own from it.

- **SDXL** and **MOSS-Image** use only nodes ComfyUI comes with. They add noise to the marked place and let the
  model work it out again, so **Denoise** decides how much of what was there survives.
- **SDXL with LanPaint**, **MOSS-Image with LanPaint** and **Anima with LanPaint** use
  [LanPaint](https://github.com/scraed/LanPaint), a sampler made for filling a marked place with an ordinary model:
  at every step it goes over the place several times so that it agrees with what surrounds it, and it makes the
  place entirely anew, so there is no denoise to balance. It takes about five times as long. LanPaint is not part
  of Datasetup or of ComfyUI: install it in your ComfyUI (ComfyUI-Manager, search for LanPaint; it is under the
  GNU General Public License v3.0) and restart ComfyUI. Datasetup says so if a workflow needs it and it is not
  there. LanPaint's own list of models has SDXL and Anima but not MOSS-Image, so that one is an experiment.
- Both MOSS-Image workflows set the flow shift to 5 (a ModelSamplingAuraFlow node) and use skip-layer guidance on
  layer 22 for the first half of the steps (a SkipLayerGuidanceDiTSimple node), the values of ComfyUI's own
  MOSS-Image template.

**For a workflow of your own: prepare it in ComfyUI, once.**

1. Build an inpainting workflow and make sure it works when you run it in ComfyUI. It needs a Load Image node for
   the picture, with its mask output connected (or a separate Load Image (as Mask) node), and a Save Image or
   Preview Image node at the end.
2. Export it with **Export (API)** in ComfyUI's File (or Workflow) menu. An ordinarily saved workflow will not do,
   and Datasetup says so if you give it one. Export again whenever you change the workflow.

Nothing in the workflow needs renaming. Datasetup works out from how the nodes are connected which one gets what:

- **Image:** the Load Image node. Of several, the one whose own mask output is used.
- **Mask:** where the workflow reads its mask. When that is the mask output of the picture's own Load Image node,
  Datasetup adds a Load Image (as Mask) node for its mask to the copy it sends, and connects it in that output's
  place. The mask it sends is white, and see-through, where to fill, so either kind of node reads it.
- **Prompt** and **Negative prompt:** the text nodes found by following the sampler's positive and negative
  inputs back. A workflow with no negative text simply gets none.
- **Seed:** every seed in the workflow gets the same new number each time.
- **Result:** the last picture the workflow makes.

**In Datasetup.** Mark the place as for Erase, then press **Generate** on the Inpaint tool's bar.

- Under **ComfyUI and the workflow**, give its address (usually `http://127.0.0.1:8188`; the desktop app may
  use another port, such as 8000), choose a workflow that comes with Datasetup or **A file of my own** with the
  exported file, and press **Check workflow**. It says whether ComfyUI answers, or what is missing. The section
  closes once everything is ready.
- **Sampler and models** shows the sampler's steps, CFG, denoise, sampler and scheduler as the workflow has them,
  and each model file it loads. Set one there and it goes out in the workflow's place; leave it empty and the
  workflow's value is used. The lists of samplers, schedulers and model files are your ComfyUI's own, and a
  model file your ComfyUI does not have is pointed out before anything is sent. **Denoise** is the one to try
  first: 1 replaces the marked place entirely, lower values keep more of what was there.
- **Send only the area around the marks**, in the same section, is ticked by default. ComfyUI then gets the part
  of the image around the marks, widened by the **margin** (160 pixels to begin with), and the result is put back
  in its place. The part is made large enough to hold a square of **Send at least a square of**
  pixels a side (1024 to begin with, the size SDXL and MOSS-Image work at) where the image allows, and is never
  more than twice as long as it is high, so that the workflow has nothing to enlarge and is not handed a thin
  strip. A line after each picture says how many pixels were sent and at what size ComfyUI worked on them. This matters because a workflow usually scales its picture to the size its model works at: sent
  whole, a small marked place in a large image is filled at a fraction of its size and then enlarged again.
  Unticked, the whole image is sent, which suits a fill that has to agree with things far from it. It needs
  **Change only the marked place** and the helper that erasing and tagging use; without them the whole image
  goes.
- **Seed** is the seed of the picture, with what happens to it before each one: **Randomize**, **Fixed**,
  **Increment** or **Decrement**. The box shows the seed of the last picture, so switching to **Fixed** repeats
  it. With the same seed, prompt, strokes and settings, the same picture comes back.
- **Which node gets what** lists the node found for each of the six things above. Where it chose wrongly, or a
  workflow loads several pictures and it cannot tell which is yours, choose the node there; the prompts and the
  seed can also be left as the workflow has them. The choices are kept with the workflow file's name. A node
  titled **Datasetup image**, **Datasetup mask**, **Datasetup prompt**, **Datasetup negative**, **Datasetup seed**
  or **Datasetup result** in ComfyUI is taken for that as well, as are the older titles that began with "MS".
- Type the **prompt**: what should be in the marked place. Press **Generate**.
- A bar says what ComfyUI is doing and for how long; **Stop** interrupts it. ComfyUI must be running.
- The result waits under the same bar as an erased picture: compare, discard or keep.
- **The strokes stay** after generating, but are not drawn while the result waits, so that all of it can be
  seen. They show again when you change them, while you hold the button that shows the image as it was, and
  after **Discard**, exactly as they were. **Keep** clears them.
- **Every Generate starts from the image as it was**, not from a result that has not been kept, whether the
  strokes are the same or not. So two prompts, two seeds or two sets of strokes can be compared, and a failed
  try never carries over into the next. To build on a result, keep it first. Erase, in contrast, uses its
  strokes up and works further on what waits.
- **Change only the marked place** is ticked by default: only the marked place, and a few pixels around it, is
  taken from ComfyUI's picture, brought to the image's size if the workflow changed it, and the rest of the image
  stays exactly as it was. This needs erasing or tagging to be set up, because their helper does that work.
  Unticked, or without that helper, the whole picture is ComfyUI's, and must come back as a PNG of the same size.
- An address that is not this computer or your local network is allowed, marked in the panel, and asked about
  before the first run: the image, the mask and the prompt are sent there.

If ComfyUI refuses the workflow, its reason is shown (for example a model file it does not have). Fix it in
ComfyUI, export again, and retry.

## Action wheel

<img src="images/wheel.png" alt="The action wheel open over an image, with Grow highlighted and its amount in the centre" width="460">

Hold **Q** with the pointer over the image and a ring of eight actions opens around it. Move towards one and
let go of the key to run it. Other keys do nothing while it is open.

- **Cancel:** let go in the centre, or press Esc.
- **Quick tap:** tapping Q instead of holding it leaves the wheel open, to click an action with the mouse.
  Click outside it, or press Q or Esc, to close it.
- **Amounts:** while Grow, Shrink, Smooth, Fill holes, Remove specks or Blur is highlighted, the mouse wheel
  changes its pixel amount, shown in the centre.

### Layers

The wheel has two layers to begin with, and can have up to four. While it is open:

- **D** and **F** move to the previous and next layer. They are under the fingers that rest there while the
  little finger holds Q.
- A **right-click** moves to the next layer.
- The **mouse wheel** changes layer when nothing is highlighted.
- **1 to 4** jump straight to a layer.

### Customisation

<img src="images/wheel-editor.png" alt="The wheel's editor: each layer as a grid of choices laid out like the wheel" width="420">

**Keys → Customise the action wheel** shows each layer as a grid laid out like the wheel.

- Choose any action for any place, or leave a place empty.
- Add or remove layers.
- Change the two layer keys: click one, then press the new key. They only apply while the wheel is open, so
  they can be keys that do something else the rest of the time.
- Q itself is changed in the main Keys list ("Action wheel (hold)").

The wheel is kept with your other settings.

## Managing the dataset

### Dataset overview

<img src="images/overview.png" alt="The overview panel: counts of what each image has, image sizes against the training size, bucket shapes, the most used tags and token lengths" width="560">

The chart button above the image list opens one panel of counts for the folder. It changes nothing.

- **What each image has:** how many images there are, and how many lack a tags file, a caption file or a mask,
  have nearly empty text, or are unsaved. A count that lists something is a link: it closes the panel and switches
  that filter on.
- **Nearly empty text** counts a tags file with fewer than 3 tags and a caption with fewer than 5 words, an
  emptied file included. Both numbers can be changed at the top of the panel; 1 and 1 count only empty files. This is how a file that was cleared by accident outside Datasetup shows up; inside
  Datasetup, saving an emptied text removes its file, so the image then counts under "no tags file".
- **Image size:** set the training size at the top, as the side of a square in pixels or as megapixels (1 MP is
  the area of 1024 × 1024). Images with fewer pixels than that are "a little small", and with fewer than half
  "much too small".
- **Shapes:** the buckets a trainer would resize the images to at that size, sides in steps of 64. Trainers differ
  in detail, so the counts are a guide. A shape that only one or two images have is shown in orange.
- **Tags:** the most used, how many different ones there are, and how many are used by one image only, which is
  where a misspelt tag shows.
- **Length in tokens:** how many images' texts fall within each step, for the tokenizer chosen in Settings.

Four filters exist only for these links: much too small, unusual shape, nearly empty text, a tag used once. Each
shows in the row of switches, in orange, while it is on; a click on it switches it off.

### Duplicate detection

![Three copies of one picture side by side, each with its size and what belongs to it, and the buttons to put the others away](images/duplicates.png)

Switch on **Duplicates**, the last of the switches under "Filter by name". Datasetup looks at every image once, showing its
progress, and then lists only the images that have a duplicate, in sets under headings.

| Level | What it lists |
|---|---|
| Same file | copies that are equal byte for byte |
| Same picture | also the same picture resized or saved again: smaller, as JPEG, PNG or WebP, a little lighter or darker, in grey, or with a small mark added |
| Similar | also pictures that are nearly the same, such as one with a few percent cropped off its edges, or neighbouring video frames. Some of these sets will not be duplicates |

- **Mirrored copies too** also counts a left-to-right mirrored copy.
- **Click a set's heading** to select its images and see them side by side, each with its size, file size and
  whether it has tags, a caption or a mask.
- **Keep** marks the image proposed to stay: the largest, then the one with more of tags, caption and mask, then
  the larger file. **Keep this one** on another image chooses that one instead.
- **Put the others away** moves the rest of the set, each with its mask, tags and caption, into a folder named
  `duplicates` inside the image's own folder (the name can be changed in Settings). **Put all extras away** does
  it for every set listed. It is all or nothing: if a move fails, those already made are taken back.
- **Not duplicates** leaves a set out from now on. Settings can bring such sets back.
- The round arrow looks at every image afresh, for when files were changed outside Datasetup.

Nothing is deleted. Datasetup does not list what is in `duplicates`; to have an image listed again, move its
files back by hand. A trainer that reads sub-folders would read that folder: move it away before training if
yours does.

What it cannot find: a copy with a tenth or more cropped away, a rotated copy, and copies of pictures that are
almost one flat colour, where there is too little to compare.

### Cropping

<img src="images/crop.png" alt="Cropping: a rectangle with handles over the image, and a bar with its position, size and shape as exact numbers" width="520">

**Crop** in the top bar, in either workspace, opens a bar of numbers over the image and a rectangle on it.

- **X, Y, W, H** are in pixels of the image and can be typed exactly. A typed number is kept: a new X or Y
  shortens the rectangle sooner than move it.
- **Shape:** free, as the image, a list of common ratios, or any two numbers of your own. The rectangle then
  keeps that shape while you drag or type.
- Drag a handle to resize, drag inside to move, drag outside to draw a new one. The arrow keys move it by one
  pixel, or ten with Shift. Enter crops; Esc leaves.

**What a crop writes.** You are first shown each image's size before and after. Then, for each image:

- the crop is saved as `name-crop.png`, with `name-crop-masklabel.png` cut to match and the tags and caption
  copied to `name-crop.txt` and `name-crop.caption`;
- the image it came from, with its mask, tags and caption, is moved unchanged into a folder named `originals`
  inside the image's own folder (the name is a setting).

Nothing is deleted. Datasetup does not list what is in `originals`. A trainer that reads sub-folders would
train on them: move that folder away first if yours does.

**Several images at once.** In Tags & captions, select several images and crop: the one rectangle crops them
all. For an image of another size, the rectangle is placed at the same relative position, and its own resulting
size is in the list you are shown first.

**All or nothing.** Every image is checked before any file is touched. If something stands in the way, you are
shown which images and why, and nothing has been changed. You can then crop the others without them, cancel to
change the rectangle or the selection, or, where it is possible, crop **anyway**:

| In the way | What "anyway" does |
|---|---|
| A crop of the same name is already there | The earlier crop is moved into `originals` as well |
| Not a PNG, in a browser that adds privacy noise | It is cropped with that slight noise in its pixels |
| The image cannot be read, the rectangle covers all of it, or two images would get the same name | Not possible: leave it out |

After that, every crop is made in memory first and only then written. If a step of the writing fails, the steps
already taken are taken back, and you are told that no image was cropped.

**Cropping again and going back.** A crop of `name-crop` keeps that name, and the earlier crop joins the
originals. **Restore original**, in the crop bar of a cropped image, brings back the first original and its
mask, and puts the crop away in `originals`, with any `.bak` files it had. The tags and caption stay as they
are at that moment, under the original's name. With several crops selected the button restores them all, and
like cropping it is all or nothing: if one original cannot be brought back, the steps already taken are taken
back and you are told.

**File size.** A crop is packed the way image editors pack a PNG, so it is no larger than the image it was cut
from. Masks are packed the same way. **PNG compression** in Settings goes from 1 (fastest, largest) to 9 (slowest, smallest); the picture is
identical at every level. The level applies when Datasetup runs through its server (the launcher). A browser
that opened the folder by itself has only its own fixed level, about 6.

**Exactness.** A PNG is cropped by cutting its own rows, so the result is exact and keeps its colour profile.
Any other format has to be redrawn by the browser and is saved as a PNG; a colour profile is not kept. Brave,
and Firefox with its strictest privacy setting, add slight noise to pictures a page redraws: there, anything
but a PNG is reported before the crop, as above.

### Rename and number

The arrow on **Save all** also has **Rename and number**. It gives the images one name and a running number, in
the order of the list: `meadow_001.jpg`, `meadow_002.png` and so on. Each image keeps its kind of file.

- **Name** comes before the number. Left empty, the images are called by their numbers alone.
- **Start at** is the first number; **Digits** is how many digits a number has at least (more are used when the
  images need them).
- **Rename:** all the images the list shows (so a filter narrows it), or, when several are chosen, only those.
- **What goes with an image:** its tags, caption and mask, and its files in the folders of backups and of crop
  originals. The list under the boxes shows the first and the last new names before anything happens.
- **Sub-folders:** each is numbered by itself. **Settings → Files and folders → When renaming, number sub-folders in one run** makes
  the numbers run on from one folder into the next. An image never leaves its folder.
- **It stops before it starts** when a new name is taken by a file that is not being renamed, when a stray file
  would pass for a renamed image's tags, caption or mask, or when two images of one name share their files.
  Unsaved changes have to be saved first. Should a file fail to move half way, the moves already made are taken
  back.
- **Undo the last renaming**, in the same menu, puts the old names back. The old names are kept in the browser's
  storage for the page, so this works after a restart too, in the same browser, until the next renaming.

### Exporting for training

<img src="images/export.png" alt="The export dialog: the destination folder, the trainer the copy is for with what to tell it, and a count of what will be copied" width="420">

The small arrow on the right edge of **Save all** opens a menu with **Export for training**. It copies the
dataset into another folder as a trainer wants it, and changes nothing in the folder you have open.

- **What is copied:** every listed image, its tags and caption, and its mask. Sub-folders are copied when they are
  included in the listing. The folders `originals`, `backups` and `duplicates` are left out, which matters for
  trainers such as ai-toolkit that read every folder inside the image folder.
- **Into the folder:** type a path or press **Choose**. It cannot be the open folder or a folder inside it.
- **For the trainer:** choose the trainer and Datasetup puts the masks where it looks for them, and says what to
  tell the trainer:

  | Trainer | Masks | Also |
  |---|---|---|
  | OneTrainer or Fizgig | Beside each image, as `name-masklabel.png` | |
  | ai-toolkit | One `.masks` folder at the top of the copy, for images in sub-folders too | Give it as `mask_path` |
  | kohya's scripts | A `masks` folder beside each folder of images | Images without a mask get a white one; give the folder as `conditioning_data_dir` |

- **Another: set it myself** shows each choice: masks beside each image with an ending, in a folder inside the
  copy, or in a folder beside the copy.
- **One folder for all masks**, offered when sub-folders are listed: every mask goes into the one folder of masks
  at the top, where ai-toolkit looks. Unticked, each folder of images gets its own, as kohya's scripts take them.
  Two images of one name in different sub-folders cannot share one folder; the export says so and copies nothing.
- **Give images without a mask a white one:** for kohya's scripts, which stop when a mask is missing.
- **Repeats** and **Concept name**, offered for kohya's scripts and for "set it myself": the scripts, and the
  kohya_ss GUI, read from a folder's name how often its images are shown in each epoch. With 10 repeats and the
  name `meadow`, the copy goes into a folder `10_meadow` inside the destination, and the destination itself is
  what to give as `train_data_dir`. The name is also the caption the scripts give an image that has no text
  file; left empty it is `images`. With 0 repeats no such folder is made. Masks are not read this way: for
  masked loss the scripts need a dataset config file, with the paths the dialog names.
- **Image size:** *As they are* copies each image untouched. *No larger than the training size* brings an image
  with more pixels than the training size of [the overview](#dataset-overview) down to that many, in its own shape;
  *Longest side at most* brings the longer side down to a number of pixels you give. No image is ever made
  larger. Where the trainer would shrink the images anyway, this saves disk space and loading time.
- **Image format:** *As they are*, or every image as PNG, JPEG or WebP, with a quality for the last two (95 to
  begin with). PNG keeps each pixel exactly; JPEG has no transparency, so see-through parts turn white. An image
  already of the chosen kind, and not made smaller, is copied untouched.
- **What changes with them:** a mask is made smaller along with its image, and so is a white mask made for an
  image without one. An image written anew holds the picture only: camera data and generation settings in the
  file are not carried over, the colours are written as sRGB at 8 bits per channel, and a PNG always has an
  alpha channel, opaque where the image was. The line under the choices says how many images will be written
  anew. Two images of one name and different kinds, such as `a.png` and `a.jpg`, cannot both become `a.jpg`; the
  export says so and copies nothing. The browser does this work, so a few hundred large images take a while.
- **A destination that already holds files** is not written to at once. You are told, and can choose **Export
  anyway**, which replaces files of the same names and leaves everything else there as it is, or cancel.
- **Unsaved changes** are saved first if you agree, so that the copy holds them.

Opened as a file, without the server, the page asks the browser for the destination folder; the folder beside
the copy is then not on offer, since the browser gives access to the chosen folder only.

## Files and safety

What Datasetup writes in the folder you open:

- The mask: `name-masklabel.png` beside `name.jpg` (or whatever the image is), unless you choose otherwise under
  [Where masks are kept](#where-masks-are-kept).
- `name.txt` and `name.caption` (or the endings you set), only when you save text in the Tags & captions
  workspace.
- `name.png` in the image's place when you keep an [erased](#erasing-from-the-image-inpainting) picture.
- A cropped image as `name-crop.png` with its mask and text files, and a folder `originals` for what it was
  cropped from (see [Cropping](#cropping)).
- A folder `duplicates` holding the images you put away as duplicates, with their files (see
  [Duplicate detection](#duplicate-detection)).
- Backups, described next.

Nothing else is written in the folder you open, and nothing outside it. Beside the server itself, Datasetup
keeps your settings (`local_settings.json`), your SAM, tagger and captioner choices (`local_sam.json`,
`local_tagger.json`, `local_caption.json`, `local_comfy.json`)
and, only if you ask for them, the folders `sam_env`, `tag_env`, `cap_env`, `models`, `tag_lists` and `tokenizers`.

### Where masks are kept

Settings → Masks → **Keep masks** has three ways. Masks are PNG files in each, and white is trained.

| Way | The mask of `cat.jpg` in the folder `set` | Read by |
|---|---|---|
| Beside the image, with an ending | `set/cat-masklabel.png` | OneTrainer, Fizgig |
| In a folder inside the image folder | `set/masks/cat.png` | ai-toolkit (`mask_path`), kohya's scripts (`conditioning_data_dir`) |
| In a folder beside the image folder | `set_masks/cat.png` | the same two |

- **Mask files end in** changes `-masklabel`, for a trainer that wants another ending such as `_mask`. Choose one
  that no image's name ends with, since a file with it is taken as a mask.
- **Masks go to the folder** names the folder inside the image folder. With sub-folders included, each folder of
  images has its own. The name may begin with a dot: `.masks`.
- **Its name adds** is what the folder beside the image folder adds to that folder's name: `_masks` gives
  `set_masks` for `set`. Sub-folders are repeated inside it (`set_masks/sub/dog.png` for `set/sub/dog.jpg`). This
  way needs Datasetup's server: opened as a file, the page cannot reach outside the folder you give it, and keeps
  masks beside the images instead.
- **Changing any of these with a folder open** offers to move that folder's masks to the new place and name. If a
  move fails, those already made are taken back. Left where they are, the old masks no longer count as masks.
- **In a folder, a mask shares its name with its image**, so wherever an image goes its mask goes to the matching
  place: `originals/masks`, `duplicates/masks` and `backups/masks` inside the image folder, or `originals`,
  `duplicates` and `backups` inside the folder beside it.

**What the trainers do with a folder**, found by running each one's own loading code over folders made here:

| | ai-toolkit | kohya's scripts |
|---|---|---|
| Sub-folders of the image folder | Read as images, every one, except folders whose names begin with a dot | Not read |
| Finds a mask | In `mask_path`, by the image's name with `.jpg`, `.jpeg`, `.png` or `.webp`; only at the top of that folder, also for images in sub-folders | In `conditioning_data_dir`, by the image's name with any image ending, so a `.png` mask for a `.jpg` image is found |
| An image without a mask | Trained whole | The run stops with an error |

So for ai-toolkit, keep masks beside the image folder or in `.masks`, never in a plain `masks` folder inside it,
and keep `originals`, `backups` and `duplicates` out of what it reads. For kohya's scripts every image needs a
mask. [Exporting](#exporting-for-training) takes care of each of these. A whole training run was not made with
either; what was run is the part of each trainer that reads the folder.

### Sub-folders

**Include sub-folders**, under Settings, also lists the images in folders inside the one you open; switching it
lists the folder again at once. The same rules hold everywhere:

- **Never listed:** the folders Datasetup makes (`originals`, `backups`, `duplicates`, a folder of masks) and
  folders whose names begin with a dot, at any depth.
- **Each folder of images has its own** `originals`, `backups`, `duplicates` and folder of masks, beside its
  images. With masks kept beside the image folder, the sub-folders are repeated inside that one folder.
- **Whatever acts on "the folder" acts on what is listed:** the filters, duplicates (found across sub-folders
  too), bulk edits, token counts and export.
- **One exception:** changing how masks are kept moves the masks in sub-folders as well, listed or not, so that
  no mask is left behind in the old place. The question it asks says how many those are.

### Backups

Before Datasetup first changes a mask, tag or caption file that was already there, it keeps the file as it
was. This happens once per file: a copy that exists is never replaced, so it stays the original however often you
save afterwards. A file that Datasetup created itself gets no copy. Deleting a mask file moves it to the same
place. All of this is under Settings:

- **In a folder, under their own names** (the usual way): the copies go to a folder named `backups` inside the
  image's own folder, each under its file's name, so `backups/name.txt` is `name.txt` as it first was. The image
  folder itself then holds only images, masks and text files. The folder's name can be changed. Datasetup does
  not list the images in it.
- **Beside each file, as name.bak:** how earlier versions did it. Trainers ignore `.bak` files, so this suits a
  trainer that reads sub-folders, if you would rather not move the backups folder away before training.
- **Move this folder's .bak files into the backups folder** tidies a folder that still has `.bak` files from
  before. Each goes into the folder under its file's own name; one whose place there is already taken stays
  where it is, and files of other kinds are not touched.
- The tick box turns backups off altogether.

To get a file back, copy it out of the backups folder over the present one (with Datasetup closed, or the folder
opened again afterwards).

### Crash recovery

Unsaved tags, captions and masks are in the page's memory until you save. So that a closed tab, a browser crash
or a power cut does not lose them, a copy of each unsaved one is put aside a few seconds after it changes, and
taken away again as soon as it is saved.

When you open a folder for which such copies exist, Datasetup lists the images and asks:

- **Restore** loads them as unsaved changes, with their orange badges, for you to look over. Nothing is
  written to the dataset until you save.
- **Discard** removes the copies.
- **Not now** leaves them for the next time the folder is opened.

Choosing to leave without saving (**Exit** → discard, or opening another folder and confirming) removes the
copies too, since that is a decision to drop the work. The copies never go into the image folder: with the
server they are in a folder named `recovery` beside the server's own files; without it they are in the browser's
storage for the page. The undo history, selections and a crop that was not applied are not kept. It can be
turned off under **Settings → General**; a change made in the last three seconds or so before a crash may not
have been put aside yet.

### Memory and session data

- Every image you visit keeps its edits and its undo/redo history while the page is open, saved or not.
- Closing or reloading the page discards unsaved edits. The browser asks first.
- If the masks and their history pass the memory limit in Settings, the oldest history of images not on screen
  is dropped first. Unsaved masks themselves are never dropped.
- The **memory** figure at the bottom right counts what the page holds: masks and their history, thumbnails,
  the image on screen, and the texts and lists read so far. Click it for a breakdown.

## Reference

### Keyboard shortcuts

These are the defaults, chosen to sit under the left hand while the right holds the mouse. **Keys** in the top
bar lists them all and lets you change any of them.

| Key | Action |
|---|---|
| B / E / X | Brush, eraser, switch between the two |
| G / W / V / S / T | Fill, lasso, select, SAM click, pan |
| I / Shift+I | Inpaint brush / erase what is marked from the image |
| 1 / 2, or Alt+wheel or Ctrl+wheel | Smaller / larger brush (the Inpaint brush while that tool is chosen) |
| Wheel over a number field that has focus | Raise or lower the number (Shift: by ten) |
| 3 / 4, or Shift+wheel | Harder / softer brush |
| A / D | Previous / next image |
| Tab | Next view mode |
| Q (hold) | The [action wheel](#action-wheel) |
| C, or the eye button | Show or hide the mask |
| F | Fit to window |
| Shift+D / Shift+A / Shift+S | Grow, shrink, smooth edges |
| Shift+F / Shift+R | Fill holes, remove specks |
| Shift+V / Ctrl+X | Invert the selection, erase inside it |
| Shift+W | Detect from words |
| Esc | Clear the selection |
| Ctrl+Z, Ctrl+Y | Undo, redo (the Inpaint strokes while that tool is chosen) |
| Ctrl+S, Ctrl+Shift+S | Save this mask, save all |
| Ctrl+C / Ctrl+V / Ctrl+Shift+V | Copy mask, paste, paste the previous image's mask |
| Wheel, Space-drag, middle-drag | Zoom, pan |
| Right-click | The opposite of the tool: erase with the brush, fill with black, remove with SAM click |
| Shift-click | Straight line from the last brush point |
| Enter / Backspace / Esc, while placing outline points | Close the shape, remove the last point, cancel |

Each thing a held key does also has a control on the tool's bar; they are described with the tools, under
[Mask tools](#mask-tools) and [Selections](#selections), and on [the SAM page](sam.md).

The right-hand keys from earlier versions still work unless you give them to something else: `[` `]` `{` `}`,
L, H, M, R, `=`, `-`, the arrow keys, PageUp / PageDown and Ctrl+Enter.

### Settings

**Settings** has its sections down the left side; a click on one shows its settings:

| Section | What is in it |
|---|---|
| General | Your defaults, the optional features and hints, the language, what happens on closing, text sizes, the colour picker |
| Display | How masks and selections are drawn |
| Files and folders | Sub-folders, backups, the folders for crop originals and duplicates, numbering when renaming |
| Masks | Where masks are kept and how they are named, their size and compression, undo and memory |
| Tags and captions | File endings, the spelling check, what happens on save, token counts |
| Tag help | Suggestions while typing, the tags never suggested, and the underlining of tags that may be redundant |
| AI tools | Auto-tagging, auto-captioning, SAM 3.1 |

The box above them finds a setting wherever it is: type part of its name or of its description (the text shown
when the pointer rests on it), and every setting that has it is listed, under the name of its section. Empty the
box, or click a section, to go back. The section last open is the one shown the next time.

**Language.** Settings → General → **Language** puts Datasetup's own words in English, Spanish (Español),
Japanese (日本語) or Simplified Chinese (简体中文). Left on Automatic, it follows your browser's language. The
buttons, labels, choices, the descriptions shown when the pointer rests on a control, and the notices, questions
and counts the program writes as it goes are translated. Still in English in every language: what the server
itself reports (most error messages, and the progress of setting up SAM, the tagger and the captioner), and what
a language model or another program answers. This guide, the SAM guide and the README are also in the three
languages. The translations were made with the help of AI and have not been reviewed by native speakers:
corrections are welcome. Your tags, captions and file names are never changed by the choice of language. Each
language is a file in the `lang` folder beside `datasetup.html`; keep that folder with the page.

**Settings → General → Text size** sets the size of the main text in each part of the page, in pixels (15 for the
tag and caption boxes of This image and Selected, 13 elsewhere, as Datasetup is made); the rest of that part is
scaled with it. **Reset text sizes** under them puts every one back. The parts are each tab of the right panel, the Highlight and dataset tags section, the file list and the Masks panel.

Every setting, and every changed key, is remembered between sessions. Under **Settings → General** you can save the
current values as your own defaults and reset everything to them, or to the original values. To reset less:
double-click a setting's name for that one, **↺ Reset** on the options bar for the current tool, or **↺** on a
panel group.

When the page is served by `datasetup_server.py`, settings are also kept in `local_settings.json` beside it,
so they survive a browser that clears its storage. Opened directly from disk, they live in the browser only.

### Optional features and hints

**Optional features** is one list of everything Datasetup can fetch but does not come with: the Danbooru and e621
tag lists, the implied tags, the Japanese names, T5's vocabulary, the tagger, the model that erases, SAM and the
program that runs a caption model.

- It opens by itself when Datasetup starts through its server while something is missing, and from **Settings →
  General → Optional features** at any time. **Do not show this when Datasetup starts** keeps it shut. The cross in its corner, or **Not now**, closes it.
- Each row says what the feature is for, how much there is to download, its licence, and whether it is
  **Installed**, **Partly installed** or **Not installed**, as found on the computer each time the list opens.
- Tick what you want and press **Set up selected items**. One question names every licence involved; then the
  items are fetched one after another, with the same steps as each feature's own panel. The tag lists and implied
  tags are ticked to begin with, and the box above the list, **Select all**, ticks or clears every item that is
  not installed yet.
- **Auto-tagging** has a list of the models to choose from, with `wd-eva02-large-tagger-v3` chosen.
- Three rows lead to their own panels instead: SAM can use a program you already have, the captioner can use LM
  Studio or another server (and always needs a model of your own), and ComfyUI is yours to run.

**Hints** are single lines that appear where a feature is used before its download, with a button for that
download: under the Tags box when you type a tag without a tag list or choose T5 counts without its vocabulary,
and in the Auto-tag tab when there is no tagger. **Not now** hides a hint until the next start, **Do not show
again** for good, and **Show hints again** under Settings → General brings them all back.

A question that a click brings up, such as whether to remove a Highlight group, opens beside the click and not
in the middle of the window.

### Choosing a colour

Every colour in Datasetup (a highlight group, the mask, the selection) is chosen in the same small picker,
which opens beside the swatch you clicked. (Settings has an option to use the operating system's picker
instead, and it is used by itself if Datasetup's cannot be shown.) Drag in the square and along the hue bar, type a hex value or R, G and
B, pick one of the ready-made colours, or copy and paste a colour. It applies as you go; Esc or **Done** closes it.

### Server mode, exiting and privacy

**Server mode**

In server mode, **Open** shows this computer's own folder window (the server opens it, since the
browser cannot). If no such window can be shown, the page asks for the path as text instead; Shift-click
**Open** to type or paste a path directly.

**Exiting**

- **Exit** offers to save unsaved changes, then stops the server; its window closes by itself.
- Closing the tab or the browser also stops the server, a few seconds after the last Datasetup tab is gone.
  A reload does not. If there is unsaved work, the browser asks before the tab closes; it can only offer
  "leave" or "stay", so use **Exit** when you want to be offered a save.
- If the page goes away without a save (a crash, a closed browser), the unsaved work is offered again the next
  time the folder is opened; see [Crash recovery](#crash-recovery).
- Both the question about unsaved changes and the automatic stop can be turned off under **Settings → General**.
  `--keep-running` on the server's command line also disables the automatic stop.

**Privacy and technical reference**

Brave and Firefox can add slight noise to pictures a page reads back from a canvas. Datasetup reads and
writes PNG masks with its own code, so mask values stay exact. A mask stored as something other than PNG
(WebP, JPEG) is read through the canvas and may be off by a level or two in those browsers; saving it once
here rewrites it as PNG.
