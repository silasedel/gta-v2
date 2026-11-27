#!/bin/bash
# libswap (Nov 21): the user's library models that replace code-built props (docs/v2/reports/libswap_nov21.md)
#   tools/v2/library/build_libswap.sh                 every model
#   tools/v2/library/build_libswap.sh pallet toilet   only these
# Out: public/assets/models/street/*.glb (world props, loaded by streetkit / libprops) and
#      public/assets/models/story/*.glb (interior and story-set props). Meters, base at y = 0, front = +Z.
# Archives (.rar / .7z / .zip) are unpacked into a scratch dir; ASCII FBX and Collada go through assimp to OBJ first.
cd "$(dirname "$0")/../../.."
B=/opt/homebrew/bin/blender
P=tools/v2/library/libswap_prop.py
M=Models
ST=public/assets/models/street
SY=public/assets/models/story
X=$(mktemp -d)
trap 'rm -rf "$X"' EXIT
ONLY=" $* "
want() { [ "$ONLY" = "  " ] || [[ "$ONLY" == *" $1 "* ]]; }
# p <out path> <maxtris> VAR=value ...   (SRC, TEX, HEIGHT | SIZE | SCALE, KEEP, DROP, BOX, ROTZ, METAL, WIRE)
p() {
  local out=$1 mt=$2
  shift 2
  want "$(basename "$out" .glb)" || return 0
  env "$@" "$B" -b -Y --factory-startup --python-exit-code 1 --python "$P" -- "$out" 1024 "$mt" 2>&1 |
    grep -E "PROPSCALE|CONV|rror" | head -4
}

# ---- world props (street/) ----
L="$M/Lifeguard Stands/Lifeguard Stand 2 - Small Teal Wooden Hut"
p $ST/lifeguard_hut.glb 9000 SRC="$L/Lifeguard Stand 2.blend" HEIGHT=4.6
F="$M/Crates/Pallet 1 - Low-Poly Wooden Pallets"
p $ST/pallet.glb 0 SRC="$F/source/Pallets.fbx" TEX="$F/textures" KEEP='^Pallet_01$' SIZE=1.2
mkdir -p "$X/grill" && unar -q -o "$X/grill" "$M/Barbecues/Grill 1 - Kettle And Cart Grills/bbq-grills.zip"
p $ST/grill_kettle.glb 6000 SRC="$X/grill/bbq-grills/source/BBQ Grills.fbx" TEX="$X/grill/bbq-grills/textures" BOX='-1,-0.12,-1,1' HEIGHT=1.0 METAL=1
mkdir -p "$X/ac" && unar -q -o "$X/ac" "$M/Ventilators/Window AC 1 - Window Air Conditioner Unit/source/window Ac.rar"
p $ST/window_ac.glb 300 SRC="$X/ac/window Ac/window Ac.fbx" TEX="$X/ac/window Ac/Textures" SIZE=0.66
mkdir -p "$X/pro" "$X/pro2" && unar -q -o "$X/pro" "$M/Tanks/Propane 2 - Propane Tank/propane-tank.zip" &&
  unar -q -o "$X/pro2" "$X/pro/propane-tank/source/model.zip" &&
  assimp export "$X/pro2/model/model.dae" "$X/propane2.obj" >/dev/null
p $ST/propane_tank.glb 2000 SRC="$X/propane2.obj" TEX="$X/pro2/model/textures" HEIGHT=0.62 METAL=1
mkdir -p "$X/dish" && unar -q -o "$X/dish" "$M/Antennas/Dish 1 - Home TV Satellite Dish/home-tv-satellite-dish.zip"
DF=$(find "$X/dish" -iname "*.fbx" | head -1)
DT=$(dirname "$(find "$X/dish" -iname "*albedo*" -o -iname "*color*" | head -1)")
p $ST/sat_dish.glb 1500 SRC="$DF" TEX="$DT" SIZE=0.95
# Utility Pole 1 (US crossarm pole, the one Nico's yard uses as keys/utility_pole.glb at 17k tris) decimated for the Keys power line.
# (Utility Pole 2 is a pole strapped to a concrete stub with wire bands: not a Florida look, left out)
U="$M/Utility Poles/Utility Pole 1 - Utility Pole With Crossarms (2K textures)"
p $ST/upole_cross.glb 3000 SRC="$U/source/Utility Pole.fbx" TEX="$U/textures" HEIGHT=6
C="$M/Chairs/Wicker Chair 1 - Low-Poly Wicker Chair"
p $ST/wicker_chair.glb 2500 SRC="$C/source/wicker chair.fbx" TEX="$C/textures" HEIGHT=0.86
T="$M/Plant Pots/Plant Pot 1 - Four Potted Palms"
p $ST/palm_pot.glb 2500 SRC="$T/Plant Pot 1.blend" BOX='-0.3,0.3,-0.3,0.3' HEIGHT=1.3

