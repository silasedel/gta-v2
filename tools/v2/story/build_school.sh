#!/bin/bash
# The school mission (story3.school, "Hall Pass"): the user's library models -> public/assets/models/school/*.glb.
#   school.glb / school_lod1.glb / school_col.glb   the campus block (School 1), blender/school_exterior.py
#   classroom.glb             the furnished classroom (Classroom 1), floor at y = 0
#   classroom_abandoned.glb   the abandoned classroom (Classroom 2), floor at y = 0
#   flashlight.glb            the night guard's torch (Flashlight 1)
#   tools/v2/story/build_school.sh            (Blender, scripts off)
#   tools/v2/story/build_school.sh school     (only these)
cd "$(dirname "$0")/../../.."
B=/opt/homebrew/bin/blender
O=public/assets/models/school
M=Models
mkdir -p "$O"
ONLY=" $* "
want() { [ "$ONLY" = "  " ] || [[ "$ONLY" == *" $1 "* ]]; }

S="$M/Schools/School 1 - Red-Roof Brick Campus With Courtyard And Playground/School 1.glb"
if want school; then
  x() { "$B" -b -Y --factory-startup --python-exit-code 1 --python tools/v2/story/blender/school_exterior.py -- "$S" "$@" 2>&1 | grep -E "SCHOOL|rror"; }
  x "$O/school.glb" full 220000 1024 &
  x "$O/school_lod1.glb" lod1 45000 256 &
  x "$O/school_col.glb" col 60000 16 &
  wait
fi

# a whole room from the library: every source object without a texture-wired material is the source scene's helper
# (a light blocker cube, an empty clock face), left out; then the keys converter joins, decimates and grounds it
room() {
  # room <out> <source glb> <max texture px> <max triangles>
  SRC="$2" DROPMAT='^(Material|Default Material|Dots Stroke)$' "$B" -b -Y --factory-startup --python-exit-code 1 \
    --python tools/v2/story/blender/drop_helpers.py --python tools/v2/keys/blender/convert_dock.py -- \
    "$O/$1.glb" 1 "$3" join "" "$4" deck 2>&1 | grep -E "DROPPED|CONV|rror"
}
C="$M/Schools"
want classroom && room classroom "$C/Classroom 1 - Concrete-Shell Classroom With Chair Circle Cabinets And Posters/Classroom 1.glb" 2048 90000
want classroom_abandoned && room classroom_abandoned \
  "$C/Classroom 2 - Abandoned Mossy Classroom With Scattered Desks And Stained Walls/Classroom 2.glb" 1024 140000

if want flashlight; then
  F="$M/Tools/Flashlight 1 - Small Plastic Torch With Wrist Strap"
  env SRC="$F/Flashlight 1.glb" TEX="" SIZE=0.23 "$B" -b -Y --factory-startup --python-exit-code 1 \
    --python tools/v2/story/blender/import_prop.py -- "$O/flashlight.glb" 512 4000 2>&1 | grep -E "CONV|rror"
fi
ls -la "$O"
