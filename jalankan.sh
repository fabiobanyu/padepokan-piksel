#!/usr/bin/env sh
# PADEPOKAN PIKSEL untuk macOS / Linux: server lokal dengan Python 3 lalu buka browser.
# Jalankan: sh jalankan.sh   (hentikan dengan Ctrl+C)
cd "$(dirname "$0")" || exit 1
PORT="${1:-8080}"
URL="http://localhost:$PORT/"
echo "PADEPOKAN PIKSEL berjalan di $URL  (Ctrl+C untuk berhenti)"
( sleep 1; if command -v open >/dev/null 2>&1; then open "$URL"; elif command -v xdg-open >/dev/null 2>&1; then xdg-open "$URL"; fi ) &
exec python3 -m http.server "$PORT" --bind 127.0.0.1