# ---- interior / story-set props (story/) ----
K="$M/Tools/Bucket 2 - Galvanized Metal Bucket"
assimp export "$K/source/LP.fbx" "$X/bucket2.obj" >/dev/null
p $SY/bucket_galv.glb 1500 SRC="$X/bucket2.obj" TEX="$K/textures" HEIGHT=0.3 METAL=1
mkdir -p "$X/bk1" && unar -q -o "$X/bk1" "$M/Tools/Bucket 1 - Plastic 5-Gallon Bucket/source/Bucket.rar"
p $SY/bucket_5gal.glb 1500 SRC="$X/bk1/Bucket/Bucket_LP.fbx" TEX="$X/bk1/Bucket/Textures" HEIGHT=0.39
W="$M/Bathrooms/Bathroom 1 - Toilet And Cleaning Props Set"
p $SY/toilet.glb 3000 SRC="$W/Bathroom 1.blend" TEX="$W/textures" KEEP='klozet' ROTZ=-90 HEIGHT=0.8
S3="$M/Kitchens/Sink 3 - Single Steel Kitchen Sink With Faucet"
p $SY/sink_wall.glb 4000 SRC="$S3/Sink 3.fbx" TEX="$S3/textures" SIZE=0.62 METAL=1
# (Desk 1 is a 2.4 x 2.35 m L workstation with 1.6 m privacy panels: no fit for the 1.3 m back-office slots or the counselor's
#  face-to-face desk; not converted, see docs/v2/reports/libswap_nov21.md)
V="$M/Display Cases/Display Case 1 - Curved Refrigerated Display Case"
want pastry_case && p $SY/pastry_case.glb 8000 SRC="$V/Display Case 1.blend" TEX="$V/textures" GLASS='_front$|^light$' SIZE=1.5 &&
  python3 tools/v2/library/glbfix.py $SY/pastry_case.glb Cake opaque noemit && python3 tools/v2/library/glbfix.py $SY/pastry_case.glb '^Glass' blend=0.16 rough=0.05
# countertop version (the cafe / restaurant pastry case stands on the counter): the refrigerated base left out
want pastry_top && p $SY/pastry_top.glb 7000 SRC="$V/Display Case 1.blend" TEX="$V/textures" GLASS='_front$|^light$' DROP='^base|_end$|roll_front' SIZE=1.0 &&
  python3 tools/v2/library/glbfix.py $SY/pastry_top.glb Cake opaque noemit && python3 tools/v2/library/glbfix.py $SY/pastry_top.glb '^Glass' blend=0.16 rough=0.05
