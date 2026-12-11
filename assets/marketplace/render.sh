#!/usr/bin/env bash
# Renders the Marketplace thumbnail and gallery images (1920x960 PNG) from the HTML sources
# in this folder with headless Chrome. Usage: bash assets/marketplace/render.sh
set -euo pipefail

DIR="$(cd "$(dirname "$0")" && pwd -W 2>/dev/null || pwd)"
CHROME="${CHROME:-/c/Program Files/Google/Chrome/Application/chrome.exe}"

for page in thumbnail gallery-1 gallery-2 gallery-3; do
	"$CHROME" --headless=new --disable-gpu --hide-scrollbars --allow-file-access-from-files \
		--force-device-scale-factor=1 --window-size=1920,960 \
		--screenshot="$DIR/$page.png" "file:///$DIR/$page.html" 2>/dev/null
	echo "rendered $page.png"
done
