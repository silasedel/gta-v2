#!/bin/bash
# Story 3 props (the casino job, the jewelry store, the florist stand): the user's library models ->
# public/assets/models/story3/*.glb (meters, base at y = 0) through tools/v2/story/blender/import_prop.py.
#   tools/v2/story/build_story3_props.sh            (Blender, scripts off)
#   tools/v2/story/build_story3_props.sh slot_machine roulette   (only these)
cd "$(dirname "$0")/../../.."
B=/opt/homebrew/bin/blender
P=tools/v2/story/blender/import_prop.py
M=Models
O=public/assets/models/story3
mkdir -p "$O"
ONLY=" $* "
p() {
  # p <out name> <source> <texture dir> <HEIGHT|SIZE> <meters> [maxtris]
  if [ -n "$*" ] && [ "$ONLY" != "  " ] && [[ "$ONLY" != *" $1 "* ]]; then return; fi
  env SRC="$2" TEX="$3" "$4"="$5" "$B" -b -Y --factory-startup --python-exit-code 1 --python "$P" -- \
    "$O/$1.glb" 1024 "${6:-0}" 2>&1 | grep -E "PROPSCALE|CONV|rror" | head -4
}
C="$M/Casino"
S="$C/Slot Machine 1 - Red Dragon-Themed Slot Machine"
p slot_machine "$S/tripo_convert_74838afc-269f-40bf-bc9f-1272b1a2d3ee.fbx" \
  "$S/tripo_convert_74838afc-269f-40bf-bc9f-1272b1a2d3ee.fbm" HEIGHT 1.86 30000
R="$C/Roulette Table 2 - Dark Wood Classic Roulette Table"
p roulette "$R/Roulette Table 2.glb" "" SIZE 2.9 30000
K="$C/Poker Table 1 - Black-Rail Red Felt Poker Table"
p poker_table "$K/Poker Table 1.glb" "" SIZE 2.5 30000
K="$C/Poker Set 1 - Scattered Poker Chips Cards And Dice"
p poker_set "$K/Poker Set 1.fbx" "$K/textures" SIZE 0.45 20000
F="$M/Safety/Fire Alarm Pull Station 1 - Red Wall Pull Station With Pull Down Handle"
p fire_alarm "$F/Fire Alarm Pull Station 1.glb" "" HEIGHT 0.15 6000
T="$M/Banks/Bank Teller 1 - Stone-Arch Teller Cubicle With Glass Panes And Wood Base"
p teller "$T/Bank Teller 1.glb" "" HEIGHT 2.5 30000
V="$M/Banks/Bank Vault 1 - Round Armored Vault Door With Wheel In Steel Frame"
p vault_door "$V/Bank Vault 1.glb" "" HEIGHT 2.3 30000
D="$M/Reception Desks/Reception Desk 3 - Long L-Shaped Wood Counter With Marble Panel And Black Spheres"
p desk_long "$D/Reception Desk 3.glb" "" HEIGHT 1.1 30000
D="$M/Reception Desks/Reception Desk 1 - Marble-Top Wood-Panel Desk With Monitor And Newspaper"
p desk_marble "$D/Reception Desk 1.glb" "" HEIGHT 1.05 30000
L="$M/Plants/Flower 1 - Purple Wild Geranium Stem"
p geranium "$L/Flower 1.glb" "" HEIGHT 0.5 8000
L="$M/Plants/Flower 2 - Flowering White Shrub"
p white_shrub "$L/Flower 2.glb" "" HEIGHT 0.9 20000
L="$M/Plant Pots/Plant Pot 2 - Square Planter With Leafy Tree"
p planter_tree "$L/Plant Pot 2.glb" "" HEIGHT 2.6 30000
L="$M/Plants/Hibiscus 3 - Red Hibiscus Shrub (glTF)"
p hibiscus "$L/source/Tane076-W01-1all-2.gltf" "" HEIGHT 0.8 20000
L="$M/Trolleys/Trolley 1 - Round Brass Bar Cart"
p brass_cart "$L/Trolley 1.glb" "" HEIGHT 0.9 20000
ls -la "$O"
