#!/bin/bash
# Films the opening of the app and writes android/app/src/main/res/raw/opening*.mp4. Needs Blender 5.3 ($BLENDER), node and Python with numpy and Pillow.
#   tools/efai_universe/opening.sh WORK_DIR
set -e
cd "$(dirname "$0")/../.."; T=$1; RAW=android/app/src/main/res/raw; B=${BLENDER:-C:/Program Files/Blender Foundation/Blender 5.3/blender.exe}; mkdir -p "$T/big" "$T/wide"
node tools/efai_universe/opening.js "$T/big" 896 1936 60 6 & a=$!
node tools/efai_universe/opening.js "$T/wide" 1280 752 60 6 & b=$!
wait $a; wait $b
python tools/efai_universe/opening_small.py "$T/big" "$T/small"
film() { "$B" -b --factory-startup -P tools/efai_universe/opening.py -- "$T/$1" "$RAW/$2.mp4" $3 $4 | tail -1; }
film big opening 60 HIGH & a=$!; film wide opening_wide 60 HIGH & b=$!; film small opening_small 30 HIGH & c=$!
wait $a; wait $b; wait $c
python tools/efai_universe/mp4_colour.py $RAW/opening*.mp4
ls -la $RAW/opening*.mp4
