#!/bin/bash
# Double-click to run Daily Prophet at http://localhost:4317 (needed for Google Drive sync).
cd "$(dirname "$0")/web" || exit 1
( sleep 1; open "http://localhost:4317" ) &
echo "Daily Prophet is running at http://localhost:4317 — keep this window open (Ctrl+C to stop)."
exec python3 -m http.server 4317 --bind 127.0.0.1
