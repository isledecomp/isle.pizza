#!/usr/bin/env bash
set -euo pipefail

KIOSK_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_DIR="$(dirname "$KIOSK_DIR")"
WRANGLER="${WRANGLER:-$PROJECT_DIR/server/node_modules/.bin/wrangler}"
R2_BUCKET="${R2_BUCKET:-isle}"

ENV=""
SKIP_BUILD=false

for arg in "$@"; do
    case "$arg" in
        --skip-build)   SKIP_BUILD=true ;;
        dev|production) ENV="$arg" ;;
        *)              echo "Unknown argument: $arg"; echo "Usage: $0 [dev|production] [--skip-build]"; exit 1 ;;
    esac
done

ENV="${ENV:-dev}"

case "$ENV" in
    dev)
        R2_PREFIX="dev/"
        URL="https://dev.isle.pizza/kiosk/index.html"
        ;;
    production)
        R2_PREFIX=""
        URL="https://isle.pizza/kiosk/"
        ;;
esac

if [ ! -f "$WRANGLER" ]; then
    echo "Error: wrangler not found at $WRANGLER"
    echo "Run 'npm install' in $PROJECT_DIR/server/ first."
    exit 1
fi

if [ ! -f "$KIOSK_DIR/public/isle.js" ] || [ ! -f "$KIOSK_DIR/public/isle.wasm" ]; then
    echo "Error: copy isle.js and isle.wasm from a kiosk branch web build into $KIOSK_DIR/public/ first."
    exit 1
fi

WASM_VERSION=$(sed -n 's/.*wasmVersion"\][[:space:]]*=[[:space:]]*"\([^"]*\)".*/\1/p' "$KIOSK_DIR/public/isle.js" | head -n1)

echo "Environment:  $ENV"
echo "R2 prefix:    ${R2_PREFIX:-(root)}kiosk/"
echo "WASM version: ${WASM_VERSION:-not found}"
echo ""

if [ "$ENV" = "production" ]; then
    echo "WARNING: You are about to deploy the kiosk to PRODUCTION ($URL)"
    read -r -p "Continue? [y/N] " confirm
    if [[ ! "$confirm" =~ ^[Yy]$ ]]; then
        echo "Aborted."
        exit 0
    fi
    echo ""
fi

if [ "$SKIP_BUILD" = false ]; then
    cd "$PROJECT_DIR"
    npm run kiosk:build
    echo ""
fi

DIST="$PROJECT_DIR/dist-kiosk/kiosk"
if [ ! -f "$DIST/index.html" ]; then
    echo "Error: $DIST/index.html not found. Run without --skip-build first."
    exit 1
fi

get_content_type() {
    case "${1##*.}" in
        html) echo "text/html; charset=utf-8" ;;
        js)   echo "application/javascript; charset=utf-8" ;;
        css)  echo "text/css; charset=utf-8" ;;
        wasm) echo "application/wasm" ;;
        webp) echo "image/webp" ;;
        png)  echo "image/png" ;;
        svg)  echo "image/svg+xml" ;;
        *)    echo "application/octet-stream" ;;
    esac
}

echo "Uploading to R2 (bucket: $R2_BUCKET, prefix: ${R2_PREFIX}kiosk/)..."

cd "$DIST"
{ find . -type f ! -name index.html ! -name sw.js | sort; echo sw.js; echo index.html; } | while read -r file; do
    file="${file#./}"
    key="${R2_PREFIX}kiosk/${file}"
    ct=$(get_content_type "$file")
    case "$file" in
        index.html|sw.js) cc="no-cache" ;;
        *)          cc="public, max-age=31536000, immutable" ;;
    esac
    echo "  $key ($ct, $cc)"
    "$WRANGLER" r2 object put "$R2_BUCKET/$key" --file "$DIST/$file" --content-type "$ct" --cache-control "$cc" --remote 2>/dev/null
done

echo ""
echo "Kiosk deploy complete: $URL"
echo "Remember to purge the Cloudflare cache for the zone."
