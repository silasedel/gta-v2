#!/bin/bash
# Intro v2 prison / office props: the user's library models -> public/assets/models/story/*.glb (meters, base at y = 0).
#   tools/v2/story/build_props.sh            (Blender, scripts off; tools/v2/story/blender/import_prop.py)
cd "$(dirname "$0")/../../.."
B=/opt/homebrew/bin/blender
P=tools/v2/story/blender/import_prop.py
M=Models
O=public/assets/models/story
mkdir -p "$O"
p() {
  # p <out name> <source> <texture dir> <HEIGHT|SIZE> <meters> [maxtris]
  env SRC="$2" TEX="$3" "$4"="$5" "$B" -b -Y --factory-startup --python-exit-code 1 --python "$P" -- "$O/$1.glb" 1024 "${6:-0}" 2>&1 \
    | grep -E "PROPSCALE|CONV|rror" | head -4
}
C="$M/Chairs/Chair 1 - Padded Leather Office Chair"
p office_chair "$C/Chair 1.fbx" "$C/textures" HEIGHT 1.08 20000
L="$M/Ceiling Lamps/Ceiling Lamp 1 - Caged Fluorescent Ceiling Light"
p caged_fluorescent "$L/Ceiling Lamp 1.fbx" "$L/textures" SIZE 1.25 6000
K="$M/Wall Clocks/Wall Clock 1 - Round Quartz Wall Clock With Blue Metal Rim"
p wall_clock "$K/Wall Clock 1.glb" "" SIZE 0.32 4000
D="$M/Security Cameras/Security Camera 2 - Black Dome Ceiling Camera"
p dome_camera "$D/Security Camera 2.glb" "" SIZE 0.2 3000
W="$M/Water Coolers/Water Cooler 1 - Water Cooler With Spare Jug"
p water_cooler "$W/Water Cooler 1.fbx" "$W/textures" HEIGHT 1.12 12000
S="$M/Shelves/Shelf 8 - Grey Metal Stock Room Shelf"
p metal_shelf "$S/Shelf 8.glb" "$S/textures" HEIGHT 1.0 8000
# (Lamps/Lamp 2, the table lamp, ships as Collada: this Blender has no Collada importer; the desk lamp is built in code)
ls -la "$O"