R="$M/Diners/Diner Booth 2 - Retro Booth On Checkered Floor With Pendant Lamp"
p $SY/diner_booth.glb 12000 SRC="$R/Diner Booth 2.glb" DROP='lustre|immo_sol|socle' SCALE=1
G="$M/Reception Desks/Reception Desk 2 - Round Black-Granite Counter With Wood Panels"
p $SY/reception_round.glb 30000 SRC="$G/Reception Desk 2.glb" ROTZ=125 HEIGHT=1.1
# the wall clock with its hands as separate nodes (wall_clock_hours_hand / _minute_hand / _second_hand) so a scene can set the time
K="$M/Wall Clocks/Wall Clock 1 - Round Quartz Wall Clock With Blue Metal Rim"
p $SY/wall_clock_parts.glb 0 SRC="$K/Wall Clock 1.glb" PIECES=split SIZE=0.32
# Ceiling fan (Nov 21 inbox: classic-ceiling-fan.zip, unpacked into Models/_Incoming_nov21/classic-ceiling-fan/). Collada
# through assimp, split into body / chain / blades (tools/v2/library/ceiling_fan_split.py), scaled to a 52" (1.32 m) blade
# sweep. Pieces stay separate nodes so the game turns the blades and leaves the chain out under low ceilings.
CF=Models/_Incoming_nov21/classic-ceiling-fan/src_model/model
if want ceiling_fan && [ -f "$CF/model.dae" ]; then
  assimp export "$CF/model.dae" "$X/fan.obj" >/dev/null &&
    "$B" -b -Y --factory-startup --python tools/v2/library/ceiling_fan_split.py -- "$X/fan.obj" "$X/fan.blend" 2>&1 | grep FANSPLIT
  for L in "ceiling_fan 1024 0" "ceiling_fan_lod1 512 500"; do
    set -- $L
    SRC="$X/fan.blend" TEX="$CF/textures" SCALE=51.7 METAL=1 PIECES=split \
      "$B" -b -Y --factory-startup --python-exit-code 1 --python "$P" -- "$SY/$1.glb" $2 $3 2>&1 | grep -E "CONV|rror"
    python3 tools/v2/library/glbfix.py "$SY/$1.glb" '^Light$' opaque rough=0.35 metal=0 emit=0.55,0.5,0.42
  done
fi
# Staff lockers (Nov 21 inbox: locker.zip, a three-door bank and a single locker in one mesh, split at the gap by
# tools/v2/library/split_x.py): shop back rooms (fixtures/backroom.js lockers). 1.82 m tall, back at the wall side (-Z).
LK=Models/_Incoming_nov21/locker
if want lockers && [ -f "$LK/source/locker_fin.fbx" ]; then
  "$B" -b -Y --factory-startup --python tools/v2/library/split_x.py -- "$LK/source/locker_fin.fbx" "$X/locker.blend" bank3,single 2>&1 | grep SPLITX
  p $SY/locker_bank3.glb 0 SRC="$X/locker.blend" TEX="$LK/textures" KEEP='^bank3$' HEIGHT=1.82 METAL=1
  p $SY/locker_single.glb 0 SRC="$X/locker.blend" TEX="$LK/textures" KEEP='^single$' HEIGHT=1.82 METAL=1
  # the FBX material arrives with base alpha 0 in MASK mode (invisible in game): opaque
  for f in locker_bank3 locker_single; do [ -f $SY/$f.glb ] && python3 tools/v2/library/glbfix.py $SY/$f.glb '*' opaque; done
fi
# Four-drawer filing cabinet (Nov 21 inbox: filing-cabinet-16mb.zip, three cabinets and a loose drawer in a 2D layout):
# split front to back, then the 4-drawer cabinet off its drawer, turned to face +Z, 1.32 m (prison office).
FC=Models/_Incoming_nov21/filing-cabinet-16mb
if want filing_cab4 && [ -f "$FC/source/Filing Cabinet.fbx" ]; then
  "$B" -b -Y --factory-startup --python tools/v2/library/split_x.py -- "$FC/source/Filing Cabinet.fbx" "$X/fil.blend" a,b,c,d y 2>&1 | grep SPLITX
  p $X/fil_b.glb 0 SRC="$X/fil.blend" TEX="$FC/textures" KEEP='^b$' SCALE=0.01 METAL=1
  "$B" -b -Y --factory-startup --python tools/v2/library/split_x.py -- "$X/fil_b.glb" "$X/fil_b.blend" cab4,drawer x 2>&1 | grep SPLITX
  p $SY/filing_cab4.glb 3000 SRC="$X/fil_b.blend" TEX="$FC/textures" KEEP='^cab4$' ROTZ=-90 HEIGHT=1.32 METAL=1
