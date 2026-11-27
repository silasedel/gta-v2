# Library swap, Nov 21: code-built props replaced with the user's models

Code-built props were replaced with models from `Models/` (searched in `Models/catalog.csv` first). Each swap keeps its old code builder, but only as a fallback that draws if the GLB fails to load. `?libswap=0` turns every swap in this pass off, so you can compare before and after.

Shots are in `docs/v2/shots/libswap_nov21/`. Each prop has a `<name>_before.jpg` (taken with `?libswap=0`) and a `<name>_after.jpg`.
To repeat them:
- `node tools/v2/library/libswap-interiors.mjs` uses the interiors preview.
- `node tools/v2/library/libswap-world.mjs after|before` boots the game. It covers the Keys spawn street, South Beach, Little Havana, the prison set and the florist stand.

## Pipeline

- **Builder:** `tools/v2/library/build_libswap.sh` (run with no arguments for everything, or name the models you want).
  - It calls `tools/v2/library/libswap_prop.py`, which is `story/blender/import_prop.py` with these additions:
    - `KEEP`, `DROP` and `BOX` filters pick one prop out of a pack.
    - `ROTZ` turns the front to +Z.
    - `METAL=1` keeps the metallic channel on steel.
    - `GLASS=` gives glass objects their own clear material.
    - `WIRE=` wires loose "Part NN" maps.
  - Every model ends up in meters with its base at y = 0 and its front at +Z. Textures are capped at 1K and meshes are decimated to the triangle caps below.
- **Older formats:** assimp converts ASCII FBX and Collada, which this Blender cannot import (Bucket 2, Propane 2).
- **Material fixes:** `tools/v2/library/glbfix.py` patches material fields in place. Display Case 1 exported with base alpha 0 and white emissive (invisible); it is now opaque and not glowing, and its glass is blended.

## Swapped

| Prop | Code site | Model (GLB) | Size / tris | Collision |
|---|---|---|---|---|
| Dumpster (Keys bait shop) | `dressing/kit.js dumpster` via `dressing.v2.js` | `street/dumpster.glb` (front-load pair) | 4.38 x 1.76 x 1.55 m, 4k | box 4.4 x 1.76 kept |
| CCTV ceiling dome (shops) | `interiors/fixtures/retail.js cctvDome` | `story/dome_camera.glb` at 0.8 | 0.15 m, 202 | none (as before) |
| Prison office wall clock | `story/sets/prisonOffice.js` | `story/wall_clock_parts.glb` (new: hands as separate nodes) | 0.32 m, 3.7k | none |
| Prison dayroom caged TV | `story/sets/prison.js` | interiors `tv.glb` (copied to `story/tv.glb`) at 0.88 on a steel shelf in the cage | 0.95 m, 488 | none (as before) |
| Stock-room shelving | `interiors/fixtures/backroom.js stockRack` | `story/metal_shelf.glb` stretched to the rack | 1.45 x 0.5 x 1.95-2.4 m, 174 | rack solid kept |
| Lifeguard tower | `miami/tilebuild.js hutG` | `street/lifeguard_hut.glb` (Lifeguard Stand 2, teal hut) | 4.6 m tall, 9k | r 1.6 cylinder kept |
| Pallets | `interiors/fixtures/aisles.js pallet` | `street/pallet.glb` (Pallet 1) | 1.2 x 1.0 x 0.16 m, 228 | kept |
| Florist buckets | `story/sets/florist.js` | `story/bucket_galv.glb` (Bucket 2) at 1.15 | 0.35 m, 1.4k | none (as before) |
| Kettle grill | `dressing/keysLots.js grill` | `street/grill_kettle.glb` (Grill 1, kettle only) | 1.0 m, 6.7k | cylinder kept |
| Window AC | `miami/tilebuild.js` facade AC | `street/window_ac.glb` (Window AC 1) | 0.66 x 0.4 x 0.55 m, 300 | none (as before) |
| Propane tank | `dressing/kit.js propaneTank` (Keys yards) | `street/propane_tank.glb` (Propane 2) | 0.62 m, 2k | box kept |
| Restroom toilet + sink | `interiors/fixtures/backroom.js restroom` | `story/toilet.glb` (Bathroom 1) + `story/sink_wall.glb` (Sink 3) | 0.8 m, 2.8k / 0.53 m basin, 4k | solids kept |
| Hotel reception desk | `interiors/types/lobby.js` | `story/reception_round.glb` (Reception Desk 2) | 2.4 m ring x 1.1 m, 30k (from 98k) | ring of 11 boxes, staff gap open |
| Pastry case | `interiors/fixtures/dining.js pastryCase` | `story/pastry_top.glb` (Display Case 1 without the fridge base) | 1.0 x 0.5 x 0.56 m, 7k | kept |
| Mop bucket | `interiors/fixtures/retail.js mopBucket` | `story/bucket_5gal.glb` (Bucket 1) + code mop | 0.38 x 0.39 m, 1.5k | kept |
| Booths | `interiors/fixtures/dining.js boothPair` | `story/diner_booth.glb` (Diner Booth 2, floor / lamp / plinth dropped) at 0.95 | 1.47 x 1.97 m, 12k (from 57k) | benches, backs, table, end wall; 4 sit POIs |
| Satellite dish (house roofs + flat roofs) | `miami/tilebuild.js` | `street/sat_dish.glb` (Dish 1) | 0.76-1.1 m, 2.9k (from 17k) | none (as before) |
| Utility poles (Keys spawn street) | `dressing/kit.js utilityPole` | `street/upole_cross.glb` (Utility Pole 1) at 1.35 x 1.73 | 10.4 m, 3k (from 17k) | cylinder kept; wires on its 3 insulators |
| Porch chairs + pots (generated houses) | `setpieces/houses/generator.js porchStuff` | `street/wicker_chair.glb` (Wicker Chair 1) + `street/palm_pot.glb` (Plant Pot 1, one pot) | 0.86 m, 2.5k / 1.3 m (0.94 short), 2.5k | none (as before) |

