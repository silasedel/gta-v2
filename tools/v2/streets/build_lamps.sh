#!/bin/zsh
# Street lamps from the user's library (streets pass, Nov 22): "Street Lamp Set 1 - Eight Black Cast Pole Lamps" replaces the
# Road 7 davit lamp (plain tube + concrete plinth) as the city's curb and median lamp. Same file names as before, so the tile
# builder and the lamp lights (lens bounds) pick them up unchanged.
#   ./tools/v2/streets/build_lamps.sh
cd "$(dirname $0)/../../.."
SRC="$PWD/Models/Street Lamps/Street Lamp Set 1 - Eight Black Cast Pole Lamps/Street Lamp Set 1.glb"
O="$PWD/public/assets/models/street"
C=tools/v2/street-models/convert.py
B=/Applications/Blender.app/Contents/MacOS/Blender
run() { $B -b --factory-startup -P $C -- "$1" 2>&1 | grep -E "CONVERTED|CONVERT-ERROR|Error" | sed "s|$PWD/||g" }
# polySurface102: modern curved single arm on a square cast base; polySurface109: the same post with twin arms
run '{"src":"'$SRC'","out":"'$O'/lamp_single.glb","keep":"^polySurface102$","pivot":[18.73,0.03],"height":7.6,"maxtex":256,"rough":0.62,"metal":0.25}'
run '{"src":"'$SRC'","out":"'$O'/lamp_twin.glb","keep":"^polySurface109$","pivot":[20.79,0.03],"height":7.6,"maxtex":256,"rough":0.62,"metal":0.25}'
