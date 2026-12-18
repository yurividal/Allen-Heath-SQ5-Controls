#!/bin/sh
# Builds sqsurface/web/app.legacy.js: the whole frontend in one file, rewritten for old browsers
# (ES2017: Safari on iOS 11 and later). Run after changing any file in sqsurface/web/. Needs Node.js.
set -eu
cd "$(dirname "$0")/../sqsurface/web"
npx --yes esbuild@0.28.2 legacy.js --bundle --format=iife --target=es2017 --minify-syntax --outfile=app.legacy.js --log-level=warning
