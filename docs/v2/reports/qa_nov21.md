# QA sweep, Nov 21 overnight (02:25-05:45)

A broad play-through of downtown, the Brickell towers, the Keys strip (Marathon), an Everglades dock (Gator Gus Airboat
Rides) and South Beach, by day (11:30) and at night (22:00). Each area got:
- a player-camera shot, a street-eye shot and a down-angle shot;
- a z-fight scan (`game.zfight`) from the two still views;
- the people / car placement probe;
- the float / sink / hitbox audit (`tools/v2/qa/tourPage.js scanArea`);
- the ground-layer and props-on-road audit (`src/world/ground/layerAudit.js`);
- HUD overlap checks;
- a 50-70 s drive with the normal follow camera (camera clipping and frame gaps sampled).

On top of that: a 2-star chase downtown, the combat range on a downtown street, and a watch of the built-in benchmark's
drives.

Tools (new, `tools/v2/qa_nov21/`):
- `sweep.mjs [--areas a,b] [--drive 50] [--chase] [--tag x] [--q "&flag=0"]` -> `docs/v2/reports/qa_nov21[-tag].json`;
- `run.mjs <steps>` with `probe`, `probe2`, `drives`, `verify` and `bench` steps;
- `page.js`: people / cars / camera-clip / HUD probes and a benchmark-style route drive.

Shots: `docs/v2/shots/qa_nov21/`. Raw data:
- `qa_nov21.json` (first sweep, run before the z-fight fix);
- `qa_nov21-r2.json` (after the fix);
- `qa_nov21-probe*.json`, `qa_nov21-verify.json`, `qa_nov21-bench.json`;
- `combat-range-qa_nov21.json`.

## Fixed tonight

1. **`game.zfight()` broke the session it scanned (render tool, `src/render/zfightScan.js`), commit 75662b8a.**
   - **Cause:** the scan installed its per-mesh ID hook twice and restored it once. Every mesh kept the scanner's
     `onBeforeRender` for the rest of the session, so its own hook never ran again.
   - **Effect:** the sky dome stopped following the camera, so after any teleport the sky was black and roads reflected
     black. Ground and road draws lost their per-draw setup (asphalt drawn as dirt, holes showing the ocean under the
     city).
   - **Who it hit:** every agent's screenshots taken after a z-fight scan were wrong. That includes this sweep's first
     pass, where Brickell, the Keys and the beach looked broken.
   - **The fix:** install once, restore in reverse, and let the real-material renders keep the meshes' own hooks.
   - **Checked:** scan downtown, then teleport to Brickell at noon. Before the fix: dirt road, black sky
     (`probe2_bk_after_zf.jpg`; the black sky was in the first sweep's frames, since overwritten). After the fix: normal asphalt and blue sky (`brickell_day_eye.jpg`,
     `keys_day_player.jpg`).
2. **The 737 MAX never loaded (`public/assets/models/airport/airliner_737max{,_lod1}.glb`), commit 75662b8a.**
   - **Cause:** the engine material pointed at a texture with no image, so `GLTFLoader` failed the whole model
     (`[airport] model missing airport/airliner_737max`).
   - **The fix:** dropped the empty slot with `tools/v2/cars/glb_fixtex.mjs`. Both files load in game now
     (sweep r2 log).
3. **The built-in benchmark's drives were not drives (`src/perf/bench.v2.js`), committed with this report.**
   - **Cause 1:** the kinematic bench car rams traffic and curbs with unlimited force. Each impact reaches
     `src/gameplay/crash/crashInjury.v2.js` as a `crash` event worth about 131 damage, so the driver died within 3-6 s.
     That rule writes `player.health` directly, because `game.gameplay.damagePlayer` does not exist; the function lives
     on the police module's object.
   - **Evidence:** watched run before the fix (`docs/v2/reports/qa_nov21-bench-before.json`): 3 deaths, one in each
     drive segment (keys, downtown, night). Those segments measured the WASTED card and a hospital lot, not a drive.
   - **Cause 2:** the car height used `groundHeightAt`, so on bridges and causeways the car drove under the deck. The QA
     car used the same rule; `keys_drive_0.jpg` shows only its roof poking through the road.
   - **The fix:** while the bench drives, its car keeps its health and its own `crash` events are dropped. The car height
     is the higher of the ground and the road graph height.
   - **Checked:** watched again after the fix (`docs/v2/reports/qa_nov21-bench.json`): 0 deaths, and the driver stays in
     the car through all three drive segments.
   - **Note:** p50 / p95 of earlier benches for keys / downtown / night are not comparable with the next one.

