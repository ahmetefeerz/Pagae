#!/bin/sh
# renders everything the samples use into tools/samples/media (needs a GPU; about 6 minutes on an RTX 4060 laptop)
cd "$(dirname "$0")/blender"; B="${BLENDER:-C:/Program Files/Blender Foundation/Blender 5.3/blender.exe}"
for a in "product.py glb" "product.py stills" "space.py glb stills" "anatomy.py glb stills" "tiny.py" "anatomy.py only=he beat" "space.py film" "anatomy.py film" "product.py film"; do set -- $a; f=$1; shift; "$B" -b --factory-startup -P "$f" -- "$@" 2>&1 | grep -E "GLB|TOTAL|Error:|line [0-9]"; done
python ../media.py