### How the swaps are drawn
- **Interiors:** fixtures merge into the store batch through `kit/models.js libModel`. It now accepts a per-axis scale, and `?libtrace=1` logs where each model is placed. The `PUB` table lists the models.
- **Keys dressing:** `placeLib()` in `dressing.v2.js` draws one InstancedMesh per model and is also passed to `keysLots.js`.
- **Beach towers:** drawn through the street kit pools (`streetkit.js FILES` + `kitParts`).
- **Window ACs and dishes:** building-model clutter (`bldmodels.js` LIB entries with a `file` field). Far-LOD tiles keep the boxes.
- **Porch props:** a new `lotProps` kind `porch`, placed at the exact porch-floor height with no ground snap. It is registered while the lot is at full detail (`houses.v2.js startNear`) and removed in `dropNear`.
- **Story sets:** `S.model` with the code version added through `S.add` if the load fails.

### Fit notes
- **Wall clock:** the hands are turned about the clock center to 6:10 (`setClockHands`). The minute hand moves -3° and the hour hand +121.8° from the model's 10:09.
- **Stock-shelf cartons:** they sit on the model's six shelf levels (0.15 to 0.93 of the height) and are capped to the gap between shelves.
- **Pallet loads:** they start at the model deck height (0.162 m).
- **Toilet and sink:**
  - The toilet's cistern sits flush to the wall.
  - The sink rim is at 0.86 m, with the faucet against the wall.
- **Reception ring:** the staff gap faces the back wall (turned 125° in conversion). The host POI is inside the ring.
- **Booth:** the lattice end wall is against the room wall (z = 0). The NPC sit POIs are at a seat height of 0.5 m.
- **Kit sizes:**
  - The dumpster pair stands lengthwise beside the bait shop's side wall with its lids facing out, sunk 2 cm on sloped ground.
  - The propane tanks are a real 30-lb pair. The code tank was a 1.2 m, 100-lb tank; no 100-lb model is in the library.

## Skipped

- **Rusty utility cabinet (`tilebuild.js:3985`):** it was already the library model. `LIBM.addClutter('util_cabinet')` draws `buildings/util_cabinet.glb`, converted from Transformer 2, the same source as `street/cabinet.glb`. Nothing to change.
- **Office desk (`backroom.js officeDesk`, `prisonOffice.js` desk):**
  - Desk 1 is a 2.4 x 2.35 m L-shaped workstation with 1.6 m privacy panels. It does not fit the store back-office slot (1.3 m wide).
  - In the counselor's office the panels would wall off the counselor from Mari in the face-to-face cutscene shots.
  - Not converted. Reception Desk 1 (a 1.56 m desk with a monitor, top at 0.71 m) could stand in if you want it.
