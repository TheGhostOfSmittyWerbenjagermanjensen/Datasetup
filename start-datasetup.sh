#!/bin/sh
# SPDX-License-Identifier: MIT
# Starts Datasetup's local server and opens the page in your default browser (macOS and Linux).
#   ./start-datasetup.sh                 choose the dataset folder in the page
#   ./start-datasetup.sh /path/to/set    open that folder straight away
# Set PYTHON to use a particular Python:   PYTHON=/path/to/python3 ./start-datasetup.sh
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
if [ -n "$1" ]; then exec "$PY" datasetup_server.py --open --folder "$1"; fi
exec "$PY" datasetup_server.py --open
