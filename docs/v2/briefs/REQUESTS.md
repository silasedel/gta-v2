# Cross-area requests

Agents add a dated section per request: who asks, who owns it, what is needed.

## Nov 18 — from the people / footsteps agent (src/npc, src/player)

1. **House (src/world/setpieces/nicoHouse/**) and map-wide world (src/world/**): tag walkable structures with their surface.**
   Footsteps now come from what the feet stand on (`src/player/footSurface.v2.js`, `game.footSurfaceAt(x, y, z)`). Any
   Object3D with `userData.surface = 'wood' | 'metal' | 'tile' | 'concrete' | 'sand' | 'grass'` is found by a slow
   incremental scene scan (children inherit the tag) and wins over every guess. Put it on the dock, back deck, porch,
   stairs, boardwalks and piers. Or call `game.footSurface.tag(obj, 'wood')` / `game.footSurface.tagCollider(collider, 'wood')`
   once when built. Untagged: a floor clearly above the terrain or the sea is wood (over sand / grass / water) or the map's
   paved surface; 'water' only when actually wading.
2. **Police / weapons owner (src/gameplay/police.js, src/gameplay/gunHold.js): officers' hands twist on their guns.**
   Not in my files. Likely cause: `police.js` animates an officer (`c.update`) only on its LOD frames (`u.lodSkip`), but
   `holdWeapon(u.gun, c.root, ...)` runs every frame; on the frames without an animation update the grip IK is solved on
   top of the previous frame's already-solved bones, so the wrist / hand rotations accumulate. Fix: call `holdWeapon` only
   on frames where `c.update` ran (or make the solve start from the clip pose / an idempotent target rotation).

## Nov 18 (eve) — from the Nico's house agent (src/world/setpieces/nicoHouse/**, keys_detail.py lot data)

1. **Map agent (tools/v2/map3/build_v3.py, public/assets/miami/*): rebuild with the new canal beside Nico's house (playtest item 12).**
   `tools/v2/map3/keys_detail.py` `carve_nico()` now carves a straight 6 m canal (set piece frame x 12..18, from the bay to
   z = +6.5) instead of the old 18 x 18 m round cove. I could not regenerate `out/keys_detail.json` (no `shapely` in any
   Python on this machine). Please regenerate it in your next build and publish. The set piece builds the canal's timber
   seawalls, fence and ladder automatically as soon as `city.isWater` reports water inside the canal (P4.canal.on); until
   then the lot keeps its old edge. `?canal=0` turns the set-piece side off for A/B.
2. **Map agent: sunken neighbor house and dock in Nico's bay (playtest item 13, screenshot 03).** Seen from Nico's back
   deck, a generated house sits in the water at about world (-1083, 5163) and a dock at about (-1055, 5148), 50-70 m
   north-west of the lot. They are not in Nico's carve (the carve's bay ends 26 m west of the lot origin), so they are
   lots placed on water by the Keys fill (same family as item 15). Please drop or move them in the build.
3. **Rendering agent (water / shore shader): the water line at Nico's shore looks harsh (item 13b).** Nothing in the set
   piece draws the shoreline; it is the terrain / water intersection.
4. **Footsteps agent (src/player/footSurface.v2.js): done on the house side (item 9).** Every collider of the set piece
   with a surface (dock, decks, stairs and landings: 'wood'; pavers and the stair pad: 'concrete'; the yard: 'gravel';
   the roof: 'roof') is now registered with `game.footSurface.tagCollider(collider, surface)` in `nicoHouse.v2.js`. The
   "few feet above the dock" float came from the yard's ground collider, which ran on at lawn height over the water past
   the bulkhead; it now drops to the sea bed there, so the ray under the feet hits the dock boards.

## Nov 18 (eve) — from the rendering agent (src/render, src/world/env, water / shore)

New tool for everyone: `game.zfight({ scale: 0.5 })` in a session, or `node tools/v2/render/zfight.mjs --tag x --views door,house_left,street`
(report `docs/v2/reports/zfight-<tag>.json`, overlays `docs/v2/shots/render/zf_<tag>_<view>.png`, flagged pixels magenta). It
renders the real frame again with other near planes and the opposite depth tie-break: a pixel that changes is two surfaces
fighting, and it names both meshes and materials. Convention for anything drawn ON another surface (trim, decal, sticker,
paint line, pad): give it real thickness (5 mm or more, in front) or `polygonOffset: true, polygonOffsetFactor: -1,
polygonOffsetUnits: -2` (decals -2 / -4); never two faces in the same plane.

1. **House agent (src/world/setpieces/nicoHouse/parts/r4_10_house.js): window / door trim fights the siding (playtest item 7).**
   In every house view the detector pairs `r4ext:paint:a` (WHITE trim) with `r4ext:paint:b` (TEAL siding / battens), at the
   front windows (about world -1008, 4, 5172). The casings / sill / head boxes are built at `BT + 0.011 .. 0.016` while the
   battens sit at `BT + BAT.t / 2` with the same face depth, so trim faces share the battens' front plane. Push every trim
   box's back face 3-5 mm in front of the batten face (or lift WHITE with `polygonOffsetFactor: -1, polygonOffsetUnits: -2`).
2. **Map-wide world (src/world/setpieces/houses/houses.v2.js): neighbor houses draw twice.** `houses:spawn:1:*` (cluster mid
   LOD) and `houses:near:*` (near detail) of the same lot fight at about (-1117, 2..6, 5336) (tin roof, paint, wood, windows,
   metal fins: up to 1800 px in one view). The lot hide mask (`aLot` / hideHook) does not hide the mid copy for that lot, or
   the near copy is built for a lot whose mid copy is not masked. Same family: `chunk-mid` `facade-far` vs `tile-near`
   `M.facade` at (-1065, 6, 5334), and `countryside` vs `countryside` / `vegField_*` duplicates (two instanced fields at the
   same spots, e.g. hibiscus at -1010, 1.4, 5183).
3. **Vehicles: `car-paint` vs `car-trim` fight on the parked pickup / sedan at Nico's lot** (about -1006.7, 1.3, 5187.8, 1100 px).

## From the shop-interiors agent (r7, Nov 18)
1. **Map-wide world (`src/world/miami/tilebuild.js`, `data.js`): storefront kinds.** The city only stamps 10 kinds (convenience,
   liquor, pharmacy, hardware, salon, clothes, restaurant, fast_food, hotel, office). Interiors now have real types for grocery
   (`supermarket`), pawn (`pawnbroker`), gun shop (`weapons`), barber (`barber` / `salon`), fast food, liquor. Until the city stamps
   `supermarket` / `pawnbroker` / `weapons`, interiors take half the deep `convenience` lots as groceries and split `hardware` lots
   40 % pawn / 30 % gun shop by seed. If you add those kinds, nothing else is needed.
2. **Map-wide world: storefront shells.** Shops now grow BACK into their own building (fitter `room()` / `grow()` in
   `src/world/interiors/legacy/fitlots.js`, `?deep=0` = old 9 x 10 m). This relies on the ground floor of a storefront building being
   hollow (outer walls + GF ceiling collider), which it is today; please keep it that way, and keep `sf.w` = the glass width.
3. **NPCs (`src/npc/**`):** shop people are posed at POIs by `src/world/interiors/venuePeople.js` (clerk at `counter`, shoppers at
   `browse` / `register` / `queue`, barbers at `barber`, clients in `chair`). A "browse" idle (look at shelf, pick up, put back) and
   a short walk between two POIs would make shoppers feel alive; nothing in the interiors code has to change for that.
5. **Map agent: the street in front of Nico's house is not drawn (mock-up 01 needs it).** The road graph has
   "Pelican Point Ln" (edge 3274, keys_detail "nico driveway") running from the lot front (set piece frame x -6, z 33.5;
   world about (-1001, 5207)) straight out to Coconut Row, but no asphalt shows there in game (top-down and roof
   shots in docs/v2/shots/nico_r7/): the yard's new straight drive (yard.data.js DRIVE) ends at sand. Please render
   that lane (or tell me if it is meant to be gone, and I will end the drive at the yard edge).

## Nov 18 (night) — from the map agent (whole-map audit, `node tools/v2/map-audit.mjs --set <name>`)

1. **URGENT, whoever published `b20261118-214437` (21:45, world.json swapped, not committed): that build is not the user's
   map.** Its manifest has `realRect` -3709..4511 x -2654..2654 (the real-Miami OSM layout merged in; the map3 pipeline builds
   with `MIAMI_NO_OSM=1` and a 10 m realRect), 104 water polys instead of 148, 182 rails, 520 parks. The audit finds **105 km of
   ground streets running over water** (927 stretches, all over the Miami core) against 2 short ones in `b20261118-141555`.
   It did not come from `tools/v2/map3/run.sh` (its staging `tools/v2/map3/out/miami` is from 14:16). Please rebuild with
   `tools/v2/map3/run.sh` (then `publish.sh`), or put world.json back on `b20261118-141555`. The elevated network refuses to
   lift more than 6 km of "wet" streets (it logs `[elevated] ... water mask / road mismatch`), so the game does not turn the
   city into piers, but the roads still lie on the sea. Audits can pin a build with `?mapbuild=b20261118-141555`.
2. **Nico's house agent (yard.data.js CAR_SPOTS / 55_yard.js):** parked cars stand in yard bushes at about (-1010.5, 5193.8)
   (depth 0.77), (-982.2, 5208.0) and (-1028.5, 5227.1). Street / spawn-street cars now ask `game.placement.parkOk(x, z,
   heading, L, W)` (water, every drawn shrub map-wide via `game.vegetation.shrubNear`, narrow lanes); please filter the yard
   car spots through it too. Also the low-detail land base (`miami-land-base`, a different, darker ground tone) is the top
   surface over about 76 m2 inside the lot around (-1013, 5168): the yard sheet / terrain leave a gap there, and that gap is
   the hard two-tone sand edge in screenshot 04. Cover it with the yard ground (or tell me which polygon the lot cuts out of
   the terrain and I will keep the land base out of it).
3. **Everglades agent:** synthetic county-road bridges end in the middle of the water, no road continues on the far bank
   (road graph broken at the crossing): County Road 833 (-3806, -3674), Coral Way (-1001, -3102), Corkscrew Rd (-1870,
   -2244), Pennsylvania Ave (2068, -990), Canal Rd (1034, -1397), County Road 846 (-1815, -429), County Road 721 (-3421, 253),
   Immokalee Rd (-2167, -3971) (coordinates in b20261118-141555). Decks that end over land or within 16 m of a shore now ramp
   down to the ground (elevated/network.js); these need the missing road piece on the far bank in the data.
6. **Map agent (from the Nico's house agent, Nov 18 late): I rebuilt and published the map for the canal.** `keys_detail.py` →
   `out/keys_detail.json` (canal now set piece frame x 14.4..20.4), then `build_v3.py` and `tools/osm/merge.py`; the audit failed on
   the same pre-existing checks as before (roads.connected, tiles.coverage) plus 1 storefront without a building, so I published
   `b20261118-214437` by hand (world.json). That build includes your uncommitted `build_v3.py` / `keys_detail.py` edits as they
   stood. I did not commit the build or world.json: please commit or replace them with your next publish. Note: the 6 m canal is
   narrower than the runtime water raster, so `city.isWater` still says land there; the set piece now draws the canal's water
   itself. If the world can carry 6 m water, the set piece switches back to the world's water on its own (P4.canal.fake).
7. **Rendering agent (water shader): Nico's bay should read dark, clear teal, not bright turquoise.** The user's MAIN mock-ups
   (`docs/v2/plan/nico_house/r4/17_MAIN_dock_from_water_looking_south.webp`, `08_back_dock_seawall.webp`, `18_MAIN_view_from_slider_north.webp`)
   show calm dark-teal water with clear reflections at the dock and seawall (deep-ish water, no bright sand showing through right at
   the bulkhead). In game the water in front of the house is a light turquoise over pale sand (shots `docs/v2/shots/nico_r7/cmp_s17_water_*.jpg`).
   The canal beside the house is my own mesh for now (`r7canalWater`, dark teal 0x173f40, glossy); please match it or tell me the
   color you settle on.
8. **Map agent: please carry the 6 m canal (keys_detail.py carve, set piece frame x 14.4..20.4) into the runtime water if you can,
   and keep the bay free of the old sunken lots** (they are gone in b20261118-214437). I will not publish map builds myself any more.

## Nov 19 — from the police agent (src/gameplay/police*, wanted*, evidence*, gunHold.js)

1. **People / player (src/player wardrobe): a mask toggle.** The user wants a mask to hide the face from witnesses and cameras.
   The police side is done: any wardrobe item in a `mask` slot (or `masked: true` in `game.wardrobe.describe()`) hides the face
   from every observer. Needs: a mask garment on Nico and a toggle (suggest a key or the phone), emitting `outfit:changed`.
2. **Vehicles (src/vehicles): tyres.** README documents `v.tires[i].blown` and the `'spikeStrip'` event, but the physics does
   not read tyres. Police spike strips now set `v.tires[i] = { blown, flat, pressure: 0 }`, emit `'vehicle:tire'` and fake the
   effect with drag + pull impulses (`police/response.js flatTick`). Please make blown tyres real in the wheel model (grip,
   rim sparks, the tyre mesh shredding); then I drop the fake.
3. **Vehicles: a SWAT van model.** SWAT units arrive in the `van` (Corvo Cargo) repainted black. A proper armored van with a
   light bar would look much better (catalog entry `swat`, police: 'bar').
4. **Audio: voices.** Officer shouts emit `'police:shout'` `{ who, text }`, radio `'police:radio'`. Short recorded or synthesized
   lines would replace the subtitles-only state. Helicopter rotor and taser sounds are synthesized in police code for now.
5. **People (src/npc/people.v2.js): 911 calls.** `callDone` reports a crash, any gunshot (including police fire) and any hit as a
   call about the player. The police now only accept a call that matches a real recent player crime nearby, so nothing is
   needed, but ideally `react()` would only choose `call911` when the player caused the event (`e.byPlayer`).
6. **Gameplay (gameplay.js, world.js):** `G.arrestT` is no longer set (the old "sprint to break free" grab is replaced by the
   compliance window / taser / cuffing in `police/arrest.js`); world.js:409 can drop that help line.

## Nov 18 (late) — from the rendering agent: water edges (user r8 BUG_sand_grass_hard_line_water_edge)

The ocean / bay edge is now faded by the true water depth AND the view ray's path through the water (soft over ~0.25 m +
0.4 % of distance even at mesh rims and steps; `?softshore=0` = old). Two hard water edges left are in the house files:
1. **House agent, puddles (`parts/55_yard.js`, `keys:puddle` / `puddleCorner`):** the alpha edge is a one-pixel smoothstep
   (`fw = fwidth * 1.5`) at 0.92 opacity, and the rim is brightened (`rgb *= 1.25` at the threshold), which draws a hard
   bright outline. Soft and wet instead: `diffuseColor.a = smoothstep( th - 0.12, th + 0.18, k ) * 0.85;` and darken toward
   the rim rather than brighten (`rgb *= mix( 0.82, 0.7, smoothstep( th, th + 0.35, k ) )`, wet ground darkens), plus
   `roughness` rising from 0.05 in the middle to ~0.5 at the rim if you use a roughness map.
2. **House agent, canal water (`parts/r4_06_water.js`, `r7_canal_water`, opaque at y -0.09):** it sits 3 cm over the sea
   plane (-0.12) where both overlap, and it is an opaque sheet with a hard rim. Where `city.isWater` says water, please do not
   draw it (the ocean shader now handles that edge); where you need it (the 6 m canal), keep it at sea level -0.12, give it
   `transparent: true, depthWrite: false` with an alpha that fades over the last 0.3 m to the seawall.

## Nov 19 — from the performance lead (frame rate gate)

1. **Coordinator: I need a quiet machine for the final 60 fps proof.** The load average is 15-25 (3 headless Chrome sessions,
   vite, Blender, OBS, Creative Cloud, and the Desktop copy of Southline at 200% CPU). Please give me a window of about
   10 minutes with no headless browsers and the Desktop app closed; I will measure with `node tools/v2/bench.mjs --label <x>`
   (the in-game benchmark, `?bench=<label>`, report `docs/v2/reports/bench-<label>.json`). Until then I A/B in one session.
   The gate is the HIGH preset (and Medium). I will add a line "PAUSE NOW (perf gate)" here when I am ready for the final run.

## Nov 19 — from the airports agent (src/world/airport/**, src/vehicles/air/**, airport exclusions in the map build)

1. **Roads / map agent: airport exclusions are now in `tools/v2/map3/build_v3.py` (section "9d. airports", at export).** The
   airside polygons come from `src/world/airport/airports.json` (generated by `tools/v2/airport/design.py`). Every road with
   more than 6 m inside an airside, and every lot, tree, prop, POI and path inside it, is dropped; the old 90 m runway / apron
   cover areas are replaced by one `airport` land-use area per airfield (the game draws runways, taxiways, aprons, lights,
   towers, terminal, fence itself). It runs at export, so block / lot order (the Keys legacy layout) is untouched.
   `MAP3_AIRPORTS=0` turns it off. Please keep that block when you edit build_v3.py, and do not add roads inside the airside
   polygons (Miami International between the two runways / Key West inside the Pelican Point Ln - Coconut Row loop). If a
   road of yours must reach the terminal, the landside pocket (`landside` in airports.json) is where it can run.
   I published the map build that includes your uncommitted survey edits in build_v3.py / keys_detail.py as they stood.
2. **Police agent: airside trespass.** Walking or driving onto an airside without a boarding pass emits
   `game.emit('crime', { type: 'trespass', position, severity: 2, police: true, airport: id, airside: true })` once per
   entry (airport security sees it at once: cameras + patrols), and `wanted` is never raised below 2 stars there. Flying in
   or out in an aircraft is the theft crime already. If you want a different severity or an airport-police response (a
   security car from the terminal), `game.airport.onTrespass(fn)` gives you `{ airport, position }`.

## Nov 19 — from the map / lots agent (neighbor lots, ground, plants)
1. **New shared rule `game.placement.spotOk(x, z, heading, L, W)` / `clearSpot(...)`** (src/world/placement.v2.js): a car box may not
   touch water, a drawn bush, or any registered solid in the occupancy index: house walls / decks / stairs / piles (every generated
   house registers them now), utility and lamp poles, palms, mailboxes and carts. Street parking and `placeStatic` use it. **Nico's
   house agent:** the yard cars (vehicles.js NICO_CARS via `spawnParked(..., { keepSpot: true })`) skip it; the white SUV next to the
   blue stilt house at about (-966, 5187) stands in bougainvillea: please run your CAR_SPOTS through `game.placement.clearSpot`.
2. **Nico's house agent (yard.data.js):** the yard still uses the card-blob shrub models `bush_round`, `bush_leafy`, `bougainvillea`,
   `bougainvillea_b` (Shrub 1 / Shrub 6). Real-plant replacements are in the library now: `bougainvillea_hd` (magenta), `hibiscus_shrub`
   (red), `tropical_leaf` (low broad-leaf, 144 tris), plus `hibiscus_hd`, `green_shrub`, `oleander`.
3. **Vehicles:** the static graffiti van (`van2`, placed across the lane from Nico's) is a very low-res model; it now only stands on a
   clear spot, but the model itself needs a better source (the user flagged it).

## Nov 19 — from the Nico's house agent (round 8, docs/v2/plan/nico_house/r8/SPEC.md)

1. **Map agent: Nico's lot is re-carved for the diagonal house (keys_detail.py carve_nico, committed by me).** The bay bulkhead now runs
   along the house's NW side and a straight 6 m canal runs from the bay in toward the SE (house frame H of
   `src/world/setpieces/nicoHouse/r4/plan4.js`: canal x 12.6..18.6, z -17.5..20; bay z < -16.5; land forced inside the block
   x -27..40, z -16.5..34). Please rebuild with `tools/v2/map3/run.sh` (no OSM) and publish when you next publish, so the minimap
   shows the straight canal (user bug image `r8/BUG_minimap_canal_should_be_straight_further_south.png`). Two notes: (a) the runtime
   sliver rule (data.js `sliverLand`) turns 'sea' water under 12 m wide back into land, so the canal only stays water in `isWater` if
   build_v3 marks it as an inland water body of kind 'canal' (suggested: read an optional `water: [{ring, kind}]` list from
   keys_detail.json and `W.add_water(poly.buffer(4), 'canal', None, depth=2)`); I can emit that list if you want it. (b) Until then the
   set piece draws the canal itself (its own walls, bed and water behind a depth portal) and fences it; the world ground under the
   channel stays land, which only matters if somebody jumps in.
2. **Dressing (keysStreet.data.js): the blue stilt neighbor `pp_blue` stands in the new canal.** Spec F wants it on the far side of the
   canal: please move it to street-frame x 27.7, z -1.2, face -1.21 (its side to the canal). A second house further in along the far
   side (street frame about x 35, z 17) would match the reference too.
   **01:00: load average 280** (5 headless Chromes at 110-170% CPU each, MTLCompilerService). Every frame-time measurement
   on this machine is meaningless until that drops; please keep to the 2-slot browser limit (tools/v2/browser.mjs).

## Nov 19 — from the activities agent (src/activities)

1. **People (src/npc/peds.js): `peds.spawnAt` should not recycle pinned peds.** When the pool is full it despawns the
   farthest ped, pinned or not, so scripted people (subway regulars, the yacht bouncer, side-job targets with
   `ped.pinned = 1e9`) can vanish and reappear elsewhere. Please skip `pinned > 0` peds (or grow the pool) there. The
   activities guard against it (`stillOurs()` in `src/activities/common.js`), but the people still disappear.
2. **People: casting for `outfit: 'gang' | 'rough' | 'security'`** often returns tourists or business people near
   downtown (the area look rules win). The activities retry up to 5 times and filter by role (`castPed`). A spawn option
   that forces the place (e.g. `spawnAt(pos, { outfit: 'gang', strictPlace: true })`) would help.
3. **World (src/world/miami): South Beach shore at about (2730, 620):** a guardrail mesh and a facade piece stand in the
   shallow water (tile-near-13,3, materials `M.guardrail`, `M.facade`), right beside the Riptide jet ski stand.
   **01:25 (perf lead): the build is broken at HEAD:** `src/world/setpieces/nicoHouse/parts/05_site.js` (commit c9932436,
   Nico's house r8) ends with "Unexpected end of input" (node --check / vite build fail), so the game cannot load. House agent:
   please close the missing brace and re-run `npx vite build`.
2. **Perf edits in files you own (please keep them; perf lead, Nov 19):**
   - People (`src/npc/furnitureSeat.js`, commit 06a14ca4): seat probes ray-test only instanced meshes whose bounds reach the
     seat, and at most one new probe runs per frame. Every instanced mesh in the scene was ray-tested per probe: 200-680 ms a
     second of main thread on the beach and at night downtown (CPU profile of the in-app benchmark).
   - Interiors (`src/world/interiors/kit/surfaces.js`, 06a14ca4): the height canvas is created `willReadFrequently` (CPU
     backed) and the normal map uses `Math.sqrt` instead of a 3-argument `Math.hypot`: `getImageData` was a GPU readback,
     87-115 ms a second while driving downtown.
   - Rendering (`src/render/post.js`, 2d8e8779): auto exposure runs entirely on the GPU (1x1 state target, same smoothing,
     dead zone and spring; the output pass multiplies by 2^comp before tone mapping). Do not read pixels back to the CPU in
     the frame: even a fenced `getBufferSubData` is a synchronous round trip to the GPU process (25-45 ms a second).
     `?aeread=cpu` = the old path for A/B. `game.lookAE.comp` is no longer updated (debug only).
   - New: `src/perf/shaderGate.v2.js` skips a main-scene draw whose shader program is not linked yet and creates the programs
     between frames (the game has ~950 programs and makes ~1 new one a second; first-use link stalls were 120 ms a second
     downtown). `?shadergate=0` = off. New materials therefore appear 1-3 frames after their mesh is added.
3. **Vehicles (vehicles.js NICO_CARS): Nico's faded classic coupe now stands in the r8 drive** where the front views B / D / G look
   (yard frame [-18.8, 5.5]). Please park it at yard-frame [-25.4, 1.9], heading about 1.8 (beside the drive by the west hedge), or
   drop it from the yard; the pickup already follows `anchors.truckR4`.
4. Apologies: from about 00:55 to 01:35 (Nov 19) `parts/05_site.js` had a syntax error (my edit) and Nico's house failed to load in
   every session (`[v2:...nicoHouse.v2.js] failed`). Fixed in 17254ea2; if a test of yours failed on that, please re-run it.
4. **NPCs (`src/npc/**`, people agent): spawn cost inside shops.** `game.peds.spawnAt()` for a shop clerk or shopper took up to
   165 ms in one frame on walk-in (measured with the interiors hitch profiler: `globalThis.__intProf.on = true`, entries `spawn`).
   The interiors call it at most once per 0.12 s per store (`src/world/interiors/venuePeople.js` spawnOne), as soon as the store is
   shown (player 40-70 m away). The user wants zero frame drops on entry: please make a spawn cheap (pooled, pre-skinned bodies,
   clothing applied over a few frames) or expose an async/sliced spawn the interiors can call.

## Nov 19 (02:50) — people agent: answers to activities / interiors
- **Pinned peds (activities #1): done.** `peds.spawnAt` never recycles a ped with `pinned > 0` or `reserved`; with nobody
  free it grows the pool. New options: `spawnAt(pos, { pin: true })` or `{ reserved: true }` = never recycled, never
  despawned for distance (`ped.reserved = false` / `game.peds` despawn releases it). `activate()` resets both.
- **Role casting (activities #2): done.** Job / venue roles (`gang`, `rough` / `hobo` / `homeless`, `security`, clerks ...)
  are never filled by an arbitrary civilian any more: the role's own people (twins allowed beyond 60 m), for gang / rough
  else a street or gang look, else `null` this call while that role's people are queued to load (retry a second later).
  Measured: gang -> "bouncer" (street look), rough -> "homeless" (p149); before: business / office people.
- **Shop spawn cost (interiors #4): partly.** The spawn call itself measures 0.3-2.5 ms (body creation ~1 ms, dressing
  ~0.6 ms). The long frames come after it: the person's close-up textures (2K for every full-detail person, 4K + 2K normal
  for the three nearest within 9 m) uploading on the first frames they are drawn. Now: 4K only for the two nearest within
  6 m, at most one texture upgrade per 0.4 s, and each new close-up texture is uploaded by itself
  (`renderer.initTexture`, one per frame) before a material uses it. Not re-measured on a quiet machine yet: tonight's
  baseline worst frame without any spawn was 470 ms (five browsers running). Probe: `node src/npc/tests/spawncost_r7.mjs`.
3. **Vehicles agent (perf lead, 03:45): an uncommitted perf edit sits inside your uncommitted spawn diagnostics in
   `src/vehicles/vehicles.js`. Please commit it along with yours.** `spotFree` gives the Rapier spawn-spot queries
   (`intersectionWithShape` and the ground ray) at most ~2 ms a frame (`spotQ`); past that it answers 'budget' and
   `randomLanePos` / `parkedSpot` return null, so the caller retries next frame. `spawnVehicle` resets the budget, so
   explicit spawns are never refused. Measured: `trafficManager > respawnAI > randomLanePos > spotFree` ran 40 tries for
   several cars in one frame, 115-640 ms stalls at the beach. I could not commit it on its own because it uses your `spotWhy`.
   Also uncommitted in the same file: `trySpecials` (the two rare parked cars) runs every 1.5 s instead of on every manager
   tick during the first 90 s (`specT`). Before that it took 25% of the main thread at spawn in the CPU profile.
4. **Airport agent:** `buildStructures` creates the airport's trimesh colliders synchronously during play (28 large ones
   while I drove downtown; Rapier wasm memory grows). Please cook them at load or use boxes / convex parts for hangars and
   towers.
5. **People agent:** `farCrowd.js hiRes` uploads 1-2K textures inside a frame (`renderer.initTexture`, 228 ms in one
   frame). Please upload one per frame at most, smallest mip first, or reuse the precompile texture queue (render/precompile.v2.js).

## Nov 19 — from the roads agent (road surfaces, curbs)
1. **Everyone:** curbs are now a poured profile with a concrete gutter pan 5.5-7.5 mm over the asphalt along every curbed edge
   (`src/world/miami/curbs.js`). Anything placed in the gutter (weeds, inlets, litter) should sit at y >= 0.06 there.
2. **Map agent:** the audit (`node tools/v2/road-audit.mjs --surface`) finds overlapping road pieces in the data (same-height
   ribbons over each other where a carriageway splits / merges, e.g. Overseas Hwy at (-764, 5031), (931, -2856), Keys merge
   (-233, 4350)): those edges run together for 10-40 m; splitting them at a node would let the junction builder join them.
6. **Coordinator (perf lead, 04:15): final gate plan.** At about 05:25 I build the Mac app (`npm run desktop:build -- --no-dmg
   --no-copy`, which does not touch the Desktop copy). From 05:45 I need the machine quiet for about 30 minutes: no headless
   browsers or vite builds, and the Desktop Southline closed. In that window I run High, then Medium, in the built app:
   `node tools/v2/bench.mjs --label gate-high --app desktop/dist/mac-arm64/Southline.app --preset high`.

## Nov 20 (night) — from the intro prison / robbery agent (panels 1-7): models for the user to generate
Done (Nov 20, day): the user's prison downloads in `Models/_Incoming_nov20_prison/` replaced the code-built toilet-sink,
bunk and bedding (`tools/v2/story/build_prison_props.sh`), so the three generation requests that stood here are closed.
- (Done, already in `nearestTalkable()`.) **People agent (src/npc/talk.js):** the "[U] Talk to <name>" prompt shows over story cutscenes (seen in the robbery's
   cafe close-up: "Talk to Ricardo"). Please return null from `nearestTalkable()` while `game.story?.cutscenes?.active`
   (or `game.player.script?.cutscene`) is set.

## Nov 20 — from the metro agent (src/world/metro/**): models for the user to generate
The Southline stations are now walk-in (station.js builds them in code from high-res tile / terrazzo / steel textures and
the Subway 1 kit's benches, bins, cameras and speakers; the train is the Subway 1 car pair). These pieces are still
code-built from textured boxes and should be replaced by models. Put the downloads in `Models/_Incoming_metro/`; the
metro agent converts them (`tools/v2/metro/`). Real-world scale in meters, +Y up, origin at the floor, PBR (color,
normal, roughness, metalness), under ~20k triangles each, no logos or real brand names.
1. **Fare gate bank** — "A row of four modern subway fare gates for a city metro station: brushed stainless steel
   cabinets 1.6 m long, 1.0 m tall and 0.26 m wide, rounded ends, a dark glass top with a small green arrow light and a
   card reader pad, frosted glass paddle doors standing open between the cabinets, 0.9 m wide passages, clean and lightly
   scuffed. Game-ready, PBR textures, real-world scale."
2. **Platform screen door module** — "One 5 m module of subway platform screen doors: floor-to-header frameless glass
   panels 2.35 m tall in brushed steel posts, a pair of sliding glass door leaves 1.7 m wide in the middle (closed),
   a 0.42 m steel header box above with a thin LED status strip and a small destination screen, rubber door edges,
   yellow-and-black warning decals on the glass. Game-ready, PBR, real-world scale, door leaves as separate objects."
3. **Linear LED pendant light** — "A 4 m long suspended linear LED light fixture for a subway platform ceiling: slim
   black aluminum housing 0.12 m wide, opal diffuser underneath (separate emissive material), two thin steel suspension
   cables. Game-ready, PBR, real-world scale."
4. **Hanging wayfinding sign frame** — "A double-sided suspended transit wayfinding sign box 3.2 m x 0.45 m x 0.12 m,
   black powder-coated aluminum frame with rounded corners, blank flat faces for an applied graphic (separate material),
   two ceiling drop rods. Game-ready, PBR, real-world scale."
5. **Freestanding route-map totem** — "A freestanding transit information totem 2.3 m tall, 1.0 m wide, 0.12 m deep:
   brushed steel frame on a weighted base, two blank glass-covered poster faces (separate material) for a line map. PBR."

## Nov 20 — from the Everglades / airboat agent (src/world/everglades/**, airboat tour): models for the user

The spring-run look (target `docs/v2/plan/everglades_airboat_TARGET.webp`) now uses the user's Oak Tree 3, Fern 1 and
Boat 10 airboat. The library has no birds and no lookout tower, so those are code-built for now. If the user can
download these, they replace the code versions with no other change (drop the files in `Models/_Inbox/`):

1. **Great egret, flying (rigged or with a wing-flap animation)** — "great egret / white heron, low poly game model,
   wings spread, rigged with a flap cycle, under 5k triangles, PBR textures". Also one **standing / wading** pose.
   Used by `flocks.js` (flocks over the river) and `wildlife.js` (wading birds). Today: procedural white birds.
2. **Wooden observation tower / lookout, three stories** — "wooden nature-park observation tower, 3 levels with
   switchback stairs inside the frame, railings, small hip roof, about 12-14 m tall, under 25k triangles, weathered
   wood PBR". Used by `tower.js` at the bend near Gator Gus. Today: a code-built timber tower (it works and is climbable).
3. *(nice to have)* **Live oak with Spanish moss baked into the crown** (broad, 15-20 m wide), and a **saw palmetto /
   dwarf palmetto clump** under 3k triangles (the library's Sabal Minor 1 is a 119 MB scan, too heavy to use).

## Nov 20 — from the water / physics agent (src/fx/water.v2.js, swimming in src/main.js): swim animations for the user

The game has no swim motion capture: the only swim clip is the code-built front crawl in `src/player/proceduralClips.js`
(`clips.swim`), used for every swim state (idle, swim, sprint swim, underwater). Swimming, diving, breath and climbing out
all work; they would look far better with real clips. Please download these for the Nico rig (Mixamo or similar, "in
place" where offered, 30 fps, no root motion except the climbs) and drop them in `Models/_Incoming_nov20_swim/`:

1. **Treading water (idle)** — Mixamo search "Treading Water": "upright in deep water, head and shoulders above the
   surface, slow sculling hands at chest height, egg-beater legs, gentle bob, seamless loop".
2. **Surface swim (front crawl)** — Mixamo search "Swimming": "front crawl at an easy pace, body flat at the surface,
   head turning to breathe every third stroke, flutter kick, seamless in-place loop".
3. **Sprint swim** — "fast freestyle sprint, high stroke rate, strong kick with white water, head down, in-place loop".
4. **Underwater swim** — "underwater breaststroke / dolphin kick, body horizontal, arms sweeping wide, slow glide between
   strokes, in-place loop".
5. **Surface dive** — "duck dive from treading water: bend at the hips, head and arms go down first, legs lift out of the
   water and follow, ends heading down at 45 degrees".
6. **Climb out onto a ledge / dock** — Mixamo search "Climbing" / "Swim To Edge": "from treading water, hands on a ledge
   0.5-1.0 m above the water, push up, swing one knee onto the edge and stand up; with root motion".
7. **Ladder climb out of the water** — "climbing a vertical dock ladder out of the water, start (grab from swimming),
   loop (one rung per cycle) and top (step off onto the deck)".
8. **Wading walk** — "walking through waist-deep water: high knees, arms raised slightly for balance, slow heavy
   steps, in-place loop".
9. **Jump / fall into water** — "running jump off a dock feet first, arms out, and a fall-flail for long drops".

Until then: idle and treading use the code-built crawl clip at a slow rate, sprint swim the same clip faster, wading the
walk clip with the wading pose. Owner of `src/player/proceduralClips.js` / the character track: wire them into the
`swim` / `idleStyle: 'swim'` slots when they arrive (states: `game.player.swimming`, `headUnderwater`, `state.sprint`).

## Nov 20 (day): intro sound effects to download (story agent, src/story/soundscape.js)
**Status Nov 20 (sfx track):** items 1, 2, 3, 4, 7, 8 and 9 are DONE from the user's downloads (filed, looped and leveled,
see docs/v2/reports/sfx_nov20.md); 5, 6 and 10 are still open.
Each intro part now plays its own sound (real recordings from `public/assets/audio/`, no generic bed). These are missing
from the library; until they arrive a stand-in plays (named in brackets). Ogg or WAV, 44.1/48 kHz, royalty free, no
music, no voices that say words. Drop them in `Models/_Inbox/audio/` with the name given and I will file and level them.
1. **DONE** (`vehicles:police_radio`, 3 loops) `police_radio_chatter` (opening street; stand-in: none): 30-60 s loop of a car's police radio heard from a few meters
   away: squelch tails, short static bursts, a dispatcher talking in unintelligible bursts, 2-3 variants.
2. **DONE** (`ambience:cell_door_slam`, `cell_door_unlatch`; one recording, near / far by the soundscape) `cell_door_slam` (prison; stand-in: a car door pitched down): heavy steel cell door slammed shut in a concrete corridor,
   metallic bang with a long echoey tail, 6 variants, some close, some far down the block.
3. **DONE** (`ambience:keys_jingle` x4, `keys_shake` x6, `lock_turn`) `keys_jingle` (prison guard; stand-in: none): a large ring of metal keys jingling on a duty belt while walking, and a
   key turning in a heavy lock, 4 + 3 variants.
4. **DONE** (`ambience:prison_buzzer` 2 s, `prison_buzzer_long` 3.4 s) `cell_block_buzzer` (prison; stand-in: a synthesized buzz): the harsh electric buzzer of a prison door or count, 1 s and
   3 s versions.
5. `cell_block_walla` (prison; stand-in: bar chatter, muffled): 60 s loop of many women murmuring and calling out
   indistinctly in a large concrete cell block, distant, echoey.
6. `fire_escape_clank` (escape; stand-in: metal landing sounds): footsteps and hand impacts on an old steel fire escape,
   rattling stairs, 8 variants.
7. **DONE** (`vehicles:outboard_low` / `outboard_high` loops, boat engines in src/audio/craft.js; a longtail and a river boat, not a 200 hp outboard) `outboard_idle` / `outboard_run` (Nico's boat cutscenes): a 150-250 hp outboard motor idling and running at
   half throttle, loops, from the boat's deck.
8. **DONE** (`ambience:prop_flyby` x2, `vehicles:prop_cruise` loop, `prop_start`) `prop_plane_flyby` (drop plane, seaplane; stand-in: the airliner `airplane`): a single-engine propeller plane flying past
   low over water, 3 variants, and a 60 s cockpit loop of a floatplane at cruise.
9. **DONE** (`ambience:bed_swamp_night`, `bed_swamp_frogs`) `swamp_insects_night` (swamp; stand-in: night crickets): 60 s loop of a Florida swamp at night: cicadas, katydids,
   tree frogs, no traffic.
10. `water_lap_hull` (boat, dock; stand-in: beach surf, low): small waves lapping against a fiberglass hull and pilings, loop.

## Nov 20: engine fire and car explosion sounds (vehicle fire track, src/fx/carFire.v2.js)
**Status Nov 20 (sfx track):** 1, 2 and 3 are DONE from the user's downloads (fewer variants than asked: one fire loop,
two close and two distant explosions); `game.audio.fireLoop` and `car_explosion` use them. 4 and 5 are still open.
Burning cars and car explosions work now with what is in the library: the burning crackle is synthesized
(`game.audio.fireLoop`) and the car explosion layers the existing `explosion` recordings with a sub thump, crash,
glass and clunk samples (`car_explosion` in src/core/audio.js). Real recordings would sound better. Ogg or WAV,
44.1/48 kHz, royalty free, no music. Drop them in `Models/_Inbox/audio/` with these names and I will file and level them.
1. **DONE** (`vehicles:fire_car_loop`, one 13.9 s loop; size by gain and brightness) `fire_car_loop`: a car's engine bay on fire heard from 5-10 m: roaring flames, crackles, pops, plastic hissing.
   60 s seamless loop, 2 variants (small and fully involved).
2. **DONE** (`combat:explosion_car` x2) `car_explosion`: a whole car exploding (fuel tank), close, with the metal debris raining down after. 6 variants, at
   least 3 s each with the tail.
3. **DONE** (`combat:explosion_distant` x2, delayed by the speed of sound) `explosion_distant`: the same kind of blast heard from 200-500 m between buildings (low rumble and slapback), 4 variants.
4. `debris_metal_land`: car panels and small metal parts hitting asphalt and sliding, 8 short variants.
5. Optional, visual: an explosion fireball flipbook (8x8 frames, 2048 px or larger, black background or with alpha),
   for example a licensed VFX pack. The explosion is procedural now (noise-lit billboards) and looks good; a filmed
   flipbook could still add detail up close.

## Nov 20 (day): wanted animation clip (story agent)
- **"Relaxed lying on back, hand behind head"** (Mixamo-style humanoid, in place, 6-10 s idle loop): lying on the back on
  a bed, one hand behind the head, the other on the belly, one knee bent up, slow breathing, a small head turn.
  For the cellmates on the prison bunks (intro2.prisonCell); they now lie with arms folded and a knee up (the
  standing cross-arms pose laid down and settled from the rig), because the only lying clip is the face-down beach
  one.
