#!/usr/bin/env python3
# SPDX-License-Identifier: MIT
"""Builds datasetup.html, the one file that is Datasetup's page, from its parts in src/.

    python build.py            write datasetup.html
    python build.py --check    change nothing; exit with 1 if datasetup.html is not what the parts would give

The page is kept as one file so that it opens straight from disk and can be passed on by itself. Its source is
kept in parts so that it can be read: src/page.html holds the markup, src/style.css the styles, and src/js/ one
file for each part of the program. The build only joins them, in the order below: nothing is changed or
shortened, except that the licence line each part starts with is left out (the page has one at its top). All the script files end up in one <script>, so they share their names exactly as before.

Edit the parts, never datasetup.html itself, then run this and commit both. Needs only Python 3.8 or newer.
"""
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, "src")
OUT = os.path.join(HERE, "datasetup.html")
# The script files, in the order they are joined. The order matters where one part uses, as it loads, something
# another part makes: add a new file after what it needs, and before wiring.js, which starts everything.
PARTS = [
    "settings", "i18n", "messages", "folder", "filelist", "documents", "history", "view", "brush", "fill", "shapes",
    "selection", "cleanup", "lasso", "morphology", "copymask", "save", "inpaint", "sam", "pointer", "texts", "colourpicker",
    "list", "reveal", "bulk", "autotag", "caption", "complete", "tokens", "dupes", "overview", "recover", "export", "rename", "sections", "sort", "redundant", "implies", "convert", "translate", "movetags", "crop", "keys", "wheel", "memory", "bigtext", "find", "unload", "nokeys", "optional", "uistate", "closing", "tips",
    "wiring",
]
MARKS = {"/* @build style.css */\n": "css", "/* @build js */\n": "js"}


def read(*path):
    with open(os.path.join(SRC, *path), encoding="utf-8", newline="") as f:
        text = f.read()
    if "\r" in text:
        sys.exit(f"{os.path.join('src', *path)} has Windows line endings; save it with Unix ones.")
    if text and not text.endswith("\n"):
        sys.exit(f"{os.path.join('src', *path)} does not end with a line break.")
    first, _, rest = text.partition("\n")
    if "SPDX-License-Identifier" in first and not path[-1].endswith(".html"):
        text = rest                               # each part names its licence; the page says it once, at its top
    return text


def build():
    on_disk = sorted(n[:-3] for n in os.listdir(os.path.join(SRC, "js")) if n.endswith(".js"))
    if on_disk != sorted(PARTS):
        extra, missing = set(on_disk) - set(PARTS), set(PARTS) - set(on_disk)
        sys.exit("src/js and the list in build.py do not agree."
                 + (f" Not in the list: {', '.join(sorted(extra))}." if extra else "")
                 + (f" Listed but missing: {', '.join(sorted(missing))}." if missing else ""))
    scripts = {name: read("js", name + ".js") for name in PARTS}
    # All parts share one <script>. A function written twice would quietly replace the first, so that is refused.
    seen_in = {}
    for name in PARTS:
        for fn in re.findall(r"^(?:async )?function\*? ?([A-Za-z_$][\w$]*)", scripts[name], re.M):
            if fn in seen_in:
                sys.exit(f"The function {fn} is written in both src/js/{seen_in[fn]}.js and src/js/{name}.js. "
                         "Give one of them another name.")
            seen_in[fn] = name
    filling = {"css": read("style.css"), "js": "".join(scripts[name] for name in PARTS)}
    out, seen = [], set()
    for line in read("page.html").splitlines(keepends=True):
        kind = MARKS.get(line)
        if kind:
            seen.add(kind)
            out.append(filling[kind])
        else:
            out.append(line)
    if seen != {"css", "js"}:
        sys.exit("src/page.html must have both marker lines: " + " and ".join(m.strip() for m in MARKS))
    return "".join(out)


def languages():
    """Each language's file as the page loads it: src/lang/<code>.json wrapped into lang/<code>.js. -> {path: text}"""
    out, folder = {}, os.path.join(SRC, "lang")
    for name in sorted(os.listdir(folder)) if os.path.isdir(folder) else []:
        if not re.fullmatch(r"[a-z]{2}(-[a-z]+)?\.json", name):
            continue
        with open(os.path.join(folder, name), encoding="utf-8") as f:
            try:
                data = json.load(f)
            except ValueError as err:
                sys.exit(f"src/lang/{name} is not valid JSON: {err}")
        if data.get("code") != name[:-5] or not isinstance(data.get("text"), dict) or not isinstance(data.get("tips"), dict):
            sys.exit(f"src/lang/{name} must hold its \"code\" ({name[:-5]}), a \"text\" object and a \"tips\" object.")
        body = json.dumps(data, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
        out[os.path.join(HERE, "lang", name[:-5] + ".js")] = ("// SPDX-License-Identifier: MIT\n// Built from src/lang/" + name
                                                              + " by build.py. Change that file, not this one.\n"
                                                              "window.DATASETUP_LANG = " + body + ";\n")
    return out


def main():
    page = build()
    langs = languages()
    stale = []
    for path, text in langs.items():
        try:
            with open(path, encoding="utf-8", newline="") as f:
                same = f.read() == text
        except OSError:
            same = False
        if not same:
            stale.append(path)
    if "--check" in sys.argv[1:]:
        if stale:
            sys.exit("These language files are not what src/lang builds: " + ", ".join(os.path.relpath(p, HERE) for p in stale)
                     + ". Run  python build.py  and commit the result.")
    else:
        for path in stale:
            os.makedirs(os.path.dirname(path), exist_ok=True)
            with open(path, "w", encoding="utf-8", newline="") as f:
                f.write(langs[path])
            print("Wrote " + os.path.relpath(path, HERE) + ".")
    try:
        with open(OUT, encoding="utf-8", newline="") as f:
            old = f.read()
    except OSError:
        old = None
    if "--check" in sys.argv[1:]:
        if page != old:
            sys.exit("datasetup.html is not what src/ builds. Run  python build.py  and commit the result. "
                     "(If datasetup.html was edited by hand, move that change into src/ first.)")
        print("datasetup.html matches src/.")
        return
    if page == old:
        print("datasetup.html is already up to date.")
        return
    with open(OUT, "w", encoding="utf-8", newline="") as f:
        f.write(page)
    print(f"Wrote datasetup.html ({len(page.splitlines())} lines from {len(PARTS) + 2} parts).")


if __name__ == "__main__":
    main()
