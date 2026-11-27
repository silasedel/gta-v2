#!/bin/bash
# Rigging pass over many people: deform_fix.py on the rig blend; people whose GLB was re-exported by the hand pass
# (hand_pass.py, GLB newer than the blend) get the hand pass again on the fixed blend, so the finger work is kept.
#   tools/v2/npcs/deform_batch.sh <file of "id post" lines>
cd "$(dirname "$0")/../../.."
B=/opt/homebrew/bin/blender; TMP=tools/v2/npcs/out/deform_tmp; mkdir -p $TMP docs/v2/reports/deform
while read -r id post; do
  [ -z "$id" ] && continue
  if [ "$post" = "1" ]; then
    $B -b --python-exit-code 1 -P tools/v2/npcs/deform_fix.py -- --id $id --fix 1 --out $TMP --report docs/v2/reports/deform/fix_$id.json 2>&1 | grep 'LOD0_body score' | cut -c1-90
    $B -b --python-exit-code 1 -P tools/v2/npcs/hand_pass.py -- --blend tools/v2/npcs/out/blend/${id}_fixed.blend --id $id --out public/assets/npc/people > $TMP/$id.hand.log 2>&1 && echo "  hand pass ok" || echo "  HANDFAIL $id"
  else
    $B -b --python-exit-code 1 -P tools/v2/npcs/deform_fix.py -- --id $id --fix 1 --report docs/v2/reports/deform/fix_$id.json 2>&1 | grep 'LOD0_body score' | cut -c1-90
  fi
done < "$1"
echo BATCHDONE
