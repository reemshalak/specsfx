#!/bin/zsh
# Pack lipstick card layers into Lens atlases (Assets/SpecsFX/LipCards). The case layer gets a painted soft
# contact shadow (gaussian ellipse under the base; base at y≈629 px in the 340x680 frame).
set -e
cd "$(dirname $0)/exports/lipcards"
ffmpeg -loglevel error -y -f lavfi -i "color=c=0x3a2420:s=340x680,format=rgba" -vf "geq=r='r(X,Y)':g='g(X,Y)':b='b(X,Y)':a='255*0.6*exp(-pow((X-170)/120,2)-pow((Y-632)/11,2))'" -frames:v 1 shadow.png
mkdir -p cs
for f in case_*.png; do ffmpeg -loglevel error -y -i shadow.png -i $f -filter_complex "[1]format=rgba[p];[0][p]overlay=0:0:format=auto,format=rgba" -frames:v 1 cs/$f; done
ffmpeg -loglevel error -y -pattern_type glob -i "cs/case_*.png" -vf "format=rgba,tile=6x3:color=0x00000000" -frames:v 1 lip_case.png
ffmpeg -loglevel error -y -pattern_type glob -i "bullet_*.png" -vf "format=rgba,tile=11x7:color=0x00000000" -frames:v 1 lip_bullet.png
ffmpeg -loglevel error -y -pattern_type glob -i "cap_*.png" -vf "format=rgba,tile=7x3:color=0x00000000" -frames:v 1 lip_cap.png
cp lip_case.png lip_bullet.png lip_cap.png ../../../../Assets/SpecsFX/LipCards/
echo packed
