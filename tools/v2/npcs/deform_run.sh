#!/bin/bash
# Rigging pass (Nov 20 overnight): for each id, shots before -> weight fix + GLB re-export -> shots after -> sheet.
#   tools/v2/npcs/deform_run.sh p201 p202 ...     (reports docs/v2/reports/deform/fix_<id>.json, sheets docs/v2/shots/rig_nov20)
cd "$(dirname "$0")/../../.."
SH=docs/v2/shots/rig_nov20; RAW=tools/v2/npcs/out/rig_shots; mkdir -p $SH $RAW docs/v2/reports/deform
B=/opt/homebrew/bin/blender
for id in "$@"; do
  $B -b --python-exit-code 1 -P tools/v2/npcs/deform_shots.py -- --blend tools/v2/npcs/out/blend/$id.blend --out $RAW --tag ${id}_before > /dev/null 2>&1
  $B -b --python-exit-code 1 -P tools/v2/npcs/deform_fix.py -- --id $id --fix 1 --report docs/v2/reports/deform/fix_$id.json 2>&1 | grep '\[deform\].*score' | cut -c1-120
  $B -b --python-exit-code 1 -P tools/v2/npcs/deform_shots.py -- --blend tools/v2/npcs/out/blend/${id}_fixed.blend --out $RAW --tag ${id}_after > /dev/null 2>&1
  python3 tools/v2/npcs/deform_sheet.py $RAW $id $SH/${id}_bends.jpg > /dev/null
done