fi
# Electric wall fan (Nov 21 inbox: electric-wall-fan.zip, 554k tris of wire guard): each part decimated to 1.5k (28k in
# all), 0.62 m with its pull cords, front +Z; the blades keep their own 'Fan_blade' material so the game can spin them
WF=Models/_Incoming_nov21/electric-wall-fan
want wall_fan && [ -f "$WF/source/wall_fan.fbx" ] &&
  p $SY/wall_fan.glb 1500 SRC="$WF/source/wall_fan.fbx" TEX= HEIGHT=0.62 METAL=1 PIECES=split &&
  python3 tools/v2/library/glbfix.py $SY/wall_fan.glb '^steel$' color=0.62,0.63,0.65 # (exported lime green)
# More ceiling fans (Nov 21 inbox), split into body / blades by tools/v2/library/fan_split.py:
#   tropical-ceiling-fan.zip: palm-leaf blades (bars, Low Tide Lola's, porches), SketchUp Collada via assimp, 7.8k tris, 52"
#   old-ceiling-fan.zip: dark hugger with a glass bowl (payday loans), 8.8k tris, 42"
TF=Models/_Incoming_nov21/tropical-ceiling-fan/src_model
if want ceiling_fan_tropical && [ -f "$TF/temp_export.dae" ]; then
  assimp export "$TF/temp_export.dae" "$X/trop.obj" >/dev/null &&
    "$B" -b -Y --factory-startup --python tools/v2/library/fan_split.py -- "$X/trop.obj" "$X/trop.blend" 2>&1 | grep FANSPLIT
  mkdir -p "$X/troptex" && cp "$TF/temp_export/material_1.jpg" "$X/troptex/material_albedo.jpg" # the leaf map, by name
  p $SY/ceiling_fan_tropical.glb 7000 SRC="$X/trop.blend" TEX="$X/troptex" TEXMAT='^material' SIZE=1.32 PIECES=split
  # porches: many at once, so a 2.5k-tri LOD with 512 px maps
  env SRC="$X/trop.blend" TEX="$X/troptex" TEXMAT='^material' SIZE=1.32 PIECES=split \
    "$B" -b -Y --factory-startup --python-exit-code 1 --python "$P" -- $SY/ceiling_fan_tropical_lod1.glb 512 1250 2>&1 | grep CONV
fi
OF=Models/_Incoming_nov21/old-ceiling-fan
if want ceiling_fan_old && [ -f "$OF/source/model.fbx" ]; then
  "$B" -b -Y --factory-startup --python tools/v2/library/fan_split.py -- "$OF/source/model.fbx" "$X/oldfan.blend" 2>&1 | grep FANSPLIT
  p $SY/ceiling_fan_old.glb 0 SRC="$X/oldfan.blend" TEX="$OF/textures" SIZE=1.07 METAL=1 PIECES=split
fi
# Hydraulic barber chair (Nov 21 inbox: barber-chair.zip second download, saved as barber-chair-2.zip; OBJ), 1.12 m to the
# headrest, 9k tris (from 24k), front +Z (barber shops: fixtures/specialty.js barberChair)
BC=Models/_Incoming_nov21/barber-chair-2
if want barber_chair && [ -f "$BC/src_model/BarberChair_low.obj" ]; then
  BT=$(dirname "$(find "$BC" -iname '*.png' -o -iname '*.jpg' | head -1)")
  p $SY/barber_chair.glb 9000 SRC="$BC/src_model/BarberChair_low.obj" TEX="$BT" HEIGHT=1.12 METAL=1
fi
# Side-handle police baton (Nov 21 inbox: police-baton (1).zip, unpacked to police-baton_-1-): 0.61 m (a PR-24), 1.5k tris,
# hung on the cops' and metro guards' duty belts (src/npc/dutyBelt.js). Long axis along the model's Z.
PB=Models/_Incoming_nov21/police-baton_-1-
want baton && [ -f "$PB/source/txt.fbx" ] &&
  p $SY/baton.glb 1500 SRC="$PB/source/txt.fbx" TEX="$PB/textures" SIZE=0.61 METAL=1
