# Bug sheet, Nov 20 (overnight, brief section 4)

Every bug the user reported, checked in the running game (dev server, headless test browser, 1600x900, clear
weather unless noted). Shots and sheets: `docs/v2/shots/bugs_nov20/`.

Status key: **FIXED** = fixed tonight and verified in game. **VERIFIED** = an earlier commit had fixed it, checked
again tonight. **PARTLY** = better, something is left. **OPEN** = not fixed.

## 1. Invisible walls, false hitboxes

| Bug | Status | Proof |
|---|---|---|
| 3 tree colliders with no drawn tree (Key Largo buttonwood and gumbo, Clewiston) | **FIXED** (dc194f56) | `phantoms_sheet.jpg` (top row = before: no tree at the collider; bottom = after: the tree is drawn). Cause: the countryside streamer threw `L.m.push is not a function` whenever a shrub or hedge level added to a list that an earlier level had already packed into typed arrays. `update()` then stopped before `rebucket`, so countryside trees stopped redrawing while `trunks.js` kept building their colliders. Before: the buttonwood#1 / gumbo#2 instanced meshes had 0 instances with the trees 13 m from the camera. After: 4-58 instances. The same bug froze countryside redraws anywhere it hit, not just these trees. |
| 2 street bins in Key Largo town with colliders but no drawn bin | **FIXED** (4739791a) | `phantoms_sheet.jpg` right column. The map's bin was drawn, but inside a town palm-grate trunk at the same spot, so it was a wall you could not see. Town furniture (grates, lamps, benches, planters, bins) now claims its spots in the movable-prop layer (`dynProps.keepOut`). After: `dynProps.near(-1178.4, 5543.4, 1.5)` is empty. |
| 1 house collider box beside a trash can | **VERIFIED** | `ph_housebox_before.png`: the 1.0 x 1.2 m box at (-1099.1, 5560.6) is the drawn wooden bin screen beside the two bins. It is no longer in the phantom list. |
| Traffic cars trailing their physics bodies | **VERIFIED** | 37 cars at Homestead (12 AI, moving), sampled 3 times: drawn mesh to body offset is 0.00 m for every car. The remaining car "phantoms" in the audit are moving cars hit between a physics step and the next draw. |
| Phantom audit, totals | see below | `node tools/v2/physics/phantoms.mjs --stops 3 --tag nov20` gives `docs/v2/reports/physics-phantoms-nov20.json`. The first run tonight, before the fixes, is `physics-phantoms-nov20-before.json`: 1.56 road phantoms/km, 30 clusters; most were "before near build, out of view" building colliders. The final numbers are at the end of this file. |
| Homestead and Clewiston shop fronts | **VERIFIED** | No shop-front phantoms at either town in tonight's runs. The only Homestead / Clewiston entries are moving cars and the Clewiston countryside tree that dc194f56 fixed. |

## 2. NPCs

| Bug | Status | Proof |
|---|---|---|
| Half in the ground | **VERIFIED** | Phantom audit `npcGroundMinusDrawn`: p50 0.02 m, p95 0.02 m over 4,901 samples. |
| Walking through walls: smart peds (`?pedsmart=1`)? | **OPEN** (left off) | A/B with `tools/v2/npcs/ped-audit.mjs` downtown. Off: 471 of 1,717 samples flagged "building", 18 people. On: 770 of 3,310 (23 % vs 27 %), 15 people. That is not a clear win, so smart peds stay off. Most "building" hits sit at storefront doors around (431-465, -122 to -135): shoppers inside a walk-in store. The test player teleported to (437, -128) landed inside a convenience store. They are not wall walkers. The second run was cut off by a SIGINT after downtown. |
| No NPC-to-NPC collisions | **VERIFIED** | 118 people (crowd + near peds) downtown, sampled every 0.5 s for 10 s: 0 pairs closer than 0.40 m, minimum distance 0.60 m. |
| Cast fits the district | **VERIFIED** (code) | `src/npc/people/casting.js` (r6-casting) gates every look class by area type for both tiers and drivers. No new census tonight. |
| Shop clerk clipping a shelf | **OPEN** (not reproduced) | `game.interiors.auditClerks()` exists for this. It was not run on a built store tonight. |
| Beach NPCs kneel through / stand on towels | **OPEN** (not checked) | No beach pass tonight. |
| Almost always full quality, not low-poly | **FIXED** (e0f29741) | The 5k LOD1 body now holds to 100 m (near peds were 60 m, crowd 45 m). Crowd full scan within 14 m (was 10 m). In-game crowd LOD mix downtown: [0, 31, 31] vs [0, 4, 36] before. Cost: about +120k triangles in a ~4M-triangle scene. |

