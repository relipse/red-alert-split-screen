#!/bin/bash
# Try the game on this Mac before putting web/ on a site: serves web/ (isolated, as the game needs) and opens it in Chrome or Safari.
# The first start fetches the two discs from the Internet Archive (about 1 GB; the browser keeps them).
# Split screen: plug in controllers (press a button on each), then "Split screen on this screen".  Needs Node.js 18 or newer.
cd "$(dirname "$0")"; PORT="${1:-8123}"
command -v node >/dev/null || { echo "Node.js is needed: https://nodejs.org (or: brew install node)"; exit 1; }
node serve.mjs "$PORT" & S=$!; trap 'kill $S 2>/dev/null' EXIT; sleep 1
if [ -d "/Applications/Google Chrome.app" ]; then open -a "Google Chrome" "http://127.0.0.1:$PORT/"; else open "http://127.0.0.1:$PORT/"; fi
echo "Playing at http://127.0.0.1:$PORT/ - press Ctrl+C here to stop."; wait $S