# EXIT sign (Nov 21 inbox: exit-sign (1).zip, unpacked to exit-sign_-1-): US-style housing with red EXIT letters, the red
# emissive map wired (EMIT=1), 0.3 x 0.12 x 0.24 m as shipped, 800 tris (fixtures/retail.js exitSign). exit-sign.zip is a
# European running-man pictogram, not used.
ES=Models/_Incoming_nov21/exit-sign_-1-
want exit_sign && [ -f "$ES/source/s_ExitSign.fbx" ] &&
  p $SY/exit_sign.glb 0 SRC="$ES/source/s_ExitSign.fbx" TEX="$ES/textures" EMIT=1 SCALE=1 METAL=1
# Barber pole (Nov 21 inbox: barbers-pole.zip): wall bracket, glass tube, lit cap, the striped inner cylinder its own
# 'Inner_Mat' part (the game turns it); 0.95 m, bracket toward -Z (the wall). Its maps are named M_*: the stripes map
# is wired by a renamed copy, the glass made clear.
BP=Models/_Incoming_nov21/barbers-pole
if want barber_pole && [ -f "$BP/source/Barber__Pole.fbx" ]; then
  mkdir -p "$X/bptex" && cp "$BP/textures/M_Inner_D.png" "$X/bptex/inner_mat_albedo.png"
  p $SY/barber_pole.glb 0 SRC="$BP/source/Barber__Pole.fbx" TEX="$X/bptex" TEXMAT='^Inner' HEIGHT=0.95 METAL=1 &&
    python3 tools/v2/library/glbfix.py $SY/barber_pole.glb 'Glass' blend=0.18 rough=0.05 metal=0 &&
    python3 tools/v2/library/glbfix.py $SY/barber_pole.glb '^Light_Top$' emit=1,0.95,0.85
fi
# Pool table (Nov 21 inbox: pool-table-traditional.zip, an 8 ft table with a rack of balls and a cue on the felt; its
# lamp and the cue leaning on the table are left out): bars (fixtures/dining.js poolTable), 9k tris, meters as shipped.
# NOVC: its FBX carries two vertex color layers, which turned the whole table brown in the store batch.
PT=Models/_Incoming_nov21/pool-table-traditional
want pool_table && [ -f "$PT/source/pool_table_scene.fbx" ] &&
  p $SY/pool_table.glb 9000 SRC="$PT/source/pool_table_scene.fbx" TEX="$PT/textures" KEEP='^pooltable_low$|^billiard_ball|^pool_cue$' SCALE=1 NOVC=1 &&
  python3 tools/v2/library/glbfix.py $SY/pool_table.glb '*' nospec
# EV charger (Nov 21 inbox: ev-charging-model.zip): a DC charging post with two plugs on their cables, 1.75 m, 9.8k tris,
# front turned to +Z (ROTZ 90; it faced -X), no metallic (its white metal map turned the post black), no FBX specular
# (gas stations and Nico's garage: src/vehicles/ownership/stations.js)
EV=Models/_Incoming_nov21/ev-charging-model
want ev_charger && [ -f "$EV/src_model/EV_charging_model/low02.fbx" ] &&
  p $ST/ev_charger.glb 0 SRC="$EV/src_model/EV_charging_model/low02.fbx" TEX="$EV/textures" ROTZ=90 HEIGHT=1.75 NOVC=1 &&
  python3 tools/v2/library/glbfix.py $ST/ev_charger.glb '*' nospec
# Office desk phone (Nov 21 inbox: office-phone.zip, a beige keypad phone with its handset on the cradle; .blend with one
# map, phone_a.png, wired by a renamed copy): 0.24 m, the counselor's desk in the prison office (story/sets/prisonOffice.js)
OP=Models/_Incoming_nov21/office-phone
if want desk_phone && [ -f "$OP/source/phone_a.blend" ]; then
  mkdir -p "$X/optex" && cp "$OP/textures/phone_a.png" "$X/optex/phone_albedo.png"
  p $SY/desk_phone.glb 3000 SRC="$OP/source/phone_a.blend" TEX="$X/optex" SIZE=0.24 NOVC=1 &&
    # its material has no node tree (the map never wires): a charcoal office phone, the plain beige burned out under the lamp
    python3 tools/v2/library/glbfix.py $SY/desk_phone.glb '*' color=0.09,0.09,0.1 rough=0.4 metal=0