## 3. Ground

| Bug | Status | Proof |
|---|---|---|
| Grass over roads, triangle patterns, road edges, ugly sidewalks / concrete, flicker | **VERIFIED** (patch already in) | Every hunk of `docs/v2/patches_nov19/ground.patch` is in the tree: depth ladder w4, crumb / ragged-edge / grit footprint fades, lot joint contrast, hangar-floor lot concrete, half-mip walk scans. The class-keyed triangle blend from 16fc1e22 is in too. |
| Homestead town square missing from the road / pavement mask | **FIXED** (4739791a) | Town sidewalks, plaza pavers and green paths (`scuffed_cement`) are registered in the ground mask as paved (`?townmask=0` = old). `homestead_plaza_after.png`, `homestead_plaza_edge_after.png`: no grass on the pavers; grass only on the lawn past the slab edge. |

## 4. Water

| Bug | Status | Proof |
|---|---|---|
| Canal triangles (far mesh through the water) | **VERIFIED** | The safer cut the brief asked for (only the underwater part of the terrain LOD, only inside the seabed's 240 m square) is already in `groundShader.js` (`LOD_SEA_CUT`, from the WIP snapshot). `city_nearcut.patch` was not applied. `ground_water_sheet.jpg` top: two canals with no wedges. Still ugly: a wide, flat, pale-yellow sand band along one canal bank. |
| Floating mangroves on the horizon from the Keys shore near Nico's house | **FIXED** (c1f91ce4) | Source found: the spawn-street dressing (`dressing.v2.js`, mangrove fringe loop) planted a mangrove clump (red mangrove plus live oak models) on a 6 m speck of map land about 400 m out in Florida Bay, drawn under the water. Countryside wet mangroves had the same hole. Both now need a real land mass around them. `horizon_before_after.jpg`; the lead's dock view: `dock_view_before.png` vs `dock_view_after.png`. |
| Lead: dark object in the sky above the boat (f22 dock shot) | not a bug | Zoomed crop of `f22_dock_plat.png`: it is a helicopter in flight (rotor, body). |
| Lead: city pole wires across the front-door view | **FIXED** (c1f91ce4) | No generated utility pole line within 90 m of Nico's house (`?nicopoles=1` = old). Only the house's own 4 poles remain within 90 m. `house_street_after.png`. |
| Harsh, square, jagged water edges | **PARTLY** | 899cb0c8 (edge fade at least ~1.5 px) is in. One straight bright seawall waterline is still visible at Nico's canal (`keys_horizon_a2.0.png`). |
| `waves_bandlimit.patch` | **FIXED** (a3bdcc10) | Applied and tested with `?waves=2` at the dock: the swell shader patched in (`shaderOn: true`), the far sea is calm, no console errors. `waves2_a.png`. |
| `nov19b_all.patch` leftovers | done | Every file except `waves.js` was already in the tree (ocean, seabed, groundShader, countryside, lawn); `waves.js` = the band-limit patch above. |

## 5. Driving

| Bug | Status | Proof |
|---|---|---|
| GPS flip-flop, camera pumping, hovering cars at speed in the built app | **OPEN** (not re-driven) | No drive in the built app tonight; the browser slots were saturated. Hovering: 0 body / mesh offset on 37 cars (see 1). |
| Carjacking a running car should not need a restart | **VERIFIED** | Entered an AI van at Homestead: `engineBefore: true, engineAfter: true, hotwire: false`. The engine start one-shot only plays for cars whose engine was off. |
| Lamborghini-like supercars: sound, acceleration, handling | **VERIFIED** (code, 35ae948d) | Per-model specs in `src/vehicles/glb/perf.js`: super3 3.0 s 0-100, V10 voice; super6 Countach-like V12. The sound was not judged by ear. |
| Towns have no traffic | **VERIFIED** | Homestead: 12 AI cars around the player after ~1 min (target for a residential zone = 12), plus parked cars. |
| Floating concrete gas-station canopy slab at "Conch Stop" | **VERIFIED** | The canopy lot at (-1015, 5361) beside the Key Largo Conch Stop (-1030, 5345) is skipped (`window.__canopySkips`). `conch_stop_after.png`: no slab. The store itself is a plain box. |
| Broken stretched shards in the sky over the Keys highway | **OPEN** (not reproduced) | Four sky shots along the Overseas Highway and Key Largo (`keys_sky_1-4.png`): no shards. |
| Road onto the overpass, S-wiggle at the SR 916 bridge end near Key Largo | **PARTLY** | The road graph is smooth: SR 916 ramps 0 to 6.2 m over the last ~120 m (about 5 %) into the Overseas Highway deck, and the heading changes under 2 degrees per 10 m (no S-wiggle in the data). The drawn ramp deck (`overpass_ramp_before.png`) is a flat pale slab with tire marks: no lane markings and no visible parapet. That is the "pale slab" Keys bridge look from r5/W4. Needs the user's call or a road-markings pass. |

## 6. Pixelation, grain, lines

**OPEN here.** Owned by the perf agent (`fsr.js`, `post.js`, `quality.v2.js`); not measured by this agent.

## 7. Nico renders too dark

**FIXED** (e7631492). Stronger hero sky / bounce fill and a soft camera-side fill on his material, strongest in
shade and at night (`?herofill=0` = old). `nico_fill_before_after.jpg`: at 21:00 the old look is almost black and the
new one is readable; daytime gets a smaller lift.

## 8. UI accent purple instead of orange

**FIXED** (2b3745d2). `hud.css` no longer overrides the token coral with orange #ff6b5a. Accents (menus, focus,
sliders, notifications, weapon dots, speedometer arc, title-menu focus index / place / now playing, loading tip) are
purple. `ui_title_purple.png`.

