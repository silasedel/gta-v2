#!/bin/bash
# Web-sourced props (Nov 21): free models found online for code-built props nobody had a model for (CREDITS.md
# "Web-sourced props"; licenses CC0 / CC-BY 4.0). Each download sits in its own folder under Models/_Incoming_nov21/web/
# (git-ignored); this converts them with the libswap converter (meters, base at y = 0, front +Z) into public/assets/models/story/.
#   tools/v2/library/build_websource.sh                       every model
#   tools/v2/library/build_websource.sh office_desk_small     only these
# Downloads (re-fetch into a new empty folder if missing):
#   polyhaven_metal_office_desk/  https://polyhaven.com/a/metal_office_desk (glTF 1k: api.polyhaven.com/files/metal_office_desk)
#   sketchfab_cc0_beer_tap/beer_tap.glb  https://sketchfab.com/3d-models/cc0-beer-tap-0786303b90ab413e9123481b528655cc
#     (via the Objaverse mirror: huggingface.co/datasets/allenai/objaverse, glbs/<chunk>/0786303b90ab413e9123481b528655cc.glb)
cd "$(dirname "$0")/../../.."
B=/opt/homebrew/bin/blender
P=tools/v2/library/libswap_prop.py
W=Models/_Incoming_nov21/web
SY=public/assets/models/story
X=$(mktemp -d)
trap 'rm -rf "$X"' EXIT
ONLY=" $* "
want() { [ "$ONLY" = "  " ] || [[ "$ONLY" == *" $1 "* ]]; }
p() {
  local out=$1 mt=$2
  shift 2
  env "$@" "$B" -b -Y --factory-startup --python-exit-code 1 --python "$P" -- "$out" 1024 "$mt" 2>&1 |
    grep -E "PROPSCALE|CONV|rror" | head -4
}
# Small office desk: Poly Haven Metal Office Desk (CC0, 2.0 m double pedestal, 6.9k tris) cut to a 1.3 m single-pedestal
# desk, 0.68 m deep, top at 0.75 m (tools/v2/library/desk_short.py); shop back offices (fixtures/backroom.js officeDesk)
D=$W/polyhaven_metal_office_desk
if want office_desk_small && [ -f "$D/metal_office_desk_1k.gltf" ]; then
  "$B" -b -Y --factory-startup --python tools/v2/library/desk_short.py -- "$D/metal_office_desk_1k.gltf" "$X/desk.blend" 2>&1 | grep DESKSHORT
  p $SY/office_desk_small.glb 0 SRC="$X/desk.blend" TEX= SCALE=1 METAL=1
fi
# Beer tap tower: "CC0 - Beer Tap" by plaggy (Sketchfab, the file says CC-BY 4.0), stainless single-faucet tower, 0.40 m,
# 2.8k tris, faucet turned to +Z (bars: fixtures/dining.js beerTaps, three towers per bar)
want beer_tap && [ -f "$W/sketchfab_cc0_beer_tap/beer_tap.glb" ] &&
  p $SY/beer_tap.glb 0 SRC="$W/sketchfab_cc0_beer_tap/beer_tap.glb" TEX= HEIGHT=0.40 METAL=1 ROTZ=90 &&
  python3 tools/v2/library/glbfix.py $SY/beer_tap.glb '*' color=0.7,0.7,0.72 # (blew out under the back-bar LEDs)
ls -la $SY/{office_desk_small,beer_tap}.glb 2>/dev/null
