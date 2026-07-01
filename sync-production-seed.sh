#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
COOKIE_FILE="${1:-/tmp/content-calendar.cookies}"
API_URL="${2:-http://127.0.0.1:4173/api/posts}"
OUT_FILE="$SCRIPT_DIR/seed.production.js"
TMP_JSON="$(mktemp)"

cleanup() {
  rm -f "$TMP_JSON"
}
trap cleanup EXIT

if [[ ! -f "$COOKIE_FILE" ]]; then
  echo "Cookie file not found: $COOKIE_FILE" >&2
  echo "Tip: login first and save session cookies to this file." >&2
  exit 1
fi

curl -fsS -b "$COOKIE_FILE" "$API_URL" > "$TMP_JSON"

node - "$TMP_JSON" "$OUT_FILE" <<'NODE'
const fs = require('fs');
const inFile = process.argv[2];
const outFile = process.argv[3];
const payload = JSON.parse(fs.readFileSync(inFile, 'utf8'));
const posts = Array.isArray(payload.posts) ? payload.posts : [];
const output = 'window.__OY_PROD_SEED = ' + JSON.stringify(posts, null, 2) + ';\n';
fs.writeFileSync(outFile, output, 'utf8');
console.log('Updated seed.production.js with posts:', posts.length);
NODE

echo "Done: $OUT_FILE"
