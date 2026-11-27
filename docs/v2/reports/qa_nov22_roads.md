# QA sweep Nov 22: roads

How it was played: a real car driven along the road graph at 54 km/h with the normal follow camera, daytime, clear
(`tools/v2/qa_nov21/n22roads.steps.mjs`, run through `tools/v2/qa_nov21/run.mjs`; areas picked with `N22_AREAS`), plus
fixed-camera looks at suspicious spots (`tools/v2/qa_nov21/n22look.steps.mjs`, spots from a JSON file in `N22_SPOTS`).
Each drive logs the traffic around the car (overlapping / airborne / sunk cars, floating / sunk people) and the frame
times. Shots: `docs/v2/shots/qa_nov21/n22r_<area>_<n>.jpg` (drives) and `n22l_<spot>.jpg` (looks).

Note on the drive harness: the QA car is kinematic (moved along the route), so it does not brake for traffic. Cars it
rams get thrown (the white van in `n22r_causeway_0.jpg`, the "airborne" NPC cars in the Homestead log) and can catch
fire. Those crashes are harness artifacts, not game bugs; the QA car itself always reads "air 4" for the same reason.

Console errors in every run: 0.

## Districts driven

Downtown, Brickell, Miami Beach, the Lake Okeechobee causeway (CR 78), Homestead, Marathon (Overseas Highway), Key
West, Naples, Clewiston. Not driven for lack of test-browser time: Little Havana, South Beach, Edgewater, Key Largo,
Fort Myers, the Everglades roads (the harness takes them: `N22_AREAS=havana,sobe,edgewater,keylargo,fortmyers,glades`).

## Round 2 coverage (coordinator follow-up)

Also driven: Little Havana, South Beach, Edgewater (`n22r_havana_*`, `n22r_sobe_*`, `n22r_edgewater_*`): clean (lane paint, crosswalks,
signals, cafe fronts, salmon sidewalks on South Beach). Only oddities: a bright green patch on the road far ahead and a teal
plaza pool rectangle in Edgewater (minor, not chased). Still not driven (time): Key Largo, Fort Myers, the Everglades
roads, the bay causeways. The map's crossings have fictional names; the harness has them as `tuttle` (State Road 946,
(1992, -894)), `macarthur2` (State Road 920, (888, 807)), `rick` (State Road 968, (543, 1303)), `snake`, `sawgrass`, `janes`.

## Findings

