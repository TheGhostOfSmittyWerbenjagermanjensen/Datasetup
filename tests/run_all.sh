#!/bin/bash
# SPDX-License-Identifier: MIT
# Runs every suite against the stand-in SAM model. Needs: node with Playwright + Chromium, python3 with Pillow + numpy.
# Exits with 1 if any suite did not fully pass. Each suite gets fresh data and a fresh server. Run from the tests/ folder:  bash run_all.sh
R="$(cd "$(dirname "$0")/.." && pwd)"; cd "$(dirname "$0")"
run() { M=--mock; case "$2" in sam.js|auto.js|cap.js|tr.js|fit.js|opt.js) M=--test-sam;; esac    # these look at the set-up panels, which the stand-in hides
  pkill -f "datasetup_serve[r]\.py --folder" 2>/dev/null; sleep 0.4; rm -f "$R/local_settings.json"; rm -rf samdata reveal.log; mkdir samdata; python3 -I regen.py
  (DATASETUP_TEST_PICK="$PWD/data" DATASETUP_DATA="$PWD/samdata" DATASETUP_TEST_RELEASES="$PWD/releases.json" DATASETUP_TEST_TAGLISTS="$PWD/taglists" DATASETUP_TEST_REVEAL="$PWD/reveal.log" python3 "$R/datasetup_server.py" --folder "$1" $M $4 > server.log 2>&1 &); sleep 1.5
  node "$2" > "$2.log" 2>&1; SUITES=$((SUITES + 1)); CHECKS=$((CHECKS + $(grep -acE '^PASS' "$2.log"))); grep -aq 'ALL PASSED' "$2.log" || { BAD=1; FAILED=$((FAILED + 1)); [ -n "$CI" ] && { echo "----- $2.log"; grep -avE '^PASS' "$2.log" | tail -40; echo "----- server.log"; tail -20 server.log; }; }; echo "$3: $(grep -acE '^PASS' "$2.log") passed; $(grep -aE 'FAIL|page error|ALL PASSED|FAILED|Error' "$2.log" | head -6 | cut -c1-300 | tr '\n' ' ')"; }
python3 "$R/build.py" || exit 1      # the suites test the page as its parts in src/ build it
BAD=0; SUITES=0; CHECKS=0; FAILED=0
run data  test.js        "original mode (browser folder)"   --keep-running
run data  server_test.js "server mode"                      --keep-running
run data  mname.js       "mask file names"                  --keep-running
run data  exp.js         "export for training"              --keep-running
run data2 feat.js        "smooth, copy, tooltips"           --keep-running
run data2 ui.js          "layout, keys, defaults"           --keep-running
run data2 sel.js         "selection, clean-up, SAM area"    --keep-running
run data2 wand.js        "multi-point, walls, fuzzy fill"   --keep-running
run data2 new.js         "lasso, connected, exit"           ""
run data2 wheel.js       "action wheel"                      --keep-running
run data2 nokeys.js      "Masks without the keyboard"        --keep-running
run data2 opt.js         "optional features and hints"       --keep-running
run data2 sam.js         "SAM set-up"                        --keep-running
run data2 tags.js        "tags and captions"                 --keep-running
run data2 pick.js        "list, grid, selection, filter"     --keep-running
run data2 bulk.js        "selected, bulk, dataset tags"      --keep-running
run data2 move.js        "moving tags"                       --keep-running
run data2 tagmenu.js     "a tag's menu"                      --keep-running
run data2 crop.js        "cropping"                          --keep-running
run data2 bak.js         "backups"                           --keep-running
run data2 ac.js          "tag autocomplete"                  --keep-running
run data2 tok.js         "token counts"                      --keep-running
run data2 big.js         "the pop-up text box"               --keep-running
run data2 find.js        "finding text in one box"           --keep-running
run data2 fit.js         "nothing cut off or out of place"   --keep-running
run data2 dup.js         "finding duplicates"                --keep-running
run data2 ov.js          "dataset overview"                  --keep-running
run data2 rec.js         "recovery of unsaved work"          --keep-running
run data  ren.js         "rename and number"                 --keep-running
run data2 imp.js         "tag implications"                  --keep-running
run data2 conv.js        "converting tag names"              --keep-running
run data2 tr.js          "translations"                      --keep-running
run data2 lang.js        "the interface in other languages"  --keep-running
run data2 inp.js         "erasing from the image"            --keep-running
run data2 gen.js         "generating through ComfyUI"        --keep-running
run data2 auto.js        "auto-tagging"                      --keep-running
run data2 cap.js         "auto-captioning"                   --keep-running
pkill -f "datasetup_serve[r]\.py --folder"; rm -f "$R/local_settings.json"; rm -rf "$R/__pycache__" samdata taglists releases.json reveal.log
# The totals, so that nothing written elsewhere has to keep count of them.
if [ $FAILED = 0 ]; then echo "Total: $SUITES suites, $CHECKS checks passed; every suite passed."; else echo "Total: $SUITES suites, $CHECKS checks passed; $FAILED of the suites did not fully pass."; fi
exit $BAD
