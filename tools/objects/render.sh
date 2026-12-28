#!/bin/sh
# Renders everything in two halves at a time and makes the sheets:  sh tools/objects/render.sh WORK_DIR
B="${BLENDER:-C:/Program Files/Blender Foundation/Blender 5.3/blender.exe}"; D=$(dirname "$0"); W="$1"; run() { "$B" -b --factory-startup -P "$D/objects.py" -- "$@" 2>&1 | grep -A6 "^Traceback\|^Error"; }
HALF1=$(python -c "import re;s=open('$D/objects.py',encoding='utf8').read();n=re.findall(r'(\w+)=\w+',s[s.index('ALL = dict('):s.index('MOVES = ')]);print(','.join(n[::2]))"); HALF2=$(python -c "import re;s=open('$D/objects.py',encoding='utf8').read();n=re.findall(r'(\w+)=\w+',s[s.index('ALL = dict('):s.index('MOVES = ')]);print(','.join(n[1::2]))")
run "$W/still" "$HALF1" 144 dl & run "$W/still" "$HALF2" 144 dl & wait
run "$W/film" home,library,efai,create 96 dl 13 & run "$W/film" social,book,voice 96 dl 13 & wait
python "$D/sheet.py" "$W/still" "$W/film"