4. **A tile batch could wait for its shaders forever (`src/world/miami/tileBatch.js`).** See the `compileAsync` note
   under "Checked and fine". The fix is a 4 s fallback timer; the night drives after it had 0 console errors.

## Night drives

45 s each at 22:00 through downtown, Brickell, South Beach and the Keys (`night_<area>_0..3.jpg`):
- camera clipping: 0;
- streets lit, lamps pooled, windows lit;
- no flicker or pop visible in the frames.

The rammed traffic's scorch decals and the QA car's crash spikes in these frames come from the kinematic QA drive, not
from normal play. The spikes are the same dent bug as below.

## Pop-in and flicker near the camera (`pops.steps.mjs`, `page.js popWatch`)

What was measured:
- the meshes that really draw (visible chain, layer 0, in the frustum, within 90 m), sampled every 0.1 s;
- runs: a 10 s slow camera orbit on the downtown sidewalk, then 25 s drives through downtown, Brickell and downtown at
  night.

Results:
- **Flicker** (a mesh that flips hidden / shown twice within 2 s while in view):
  - none near the camera;
  - one far case: a `tile-batch:roadLines` batch flipped 5 times at 354 m downtown, the batch / original swap.
    `src/world/miami/tileBatch.js`, low priority.
- **Pop-in within 35 m:**
  - the QA car's own damage decals (scratches, cracked glass), which is expected;
  - two downtown store interiors (`shop:id2136`, `shop:id1973`) that revealed at about 30 m while standing still, 4-14 s
    after a teleport. That is the reveal queue finishing a fresh build, not a distance threshold. Arriving by car, they
    reveal at 40-70 m (`engine.js revealTick`).
- **Far geometry** (road lanes / markings at 200-380 m) appears as tiles stream; nothing close.

## Left to fix, by owner

### Police (`src/gameplay/police/civic.js`, respawn sites)
- **Marathon police station pad z-fights with the Marathon town sidewalk.**
  - **Size:** about 1,200 px in one down view. This is the worst z-fight of the sweep.
  - **Where:** around (-2912, 0, 6614). Shots: `keys_zf_down.png` (magenta = fighting), `keys_day_down.jpg`; the jagged
    stair-step edge in the sidewalk is visible by eye.
  - **Cause:** `civic.js build()` pours the station slab at `lotBase()` (the median map ground), at the same height as
    the town's own sidewalk pad (`town:Marathon:near ... scuffed_cement`). Two coplanar slabs.
  - **Fix options:** skip the slab where a town pad already exists, or lift it 2-3 cm with a beveled edge, or give the
    civic ground materials `polygonOffset` -1 / -2 (CONVENTIONS "No coplanar faces").
- **Hospital lots do not read as "poured".**
  - **Brickell Bay Medical** (168, 1895): the stalls run into a raised concrete retaining wall and a raised grass slab
    with a dirt face (`probe_hosp_bk_player.jpg`).
  - **Marathon Community Hospital:** the stalls run under a raised sidewalk slab with a thick visible edge
    (`drv_keys_0.jpg`).
  - **Southline General** (732, -358): the far edge of the lot is a torn, jagged asphalt line against the sidewalk
    (`drv_downtown_1.jpg`).
  - **Likely cause:** the lot is placed over the neighbors' slabs / road embankment without trimming to them.