- **Luggage cart (`lobby.js:376`):** Baggage Cart 1 is an enclosed airport baggage container trolley (2 x 4 x 2.8 m), not a hotel bellhop cart. The code brass cart stays. A hotel luggage cart model is needed.
- **Grocery checkout lane (`aisles.js checkoutLane`):**
  - Checkout 1 is a 9 m three-lane island merged per material (51k tris, one 32k object). Getting one lane out would mean cutting the mesh.
  - The lane also carries the register, clerk and robbery hooks (`checkout()` in counters / retail, the robbery agent's area).
  - Checkout 2 (a single counter) is a better candidate for a later pass.
- **Pallet 2 / 3:** Pallet 2 is a 497k-tri raw scan and Pallet 3 is Collada. Pallet 1 covers the pallets.
- **Utility Pole 2:** a pole strapped to a concrete stub with wire bands, not a Florida pole. Utility Pole 1 is used instead.
- **Sink 1:** a 2.2 m triple-tap trough. Sink 3 is used for the restroom.

## Shots

Folder: `docs/v2/shots/libswap_nov21/`. Each prop has `<name>_before.jpg` (`?libswap=0`, the code-built prop) and `<name>_after.jpg` (the user's model).

| Prop | Shots | Notes |
|---|---|---|
| Restroom toilet + sink | `restroom_before/after.jpg` | the clearest pair |
| Pastry case | `pastrycase_before/after.jpg` | curved glass case, pastries on its shelves |
| Booth | `booth_before/after.jpg` | fast-food store |
| Stock-room shelving | `stockshelf_before/after.jpg` | cartons on the model's shelf levels |
| Hotel reception | `reception_before/after.jpg` | round counter |
| Mop bucket | `mopbucket_before/after.jpg` | |
| CCTV dome | `dome_before/after.jpg` | small in frame (real size, 0.15 m) |
| Prison dayroom TV | `prison_tv_before/after.jpg` | TV on a steel shelf in the cage |
| Prison office clock | `office_clock_before/after.jpg` | the user's clock at 6:10 |
| Roof dish | `roof_dish_before/after.jpg` | Little Havana hip roof |
| Porch chair + potted palm | `porch_before/after.jpg` | Keys house, flush on the porch floor, chair faces the street |
| Crossarm poles | `upole_before/after.jpg` | Keys spawn street |
| Propane | `propane_before/after.jpg` | |
| Dumpster | `dumpster_before/after.jpg` | a yard tree hides most of it in both |
| Pallet | `pallet_before/after.jpg` | the auto camera framed a display case instead; in game the trace shows both grocery pallets as the model |
| Window AC | `window_ac_before/after.jpg` | the auto camera clipped a neighboring wall; 11 instances live (`lib-window_ac`); see `window_ac_model_render.png` |
| Florist buckets | `florist_buckets_before/after.jpg` | the stand was opened in a lawn and the grass hides the buckets; see `florist_bucket_model_render.png` |
| Kettle grill | `grill_after_model_render.png` | both Keys lots that carry a grill are currently left out by the existing water / road check in keysLots.js, so no grill is in game to shoot |
| Lifeguard tower | `hut_after_model_render.png` | no tower spot was loaded near the South Beach teleport in the test run |


## Checks

- Every converted GLB is served by the dev server (`model/gltf-binary`), and every touched module transforms (HTTP 200).
- Console errors in the interiors preview, after and before: 0. Game boot, after and before (Keys spawn, South Beach, Little Havana, prison, florist): 0.
- Instanced in the after boot: `lib-upole_cross` 7, `lib-dumpster`, `lib-propane_tank`, `lib-window_ac` 11. With `?libswap=0` none of them exist (the code props are drawn).
- Triangle caps: 300 (AC) to 30k (reception, one per lobby). Instanced world props are 2.5k to 4k each, except the 9k lifeguard tower (one per 170 m of beach).
- `officeDesk` stays code-built, so the payday back office (which calls it) is unchanged. `checkout()` / `checkoutLane` are untouched.

