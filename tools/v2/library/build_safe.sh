#!/bin/bash
# Floor safe (Nov 21 inbox): the user's rectangular keypad safe (Models/_Inbox/nov21_user/safe-model.zip, unpacked into
# Models/_Incoming_nov21/safes/safe-model/, its inner source/safe.zip into .../inner/) -> story/floor_safe.glb (1K maps)
# and story/floor_safe_lod1.glb (512 px maps, ~45 % of the triangles). Two nodes: body and door (safe_split.py), meters,
# upright, base at y = 0, door on three.js +Z, hinge on the right (+X). The game lays it on its back in the floor pit
# (src/world/props/floorSafe.js). The other download (old-safe.zip, a round-cornered dial safe in one mesh) is not used.
#   tools/v2/library/build_safe.sh
# Never runs anything from the downloads: Blender with --disable-autoexec, only mesh and image data are read.
cd "$(dirname "$0")/../../.."
B=/opt/homebrew/bin/blender
SRC=Models/_Incoming_nov21/safes/safe-model
OUT=public/assets/models/story
T=$SRC/textures
X=$(mktemp -d)
trap 'rm -rf "$X"' EXIT
if [ ! -f "$SRC/inner/safe.fbx" ]; then
  echo "unpack safe-model.zip into $SRC and its source/safe.zip into $SRC/inner first"
  exit 1
fi
"$B" -b -Y --factory-startup --disable-autoexec --python tools/v2/library/safe_split.py -- \
  "$SRC/inner/safe.fbx" "$X/safe.blend" 2>&1 | grep SAFESPLIT
# 0.42 m wide (a 17-inch home safe): about 0.30 m tall and 0.31 m deep at the model's proportions
for L in "floor_safe 1024 0" "floor_safe_lod1 512 450"; do
  set -- $L
  SRC="$X/safe.blend" TEX="$T" SIZE=0.42 ROTZ=-90 METAL=1 PIECES=split \
    "$B" -b -Y --factory-startup --disable-autoexec --python-exit-code 1 \
    --python tools/v2/library/libswap_prop.py -- "$OUT/$1.glb" $2 $3 2>&1 | grep -E "PROPSCALE|PROPWIRE|CONV|PIECE|rror"
done
ls -la $OUT/floor_safe.glb $OUT/floor_safe_lod1.glb