fi
# Hand truck (Nov 21 inbox: simple-dolly.zip, OBJ): 1.2 m, 5k tris, shop back rooms (fixtures/backroom.js handTruck)
HT="Models/_Incoming_nov21/simple-dolly"
want hand_truck && [ -f "$HT/src_model/Simple Dolly/model/obj/Dolly.obj" ] &&
  p $SY/hand_truck.glb 0 SRC="$HT/src_model/Simple Dolly/model/obj/Dolly.obj" TEX="$HT/textures" HEIGHT=1.2 NOVC=1 METAL=1
# Chesterfield sofa (Nov 21 inbox: chesterfield-sofa.zip, brown tufted leather): the luxury hotel lobby (interiors
# types/lobby.js via fixtures/venue.js sofa model:), 12k tris (from 147k), 1.9 m wide, front +Z
CS=Models/_Incoming_nov21/chesterfield-sofa
want chesterfield && [ -f "$CS/source/chesterfield_sofa.fbx" ] &&
  p $SY/chesterfield.glb 12000 SRC="$CS/source/chesterfield_sofa.fbx" TEX="$CS/textures" SIZE=1.9 NOVC=1 &&
  python3 tools/v2/library/glbfix.py $SY/chesterfield.glb '*' nospec
# Hot dog roller grill (Nov 21 inbox: hot-dog-roller-game-ready-asset.zip): 0.62 m long, rollers turned to run along X
# (ROTZ 90), 4k tris; the gas stations' food wall (types/gas_convenience.js), the hot dogs still sit on it as items
HD="Models/_Incoming_nov21/hot-dog-roller-game-ready-asset"
want roller_grill && [ -f "$HD/src_model/Hot Dog Roller/Hot Dog Roller.fbx" ] &&
  p $SY/roller_grill.glb 0 SRC="$HD/src_model/Hot Dog Roller/Hot Dog Roller.fbx" TEX="$HD/textures" ROTZ=90 SIZE=0.62 NOVC=1 METAL=1 &&
  python3 tools/v2/library/glbfix.py $SY/roller_grill.glb '*' nospec
# Fry station (Nov 21 inbox: deep-fryer.zip): dump station with fry baskets, three-well fryer, holding cabinet and a cart,
# one 9.3k-tri piece; scaled so the work top is 0.9 m (x0.46: 4.9 m long, 2.3 m tall), front +Z. The fast-food kitchen
# line (types/fastfood.js) stands it at the left end of the line in place of the code fryers and flat grill.
DF=Models/_Incoming_nov21/deep-fryer
want fry_station && [ -f "$DF/source/скетчфаб.fbx" ] &&
  p $SY/fry_station.glb 0 SRC="$DF/source/скетчфаб.fbx" TEX="$DF/textures" SCALE=0.46 NOVC=1 METAL=1 &&
  python3 tools/v2/library/glbfix.py $SY/fry_station.glb '*' nospec
# Flat-top griddle range (Nov 21 inbox: old-flat-top-grill-commercial-burger-griddle.zip, GLB with its own maps): the maps
# are pulled out and the maker's nameplate and badge painted out (tools/v2/library/griddle_tex.py, the download untouched);
# griddle plate at 0.9 m (x0.687: 1.36 m wide, 8k tris), front turned to +Z (ROTZ -90); the fast-food line beside the fry
# station (types/fastfood.js)
GG=Models/_Incoming_nov21/old-flat-top-grill-commercial-burger-griddle
if want griddle && [ -f "$GG/source/Old-Grill.glb" ]; then
  python3 -I tools/v2/library/griddle_tex.py "$GG/source/Old-Grill.glb" "$X/grtex" | grep -c GRIDDLETEX
  p $SY/griddle.glb 8000 SRC="$GG/source/Old-Grill.glb" TEX="$X/grtex" ROTZ=-90 SCALE=0.687 NOVC=1 METAL=1 &&
    python3 tools/v2/library/glbfix.py $SY/griddle.glb '*' nospec
