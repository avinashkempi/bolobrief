#!/bin/sh
set -eu

cd "$(dirname "$0")/../.."
smoke_dir=$(mktemp -d "${TMPDIR:-/tmp}/spot-browser.XXXXXX")
chrome=${CHROME_BIN:-'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'}
if [ ! -x "$chrome" ]; then
  echo 'Set CHROME_BIN to a Chrome or Chromium executable.' >&2
  exit 1
fi

RATE_LIMIT_MAX=0 PORT=3098 DB_PATH="$smoke_dir/test.db" UPLOAD_DIR="$smoke_dir/uploads" DEMO_MODE=on \
  node --import ./server/tests/offline-env.js server/src/index.js > "$smoke_dir/api.log" 2>&1 &
api_pid=$!
VITE_API_URL=http://127.0.0.1:3098 node client/node_modules/vite/bin/vite.js client --host 127.0.0.1 --port 5198 --strictPort > "$smoke_dir/vite.log" 2>&1 &
vite_pid=$!
"$chrome" --headless=new --use-fake-device-for-media-stream --use-fake-ui-for-media-stream \
  --remote-debugging-address=127.0.0.1 --remote-debugging-port=9297 --user-data-dir="$smoke_dir/chrome" about:blank > "$smoke_dir/chrome.log" 2>&1 &
chrome_pid=$!
trap 'kill "$api_pid" "$vite_pid" "$chrome_pid" 2>/dev/null || true' EXIT

for url in http://127.0.0.1:3098/api/find-missing/workflows http://127.0.0.1:5198/api/find-missing/workflows http://127.0.0.1:9297/json/list; do
  if ! curl --retry 20 --retry-connrefused --retry-delay 1 -fsS "$url" > /dev/null; then
    echo "Smoke server failed to start. Logs are in $smoke_dir." >&2
    exit 1
  fi
done

node client/scripts/spot-the-gap-browser.mjs
