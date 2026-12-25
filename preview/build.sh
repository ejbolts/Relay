#!/usr/bin/env bash
# Makes preview/dist: the app's production build, the stand-in for its server, and the sample data.
# Run preview/capture/run.sh capture.py first if preview/data is missing or the API has changed.
set -euo pipefail
cd "$(dirname "$0")"
[ -d data ] && [ -d photos ] || { echo "No sample data: run capture/run.sh capture.py first." >&2; exit 1; }
[ -d ../frontend/node_modules ] || { echo "Run npm ci in frontend/ first." >&2; exit 1; }
ln -sfn ../frontend/node_modules node_modules
# Beside the old one until it is whole: a failed build leaves that one, and open pages keep working.
out=dist.next
export PREVIEW_OUT=$out
rm -rf $out
node_modules/.bin/tsc -p tsconfig.json
node_modules/.bin/vite build --config vite.config.ts --logLevel warn
node_modules/.bin/esbuild standin/install.ts --bundle --minify --target=es2022 --format=iife \
  --outfile=$out/standin.js --log-level=warning
cp -r data photos $out/
cp shell/* $out/
rm -rf dist
mv $out dist
node check/size.mjs