fi
# Worn leather sofa (Nov 21 inbox: old-sofa.zip, 6.9k tris, 1.9 m): the motel lobby (types/lobby.js via venue.js sofa model:)
OS=Models/_Incoming_nov21/old-sofa
want old_sofa && [ -f "$OS/source/Box001.fbx" ] &&
  p $SY/old_sofa.glb 0 SRC="$OS/source/Box001.fbx" TEX="$OS/textures" SIZE=1.9 NOVC=1 &&
  python3 tools/v2/library/glbfix.py $SY/old_sofa.glb '*' nospec
# Everglades observation tower (Nov 21 inbox: observation-tower.zip): 258k tris and no color maps; tools/v2/library/tower.py
# sorts it into galvanized legs / wooden shaft and cabin / corrugated roof, decimates to 20k and wires the repo's Poly
# Haven CC0 sets (public/assets/city/pbr). 18 m (the lookout clears the hammock canopy), at the bend (src/world/everglades/tower.js).
OT=Models/_Incoming_nov21/observation-tower
want observation_tower && [ -f "$OT/src_model/Bashnya_f.obj" ] &&
  "$B" -b -Y --factory-startup --python tools/v2/library/tower.py -- "$OT/src_model/Bashnya_f.obj" public/assets/city/pbr \
    public/assets/models/everglades/observation_tower.glb 18 20000 2>&1 | grep TOWER
ls -la $ST/{lifeguard_hut,pallet,grill_kettle,window_ac,propane_tank,sat_dish,upole_cross,wicker_chair,palm_pot}.glb \
  $SY/{ceiling_fan,ceiling_fan_lod1,locker_bank3,locker_single,filing_cab4,wall_fan,ceiling_fan_tropical,ceiling_fan_old,barber_chair,baton,exit_sign,barber_pole,pool_table,desk_phone,hand_truck,chesterfield,roller_grill,fry_station,griddle,old_sofa,bucket_galv,bucket_5gal,toilet,sink_wall,pastry_case,pastry_top,diner_booth,reception_round,wall_clock_parts}.glb 2>/dev/null

# ---- Nov 22: elevators (src/world/interiors/fixtures/elevator.js) ----
# Elevator 1: the black door frame with its two door leaves as separate nodes (l, r: the game slides them); the second copy
# (01_1, turned 90 deg) left out. Elevator 2: the call / floor button strip. Elevator 4: the cab with its inside button panel;
# its wallpaper wall, outside buttons / screen and own doors left out (the frame of Elevator 1 is the outside). Scale 0.7
# makes its door opening 1.34 x 1.94 m, the frame's opening. The .blend's own materials (no loose maps for Elevator 4).
EL="$M/Elevators"
p $SY/elevator_frame.glb 0 SRC="$EL/Elevator 1 - Black Elevator Door Frame/Elevator 1.blend" TEX="$EL/Elevator 1 - Black Elevator Door Frame/textures" KEEP='^(Cube_4|L|R)$' PIECES=split SCALE=1 METAL=1
p $SY/elevator_panel.glb 0 SRC="$EL/Elevator 2 - Button Panel Wall Strip/Elevator 2.blend" TEX="$EL/Elevator 2 - Button Panel Wall Strip/textures" SCALE=1 METAL=1
p $SY/elevator_cab.glb 0 SRC="$EL/Elevator 4 - Animated Elevator Cab With Gold Wallpaper Frame/Elevator 4.blend" TEX= DROP='^(Wall|OutsideButtons|ScreenOutside|Door1|Door2)$' PIECES=split SCALE=0.7 METAL=1

# ---- Nov 22 audit ----
# the store safe (fixtures/backroom.js safe(): payday, gas, liquor, grocery, gun shops): _Inbox old-safe.zip, door turned to +Z
mkdir -p "$X/safe" && unar -q -o "$X/safe" "$M/_Inbox/nov21_user/old-safe.zip"
p $SY/old_safe.glb 4000 SRC="$X/safe/old-safe/source/1lp.obj" TEX="$X/safe/old-safe/textures" HEIGHT=0.75 METAL=1 ROTZ=180
