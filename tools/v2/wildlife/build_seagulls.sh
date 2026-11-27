#!/bin/sh
# Seagull game models (Nov 25) from the user's two downloads, unpacked as data into their own folders:
#   Models/_Inbox/seagull_nov25/seagull/     (~/Downloads/seagull.zip: rigged flying gull, one flap action)
#   Models/_Inbox/seagull_nov25/seagull-v1/  (~/Downloads/seagull-v1.zip: static FBX, wings raised, legs down)
# Converted with Blender (auto-run scripts off, factory settings) into public/assets/models/animals/:
#   seagull.glb        skinned lod0 / lod1, actions flap / perch / sit (tools/v2/wildlife/seagull_convert.py)
#   seagull_hover.glb  static lod0 / lod1, alpha feathers, WebP maps <= 2048 (seagull_hover_convert.py)
#   sh tools/v2/wildlife/build_seagulls.sh
set -e
ROOT="$(cd "$(dirname "$0")/../../.." && pwd)"
IN="$ROOT/Models/_Inbox/seagull_nov25"
OUT="$ROOT/public/assets/models/animals"
B=/opt/homebrew/bin/blender
cd "$ROOT"
"$B" --background --disable-autoexec --factory-startup \
  --python "$ROOT/tools/v2/wildlife/seagull_convert.py" -- \
  "$IN/seagull/source/seagull.glb" "$OUT/seagull.glb" 0.62 2048 2>&1 | grep -E "^CONV|rror"
"$B" --background --disable-autoexec --factory-startup \
  --python "$ROOT/tools/v2/wildlife/seagull_hover_convert.py" -- \
  "$IN/seagull-v1/source/base.fbx" "$IN/seagull-v1/textures" "$OUT/seagull_hover.glb" 0.62 2048 2>&1 | grep -E "^CONV|rror"
ls -la "$OUT/seagull.glb" "$OUT/seagull_hover.glb"
