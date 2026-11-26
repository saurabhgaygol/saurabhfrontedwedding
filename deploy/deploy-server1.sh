#!/usr/bin/env bash
# Run ON SERVER 1 after you approve a release. Builds nothing: it publishes the
# prebuilt folder ./frontend-build (from the zip) with an instant, reversible switch.
set -euo pipefail

APP_DIR=/var/www/saurabhweddingmedia
BUILD_DIR="${1:-./frontend-build}"
RELEASE="$APP_DIR/releases/$(date +%Y%m%d-%H%M%S)"

[ -f "$BUILD_DIR/index.html" ] || { echo "No index.html in $BUILD_DIR"; exit 1; }

sudo mkdir -p "$RELEASE"
sudo cp -r "$BUILD_DIR"/. "$RELEASE"/
sudo ln -sfn "$RELEASE" "$APP_DIR/current"
sudo nginx -t && sudo systemctl reload nginx

# keep the last 5 releases
ls -1dt "$APP_DIR"/releases/* | tail -n +6 | xargs -r sudo rm -rf
echo "Live: $RELEASE   (roll back: ln -sfn <older release> $APP_DIR/current && reload nginx)"
