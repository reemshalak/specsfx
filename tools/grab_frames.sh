#!/bin/zsh
# Background capture of one window (works while it's covered): grab_frames.sh <windowId> <seconds> <outDir>
# Writes numbered JPEGs plus times.txt (epoch seconds per frame) for a true-timing video.
WID=$1; SECS=$2; OUT=$3; mkdir -p "$OUT"; rm -f "$OUT"/*.jpg "$OUT/times.txt"
END=$(( $(date +%s) + SECS )); i=0
while (( $(date +%s) < END )); do
  f=$(printf "%s/%05d.jpg" "$OUT" $i)
  screencapture -x -o -t jpg -l$WID "$f" && { perl -MTime::HiRes=time -e 'printf "%.3f\n", time' >> "$OUT/times.txt"; i=$((i+1)); }
done
echo "frames=$i"
