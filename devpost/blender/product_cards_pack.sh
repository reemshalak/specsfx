#!/bin/zsh
# Render + pack the image-card atlases and backdrop plates for fizz / sunset / perfume (product_cards.py).
# Atlas: 36 turntable frames (10° steps), 240x400 each, 8 columns x 5 rows = 1920x2000, soft contact shadow painted in.
set -e
cd "$(dirname $0)"
B=/Applications/Blender.app/Contents/MacOS/Blender
mkdir -p exports/cards ../../Assets/SpecsFX/Cards ../../Assets/SpecsFX/Plates
prods=($@); (( ${#prods} )) || prods=(fizz sunset perfume)
for p in $prods; do
  $B -b --python product_cards.py -- $p layers $PWD/exports/cards/$p 2>&1 | grep -E "^layer|product_cards.py\", line" || true
  $B -b --python product_cards.py -- $p plate $PWD/exports/plate_$p.png 2>&1 | grep -E "^rendered|product_cards.py\", line" || true
  cd exports/cards/$p
  # contact shadow under the base (cans/perfume: base at y = 400*(0.59+0.65)/1.30 = 382 px; ring: 468*(1-0.06/1.10) = 442 px)
  if [[ $p == ring ]]; then FW=340; FH=468; SX=170; SY=442; SR=110; TILE=6x4; else FW=240; FH=400; SX=120; SY=382; SR=78; TILE=8x5; fi
  ffmpeg -loglevel error -y -f lavfi -i "color=c=0x0a1020:s=${FW}x${FH},format=rgba" -vf "geq=r='r(X,Y)':g='g(X,Y)':b='b(X,Y)':a='255*0.5*exp(-pow((X-${SX})/${SR},2)-pow((Y-${SY})/7,2))'" -frames:v 1 shadow.png
  mkdir -p cs
  for f in body_*.png; do ffmpeg -loglevel error -y -i shadow.png -i $f -filter_complex "[1]format=rgba[p];[0][p]overlay=0:0:format=auto,format=rgba" -frames:v 1 cs/$f; done
  ffmpeg -loglevel error -y -pattern_type glob -i "cs/body_*.png" -vf "format=rgba,tile=${TILE}:color=0x00000000" -frames:v 1 ../../../../../Assets/SpecsFX/Cards/card_$p.png
  cd ../../..
  cp exports/plate_$p.png ../../Assets/SpecsFX/Plates/plate_$p.png
  echo "packed $p"
done
