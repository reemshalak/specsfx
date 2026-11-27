#!/bin/zsh
# Turns a "Record take" in the Lens Studio preview into an MP4 on the web library.
#   tools/record_take.sh            → waits for the next "Record take" in the preview, screen-records the
#                                     Lens Studio window for the countdown + 12 s take, compresses to < ~10 MB,
#                                     uploads shots/<takeId>.mp4 to the Supabase bucket (public URL printed).
# Needs: ffmpeg; macOS Screen & System Audio Recording permission for the app running this script
# (the Claude app when Claude runs it, or Terminal/iTerm when you do); keys from web/config.local.js
# (publishable key only — uploads under shots/ are allowed by the bucket policy).
set -e
DIR=$(cd "$(dirname "$0")/.." && pwd)
LOG=$(ls -t "$HOME/Library/Preferences/Snap/Lens Studio/logs/"LensStudioLog-*.txt | head -1)
eval "$(node -e "global.window={};eval(require('fs').readFileSync('$DIR/web/config.local.js','utf8'));const c=window.SPECSFX_CONFIG;console.log('URL='+JSON.stringify(c.SUPABASE_URL)+';KEY='+JSON.stringify(c.SUPABASE_ANON_KEY)+';BUCKET='+JSON.stringify(c.SUPABASE_BUCKET||'specsfx-library'))")"
TMP="${TMPDIR:-/tmp}/specsfx_take"; mkdir -p "$TMP"
START=$(( $(wc -c < "$LOG") + 1 ))
# FULL=<seconds>: record the whole run from now (e.g. while the DEMO01 LEAF scenario plays) instead of just the take
SECS=16; SKIP=3
if [[ -n "$FULL" ]]; then SECS=$FULL; SKIP=0
  echo "Bring Lens Studio to the front (click its window) — recording starts as soon as it is in front…"
  until lsappinfo info -only name "$(lsappinfo front)" | grep -q "Lens Studio"; do sleep 0.3; done
  echo "LENS_FRONT"; sleep 1
else
  echo "Waiting for Record take in the Lens Studio preview…"
  until tail -c +$START "$LOG" | grep -aq "record take: countdown"; do sleep 0.3; done
fi
# CROP="x,y,w,h" (screen points) records just that area, e.g. the Preview panel
if [[ -n "$CROP" ]]; then IFS=, read X Y W H <<< "$CROP"; else read X Y W H <<< "$(osascript -l JavaScript "$DIR/tools/lswindow.js")"; fi
echo "Recording ${W}x$H for $SECS s…"
screencapture -x -v -V $SECS -R "$X,$Y,$W,$H" "$TMP/raw.mov"
# the Lens mirrors the take as shots/<takeId>-recorded.json — use that id for the video
for i in {1..40}; do tail -c +$START "$LOG" | grep -aq "shots/[A-Za-z0-9-]*-recorded.json" && break; sleep 0.5; done
TAKE=$(tail -c +$START "$LOG" | grep -ao "shots/[A-Za-z0-9-]*-recorded.json" | tail -1 | sed 's#shots/##; s#-recorded.json##')
[[ -z "$TAKE" ]] && TAKE="lens-$(date +%s)" && echo "No take id in the log — saving as $TAKE"
ffmpeg -y -loglevel error -ss $SKIP -i "$TMP/raw.mov" -vf "scale='min(1280,iw)':-2,fps=30" -c:v libx264 -preset slow -crf 28 -maxrate 4M -bufsize 8M -pix_fmt yuv420p -movflags +faststart -an "$TMP/$TAKE.mp4"
ls -lh "$TMP/$TAKE.mp4" | awk '{print "MP4 " $5}'
curl -sf -X POST "$URL/storage/v1/object/$BUCKET/shots/$TAKE.mp4" -H "apikey: $KEY" -H "Authorization: Bearer $KEY" -H "Content-Type: video/mp4" --data-binary @"$TMP/$TAKE.mp4" >/dev/null
echo "Uploaded: $URL/storage/v1/object/public/$BUCKET/shots/$TAKE.mp4"