- **2-star chase.** Stars were set downtown, then the car drove away at 47 km/h on city streets. The phase stayed
  `search` for 40 s and the stars cleared at about 45 s. No unit ever got sight, and no police car showed up in any shot
  (`chase_0..5.jpg`; 12 units existed). For skill-based play, 2 stars may be too easy to shake without even breaking
  line of sight.

### Cars (car models / damage)
- **`humvee1.glb` fails to load:** `[cars] model failed humvee1 ... reading 'uri'`, on every boot.
  - **Cause:** textures 3, 12 and 13 have no image. They are used by `T_1.normalTexture` and by `T_4` baseColor /
    metallicRoughness.
  - **Fix:** `node tools/v2/cars/glb_fixtex.mjs public/assets/vehicles/cars/humvee1.glb`, the same fix as the 737.
    Left for the cars agent (car materials).
- **Crash dents grow into spikes.**
  - **What:** after repeated impacts the rear of the car sprouts tall, thin spikes well above the roof.
  - **Shots:** `downtown_drive_2.jpg`, `chase_2.jpg`, `keys_drive_2.jpg`.
  - **Code:** `src/vehicles/vehicles.js applyDamage -> dentMesh(paint/roof, sp, depth, 0.75)` in
    `src/vehicles/damage.js`. Each dent pushes vertices toward the mesh's local center line, (0, cy, 0) in mesh space.
    Two things go wrong:
    - Nothing limits the total offset per vertex against its rest position, so repeated hits keep stacking and carry
      vertices past the center line.
    - Likely: on library GLB cars, the paint mesh's local frame is the model's node frame, not the car frame. "Toward the center
      line" can then point up, which is what the upward spikes look like.
  - **Fix:** dent in the car frame (transform the point and direction through the mesh's matrix), and clamp each
    vertex's total offset (e.g. 0.25 m). The cars agent seems to be on deformation already (`docs/v2/reports/deform/`).
  - **Severity:** seen with the kinematic QA car (many hits); a player in a long pile-up would see the same.

### World / ground / water (no active owner listed: lead)
- **Everglades shore z-fight at the airboat camp.**
  - The z-fight scan flags `ocean <-> terrain` (85 px) at (-1600, -0.1, -800), where the terrain sits within 2 cm of
    sea level (-0.12).
  - The glades sheet water lying 4 cm over the land (`gladesWater | land-base`, 112 points) is by design: it has
    `polygonOffset`, no depth write, a faded edge, and the scan does not flag it.
  - **Owners:** the soft-shore code (`?softshore=0`, CONVENTIONS) or the terrain near sea level.
- **Ocean horizon vs sky dome.** The scan flags `sky <-> ocean` on the horizon line from the beach (about 400-540 px)
  and the Keys (42 px).
  - **Likely cause:** the ocean plane reaches past the sky dome (radius 1000 m, follows the camera), so where the two
    meet they tie in depth.
  - **Check:** it may be harmless (the sky draws first without depth writes), but it should be checked in motion on the
    Mac. Files: `src/world/environment.js` sky (world lighting owner) and `src/world/env/ocean.js`.
- **Facade LOD overlap.** The near facade and the mid chunk facade (`facades<tile-near-*> [M.facade] <->
  chunk-mid-* [facade-far]`) fight on 7-16 px per view.
  - **Where:** high on towers 100+ m away, downtown and Brickell.
  - **Fix:** the LOD copies must hide each other (CONVENTIONS). Owners: `src/world/miami` chunk / near switch;
    `facade.js` is world lighting's.

### Interiors (`src/world/interiors`, lead)
- A downtown storefront (`shop:id1971`, about (422, 0.4, -166.6)) shares its plane with the building facade / shop
  glass: 7-19 px.
- Commit 2a45e651 made storefronts "flush with the model's face". Flush means coplanar: inset the storefront 5 mm or give
  it `polygonOffset`.

### Vehicles / fuel (`src/vehicles/ownership/stations.js`, lead)
- Every boot warns `[fuel] no room for a canopy at site site:13041` and `site:13064`. Two gas stations have no canopy.

### Combat (weapons, hitboxes)
- Downtown range (`combat-range-qa_nov21.json`, shots `docs/v2/shots/combat_nov20/qa_nov21_*`):
  - Every shot fired with the crosshair on a zone hit that zone: 12 / 12 (head 100 %, torso 100 %, standing and
    walking targets at 5 m). Hits register where aimed.
  - At 15 / 30 m the targets in a live street reacted (called the police and walked away), so those cells had no
    on-zone shots. The range harness is meant for a quiet lane (its default Homestead spot); not a game bug.
- The range's default lane (Homestead, -1320, 3190) now faces a building wall: a rerun there aimed into a storefront
  facade (stopped, outputs removed). `tools/v2/combat/range.mjs` needs a new default lane.
- Crouched targets at 5 m: the crosshair never landed on the zone (0 / 6). Worth a look by the combat agent: harness
  aim or the crouch pose's zone placement.

## Checked and fine

- **People placement:** 0-1 floating or sunk people per area. The few flags were seated people on benches within
  0.14 m, which is normal for a seat pose. No people inside walls in the second sweep.
- **Car placement:**
  - parked and traffic cars all on the ground;
  - one footprint overlap in Brickell (a cargo van and a Metro bus, 2.1 m apart at (-38, 1624)), gone when rechecked;
  - no stacked spawns anywhere else.
- **Close looks at the audit's float / sink flags (`verify_*.jpg`) were all false alarms:** palms in tree pits, a parking
  sign on its post, a shop mannequin on its stand, the glades grass.
- **Grass on the road downtown:** the on-road audit lists 25 grass clumps on the carriageway, but they do not draw. The
  ground mask hides them (`probe_grass_road.jpg`).
- **Camera clipping while driving:** 0 samples in all five areas and the chase (the follow camera never had a wall
  between it and the player).
- **Sky:**
  - night-to-day jumps and the midnight wrap are clean: no NaN in any sky uniform (`probe_sky_*.jpg`);
  - the black sky seen in the first pass was the z-fight tool (fixed above).
- **HUD:** the only overlap was the health bar's own layers (`<u>` / `<i>` inside `.ps-bar`, by design).
- **Console:** 0 errors or exceptions in every run except one (the `compileAsync` error below). Warnings: humvee1,
  the 737 (fixed), the two fuel canopies, and three's `toNonIndexed()` once at boot.
- **Console error, once, in the last bench run:** `TypeError ... reading 'isReady'` in three's `compileAsync`
  (`checkMaterialsReady`).
  - **Cause:** a material was disposed while its compile was still being polled. Three throws inside its own
    `setTimeout`, so the promise never settles.
  - **Effect:** `perfGuards.v2.js` has a 1.5 s fallback, so nothing stays hidden. `src/world/miami/tileBatch.js
    compile()` has no fallback, so that batch stays `compiling` forever and its originals keep drawing (a draw-call
    cost, not a visual bug).
  - **Fix (done):** `compile()` now stops waiting after 4 s and the first draw compiles whatever is left
    (commit 8db88d7e).
- **Frame gaps (headless, software GPU, not the 60 fps gate):** p50 33-66 ms, with one 0.8-1.4 s hitch per drive
  (streaming). Measure on the Mac with `?bench=`, now that the bench drives for real.

## Best shots
- **The z-fight tool's damage before the fix:** `docs/v2/shots/qa_nov21/probe2_bk_after_zf.jpg`, the road drawn as dirt
  after a scan. Compare `brickell_day_eye.jpg` after the fix.
- **Police pad z-fight at Marathon:** `docs/v2/shots/qa_nov21/keys_zf_down.png` with `keys_day_down.jpg`.
- **Crash dents growing into spikes:** `docs/v2/shots/qa_nov21/downtown_drive_2.jpg`.
- **Hospital lot meeting the retaining wall and a raised grass slab:**
  `docs/v2/shots/qa_nov21/probe_hosp_bk_player.jpg`.
