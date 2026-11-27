#!/bin/sh
# Iguana game model: unzip the user's download into a fresh scratch folder (untrusted data), convert with Blender
# (auto-run scripts off), write public/assets/models/animals/iguana.glb.
#   sh tools/v2/wildlife/build_iguana.sh
set -e
ROOT="$(cd "$(dirname "$0")/../../.." && pwd)"
W="$(mktemp -d)"
cd "$W"
unzip -q "$ROOT/Models/_Inbox/iguana.zip"
cd "$ROOT"
/opt/homebrew/bin/blender --background --disable-autoexec --factory-startup \
  --python "$ROOT/tools/v2/wildlife/iguana_convert.py" -- \
  "$W/source/iguananew.glb" "$ROOT/public/assets/models/animals/iguana.glb" 1.3 1 1024 2>&1 | grep -E "^CONV|rror"
rm -rf "$W"