| # | What | Where | Severity | Shot | Status |
|---|------|-------|----------|------|--------|
| R1 | Lake Okeechobee shore along County Road 78: the shallow lake bottom next to the road is drawn in square map-pixel steps (about 11 m), a hard-edged olive band against the blue lake; from the road it reads as a straight-edged dark rectangle in the water. The under-water terrain follows the 11 m land / water raster; the ocean shader's stand-in floor beyond it looks different. Also seen at sea off Key West from the air (a long straight light edge in the water). | (-560, -3190) and the whole CR 78 lake shore; sea west of the air station | ugly (seen from the causeway road and from every plane) | `n22r_causeway_1.jpg`, `n22l_okee_air.jpg`, `n22l_okee_low.jpg`, `n22l_eyw_aerial.jpg` | not fixed. Round 2 diagnosis: not the coarse land base (hiding `miami-land-base` leaves the steps: `n22l_okee_air_B.jpg`, `n22l_okee_low_B.jpg`) and not the 2 m surface grid or the 8 m depth grid (both fine / bilinear). The shoreline itself is traced from the 11 m map-image pixels, and the beach-shelf depth (`minDepthAt` in `src/world/miami/data.js`, 0 m at the sand to 5 m at 56 m) follows that stepped shore, so the shallow olive shelf has 11 m steps. A fix needs a smoothed shore in the map build (`tools/v2/map3`, then publish) or a distance-field shelf; a per-cell blend was tried and reverted (no effect at 2 m cells) |
| R2 | Big skewed Brickell junction has stop bars but no crosswalks at all (the crosswalk clip drops them whole when they would reach a neighbouring node). | (-130, 1888) | minor | `n22l_brk_bar_top.jpg`, `n22l_brk_bar_low.jpg` | **fixed** (round 3): not the clip. One leg is a `trunk` (US 1), and a junction with any motorway / trunk leg got no crosswalks at all. Now only motorway junctions go without; urban trunk junctions get them like other streets (`tilebuild.js`, `motorwayNode`). Re-shot from the same camera: ladders on all four legs |
| R3 | Stop bar paint looks beige and dirty from the driver's view at that junction (the worn paint texture under shadow). | (-130, 1888) | minor | `n22r_brickell_1.jpg` | not fixed (look only) |
| R4 | Overseas Highway, Marathon: a dark mulch-colored strip (about 1 m) between the shoulder line and the sand on the raised section, with a hard edge. | about (-3340, 6530) | minor | `n22r_marathon_0.jpg` | **fixed** (round 3): the graded fill slope an elevated road piece gets where its edge is < 0.6 m above ground (`elevated/build.js`, r4-shoreland), drawn by the concrete shader's berm branch in dark soil / turf. In the Keys (z > ~4300) the berm is now sand (`concreteMaterial.js`). Found by hiding meshes and reading back the pixel. Re-driven: blends into the sand |
| R5 | Homestead: a stop sign lies tilted on the lawn and a burning car sits in a yard ahead (most likely traffic knocked about by the harness car, see the note above). | about (-1375, 3360) | not reproduced | `n22r_homestead_1.jpg`, `n22l_homestead_stop.jpg` | round 2: a fixed-camera visit with no harness car shows the stop signs standing and no fire, so this was the harness car ramming traffic (not a real braking drive: no AI driver for the player car to use) |
| R6 | Frame hitches on arrival downtown (p95 1.4 s, max 2.4 s for the first seconds after a teleport while tiles stream); Brickell p95 0.33 s. Driving on from there is smooth (causeway p50 33 ms). | downtown (407, -110) | ugly after teleports only | log | not fixed (streaming, perf owner) |
| R7 | Naples, by the police station: a brown dirt smear lies flat on the grass where the jersey barrier ends, and a lone barrier block sits in the grass at the road edge further on. | about (-4900, -150) | minor | `n22r_naples_0.jpg`, `n22r_naples_1.jpg` | not reproduced (round 3): the station lot at run time is (-4853, -181), heading 0.32 (`game.police.respawn.civic.sites`). Fixed-camera looks from the drive cameras (`n22l_np_0.jpg`, `n22l_np_1.jpg`, no harness car) and a re-drive show neither the smear nor the lone block; both drives had NPC cars thrown by the harness car right there, so these were crash leftovers |
| R8 | Naples: the "POLICE" lettering on the station runs off the top of the facade. | about (-4900, -150) | minor | `n22r_naples_0.jpg` | round 3: the lettering was inside the facade (the screen edge cut it in the drive shot), but it touched the band under the parapet; moved down / smaller to sit clear of it (`civic.js`). `n22l_np_0.jpg` |

Checked and fine: downtown street grid (lane paint, curbs, tree pits, signals, shop fronts), Brickell curved streets,
Miami Beach shopping street (crosswalk ladders, signs, hydrants, bins), Lake Okeechobee causeway (jersey barriers,
guard rails, center lines), Homestead residential (crosswalks, stop signs, sidewalks), Overseas Highway at Marathon
(lane lines, sand verges), Key West Old Town main street (four lanes, palms, shop fronts), the Naples bay-front road
(jersey barriers, beach, causeway bridge), Clewiston residential streets (sidewalks, street-name signs, lamps). No cars overlapping, no sunk cars, no people floating or in walls in any sample.

## Round 3 (fixes + Key Largo / Everglades)

R2, R4 fixed, R7 not reproduced, R8 tidied (see the table). Key Largo, Snake Rd, Sawgrass Rd and Janes Scenic Dr driven
(`n22r_keylargo_*`, `n22r_snake_*`, `n22r_sawgrass_*`, `n22r_janes_*`): Key Largo clean (crosswalks, signals, palms, sand
verges). Most visible on the Everglades roads: the cypress canopies smear into horizontal streaks while driving
(`n22r_snake_0.jpg`); a fixed camera at the same spot is clean (`n22l_snake_static.jpg`), so it is the motion / temporal
post on alpha-cut foliage, not the art. Not changed (renderer-wide post tuning, too risky the day before filming). Also
noted: all three Everglades roads run as 6-7 m high decks with jersey barriers the whole way (road data), not at grade.
