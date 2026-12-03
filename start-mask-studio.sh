#!/bin/sh
# SPDX-License-Identifier: MIT
# Starts Mask Studio's local server and opens the page in your default browser (macOS and Linux).
#   ./start-mask-studio.sh                 choose the dataset folder in the page
#   ./start-mask-studio.sh /path/to/set    open that folder straight away
# Set PYTHON to use a particular Python:   PYTHON=/path/to/python3 ./start-mask-studio.sh
cd "$(dirname "$0")" || exit 1
PY="${PYTHON:-}"
if [ -z "$PY" ]; then
  if command -v python3 >/dev/null 2>&1; then PY=python3
  elif command -v python >/dev/null 2>&1; then PY=python
  else
    echo "Python 3 was not found. Install it (https://www.python.org/downloads/ or your package manager) and run this again."
    exit 1
  fi
fi
echo "The page opens in your default browser. If no tab appears, go to http://127.0.0.1:8765/ yourself."
if [ -n "$1" ]; then exec "$PY" mask_studio_server.py --open --folder "$1"; fi
exec "$PY" mask_studio_server.py --open
