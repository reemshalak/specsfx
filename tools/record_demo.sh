#!/bin/zsh
# Screen-records the Lens Studio window while the DEMO01 take plays, then makes an MP4 on the Desktop.
#   tools/record_demo.sh [seconds] [crop]      crop = ffmpeg crop "w:h:x:y" in captured pixels (optional)
# Needs macOS Screen Recording permission for the app that runs it (System Settings → Privacy &
# Security → Screen & System Audio Recording). Keep Lens Studio in front while it records.
set -e
SECS=${1:-48}
CROP=${2:-}
DIR=$(cd "$(dirname "$0")" && pwd)
OUT="$HOME/Desktop/SpecsFX_CanCrash_demo.mp4"
RAW="${TMPDIR:-/tmp}/specsfx_raw.mov"
read X Y W H <<< "$(osascript -l JavaScript "$DIR/lswindow.js")"
if [ -z "$W" ]; then echo "Lens Studio window not found"; exit 1; fi
echo "recording Lens Studio window $X,$Y ${W}x$H for ${SECS}s → $RAW"
rm -f "$RAW"
screencapture -x -v -V "$SECS" -R "$X,$Y,$W,$H" "$RAW"
VF="scale=trunc(iw/2)*2:trunc(ih/2)*2"
[ -n "$CROP" ] && VF="crop=$CROP,$VF"
ffmpeg -y -loglevel error -i "$RAW" -vf "$VF" -c:v libx264 -preset slow -crf 18 -pix_fmt yuv420p -movflags +faststart "$OUT"
echo "saved $OUT"
