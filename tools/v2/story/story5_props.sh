#!/bin/bash
# Story 5 props (the boat race series): the user's library models -> public/assets/models/story5/*.glb (meters, base
# at y = 0) through tools/v2/story/blender/import_prop.py.
#   tools/v2/story/story5_props.sh            (all)
#   tools/v2/story/story5_props.sh buoy       (only these)
cd "$(dirname "$0")/../../.."
B=/opt/homebrew/bin/blender
P=tools/v2/story/blender/import_prop.py
M=Models
O=public/assets/models/story5
mkdir -p "$O"
ONLY=" $* "
p() {
  # p <out name> <source> <texture dir> <HEIGHT|SIZE> <meters> [maxtris]
  if [ "$ONLY" != "  " ] && [[ "$ONLY" != *" $1 "* ]]; then return; fi
  env SRC="$2" TEX="$3" "$4"="$5" "$B" -b -Y --factory-startup --python-exit-code 1 --python "$P" -- \
    "$O/$1.glb" 1024 "${6:-0}" 2>&1 | grep -E "PROPSCALE|CONV|rror" | head -4
}
# the race gates: the red steel channel marker buoy (2.7 m tall in the source), a little bigger so it reads at speed
U="$M/Buoys/Buoy 1 - Red Steel Channel Marker Buoy With Rusty Tower"
p buoy "$U/Buoy 1.glb" "$U/textures" HEIGHT 3.4 12500
