# Resume: Everglades spring run + airboats + tour (Nov 20, paused 08:35)

Target: `docs/v2/plan/everglades_airboat_TARGET.webp`. Sheets: `docs/v2/shots/everglades_nov20/a1_*_sheet.jpg`.
Shot tool: `perl -e 'alarm shift; exec @ARGV' 1500 node tools/v2/everglades/nov20/shots.mjs --set a3`
(spots in `tools/v2/everglades/nov20/spots.json`, page helpers `helpers.js`: findReach / aim / chase).

## Done (commit 7cdb8626, booted with no console errors in run a1)
- Spring water: `env/waves.js` fresh mask is RGBA, B = spring (glades inland water, R/tannin removed there); ocean
  patch tints it green-turquoise, glassy, full Fresnel. `env/ocean.js`: `game.waterSSRZone` turns SSR on (springs.js
  sets it near glades water; the setting `game.waterSSR = false` wins). Tannin film + lily pads off (`?springs=0` = old).
- `everglades/cypress.js`: gallery forest along waterway banks (cypress + the user's Oak Tree 3 as
  `everglades/live_oak.glb` / `live_oak_lod1.glb`), `?gallery=0`. `moss.js` drapes the oaks.
- `everglades/springs.js` (ferns from Fern 1, SSR zone), `tower.js` (code-built 3-story lookout, climbable colliders,
  placed 140-420 m from Gator Gus on a bend), `flocks.js` (egret flocks, `flushNear`), `airboats.js` (2 NPC airboats,
  pilot + seated captain, jackable through `b.driver` / `b.ejectDriver`), `vehicles/boats/airboatPilot.js`.
- `activities/airboatTour/airboatTour.v2.js`: Gator Gus "Spring Run Tour" ($45): board + marker, buy (E), captain
  drives a nav-planned loop past the tower, commentary, gator/egret events, C cinematic cam, X skip, F leave.
- Wake: airboat wash wider/whiter, bow spray for airboats, churned young-foam in `boats/wakefx.js`.

## Uncommitted WIP (written, NOT verified in game)
- `src/world/env/waves.js`: darker emerald spring water (sigma 0.85/0.15/0.26, min path 1.3 m, bed algae tint).
- `src/world/terrain/groundShader.js`: spring banks get the inland mud band (no white beach), bed = limestone/algae.
- `src/world/everglades/cypress.js`: gallery rebalance (more oaks, fewer trees: 14M tris in a1 was too heavy).

## Problems seen in a1
- Water too pale cyan / pool-like (WIP above addresses it); white sand rims at the banks (groundShader WIP).
- Tour never started: `game.everglades.parts.camps.sites` had no `gator_gus` with `dW` when probed -> check whether
  camps' finder finds it on the current map (spots.json `tour` post now returns the site list).
- Chase shot: boat spawned on land; fixed in spots.json (spawn at the reach center), pilot steering sign unverified.
- Frame: 14M tris / ~36 ms at the river spot -> reduce gallery density or oak LOD distances.
- Player seat on the tour bench (`AIRBOAT_GUESTS`, root offset -0.42) and captain offset (`seatCaptain`) not yet
  calibrated visually.

## Next steps
1. Run set a3 (spots.json as is). Verify WIP water/bank look; commit or adjust.
2. Fix the Gator Gus site lookup (or let the tour pick the nearest camps 'tour' site); run the tour shot; check money
   drop, route, subtitles, C/X/F; calibrate seats; test jacking a traffic airboat (swim up, F).
3. Iterate the look vs target (tower scale, oak share, water reflections with SSR), keep frame cost down.
4. Final sheets + report. Models requested in `docs/v2/briefs/REQUESTS.md` (Nov 20 section: egret, lookout tower).

## Update (Nov 20 evening, sets b1 / b2)
- Committed 4e01d7ed: emerald spring water + muddy spring banks (verified b1).
- Committed (this round): `cypress.js` perf: instances frustum-culled on rebuild (wider cull frustum, rebuild when the
  view turns > ~10 degrees or moves 11 m), full detail to 95 m with a 12 m dithered crossfade into the mid LOD,
  shadows only through a light proxy pool (mid-LOD geometry) for trees within 60 m, oaks to 320 m then card trees.
  River spot: 36.7 ms / 14.3M tris (a1) -> 33.1 ms / 9.2M tris (b2), machine load ~12 during the run (two test
  browsers), so the ms are inflated; target < 20 ms not yet confirmed on a quiet machine.
- Verified: airboat tour at Gator Gus (buy $45: cash 320 -> 275, 19-point route, captain at the stick, cinematic
  camera, X skip returns the player to the pier) and jacking an NPC airboat (driver pulled off, player at the stick).
  Gator Gus is found by camps.js only after ~2 min of play; tower.js now waits for it (fallback TOWER_AT after 150 s).
- Reverted: the "young churned foam" wake term (read as solid white slabs). Wake look is still an open item: the
  airboat's wash ribbon overlaps itself and turns into a flat white band (wakefx.js quad width / alpha accumulation).

## Update (Nov 20, 17:35, sets d1 / e1 / e2)
- Sites and tower known ~7 s after start (camps.js hints); tour verified (buy, route passes the tower at 26 m, X skip).
- Wake: the flat white V was the ripple field (fx/water.v2.js stamp), not wakefx.js; airboats stamp at 0.3x, the wash
  shader is torn and semi-transparent. Sheets `nov20_wake_before_after.jpg`, `nov20_wake_crops.jpg`.
- Still open: river reach 31-39 ms (render-bound, 5-9M tris), target < 20 ms not reached; measure on a quiet machine
  and look at countryside (2.6M tris) and gl (2.7M) first. Ocean SSR distance cut dropped (SSR off = no change there).
