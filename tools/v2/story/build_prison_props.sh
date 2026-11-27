#!/bin/bash
# Intro v2 prison, Nov 20: the user's prison downloads (Models/_Incoming_nov20_prison) -> public/assets/models/story/prison_*.glb
# (meters, base at y = 0, JPEG maps <= 1K, 2K for the hero door; the web build re-encodes them as WebP, webp-glbs.sh).
#   tools/v2/story/build_prison_props.sh
# Untrusted downloads: Blender runs with scripts off (-Y, factory startup) and only reads mesh and image data; the two
# Collada files go through assimp to GLB first (this Blender has no Collada importer).
# Not used: filthy-prison-toilet (a house toilet with a lid; prison-toilet is the real combo unit), prison-cell-door
# (open bars: the storyboard has solid steel doors), prison-hallway (one merged SketchUp mesh with low-res game-style
# textures and a "HOLDING CELLS - KENNEL" sign), the rest of the-prison (the exterior: walls, towers, yard).
set -e
cd "$(dirname "$0")/../../.."
B=/opt/homebrew/bin/blender
P=tools/v2/story/blender/import_prop.py
I=Models/_Incoming_nov20_prison
O=public/assets/models/story
mkdir -p "$O"
p() {
  # p <out name> <source> <texture dir> <HEIGHT|SIZE> <meters> [maxtris] [maxtex]
  env SRC="$2" TEX="$3" "$4"="$5" nice -n 10 "$B" -b -Y --factory-startup --python-exit-code 1 --python "$P" -- \
    "$O/$1.glb" "${7:-1024}" "${6:-0}" 2>&1 | grep -E "PROPSCALE|CONV|rror" | head -4
}
dae() {
  # the Collada sources -> GLB next to them (once)
  [ -f "$1/model.glb" ] || (cd "$1" && assimp export model.dae model.glb -fglb2 >/dev/null)
}
# the stainless toilet-sink combination (sink tower with push buttons, bowl on the side)
p prison_toilet_sink "$I/prison-toilet/source/toilet.fbx" "$I/prison-toilet/textures" HEIGHT 1.08 8000
# a wall-hung steel bunk with its mattress, blanket and pillow (two stacked make the cell's bunk bed)
dae "$I/prison-wall-bed/source/model_x/model"
p prison_wall_bunk "$I/prison-wall-bed/source/model_x/model/model.glb" "$I/prison-wall-bed/textures" SIZE 1.95 4000
# its angled under-deck braces off (the set builds straight brackets in code, prison.js bunkBrackets)
"$B" -b -Y --factory-startup --python-exit-code 1 --python tools/v2/story/blender/bunk_no_braces.py -- \
  "$O/prison_wall_bunk.glb" "$O/prison_wall_bunk.glb" 2>&1 | grep -E "BRACES|rror"
# the dayroom's steel table with eight bolted stools
dae "$I/prison-table/source/model_x/model"
p prison_table "$I/prison-table/source/model_x/model/model.glb" "$I/prison-table/textures" HEIGHT 0.76 6000
# the sliding mesh gate at the west end of the corridor
p prison_gate "$I/prison-gate/source/Prison gate/prison_gate.fbx" "$I/prison-gate/textures" HEIGHT 2.35 4000
# the steel cell door: one frame and its leaf (the source has two copies), repainted gray-blue; split = two nodes
D="$I/door--prison-door-metal-old-12mb"
mkdir -p "$D/textures_southline"
cp "$D/textures/prison_door_Normal.png" "$D/textures/prison_door_Roughness.png" \
  "$D/textures/prison_door_Metallic.png" "$D/textures_southline/"
python3 tools/v2/story/recolor_door.py "$D/textures/prison_door_BaseColor.png" \
  "$D/textures_southline/prison_door_BaseColor.png"
DROP='^prison_door$|^prison_door_2$' PIECES=split \
  p prison_cell_door "$D/source/prison door.fbx" "$D/textures_southline" HEIGHT 2.2 7000 2048
# the solitary wing's doors (keypad, barred window, "Solitary cell" plate): a leaf only, set in the cell door's frame
D="$I/door-of-the-solitary-cell-of-the-prison-14mb"
p prison_solitary_door "$D/source/door of the solitary cell of the prison.fbx" "$D/textures" HEIGHT 2.08 3500 2048
# from the-prison (the whole complex, one FBX): its wall camera and its steel double door, nothing else
X="$I/the-prison"
T="$X/textures_southline"
mkdir -p "$T/cam" "$T/doors"
cp "$X/textures/cam_color.jpeg" "$T/cam/cam_basecolor.jpeg"
cp "$X/textures/Doors_bc.jpeg" "$T/doors/doors_basecolor.jpeg"
cp "$X/textures/Doors_normal.jpeg" "$T/doors/doors_normal.jpeg"
DROP='^(?!Cam1$)' p prison_wall_camera "$X/source/Prison/Prison.FBX" "$T/cam" HEIGHT 0.37 1200 512
DROP='^(?!Door[12]$)' p prison_double_door "$X/source/Prison/Prison.FBX" "$T/doors" HEIGHT 2.04 6000 1024
ls -la "$O"/prison_*.glb
