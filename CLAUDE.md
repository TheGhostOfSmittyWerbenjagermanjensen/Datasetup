# CLAUDE.md

Working agreements for Claude in this repository. For how the project is built, tested and released, read
`DEVELOPMENT.md` first; this file holds only what is not obvious from the code. `GUIDELINES.md` holds the general
lessons behind these agreements, written so that they can be carried to other projects.

## Branches, pull requests and releases

- Make feature changes and updates on `claude/dev` by default. Start a separate branch only when that makes
  more sense, for example for something experimental or for work to be reviewed apart from other changes.
- Open a pull request only when asked. Never merge one: the owner merges every pull request.
- After a pull request merges, fast-forward `claude/dev` to `main`.
- Merging a change to the version badge publishes a release, so a release needs the owner's go-ahead.

## Version badge

- Raise the badge in all four READMEs in the same change as the feature: last number for fixes, middle number
  for new features or changed behaviour, first number for breaking changes.
- No new version for changes to tests, workflows or documentation alone.

## Before building

- Adding a component, library or downloaded data source is the owner's decision. Ask first, and follow
  `code-provenance-rules.md`. Do not copy GPL code into this MIT project.
- Show a mockup before a large change to the interface.
- Ask for confirmation when a request leaves a real choice open; otherwise proceed.

## Building and testing

- Edit the parts under `src/`, never the built files. Run `python3 build.py` and commit the built
  `datasetup.html` and `lang/*.js` together with the parts. A new part goes in the `PARTS` list in `build.py`.
- For a small change, run only the suites it could affect and say which were run. Run `tests/run_all.sh` for
  changes that reach across the page or the server, and before a pull request for a broad change.
- Do not run two copies of `run_all.sh` at once; they share port 8765.
- Before committing, stop any test server and remove `__pycache__/`, `local_*.json`, `tests/samdata`,
  `tests/taglists`, `tests/releases.json`, `tests/data_masks` and `tests/exp_out*`.
- Report plainly what was and was not tested.

## Interface rules

- In crowded areas, prefer icons with tooltips over wordy buttons. Every control has a tooltip.
- Filter chips never change size, and a click never deletes anything.
- The layout must not need scrolling at 1366×768. At 1920 wide, the top bar keeps words and keys on one row.
- Settings are in sections; a test must reveal a setting's section before using its control.
- No button, menu entry or drop-down choice ends in "…" (or "..."), whatever a platform's guidelines say about
  commands that open a dialog. Messages that say something is under way ("Saving…") keep theirs.
- Text has five sizes and no others, named at the top of `src/style.css`: `--fs-s` (11 px: counts, badges, key
  hints), `--fs-n` (12: notes, hints, lesser labels, fixed-width text), `--fs` (13: ordinary text and controls),
  `--fs-box` (15: the tag and caption boxes) and `--fs-big` (20: large figures, full-screen messages). Use the
  names, never a literal size. `tests/fit.js` checks this.
- Buttons that stand together in a row are one height, whether they hold words or an icon (26 px on the bars;
  buttons joined into one control count as that control). `tests/fit.js` checks this.
- No control touches its neighbour: buttons, boxes and the texts beside them keep at least 4 px between them.
  Buttons joined into one control are the exception. The top bar has to keep this from 1920 wide up, not below;
  the masks panel may set its rows 3 px apart in a low window. `tests/fit.js` checks this, along with nothing
  being cut off or running out of its place.

## Text, documentation and languages

- Keep the README short. Detail goes in `docs/guide.md` and `docs/sam.md`.
- Keep the Spanish, Japanese and Chinese READMEs and guides in step with the English ones.
- Take every screenshot for the README or the guides in a 1920×1080 window, through `docs/screenshots.js`,
  which is set to that size. The 1366×768 rule above is about what the layout must fit, not about pictures.
- Interface text goes through `lt`, `ltf`, `ltn` or `ltx` with a plain English literal. After adding text,
  refresh `src/lang/keys.json` with `node tests/lang.js --write` (server running) and add the translations to
  `src/lang/es.json`, `ja.json` and `zh.json`, following each language's glossary.
- Instructions about another program's interface (GitHub, LM Studio, ComfyUI and the like) must be checked
  against that program's current documentation, not written from memory. Say so when a needed site is blocked.

## Privacy

- Nothing about the owner's computer, folders, hardware or personal details goes into the repository or into
  requests to outside services.
