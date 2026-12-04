#!/bin/zsh
# Grade the baked ruby frames (product_cards.py mode "gem") toward the Cycles stills' glowing red and pack the
# 4x6 atlas the Lens plays back (SpecsFXGemCam). Run from the project root.
O=devpost/blender/exports/gem; B=$O/bright; mkdir -p $B
F="format=rgba,curves=r='0/0 0.08/0.5 0.3/0.85 1/1':g='0/0 0.1/0.06 0.6/0.55 1/1':b='0/0 0.1/0.07 0.6/0.55 1/1',format=rgba"
for f in $O/gem_*.png; do ffmpeg -y -loglevel error -i $f -vf "$F" $B/${f:t}; done
ffmpeg -y -loglevel error $(for i in 0 1 2 3 4 5; do for j in 0 1 2 3; do printf -- "-i $B/gem_%d_%d.png " $i $j; done; done) \
  -filter_complex "$(for k in $(seq 0 23); do printf "[%d]" $k; done)xstack=inputs=24:layout=$(python3 -c "print('|'.join(f'{(k%4)*192}_{(k//4)*192}' for k in range(24)))"),format=rgba" \
  -frames:v 1 ${1:-Assets/SpecsFX/Cards/gem_ruby_v3.png}