## Round 2 (lead review, Nov 20)

| Item | Status | Proof |
|---|---|---|
| 1. Overpass deck a real road | **FIXED** (d9589836) | The Keys bridge decks (SR 916 ramp onto the Overseas Highway and every Keys water bridge) are now sun-bleached asphalt. Before, they used the r5 pale-concrete tint (1.9x the asphalt scan), which washed out the lane paint. The yellow center lines and white lane / edge lines show; the parapets and rail keep the pale bridge concrete. Decision: one look for every Keys bridge, a little lighter than the city viaducts. `?keysdeck=pale` = old. `overpass_sheet.jpg` (before / driver's view after). |
| 2. Shop clerk clipping a shelf | **FIXED** (81b35324) | Key Largo Conch Stop: the clerk's post overlapped the back-shelf collider by 0.3 m. Staff spots are now settled against the finished colliders at build time (`settleClerk`, which only the audit used before); the post moves 0.8 m along the lane, 0 hits after. Every store type gets the same check. `clerk_conchstop_after.png` (two clerks behind the counter, clear of the shelf). |
| 3. Beach towels | **PARTLY** (46b445a8) | Near-tier sunbathers already rest on a fitted towel (`restOnTowel`). The crowd tier now lays its towel under the body (lying 0.42 m behind the origin, sitting 0.15 m ahead, like the near tier) and rests people on the towel top (+1.5 cm lying, +5.5 cm sitting; thighs and heels of the baked sit clip sank ~4 cm). `towels_after.jpg`: people lying sit centered on their towels. Left: one lying crowd person still had the head past the towel end (`lieFront` / `lie` facing is not known to the crowd tier). I did not catch a crowd sitter in the after shots. No kneeling pose is used on towels (crowd lounger poses: lie, lieFront, sitGround, lounge). |
| 4. Sky shards | **NOT REPRODUCED** | Noon: `keys_sky_1-4.png`. Dusk (18.9 h): `keys_sky_dusk.jpg`: on the Overseas Highway deck, over Key Largo, from beside the Marathon bridge, and from 40 m up over Florida Bay looking at the far LOD. No shards in any of them. Seen instead: two small tree specks on the far horizon off the Marathon bridge (bottom left); this looks like the same kind of open-water islet trees as the Key Largo fix, but it was not traced. |
| 5a. Casting by district | **VERIFIED** | Look-class census (crowd + near peds), in place via `casting.js` ALLOW. Downtown: business 18, casual 5, worker 6, staff 7, rugged 3. Brickell: business 23, casual 8, no rugged. Homestead: casual 22, worker 7, rugged 4, tourist 4, no business. Clewiston: casual 26, worker 7, rugged 2, no business. The 3 "rugged" downtown are one homeless model (p95, role rough) on three corners; homeless is the one rugged role allowed in the city. |
| 5b. Walking on sidewalks / paths | **VERIFIED** | `game.people.walkAudit` over ~27 s. Downtown: 0.04 % of walking time on a carriageway outside crossings, 0 % in fields, 0 overlap pairs. Homestead: 1.29 % on the road (town streets without a sidewalk on one side), 0 % in fields, 0.013 overlap pairs. No change was made, so there is no separate "before". |
| 6. Supercars | **VERIFIED + 1 fix** | Sandbox (`tools/v2/cars/accel.mjs`, results in `docs/v2/reports/cars-accel-super-nov20.json`). super3 (Lamborghini / 488-like, V10 recordings plus the exotic shriek / crackle profile): 0-100 in 2.97 s (target 3.0), top 329 km/h (330). super5: 2.40 s, 413 km/h. super6 (Countach-like V12): 4.92 s, 274 km/h. conv2: 3.0 s, 307 km/h. super4 (GT3 RS-like) topped out at 229 km/h instead of 296: its downforce of 2.4 scrubbed the speed. Now 1.7, giving 300 km/h with the same 3.2 s launch. |
| 7. Bright seawall line at Nico's canal | **FIXED in round 3** (see below); diagnosis at the time: | `seawall_before.png`. The straight bright line on the water at the canal mouth is the published map's land under the canal carve: the drawn terrain sits at y -0.03 / -0.04, 8-9 cm above the sea (-0.12), along the carve box edge. `nicoHouse/canal.js` carves the colliders, city queries and the seabed at runtime, but not the drawn terrain tiles. The clean fix is the map rebuild with the carve, or the canal module lowering the drawn terrain vertices inside its box. `canal.js` belongs to the house agent, so I left it for them / the lead. |

## Round 3 (lead, Nov 20 early morning)

| Item | Status | Proof |
|---|---|---|
| Bright seawall line at Nico's canal | **FIXED** (27091983) | Two causes. First, `canal.js` carved only the colliders and the city queries, so the drawn tile terrain kept the old map's land at -0.03 m in the channel and the bay strip; it now sinks those 511 drawn vertices under the bed. Second, the canal water surface stood 10-30 cm over the bay water to clear that land, and the step between the two read as the bright line; it now lies at the bay sheet's level. `seawall_sheet.jpg`. Side effect: the canal now shows its drawn sandy bed through clearer water, a different color from the bay water beside it. `?canaldrawn=0` = old. |
| Tree specks off the Marathon bridge | **FIXED** (f7e66d94) | Palms and live oaks on a sandbar drawn ~10 cm over the sea. Countryside land trees in the Keys now skip ground within 25 cm of the sea that has open water around it, and any tree with open water 15 m out in 6+ of 8 directions. `marathon_specks_sheet.jpg` (dusk, same camera, before / after). |
| Polish: flat ground / box props | **PARTLY** (aaf0fa91) | Town planter beds, tree grates and lawn panels were flat dark-brown and flat-green boxes; they now use bark mulch and a real lawn scan. `polish_nov20/homestead_plaza_sheet.jpg`. A code search for code-built crates / barrels in the world found library models already in use (Everglades camps, Keys crates). Seen but not fixed: a flat dirt lot with dark blotches in the middle of downtown (`tour_after.jpg`, top left), plain box Keys town shops (Conch Stop). |
| Polish: night grade | **FIXED** (07cf16b4) | Moonlight is now the motivated night key (cool, 1.3 vs 0.55), and the night sky / ground fill is brighter and bluer. Moonlit sand, glades and lots read instead of going flat black; lamps and lit windows stay the warm accents. `polish_nov20/night_before_after.jpg`: the after shots were taken at 1.5, and a few grass tips read too bright, so I committed 1.3, which is not re-shot. `?nightlift=0` = old. Golden hour (`tour_after.jpg`) already reads warm and was left alone. |

## Commits (this agent)

Round 1: 2b3745d2 UI purple · dc194f56 countryside redraw / phantom trees · 4739791a town bins + town paving mask · e7631492
Nico fill · c1f91ce4 horizon mangroves + poles near Nico's house · a3bdcc10 waves band limit · e0f29741 NPC LOD
distances. Round 2: d9589836 Keys bridge decks · 81b35324 clerk settle · 46b445a8 crowd towels · super4 downforce (see
below).

Files outside my area touched: none of the other agents' files. `tilebuild.js` got one guard; `dressing.v2.js` got the
mangrove / scatter speck checks.

## Final phantom audit (after all fixes)

`docs/v2/reports/physics-phantoms-nov20.json`, 7 areas, 3 stops each, 3.21 km of road rays:
- Phantoms the player could see (in view, drawn tile): **only moving traffic cars**. These are ray hits in the gap
  between a physics step and the next draw at 3-12 m/s, not trailing bodies; drawn-vs-body offset is 0.00 m.
- Every remaining static entry is tagged **out of view**: 65 building trimeshes downtown / beach "before near build",
  plus 3 trunk capsules, 1 bin and 1 house box in Key Largo / Clewiston / hills. The audit cannot confirm those: the
  countryside and the tiles only draw what is in the frustum. The Key Largo trees and the bin were checked in view
  tonight (`phantoms_sheet.jpg`): drawn, or no longer placed.
- Cluster counts move with streaming timing: 78 phantom clusters (63 of them out-of-view building colliders), 35
  missing clusters (was 97 in tonight's first run).

## Polish (round 4, Nov 20 early morning)

Brief section 5 ("Polish everywhere"): Keys town shops, the downtown "dirt lot", then a tour of downtown, the Keys towns,
the beach and the Everglades. Every change has a `?flag=0` switch for the old look. Sheets in `docs/v2/shots/polish_nov20/`;
overview: `tour_r4.jpg` (the round 3 tour spots at 18:18, round 3 left, round 4 right).

| Item | Status | Proof |
|---|---|---|
| Keys shop shells were plain boxes (Conch Stop, Pronto Stop, Second Shot in Key Largo; Homestead, Florida City, Clewiston shells) | **FIXED** (8c3e9066, 11acfc81) | These are map buildings with an enterable shop lot (tilebuild + `families.js`), not `towns.js`. They got the generic city families: green painted brick, precast stone, and a parapet faced in roof gravel. New family `keysShop` for low commercial buildings in the Keys / South Dade / lake towns: vertical board siding or hand-troweled stucco in faded island colors, framed windows with sills and drip stains, white or teal trim. The parapet now continues the wall finish under a painted trim board and a galvanized coping with a drip edge; corner boards, a darker splash band at the foot of the walls (not across the shop glass), and painted sign boards with made-up brands (Royal Pizza, Calle Tailors...) on parapets without a shop lot. Trim stays within 7 cm of the walls, so the colliders still match. `?keysshop=0`. `keys_shops_sheet.jpg`, `keys_parapet_signs.jpg`. |
| `towns.js` shop fronts (Key Largo, Homestead, Florida City): bare side walls, shop windows full of colored blocks | **FIXED** (e5b55718) | Half the shops hang Bahama shutters (louvered, propped out) over their side windows, with a collider over the ground-floor ones (they hang at head height); one side wall per shop carries a painted sign with its name. The shelves seen through shop glass (pharmacy, hardware, books...) were random saturated color blocks; they now read as product facings (packages in brand runs, label bands, shelf lips, price strips). `keys_towns_sheet.jpg`. |
| Town street palms missing: rows of bare tree grates | **FIXED** (e273056d) | The shared vegetation clearance rule dropped every palm in the curb grates and plaza planters (Key Largo: 114 grates, 0 palms). The town plan already places them clear of lanes, awnings, lamps and facades, so town fields skip that rule. `?townpalms=0`. `town_palms_sheet.jpg`. |
| Painted shop signs black at night (Conch Stop and every worn-paint sign) | **FIXED** (4a282baa, c958854c) | Gooseneck lamps over the gas-store signs, and an additive copy of the sign face that follows the hour (off by day). `?signnight=0`. `shop_sign_night_sheet.jpg`, `shop_sign_night_frontdress_sheet.jpg`. |
| Flat dirt lot with dark blotches in downtown (round 3 tour, top left) | **NOT A LOT** | It is the tour spot itself (369.8, -147.9), a paved plaza, seen in the first ~2 s after a teleport, before the near tile streams in: the land base / coarse terrain shows as dirt, then at ~4 s the sea plane shows through, then the pavers arrive (`downtown_lot_loading.jpg`, 1.5 / 4 / 7.5 / 15 s). No real dirt lot found downtown (aerials and a surface census of 400 x 400 m: concrete, asphalt, pavers, a little lawn). The transient belongs to streaming (`stream.js`, perf agent); not touched. |
| Green lawn band along the surf at South Beach | **FIXED** (72a9d141, 2e02de9e) | The map's beach land carries park / lawn cover between the sand and the water line. Lawn, scrub and meadow within ~14 m of open water in the beach zone are beach sand now (`terrain.js` layerAt), and the GPU lawn grows no blades on grass sandwiched between beach sand and the sea. Inland tiles skip the scan. `?shoresand=0`. `beach_rocks_sheet.jpg` (street level and aerial). |
| Key West: the airport infield and the town center beside it were a flat dirt field with dark blotches | **FIXED** (7e78aa2e) | The airport sits on sand cover in the map, so the terrain drew sand / scrub patches. Airport ground away from the shore is mown grass with meadow patches now, and the Keys sandy-yard rule skips airports. `?aplawn=0`. Town shop back walls (they face lots, and this field) get a high window or two, a through-wall AC unit (with a collider: head height), its drip line and a breaker box. `keywest_sheet.jpg`. |
| Ground rocks: smooth pale eggs that glow white at golden hour (Everglades edge, pine rockland, verges) | **FIXED** (72a9d141, 58ab779b) | Pitted limestone: solution pits, weathered flat top, lumpier outline, lichen and damp foot in the vertex colors, albedo ~0.15-0.2 linear (0.4 read near white next to the dark ground). Same vertex count. `?rockfix=0`. `rocks_sheet.jpg`. |

Cost (Key Largo town, same camera, all flags off vs on): draw calls 816 -> 837, triangles 5.68 M -> 5.78 M; frame times
within the noise of a loaded machine (p50 32.9 / 30.2 ms headless). No new per-frame work except one `onBeforeRender` color
set per painted sign; the shore scan is ~15 ms of lookups per coastal near tile, spread over the builder's yields.

Collider check: `node tools/v2/physics/phantoms.mjs --areas keys,homestead --stops 3 --tag polish4`
(`docs/v2/reports/physics-phantoms-polish4.json`): 34 static phantom clusters, all but 2 out of view, all of them the known
tile building trimeshes / trunk capsules (none from the town shutters, AC units or palms); 16 missing clusters, 6 of them
town stucco at 0.6-1.2 m (base course / planter height, not the new shutters at 1.35 m and up or the AC units at 2 m).

Seen, not fixed:
- **Marathon has no town:** its plan fails (`towns.list` state `none`), so the center is the Overseas Highway with palms and
  grass. Needs a main street / lots in the map (map-roads), not polish.
- **Downtown coral-stone facades** use a 2.6 m texture tile: the stones read oversized up close.
- **Second Shot (Key Largo)** blue siding is very bright under the moon and its wall pack at 21:30.
- **District label:** at (-2600, 1200), in the Everglades west of the city, the HUD names the district "Miami International
  Airport" (`districtAt`; zone is wilderness). Map data, not touched.
- **Teleporting to a town center** (Florida City) can put the player on a shop roof (the plan's center is a building).
- Files touched outside `src/world/`: none. Not touched: `src/story/**`, `stream.js`, `post.js`, `fsr.js`, `quality.v2.js`.
