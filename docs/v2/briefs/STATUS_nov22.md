# Status, Nov 22 (each agent adds its own section)

## Story6: Miami city missions, side jobs, street events (flag `?story6=0` turns it all off; default on)
**Works** (auto-play `tools/v2/story/story6_play.mjs` and `story6_street.mjs`, all pass, 0 console errors; sheets
`docs/v2/shots/missions_nov22/story6_<id>_sheet.jpg`). No menu cards anywhere: what the player does is the choice.
- **Velvet Rope** (Jules, pink J marker on 8th St, South Beach, night): get singer Coco out. Walk in the front door
  (cutscene, fight three Zamora men) or drive the car to the side door (quiet, but a Zamora sedan hunts you and shoots).
  Drive her to the Brickell tower, drop cutscene. $3,000 / $3,500.
- **Long Lens** (Rosa, R marker at her bodega, Little Havana, day): drive downtown, take long-lens photos of Councilman
  Voss (telephoto cutscene with flashes). Walk over to his table (blackmail: cutscene, then his men attack, $6,000) or
  drive off to the reporter in Brickell (a sedan chases you, $3,500).
- **Calle Ocho** (Manny, M marker on Flagler, night): checkpoint race against Rafi to Brickell; the police join two
  thirds in, lose them after the line. Win clean $2,500, or run Rafi off the road and win his orange coupe (garage).
- **Side jobs** (repeatable; Rosa, Manny, Jules stand beside their story marker; walk up and talk): each visit the giver
  hands out the next job: collection (wait for half, aim a gun for all, or he runs and you catch him), delivery
  against the clock, stop a runner car, escort a car while a black sedan rams it. Pay + respect per giver.
- **Street events** (`src/gameplay/world.js` + `lib/story6Street.js`): no cards. New: shoplifter (clerk shouts; tackle
  or hit him, pick up the bag, return it for $150 or keep it for cash + a star) and crash with a trapped driver (stand
  at his door: pull him out, $200; the other side: take the wallet, witness, a star). Breakdown: stand at the car to
  fix it (tip) or drive it off (owner screams, a star). Police chase: wreck the runner for a $450 bounty. Events are
  rarer (3-6 min apart) and only start with people around in dry weather.

**Rough:** job spots (debtor, delivery) are random storefronts and can land in
odd corners; the crash's second car can sit off to the side.
Commits: 2ce008598, bc9e9762a, 1137952e1, 80b48e008, f4a66bcc1.

**Polish round (Nov 22):** enemies are now the user's own gang members, bouncers and bodyguards in their own
clothes, armed and shooting (`peds.spawnAt` takes a `cand` person filter, `campCrew` passes it); the escort job's
ram car shoots too. The drop-off is a lit two-shot at the Brickell tower entrance with faces visible; the Long Lens
table moved out of the facade and its cameras no longer clip. Cars in Calle Ocho and the jobs follow the real road
A* (`routeDriver6`; note: `lib/story2.js routeDriver` and story4 call `game.city.findPath`, which does not exist, so
their AI cars steer straight at the goal; the A* lives on `game.gameplay.G.city`). The full Calle Ocho route (about
20 checkpoints) runs start to finish in the test. All 54 story6 lines are voiced (15 new speakers in `cast.json`,
`tools/v2/story/story6_voice_lines.mjs` writes `tools/v2/voice/lines/story.story6.json`; checked: the subtitle hook
plays them). The crash's second car stays nose-in, about 5.7 m from the first. Runs d / e and the street test:
all pass, 0 console errors. Commits aaab6f73a, 394c23ffe and the sheets commit.

## Performance (60 fps pass, Nov 22): spikes removed, tail frame times halved
**What changed.** All of these are on by default; each flag restores the old behavior.
- **The 700 ms "vehicles update" spike is gone** (`?spotfix=0` = old). The hero-car placer kept running Rapier shape queries around the boot spawn after the player had left, up to 960 queries in one frame. Vehicles cost dropped from about 21 to 3 ms a frame downtown in the app.
- **Seat probes** (`?fssoup=0`): benches and chairs are probed about 7× faster, with identical results. This was 10 % of the main thread in a chase.
- **Car plate tint** (`?platecache=0`): no GPU read-back per spawned car.
- **Canvas texture drops** (`?texquiet=0`): they wait until the camera is slow, so there are no read-back hitches while driving.

**App A/B** (same build, alternated, downtown and chase): downtown p95 317 → 150 ms and CPU p99 559 → 160 ms. Load average was 25–75 during the run, so the absolute numbers are about 2× too slow. Details, tables and next steps are in `docs/v2/reports/perf_60fps_plan.md` (Technique 2 and "Resume here").

**Still rough:** draw calls are about 500–700 downtown. The remaining big lever is asset work (one atlas material per library building and prop model), which was not attempted the day before filming. Median frame time in the app is still about 30 ms on a quiet machine (30 fps), CPU-bound in the renderer and physics.

## Story5: Southline Cup boat races, Gator Country, Borrowed Wings, Island Hop (flag `?story5=0` turns them off; default on)
Optional missions, open once the intro is done (played or skipped through Free Roam). Files: `src/story/missions/story5.*.js`,
`src/story/missions/lib/story5*.js` (lines in `story5Lines.js`), model `public/assets/models/story5/buoy.glb` (the user's Buoy 1,
`tools/v2/story/story5_props.sh`). No menus: every choice is what the player does.
- **Southline Cup** (giver Benny Marlin, p160; blue "B" markers; each race unlocks the next; Benny texts when the first opens):
  1. Biscayne Bay (marker on the Bayfront lawn ~(640, 290)): center consoles, a lap around the little island off the port, 7 gates.
  2. Key Largo Channel (marker ~(-1305, 5575)): offshore boats around the south-west tip of Key Largo, 7 gates.
  3. Everglades (marker in Gator Gus's yard; briefing on his pier): airboats through the sloughs and sawgrass, 11 gates.
  Dock briefing (3-4 voiced lines), the grid, countdown, red buoy gates in order, position / gate / time pill, 4 AI boats with
  captains. AI boats follow a smooth racing line but are solid dynamic hulls driven by velocity: they ease off and step around a
  boat ahead, bump, and slow and wobble when knocked off the line. Podium pays; 4th or worse, leaving the boat or the course fails.
- **Gator Country** (giver Ranger Ortiz, p69; green "O" marker at Gator Gus's; briefing on the pier): airboat to the intro's island
  camp, now 3 poachers + 3 Sawgrass Boys. Sneak and take three photos (cages, skins, the boss), or go loud (a shot / being seen).
  Twist: the boss is on the radio with a ranger on the payroll. $4,500 photos, $2,800 loud.
- **Borrowed Wings** (giver Rusty, p183; violet "R" marker on the road outside the Key West air station gate): steal a fighter from
  the flight line or a Humvee from the motor pool, whichever you climb into. The base alerts, three stars. Jet: land at Miami
  International and stop ($15,000). Humvee: lose the military, Rusty waits at his hangar in Marathon ($6,000).
- **Island Hop** (giver Cisco, p179; yellow "C" marker on Key Largo's bay shore): floatplane cargo to Marathon, the key off Bahia
  Honda and Key West harbor in 9 minutes; land on the water, taxi to each dock (a mossy pier with a dockhand). $7,500, repeatable.
- **Voices:** all 53 `s5.*` lines generated (`node tools/v2/story/story5_voice_lines.mjs`, then `generate.mjs --only story --model
  s2.1-pro-free`); cast entries Benny, Ortiz, Poacher, Rusty, Dockhand reuse existing voices. Checked they play in game.
- **Verified:** `tools/v2/story/story5_play.mjs` passes all six missions (Gator Country both ways, Borrowed Wings both ways via
  `--probe 'window.__s5hum=1'`). Contact sheets `docs/v2/shots/missions_nov22/story5_*_sheet.jpg`. `story5_ai.mjs` checks the race AI.
- **Bayfront stall (x 870-930):** no collider there (horizontal and vertical ray scans found nothing over the water). The likely cause
  is the drawn seabed (`city.seabed`, a heightfield streamed around the camera): it has shoals that rise to ~0.5 m under the surface
  (e.g. x 930-990, z 330), deep enough to ground a hull. Belongs to the seabed/water owner, not a stray. The bay grid starts past it;
  `story5_water.mjs` now flags shoals along the courses.
- **NaN bounding sphere (fixed):** it was not the terrain. The base's stealth zone (`src/gameplay/stealth/zone.js`) took
  `alert('stolen')` from Borrowed Wings as a position: the string went into the guards' last-known point, their heading turned NaN
  and the guard tracer line got NaN vertices. Borrowed Wings now calls `alert(null, 'stolen')`, and `zone.alert` accepts a reason
  string and ignores a non-finite position. (The far terrain chunks a scene scan listed were just its first hits.) Jet runs: 0 errors.
- **Rough:** the cutscene sets are on found map spots, not dressed sets. Island Hop piers are now four sections (~37 m); the
  Borrowed Wings briefing is framed from the gate side (the fence stays in the background).

## Car lights v2 (per-car lighting by era and type), commit 5437ef5a1

- **What works:** every car (the player's and traffic) gets a lighting profile from its model year, class and tier
  (`src/vehicles/lights/carLights.js`): sealed beam (warm, dim) / halogen / HID (cool) / LED (crisp white), DRL by era
  (none on old cars, dimmed bulbs from the mid 90s, LED strips on modern cars), auto headlights (dusk, rain) vs drivers
  who switch on late, brake lights on any pedal (traffic too, also held at red lights), third brake light, reverse,
  blinkers at 1.3-1.7 Hz per car (bulb fade vs LED snap), hazards when broken down or stalled, dash glow color by era,
  dome light on enter / exit. Player: **L tap** = Auto / On / Off, **hold L** = high beams (auto-dip on upscale cars).
- **Budget:** 2 traffic spots (spot count fixed at 4 by perfGuards, no recompiles), 1 cabin point light, all lamp
  glows in one Points draw; frame draw calls measured 663 with and without the glows.
- **Check:** `node tools/v2/cars/lights_v2.mjs --port <dev port>`; shots in `docs/v2/shots/cars_nov22/lights/`. 0 console errors.
- **Polish (coordinator review):** the headlight pool on the road is now a low-beam trapezoid with a cutoff (brightest
  ~5-20 m ahead, the curb side reaching further; warmer and weaker for halogen / sealed beams, longer on high beams);
  the red road puddle is gone: only a faint wash right behind the bumper, for brake lights only. Turn-signal glows are
  stronger; cars without rear amber lamps (1970 coupe etc.) blink red on the tail lamp, US style. Shots:
  `x_night_front_pools.png`, `x_night_rear_brake_wash.png`, `sheet_blink_cabin.jpg` (signal on / off, dome light after
  getting in, dash glow from the driver's seat). `node tools/v2/cars/lights_v2.mjs --port <port> --extra`.
- **Rough:** the turn-signal key is automatic only (no manual keys); no road tunnels exist, so "auto in tunnels" has
  nothing to trigger; a red rear turn lamp over a lit tail lamp is subtle beyond ~20 m (both share one lamp channel). `?carlights=0` = old logic.

**More missions (Nov 22, story6 round 3; all voiced, cutscene intros, no menus):**
- **Armored Truck** (Lou on the phone; marker on NE 1st St, downtown, day): a work truck at the curb; the Atlas "Vault"
  armored truck drives its road route to Brickell. Box it in (3 s pinned) or wreck it; two guards (the user's security
  people) come out shooting; stand at the back doors 8 s to pry them; grab three bags; lose three stars. $12,000.
- **Midnight Tide** (Coco; the party yacht's pier, Miami Beach, night): built on the yacht-party activity. Get aboard past
  the bouncer (dress, talk, pay) or by water to the swim ladder (swim, or Coco's jet ski); take Ramon's watch from the
  forward stateroom with deck security watching; escape by water from the security tender. $8,000.
- **Port Box** (Cisco on the phone; Dodge Island, dawn): five real stacks from the port's container yards; E at each door
  end checks the seal (447); bring the Atlas Long Haul semi, hold still while it loads; drive out the gate slowly and
  the gate men stay put, rush it and they open fire and call two stars; deliver past the gate. $9,000.
- Fixed: the drop-off wide shot (both faces, off the street tree), the Long Lens first shot (no stranger in front).
Runs f / g / h / i all pass. One run (g) logged a three.js `checkMaterialsReady ... isReady` exception from the
render warm-up (`src/render/perfGuards.v2.js` compileAsync on a mesh whose tile unloaded during auto-play teleports);
it did not repeat in runs h / i and is not story code, flagged for the perf owner.

## Airboat cage, Everglades water, Nico's house collisions (agent, Nov 22)
- Airboat (src/vehicles/boats/airboat.js): round stainless wire cage built around the prop (bow-side dome of 6 rings + 24 spokes, two-ring rim with 16 bars, aft grid of 3 rings + 12 spokes); the model's alpha-texture cage, which disappeared at game distances, is hidden. A depth-only lid at the waterline inside the hull stops the water passes from drawing over the floor. Flags: ?wirecage=0, ?hullmask=0.
- Everglades water (src/world/env/waves.js): the boat-time Gerstner sea swell is now off on inland, spring and glades-district water. The fresh mask alpha marks the glades; CPU physics and GPU use the same mask. Before this, swell crests poked through the flat swamp film as bright bands and rose into the airboat. Ocean water is unchanged. Flag: ?inlandcalm=0.
- Swamp film (src/world/everglades/water.js): it has no UVs, so its normal map did nothing. It now gets fine drifting wind ripples in world space that fade out by about 120 m. Flag: ?glripple=0.
- Nico's house: collider audit (colaudit ray sweep, walkaudit, aerial collider overlays nico_after_overlay0-3.jpg in docs/v2/shots/airboat_nov22). Colliders match the house, deck, dock, piles, fences, trailered boats and cars. No EV charger collider remains (no station or charger collider near the carport). The privacy-fence box is now wide and long enough to cover its end posts and rails. The other "invisible" audit hits were false positives: lattice and picket gaps, and meshes with raycast turned off.
- Rough: I could not reproduce the exact 03_land mission camera in the time I had. The fix is based on the code: no swell under the film, plus the hull mask. The airboat's white prop-wash wake on the dark tea water is still bright and wide (wakefx, not changed).
- Shots: docs/v2/shots/airboat_nov22/ before_03_land.png, before_cage.png, after2_side.png, after2_cage.png, after2_wake.png
- Follow-up (lead review):
  - Wake (src/vehicles/boats/wakefx.js, boats.js): the foam wash lived 13 s, about 180 m of white at airboat speed. It now lasts 2.6 s, and the bow arms last 3.2 s. The alpha cap is 0.45, and the airboat wash is narrower and lighter. This applies to every boat; ?longwake=1 restores the old wake. The wake now breaks up within about 20 m (camp_after2_wake.png). The thin V arms barely show on the dark water.
  - Everglades color: the gray-blue water came from a default mismatch. everglades.v2.js defaulted to the spring-run look (film off), but waves.js defaults to tea-brown (no spring mask), so the glades got neither. Tea-brown is now the default in both (?springs=1 gives the spring look). The film is warmer (0x3b2410) with less sky reflection (0.6), and the ripples are finer and gentler. Shots at the gator-country camp lake east of the camp: camp_before_side.png (old flags, gray), camp_after3_side.png (tea-brown, calm, small ripples). Gator Gus's yard and the race course were not shot.
  - Parked cars hanging 0.68 m: these were cars frozen right after spawning, before their tile's colliders streamed in, so they kept the spawn drop height. vehicles.js freeze() now sets a frozen non-player car on the drawn ground when nothing solid is under it (only for lifts of 0.15 to 1.0 m; set-piece colliders are respected). Up close the cars sit on the ground (base 0.01 over ground 0). The frozen-at-distance case was not re-measured.
  - Nico's lot drive test (sedan, 2.6 s full throttle, no road snap) into the dumpster, fence, tree, carport pile, trailered boat, rail and planter: hard hits stop the car with damage (dumpster, planter, trailered boat). No pass-through. The "stops early" cases were the yard berm (the collider rises 0.6 m over about 1.5 m where the beach meets the raised yard, matching the visible slope) and a parked car in the way. No invisible walls. Shots: nico_drive_fence.jpg, nico_drive_tree.jpg.

## Mission QA and leftovers (QA agent)

The full table is in `docs/v2/reports/mission_qa_nov22.md`.

- **Every mission passes:** intro2 (14), story2 (8, both branches of every choice), story3 (necklace, flowers, casino
  with both ways in, school) and story4 (carOrder, moonshine, tracker, pearl, hal, tito). The runs had 0 console
  errors.
- **New Game and Continue:** Menu Play flows into the intro. Menu Free Roam gives the unlock card, the next-story card
  and Lou's call. Continue restores the full state.
  - One flaky failure of the Continue test was likely another agent's run; the rerun and a probe passed. Worth one
    manual check in the app.
- **Choice cards (user feedback):** the action choices are gone.
  - Tail Lights, Wheelman, Clean Sweep, Night Run and the casino now decide by what the player does. There is a new
    `anyOf` trigger in runner.js.
  - The dialogue choices (Boone, Walt, the gate guard, the errand sellers, the gun counter) now use the talk wheel
    instead of a center card.
- **Mission cars on real roads:** they now use `lib/roads.js`, the road A* on `game.gameplay.G.city`. Before, they
  drove in a straight line. This covers the Tail Lights courier and Tito's race.
- **Robbery:** fixed the intro chain stall at "Grab the cash (0/5)". This was in the auto-play.
- **Guns:** APX, AK-74M, a relabeled molotov and a green glass bottle.
- **Jet ski buying:** works. The put-away-when-far step was dropped because it broke physics.
- **Hat fit:** tested and committed.
- **Measured, no change needed:** boat beaching and stop-sign plates.
- **Shoe sign:** tested at the real store and committed.
- **Prison-walk officer:** now walks at a normal pace.
- **story5/6 check:** story5 all pass. In story6, calleOcho (died), armoredTruck, portBox (yard truck step) and jules fail
  or don't finish; this is reported to the coordinator.
- **Rough:** in one headless run, the Tail Lights courier crashed off the road on its own; watch it once in the app.
  - Color pass 2 (lead: "maroon, should be black tea"): the film color is now amber-olive 0x2c2811 with the reflection at 0.85, and the film tints what it reflects amber-olive (rgb * (1.0, 0.92, 0.66)). The sky reads warm and the water is dark, nearly black, in shade. The V wake arms last 4.2 s with 1.7x alpha (?longwake=1 = old). Shots at 17:36 from the 03_land-style side camera: camp_after5_side.png (camp lake), gus_after2_side.png (Gator Gus's channel under the bridge), camp_after4_wake.png (V lines).

**Driven auto-play and a full clean pass (Nov 22, late):** `node tools/v2/story/story6_play.mjs` (no arguments: all six
missions and the three givers' jobs) passes in one run, 9/9, 0 console errors, 23 min (`docs/v2/reports/story6-play-full.json`).
The chase / stop / escape phases are driven through the physics now (`autoPilot` / `autoRoute` in `lib/story6.js`: eased
speed and turn rate, the road A* path), not teleported: the Calle Ocho race against Rafi, ramming the armored truck, the
Port Box rig to the box, slow through the gate and on to the drop, the Midnight Tide escape on the jet ski, the job chase.
What the bot cannot do like a player is assisted and counted in the report: the car and Nico are kept whole while it
drives, the police are cleared after 20 s of real evasion (`autoCleared`, 2 in the full run), the armored truck gets a
push after 90 s of ramming (`autoAssist`, 0 in the full run). Fixed on the way: a removed car's physics body was touched
(a freed Rapier body aborts the physics world: `livePos` / `vAlive` guards everywhere in story6); the test now waits for
a failed mission's screen, the respawn and the jail before the next start; `--next story6.manny=1` picks a giver's job.
The escort job is out of the givers' rotation: its car does not pull away in auto-play (cause not found yet).

**Walk-in jail (TODO 21, "police station and jail interiors"; `?walkjail=0` = the old cell shot):** busted in free roam
within ~300 m of a Miami precinct (HQ downtown, Beach, Brickell, Edgewater, Little Havana, Gardens), the booking mugshots
end with Nico standing in a real cell of that precinct's holding block, with control. New interior type
`src/world/interiors/types/police.js` (walk-in from the street: lobby with benches, a front desk behind glass, the seal,
the desk sergeant and an officer from the user's police people; a staff door to the holding block). The cells (bars,
the user's prison bunk and toilet-sink, sliding barred doors with colliders, a corridor guard walking the row) are built
with the prison set kit by `src/gameplay/police/walkInJail.js` inside the block (`setKit` got an optional `ry` so a set
lines up with a rotated building). No menus: lie down on the bunk (E) -> morning release, bail paid, weapons gone; or
lift the guard's keys when he passes with his back to the bars (E), or pick the lock (E at the door, Space when the pin
is in the gold, three tries), then walk out through the station (the desk sergeant sees you: two stars) to the cruiser
at the curb: three stars, bail not paid (refunded). Hooks in `arrest.js` are small (prepare at the mugshots, take at
the cell moment, two endings). Test `tools/v2/story/story6_jail.mjs --way sleep|pick`: both pass, 0 errors; sheet
`docs/v2/shots/missions_nov22/story6_jail_sheet.jpg`. Rough: the lobby is plain (few props), the lot behind the
building is not built (the cruiser waits out front), the lock-pick bar was not exercised by the test (the guard's keys
came first), stations outside Miami keep the old cell shot.

**Last polish (Nov 22):** giver texts (`lib/story5.js textOnce`, the only free-roam giver texts; story6 sends none) go
through one queue: nothing while a mission, a cutscene or the Free Roam card is up, the first 20 s after things calm
down, then one at a time 60-120 s apart, so text cards never stack. The precinct lobby is dressed: tiled floor, navy
wainscot with a gold band, a second row of seats, the user's ficus and palm in pots, the water cooler (library model,
`kit/models.js` PUB entry), two flags beside the seal, a cork board with wanted / missing notices, brighter troffers.
Jail test (sleep) re-run: passes, 0 errors; sheet refreshed.

## Florida plates on every car (Nov 22)
- **Works:** every library car shows exactly one rear Florida plate (`plateMaterial` art) sitting on its body, and none has a front plate. Exceptions on purpose: atv1 and bagcart1 (off-road ATV, airport baggage cart). Commit `eb53f460a`.
- **Audit:** `node tools/v2/cars/plates_audit.mjs <outdir> [keys] [--rear] [--night]` shoots the rear and front of each car in the studio preview, then `python3 tools/v2/cars/plates_sheet.py <outdir> <out.jpg> rear`.
  - Before: 22 cars had no rear plate. 5 had plates buried inside the bumper (super3, suv3, suv12, van6, coupe3). 9 showed the model's own front plate (sedan2, suv7, suv9, truck10, truck13, truck7, truck8, van5, police1). Some trucks had mirrored source plates.
  - No texture-baked foreign plates were found. The "2YC F62" plate from the user's screenshot is our own number format on a specialty style (reef/glades/sunset were about a third of all cars).
- **Fix (`src/vehicles/glb/glbCar.js`):**
  - The models' own plate faces become a dark blank bracket.
  - The rear plate is placed with a ray cast at the body. It goes where the model's own plate was, else on the converter mount, else at a hand-set height (`REAR_PLATE_Y`).
  - The plate lamp lights the plate at night, and the far LOD uses the same mount (`farLod.js`).
  - `globalThis.__plateLegacy = true` gives the old behavior.
- **Styles (`catalog.js`, `model/extras.js`):**
  - Standard Florida about 95%. Temp tags are rarer. Commercial goes on work trucks and fleet vans. A new OFFICIAL style goes on marked police, ambulance and fire.
  - FLORIDA is bigger on every style (`docs/v2/shots/cars_nov22/plate_styles.png`).
  - Hero cars' old SOUTHLINE plate is replaced with the Florida plate.
- **Shots:** `docs/v2/shots/cars_nov22/plates_sheet.jpg` (after), `plates_sheet_before.jpg`, `plates_sheet_front.jpg`, `plates_night_sheet.jpg`, `night_plates_ingame.jpg`. 0 console errors in the studio and in game.
- **Rough:**
  - van4 (ambulance, back doors open) carries its plate on the lower left door.
  - Semi tractors truck5 and truck11 have the plate on the frame end.
  - Hero car plate not shot.
  - Procedural `carModel.js` (staging preview only) still has its old plates.

## Elevators, the straight Keys causeway, cash pickups (library-model agent, Nov 22)

- **Elevators** (commit 8ddc30d11): hotel and office lobbies (`src/world/interiors/types/lobby.js`) now use the user's
  Models/Elevators: Elevator 1 black door frame with its own two door leaves, Elevator 2 call panel, Elevator 4 wood-paneled
  cab (`src/world/interiors/fixtures/elevator.js`, GLBs in `public/assets/models/story/elevator_*.glb`, recipe in
  `tools/v2/library/build_libswap.sh`). The cab sits in an elevator core boxed out of the back wall (the lot ends there). The
  doors slide open when the player or a guest is within 2.6 m, and you can walk into the cab. Narrow lobbies, where the core
  would hit the desk, get the frame with its doors shut and the panel, flat on the wall. `?libswap=0` brings back the old
  brass doors. Shots: `docs/v2/shots/elevator_nov22/lobby_v*_{front,open,inside}_{before,after}.jpg`
  (`node tools/v2/library/elevator-shots.mjs <port> <variant> ['&w=5.4&d=8']`). Checked in the interiors preview with
  0 console errors. Not checked: a walk-in in the full game.
- **Curvy ocean road** (commit 22127ecc3): it was County Road 833's 700 m causeway in the Keys, (-4070, 6293) to
  (-3400, 6501). Because the road was traced from a picture, it zigzagged 3-7 m every ~40 m, with 27 turn reversals. The
  bench `keys` segment does not reach it, but the user saw it on a drive. `tools/v2/map3/straighten_water_roads.py` low-passes
  every road that is mostly over water (ends and headings pinned, same vertex count, so heights and deck arcs still line
  up) and skips any road where that would cut a real bend by more than 6 m. That changed 14 bridges, most of them short
  Miami canal bridges. The live build b20261119-010725 is patched in place (roadgraph.json plus 3 region tile edge lists),
  and so is the source features.json. `run.sh` runs the same pass after build_v3.py, so a rebuild keeps it. Left as is:
  Container Rd (2135) still wiggles slightly. Drive probe: a deck collider under every one of the 109 + 30 samples, 0 console
  errors. Shots: `docs/v2/shots/causeway_nov22/cr833_keys_{top,drive1,drive2}_{before,after}.jpg`, `sw17th_*_after.jpg`.
- **Audit / swaps**: street furniture was already library (hydrants, mailboxes, meters, benches, shelters, lamps, bins,
  cones, umbrellas), as were the health / ammo / armor pickups. One swap done: the **cash pickup** (dropped money) was code
  boxes and is now the user's banded twenties (Models/Cash 3, `mission/money_stack_20.glb`), three crossed stacks
  (`src/gameplay/pickups.js`). Shot: `docs/v2/shots/elevator_nov22/cash_pickup_after.jpg`, 0 console errors. Not swapped:
  the 2-box elevator in the window-room atlas (`src/world/city/rooms.js`, a few pixels behind facade windows).

### Full audit of filmed places (same agent, Nov 22 morning)

- **Elevator in the full game** (`node tools/v2/library/elevator-game.mjs <port>`): checked in the Key Largo hotel
  lobby. The doors slide open as the player walks up, he can stand in the cab, and the view out shows the lobby and the
  cab's button panel. 0 console errors. Shots: `docs/v2/shots/elevator_nov22/game_{approach,cab_out,cab_in}.jpg`.
  The cab's ceiling light blooms a bit when the camera is right under it.
- **Swapped** (commit a8408bf42, code versions stay as fallbacks, `?libswap=0`), shots in `docs/v2/shots/audit_nov22/`
  (`PORT=<port> node tools/v2/library/audit-interiors.mjs`):
  - Office chair at every back-office desk (`fixtures/backroom.js officeDesk`: payday, gas, police and 7 more): the
    user's padded leather office chair (Chair 1). Shots: `payday_chair_*`, `gas_chair_*`.
  - Store safe (`backroom.js safe()`: payday, gas, liquor, grocery, gun shops): the user's old cast-iron safe
    (_Inbox old-safe.zip → `story/old_safe.glb`, door turned to the front). Shot: `payday_safe_*`.
  - Payday counter cash (`types/payday.js cashStack`): the banded twenties (Cash 3). Shot: `payday_cash_*`.
- **Tried and reverted**: the prison counselor's desk as the library steel desk. The code desk there is textured wood
  with trim and reads better on camera. Shots: `audit_nov22/rejected/prison_desk_*`.
- **Checked and left alone**:
  - Already library models or detailed lathe / textured work, not boxy: the prison cells and corridor, the swamp camp,
    the gas canopy, the yacht and armored-truck props, the prison banker's lamp, the bar stools (leather and brass),
    Nico's nightstand (textured wood box).
  - The beach on the current map has no code-built props.
- **Code-built, but no fitting model in the library** (request list):
  - The police front counter (a 1.1 m laminate counter under glass, the full width of the lobby).
  - Waiting-room chair rows (police lobby, payday).
  - Lobby / club armchairs.
  - A hotel bellhop luggage cart (Trolley 3 is an untextured grey trolley; the antique cart is a railway platform cart).
  - Desk monitors and keyboards.
  - Rooftop AC units on the robbery route.
  - Nico's pallet bed, chest and console.
- **Library models that fit but were not used**:
  - Shelf 9 (snack gondola) and Refrigerator 1 (drinks cooler) carry real-brand products in their textures.
  - Checkout 2 is a 9 m double lane of 51k tris.
  - The chandelier from the inbox imports as a flat 5.9 x 5.6 m piece.

## 60 fps overnight: update loop, physics and garbage (agent U, Nov 22)

**What works** (all default on, each with an off flag):
- Crash detection ignores kinematic bodies (`?kinhit=1` = old). This was the bench car's fake crashes, 3-4.5 ms a frame.
- Seated drivers past 25 m animate every third frame (`?drvlod=0`).
- Passengers are built one per frame (`?paxslice=0`).
- The car-damage ray uses a cached triangle grid: identical hits, 13-18× faster (`?dmggrid=0`).
- The vegGround sweep rests and keeps its budget (`?vgsweep=0`).
- Zero-allocation hit tests.

In the app this takes 2-5 ms of CPU per frame off the update loop, and about 20 % of the garbage over the bench route.

**Profiling:**
- `?vehprof=1` adds `veh:*`, `metro:*` and `veg:*` sections to the bench report.
- `tools/v2/perf/updmap_nov22.mjs` maps `upd:anon#N` to its source line.

**Commits:** e63a927ea, f4ef72703, 4525d7ad0.

**Still rough:**
- 60 fps is not reached. Render (13-25 ms) and `world.step` (4-9 ms, two sub-steps while slow) dominate.
- Streaming `upd:anon#2` (2-6 ms) and countryside `rebucket` (about 3 ms on the Keys drive) belong to Agents S and R.
- Details are in `docs/v2/reports/perf_60fps_plan.md`, "Overnight Nov 22".

## Agent S (overnight 60 fps: stalls, streaming, pacing)
- Found: the long gaps with little JS work are the main thread waiting on the GPU process. That process sits in
  SwapBuffers most of the frame, so every synchronous WebGL call waits behind it. The worst ones were the background
  texture uploads and people's hi-res textures, between frames. Long streaming steps are 95 % garbage collection.
- Shipped (default on, flags restore the old path): GPU fence gate for background uploads, programs polled between frames,
  first texture uploads between frames, pooled facade arrays, and no background throttle in the benchmark.
  Same-camera shots match.
- Opt-in: `?preup=1` (tile meshes uploaded before the tile shows) and `?vergate=1` (recompile changed materials between
  frames). Both are headless-checked, but their same-camera shots are not done yet.
- Not done: a clean app bench of the final build (the machine was loaded all night, then the user played). Details are in
  `docs/v2/reports/perf_60fps_plan.md`, "Agent S".
- Watch while filming: an unfocused game window runs at 10 fps (background throttle). Keep the game focused, or start with
  `?bgfps=0`.

## Audio dropouts + jiggle (agent: audio/jiggle, Nov 22)

**Audio cutting in and out (cause found, fixed).** It was not a buffer or decode issue. Two "freeze" watchdogs muted all
sound whenever a single frame took too long: the main mixer (src/core/audio.js) after **0.2 s** with a 30 ms fade, and
the audio gate (src/audio/audioGate.js) after 0.35 s. Cutscenes hitch (shader compiles, model loads), so every hitch
chopped the music and voice. Both now share one set of constants (exported from audioGate.js): hold **1.5 s**, 0.4 s
fade-out, 0.3 s fade-in, so only a real freeze goes quiet. Every AudioContext also defaults to `latencyHint: 'playback'`
(render buffer 5.3 ms -> 21 ms, output latency 40 ms; fine for SFX), which gives the audio thread headroom when the
renderer is busy. Already fine and unchanged: music/radio/score stream through media elements, voice lines are short
decoded buffers, no ScriptProcessor, per-frame param changes use setTargetAtTime. desktop/app/main.cjs flags are fine
(background throttling already off); not changed.
- Test: `node tools/v2/audio/stall-test.mjs <port> 250 600 1200` (page src/audio/stalltest.html: music + ambience +
  voice line, busy-loop stalls). Before: 600 ms stalls -> output to silence (9 gate mutes). After: 250/600/1200 ms stalls
  -> under 1 dB change, 0 mutes. In game: 11 x 300 ms stalls -> 0 freeze mutes, 0 console errors.

**Jiggle quicker and bouncier.** src/player/softTissue.js (shared by Mari and the women NPCs): frequency x1.35
(stiffness x1.8): chest 2.3 -> 3.1 Hz, glutes 2.5 -> 3.4, hair 1.6 -> 2.1; damping ratio 0.34/0.38/0.32 -> 0.28/0.30/0.28;
quicker acceleration pickup (14 -> 24 /s); push gain trimmed ~20 % so peaks stay under the unchanged caps. Springs now
run in fixed 1/120 s substeps (before, frames were clamped to 1/30 s, so slow frames meant slow-motion jiggle).
- Test: `node tools/v2/jiggle-step.mjs`. 60 fps chest, before -> after: jump peak at 0.30 -> 0.23 s, landing peak
  2.4 -> 2.5 cm at 0.12 -> 0.10 s, settled 0.43 -> 0.47 s now with an overshoot; stop peak at 0.17 -> 0.15 s. 15 fps now
  matches 60 fps timing (settle 0.42-0.63 s, was 0.68-0.87 s).
- Rough: tuned with a scripted test plus a game load; not looked at on Mari in motion on screen (the lead should check
  a jump and a stop on Mari in the app).

## Caught/dead ends the mission, Skip mission, the meeting song (Nov 22)

- **Caught means caught.** `intro2.escape` used to shrug off every taser hit and break off every cuffing, so the
  officers stood around a downed Mari shouting "Taser!" and the mission never ended. Now the intro missions fail as
  soon as an officer starts cuffing (runner rule `caught`, on for `intro: true`): "The police caught Mari." with Retry
  from the last checkpoint. Death (`died`) and a completed bust (`arrested`) already failed every mission; they still do.
- **Police stand down on any mission fail** (`runner.standDown`): shouts and radio muted 6 s (`comms.mute`), cuffing and
  taser reset, stars cleared, units leave. Police shouts are also dropped while the player is dead or busted.
- Escape Retry from "Lose the police" raises the stars again (it used to pass at once).
- **Skip, GTA style:** pause menu "SKIP MISSION" (only while a story mission runs, asks "Skip this mission? YES / NO");
  the fail screen shows **Skip** after the same mission failed twice. Both go through `runner.skipAndContinue`: the
  mission's pass applies (flags, unlocks, rewards, end position), then the next intro part starts; outside the intro
  the picture comes back with "Mission skipped". `game.story.skipActive()`.
- **Music:** Brown Plains (the counselor scene's lift) now scores the first meeting, `opening.meet`: in at 22.35 s so
  its first strong beat lands on the cut to the two-shot at 22.7 s, through the crane, prison song under the black as
  before. The counselor interview keeps only the quiet Ashes bed, faded out before the cut to Mari.
- Verified headless (port 5247, 0 console errors): caught twice in the escape -> Mission Failed, wanted 0, no police
  shout after the fail, Retry, then Skip -> `intro2.arrest` starts; pause Skip -> next intro part; opening cues at
  0 / 22.2 / 39.6 s. Shots: docs/v2/shots/caught_nov22/.
- Rough: the story2/5/6 chases were checked by reading (default died/arrested rules, bust plays then Mission Failed),
  not replayed; the counselor scene's new quieter mix was not listened to.

## Boats: floating, hull water mask, spray and wakes (agent boatfx)

- User: "water glitching below when turning", "make sure the boat actually floats", "splashes and wakes almost
  non-existent". Commit eb84a16db.
- Floating: the existing per-point hydro (about 20 hull points on the same Gerstner swell the ocean draws, lean into
  turns, bow-up trim through the hump, bow-drop on the throttle chop) was measured and kept: level at rest, 5-6 deg trim
  at speed, 14 deg lean (jet ski 30) in a hard turn, frame-to-frame jitter about 0.02 deg / 0.1 cm. The 17-50 deg "idle
  tilt" in my first runs was a test artifact (boat spawned inside the player); the test now spawns it 12 m away.
- No water in the hull: `src/vehicles/boats/hullmask.js` puts a depth-only lid on every hull (V2 center consoles, jet
  ski, police boat; the airboat keeps its own). The outline is cut from the hull skin 14 cm under the gunwale, child of
  the boat mesh so it follows roll and pitch. ?hullmask=0 = off.
- Wakes / spray (`wakefx.js`, `boats.js emitWaterFx`): foam rides the swell (it sat flat at sea level and vanished in
  open water); a white churned core right behind the transom that clears into two lace lines; Kelvin arms; bow spray
  off both shoulders, a curtain off the outside chine in hard turns, a rooster tail at speed, bigger slam / landing
  splashes, all scaled by speed and hull size (pooled: 2 draws). ?boatfx=0 = old, ?wakedebug=1 tints arms red / wash blue.
- The two solid white bars behind fast boats turned out to be the shared ripple field (src/fx/water.v2.js): steep
  walls from a strong boat stamp. The boat stamp is now capped. ?boatripple=1 = old.
- Test: `node tools/v2/water/boatfx.mjs --port <vite> --boat console|jetski|racer|police` (~2.5 min, 0 console errors on
  all runs). Shots: docs/v2/shots/boatfx_nov22/ (console_final3_*, jetski_a3_*, racer_a5_*, police_a6_*).
- Rough: the Kelvin arms are faint now (TAA smears fine foam detail at speed). Airboat on open water and the glades sheet
  were not re-driven. A swimming player pushed into a hull can still tip it (spawn overlap). No yacht tenders exist as
  drivable boats.
- Review pass (coordinator: "cotton-ball spray", "solid white tube"): spray droplets are now thin motion-stretched
  streaks (relative to the camera) speckled along their length, fine and numerous, faded in under a second; big mist
  sprites are faint by size. The white tube was the shared ripple field's foam on the boat's trough (proved with
  ?wakedebug=1&waterfx=0, console_dbg3_5_wake.jpg): a planing hull now barely stamps the field. The stern trail is
  coarse churned foam that is bright right behind the outboards and breaks into blotches and lace within ~40-60 m;
  the V arms are thin broken foam lines. Final shots: console_final_*, racer_final_*, jetski_final_* (0 console
  errors, 60 fps headless, jitter <= 0.05 deg).

## Nico's house play-test fixes (Nov 22, user's Free Roam list)

Tool: `perl -e 'alarm shift; exec @ARGV' 900 node tools/v2/keys/nov22.mjs --max 420 --tag X [--asmari 1] [--drive atv1,utv2] [--only canal,dock,...]`
(real menu -> Free Roam, state probe, fixed cameras from tools/v2/keys/spots_nov22.json). Shots: docs/v2/shots/keys_nov22/
(`before_*`, `after_*`, `after2_*`).

1. Free Roam as Nico (618bacef2): `story.skipIntro` now switches to Nico (instant) and stages Mari at `MARI.home` (dive
   shop) before the teleport home. Tested from the bug's state (`--asmari`: Mari active, Nico's double at the house):
   after Free Roam active = nico, Mari 327 m away at the dive shop. Her idle arms: `armOut` 0.3 -> 0.2
   (before_mari / after_mari).
2. + 3. ATV and UTV (3de27177d): both were already enterable; the UTV's spot [7.0, 14.0] was a coconut palm trunk, so it
   slid against the canal fence and could not move (drive test: entered, moved 0 m). New spots on clear lawn, r = 2.
   Drive test after: atv1 6.9 m, utv2 7.2 m in 3 s of W, F in / F out both fine (before_yardveh / after2_yardveh).
4. Canal water (0d8807613): the tile batcher merges near terrain into `tile-batch:terrain` BatchedMeshes, which
   canal.js never sank, so lawn-high ground covered the water. The sink now covers batches too and re-checks a batch
   when its position buffer version changes (before_canal*, after2_canal*).
5. Dock (a7348dc83): the knee at x = 8 along the wall face is gone; one straight slanted stretch from the canal-mouth
   turn to the platform (before_dock / after_dock).
6. White fence (0119c620f): the zig-zag round the neighbor's pickup is replaced by one straight picket on the front lot
   line, parallel to the road, 12+ m from the porch; colliders follow the run (before_fence* / after_fence*).

Still rough: the fence line is my reading of "the lot line" (parallel to the road, in front of the neighbor's pickup);
the shell-ground site sheet near the canal mouth was not touched. Pre-existing console errors in every run (not from
these changes): `instanceMatrix: undeclared identifier` shader errors for 'Part 03', 'lambert1', 'Material.002'.

## Canal water: filled to the end, one surface with the bay, gentle swell (Nov 22, water agent)

Commits fd7cf138d (canal) and 384a29c61 (swell). Shots: docs/v2/shots/keys_nov22/wbefore_* and wafter_* (canal, canal2,
canalend, canalmouth, dock2, swell), same cameras (tools/v2/keys/spots_nov22.json: new canalend / canalmouth / swell).

- Canal end: the map's coarse land base (`miami-land-base`, 7 cm over the sea) ran under the channel and showed as a
  light sand flat by the road. canal.js now sinks every land-base triangle that reaches the channel, the street's
  turning-circle disc (`M.junction`) and the yard ground sheets (`ground:*`) under the bed. The water reaches the end wall.
- Seam: the canal had its own flat water sheet (r8_06_water.js `r12canalWater`, plus the bay strip's `r8water` sheets),
  a second material beside the ocean. They are hidden (?canalsheet=1 keeps them); the world's ocean covers canal and bay
  as one surface. The seabed is the bed: the channel's dredged depth runs on out of the mouth and fans into the bay
  floor (the 0.35 m sand bar outside the mouth is gone), 1.3 m along Nico's bay wall (?canalfan=0 = old).
- Swell (waves.js, boats.js): the long swell keeps a share near shore (~±4 cm in the canal, ~±20 cm 80 m out) and the
  drawn swell is on all the time, not only from a boat; physics (boats, swimmers, cars in water) samples the same
  function. ?bayswell=0 / ?swellalways=0 = old.
- Nico's skiff: afloat in the now-deep slip she settled bow-up at 30 degrees; slip moved 0.6 m off the platform and the
  mooring keeps her level (measured 5-8 degrees bob).
- 0 console errors in the final runs.

- Canal end (coordinator review): the ocean shader read the canal as shallow (its blurred ground-height estimate saw the
  bank tops; the shore field says land there), so it drew contour rings, jagged foam and patches. ocean.js now takes a
  dredged-channel box (uDredgeA / B, set by canal.js, ?canalocean=0 = off): inside the walls the water depth is the true
  bed depth and there is no shore foam; the canal's seabed gets one even silty-sand color. The end is now an even teal
  canal like the rest (wafter_canalend.jpg).

Still rough: The swell being always
on costs one ~90k-vertex grid draw per ocean pass: worth a look in the lead's FPS bench. Not tested in the Mac app.

## "60 FPS" mode: new default graphics preset (Nov 22 evening, perf agent)

What works: Settings → Graphics → Preset now has **60 FPS** (default; High / Extra High unchanged and selectable). It
draws and simulates less: city near tiles 260 m (mid 1,150 m, far skyline unchanged), LOD bias 1.3, shorter shadow
ranges and slower static shadow refresh, set pieces as far proxies from 420 m, vegetation without the LOD1 band and
impostors to 1 km, 125 people, 28 % less traffic, 6 lights per shader, no MSAA (TAA as before). Internal resolution is
the same as High. Old default: `?perf60=0`; each cut has its own flag (list in `docs/v2/reports/perf_60fps_plan.md`,
"60 FPS mode"). Code: `src/render/perf60.js` (+ hooks in quality, lodBias, detailCull, perfGuards, stream, city,
environment, vehicles, countryside, settings).

Numbers (app, full route, machine load 7-10): High → 60 FPS p50: downtown 50 → 41.7, night 58 → 41.7, chase 41.7 →
33.3, interior 33 → 25, brickell 25 → 25, glades 17 → 18, keys 67 → 67 (before MSAA off / LOD1 skip / lights; with MSAA
off a downtown / Keys run reached 25 / 33 ms, a repeat 43 / 50: runs are noisy). Draws -8 to -18 %.
**60 fps is not reached** in downtown, night, chase, Keys (33-42 ms): the CPU is still 24-32 ms a frame (render
submission 15-17, streaming 7-9, physics 3-6). Shots: `docs/v2/shots/perf60_nov22/` (same game, no missing objects;
differences are weather and people). 0 console errors headless. A final clean bench of the last build is still owed:
the bench app was closed by something outside the game five times at load 45-52 (an old control build too).
Commits: f68f2ec46, ba6995df3, f102a95ed, 2a18956df, 81934870b, plus this doc commit.

## QA sweep: people (cops and NPCs), Nov 22 evening
Report: `docs/v2/reports/qa_nov22_people.md` (shots `docs/v2/shots/qa_nov22/people/`, driver
`node tools/v2/qa_nov22/people_run.mjs street|police|copfire|combat|seatpanic --port <dev port>`). Found 9, fixed 3:
- 8faee072 officers no longer shoot through car bodies (`?copcarlos=0` = before); cruisers stop 8 m short of a player
  on foot instead of running him over / leaving him on the roof (`vehicles.js chaseDrive chaseArrive`, `?copstopshort=0`).
- 6ad843b7 seated people run from gunfire instead of cowering inside the chair (`?seatflee=0`).
Round 2 (6c75501d, 333c0aa6): officer deaths count against the player only when he caused them (`?copblame=0`);
cruisers route on the road graph to the road point nearest a suspect on foot and the officers get out there
(`?copnavnear=0`); the first car of a call starts 70-130 m out (1 star: first car 15-18 s, was ~28 s; `?copfirst=0`);
furniture sitters sit more upright (`?sitrecline=old`). The sunk talkers were collider streaming (not reproduced).
Left: the original officer killer is unidentified, walkers brushing pole bases. 0 console errors in every run.

## QA sweep: stores (Nov 22 evening)
Report: `docs/v2/reports/qa_nov22_stores.md` (16 found, 8 fixed, 8 left). Fixed: missing ceiling tile holes, graffiti
floating in shop windows (tilebuild), seated guests clipping on sofas, unreadable lobby neon and overflowing bank names,
beer promo in pharmacies, clothing posters on every non-clothing store window, the unlit dark barber variant. Left: flat
boutique clothes and the dark shoe store (files owned by another agent), bank lobby without tellers, no casino / garage
interior. Tools: `tools/v2/interiors/qa_sweep.mjs`, `qa_walkin.mjs`, `qa_doorprobe.mjs`.

## Draw merge for 60 FPS (Nov 22 night, perf agent J)
- Library buildings draw one InstancedMesh per part instead of one per part per 1.5 km cell (`src/world/miami/bldmodels.js`,
  `?bldcells=0` = old). Main-camera draws: downtown 607 → 538, night 622 → 588, Keys 730 → 704. Same-camera shots
  match (`docs/v2/shots/perf_nov22J/`), 0 console errors. Commit 4c3245aae.
- Census of what is left (`tools/v2/perf/poolmats_nov22.mjs`): at the Keys ~296 of ~700 draws are vegetation (258 materials,
  136 maps); getting under ~350 needs the vegetation texture-array merge described in `docs/v2/reports/perf_60fps_plan.md`
  ("Draw merge pass"). Not started; streaming job splitting (job 2) not started either.
- Untextured library-building parts (satellite dishes, roof tanks, fire escapes ...) drawn as one BatchedMesh per shader
  variant (`src/world/miami/libBatch.js`, `?libbatch=0` = old): library draws downtown 68 → 54; rooftop day / night
  shots match. Commit 4fc2a0e5d.
- Vegetation impostor merge (texture arrays): designed in the plan doc, not built (stopped for time).
- No app bench run (the lead runs the final one).
Round 2 (stores): clothes store rails full of draped shirts / jackets / pants with striped and plaid cloth on the
user's rolling rail; shoe store lit with LED strips and fuller shelves; banks get a teller line (glass bays, deal trays,
queue ropes, ATMs, banker's desk); barber wash stations under a mirror and a styling island; awnings block the follow
camera; a payday clerk in free roam (none during missions). Report updated: 16 found, 14 fixed, 2 left.

## QA sweep: roads and air (Nov 22 evening)
Reports: `docs/v2/reports/qa_nov22_roads.md` (8 findings, 0 fixed) and `docs/v2/reports/qa_nov22_air.md` (9 findings,
3 fixed). Console errors 0 in every run.
- Fixed: the air station gate's code-built box sandbags are now the library sandbag-wall model (`?gatebags=0` = old);
  the flying throttle bar moved to the right (it ran through the radio feed and the vehicle card); the area card sits
  above the ALT / THR line while flying. Stolen F-22 taxi + takeoff verified (`tools/v2/airport/w7.mjs --only jet`,
  repaired: it no longer found the jets).
- Worst left: Lake Okeechobee (CR 78) and the sea off Key West show hard straight-edged / stair-stepped shallow-water
  patches next to the road and from every plane (under-water terrain on the 11 m map raster vs the ocean shader's
  stand-in floor) -- for the water owner. Harness: `tools/v2/qa_nov21/n22roads.steps.mjs` (drives, `N22_AREAS`) and
  `n22look.steps.mjs` (fixed cameras, `N22_SPOTS`). Not driven yet: Little Havana, South Beach, Edgewater, Key Largo,
  Fort Myers, Everglades roads.
Round 3 (stores): garments with volume and sleeves, thicker folded stacks; shoe store try-on area with upholstered
benches, stools, foot measure, rug and a display table; the bank name reads cleanly (no columns, glass to 2.0 m).
- Round 2 (roads / air): the air station gate checkpoint now builds first (complete 3 s after arrival, no bare booth);
  the Black Hawk "door figure" was the teleported player; the Homestead fallen sign / fire was the harness car. The
  Okeechobee / Key West stair-step shallows are in the shoreline data itself (11 m map pixels), not the land base or the
  water shader: needs a smoothed shore in the map build. Not fixed (time): Brickell crosswalks, Marathon edge strip,
  Naples station items. Drives added: Little Havana, South Beach, Edgewater (clean).

## Roads QA round 3 (fixes)

- Brickell big junction crosswalks (R2): junctions with a trunk leg (US 1) got no crosswalks at all; now only motorway
  junctions go without, so urban trunk junctions citywide get them. Re-shot: ladders on all legs.
- Marathon dark strip (R4): the elevated-road fill slope (r4-shoreland berm) was dark soil / turf; in the Keys it is now
  sand. Re-driven: blends in.
- Naples station (R7/R8): smear and lone barrier not reproduced without the harness car (crash leftovers); the POLICE
  lettering now sits clear of the parapet band.
- Key Largo, Snake, Sawgrass, Janes driven: Key Largo clean. Everglades: cypress foliage streaks only while moving (motion
  / temporal post on foliage; static view clean), not changed. The three Everglades roads are 6-7 m decks end to end.
- Report: docs/v2/reports/qa_nov22_roads.md (round 3).

## Mari's arms (walk / run / idle)

- User: "when she's just walking her arms are way too wide and rounded out ... bent in the middle weirdly". Cause: the
  shared Mixamo walk / run clips swing the upper arms 25 - 40 degrees out with the elbows bowed sideways (Nico has the
  same), her raised clavicles (shoulderLift 0.27) tilt the whole arm further out, and the relaxed-stance arm layer only
  runs standing still.
- Fix: new arms-in layer in src/player/nico/pose.js (`armsIn`, opt-in per hero; Mari only via mari/index.js): elbow
  turned to point back about the shoulder-hand line, upper arm rotated in to at most 10 degrees from vertical (front
  view; the forward / back swing untouched), hand kept 10 cm clear of the thigh axis. Off for aiming, punching, phone,
  driving, swimming and airborne (the existing `special` set); arm IK and gun holds still run after it.
- Measured (tools/v2/player/mari_arms.mjs): walk upper arm 28-30 -> 10 degrees out, elbow bow 5.4 -> 2.5 cm; run
  30-40 -> 11-18; idle 14 -> 11. Nico identical. Shots: docs/v2/shots/mari_arms_nov22/arms_{before,after}.jpg.
- Found, not changed: pose.js uses `smoothstep(x, hi, lo)` with reversed edges (three returns 0/1 steps then), so the
  idle relaxed-arm / feet layer never runs and the posture weight is 0.45 standing, 1.0 running. Fixing it would
  change Nico's look; left for a deliberate pass.

## Story loading screen (agent, Nov 22), commit 3fed6a6ee, flag `?storyload=0` = old flow (default on)
- **What:** New Game, Restart Story and a Continue into the intro keep the menu's loading screen (same art, bar, tips) up while the whole intro loads: Mari and Nico, all 28 intro cast people (models + clips, textures uploaded), the prison set (held for the whole Mari part so counselor2 needs no rebuild; hidden while she is in the city), the first scene's city tiles, every intro music cue and recorded line, and a shader warm-up (people templates + `compileSliced` over the scene, 15 s cap). The screen stays up until the first part's own setup and ready gate are through, so there is no long black before the first shot. Code: `src/story/storyLoad.js`, hooked in `frontend.v2.js` (`intoIntroLoaded`) and `story/index.js` (`installStoryLoad`).
- **Between parts:** the next 3 parts' cast is pinned against the crowd unloader (`game.peopleKeep`, `npc/people/cast.js`) and refilled in idle time; the next start gets a stream anchor (colliders). A start that still waits on black after 0.9 s shows one small LOADING card (pink bar, bottom left), gone when the picture is up.
- **Measured** (headless software GL, shared machine, much slower than the Mac app; `tools/v2/story/storyload_probe.mjs`, results in `docs/v2/shots/storyload/{before,after}.json`):
  - Enter on the menu -> first shot: before 33.7 s, of which 30.7 s plain black after the loading screen; after 49.8 s, all of it on the loading screen with a moving bar (the up-front load is bigger on purpose), the last 10.8 s the opening's own setup under the screen.
  - Waits on black at intro starts: prisonCell 3.2 s -> 2.6 s, prisonWalk 9.9 s -> 4.2 s (before: counselor1 5.9 s; not reached in the after run). Any remaining wait shows the card instead of plain black.
- **Rough / not done:** the after run's console errors were not captured (the run hit its time limit before the final read; the probe now saves them as it goes), so re-run `SL_PORT=<port> perl -e 'alarm shift; exec @ARGV' 800 node tools/v2/story/storyload_probe.mjs --tag after2` once to confirm 0 errors. Sets outside the prison (robbery block, swamp camp, marina) and near-detail tiles at far-away starts are not prebuilt (the streamer only builds near detail around the camera/player); only colliders there are anchored ahead. Not checked in the Mac app.

## Prison run, no title cards, one-line subtitles (agent, Nov 22 evening)

- **Prison walk breakout** (`src/story/missions/lib/intro2Breakout.js`, wired in `intro2.prisonWalk.js`; `?prisonrun=0` = off).
  Straying more than ~7 m from Officer Pratt (back to the cell, off down the corridor) gets a warning, then a chase. Every
  cell door along the corridor and the west gate has an E prompt ("Try the door" / "Try the gate"): locked, a rattle and
  a line from Mari, and Pratt comes running. About 9 s into a chase the block buzzer sounds (synth) and two officers (p63,
  p73) come in, one through the office door and one from the gate. Whoever reaches her takes her down with the police
  tackle's ragdoll fall. Once she is up, the escort cutscene `prisonWalk.escort` shows two officers walking her to the
  counselor's door (reusing Pratt's recorded lines), and the mission continues into intro2.counselor1. There is no fail
  state: the officers get faster and reach farther the longer the chase lasts. The normal follow path is unchanged.
  Test: `node tools/v2/story/prison_run_test.mjs [--normal]`; shots in docs/v2/shots/prison_run_nov22/. 0 console errors.
  Rough: the new chase lines (Pratt's warning and shouts, "Officer", Tina) have no recordings, so they show as subtitles
  only. The counselor's lines are unchanged.
- **No mission title cards**: `runner.js` shows the start banner only for a mission with `titleOnBlack` (the opening's
  SOUTHLINE card). "Early Release", "The Walk" and the others are gone from every mission.
- **Subtitles always one line** (`src/story/ui.js` `oneLineParts`, also `src/activities/common.js`): the box is 92vw and
  nowrap. A long line is set smaller first (down to 18 px). If it still doesn't fit, it splits at sentence or clause
  punctuation (or between words) into one-line parts shown one after another, each timed by its share of the text over
  the clip (or the voice recording's length). This covers cutscenes, ctx.say, phone calls through subtitle() and activity
  lines.

## Mari's flashback play-test fixes (robbery / escape / arrest)
- Music: intro score only in cutscenes; every intro scene cue fades out with its scene (robbery.cafe, robbery.police,
  the new escape.climb, Nico's scenes); gameplay steps stop the score (src/audio/score.v2.js).
- Fail card: freeing the mouse no longer opens the pause menu (map + "The map opens once..." showed through); no
  leftover subtitle; caught fails show the BUSTED card (busted.png) (src/story/ui.js, runner `run.busted`).
- Caught is the story: `fail.caught: { into: 'intro2.arrest' }` (runner caughtInto) on robbery + escape: cuffed ->
  police stand down under black -> arrest scene. Flashback: `game.police.nonLethal` (no shots), `game.storyNoDeath`
  (lethal damage leaves 25 HP), `police.deployAt = 26` (officers get out down the street), `police.footMinDist = 90`.
  Measured: no unit within 45 m in the first 6 s of the escape.
- Fire escape: a 6.4 s climb cutscene (escape.climb), control on the roof of No. 5955 (steps: alley, climb, roofs...).
- Cash bag hangs from her fist by the handle (robberyFx carryBag, scene object + per-frame updater with swing).
- Pistol drawn when she leaves the cafe. Idling street people within 45 m of the shop/cafe are sent away;
  `game.pickups.quiet(x, z, r)` hides pickups around the block.
- Doors (all V2 interiors): each leaf has a collider that follows it (off only while it swings shut); sense 1.6 m.
- Verified headless: robbery start -> door -> hold-up -> bag; escape start -> climb -> roof -> forced cuff -> arrest
  scene; busted card; 0 console errors. Not filmed: a real taser/tackle chase end to end.

## Falls, landings, get-ups, fall gore, seat falls (player/NPC animation agent)

- **Falls by height (Nico and Mari, `src/player/ragdoll.v2.js`):**
  - under 2.3 m the knees absorb it (footIK);
  - 2.3 to 5.5 m: the captured hard landing (Quaternius Jump_Land), or the landing roll (Quaternius Roll) when moving faster than 2.6 m/s; a little damage past 3.5 m;
  - over 5.5 m: a ragdoll with no joint breaks on a fall you survive, then the captured face-up get-up (LayToIdle, about 1.7 s) or the prone push-up (about 1.9 s), blended from the lying pose.
  - `?falls=old` gives the Nov 21 behavior.
- **Gore (`gore.js`, `ragdollApi.js`, `audio.js`):**
  - the bone crack and open-fracture blood only play for cars, trains, explosions and gunfire;
  - falls, shoves, tackles and punches break quietly, with no graze and no fatal-hit layer when you survive;
  - a heavy blow to the head, or one doing 30+ damage, squirts a little blood.
- **Seat falls (legacy interiors, `legacy/manager.js`):**
  - a guest whose chair or stool tips over or slides more than 0.3 m falls as a ragdoll;
  - they cry out, get up through a get-up animation and hurry out;
  - `?seatfall=0` gives the old stand-up.
- **Loose seats in V2 interiors (`src/world/interiors/looseSeats.js`):**
  - dining chairs and bar or counter stools (cafe, restaurant, bar, venue counters) are their own part with a light dynamic body;
  - the body is asleep until bumped (no physics cost when idle) and slides on the floor plane only;
  - a guest sitting on one falls when it's shoved more than 0.3 m, gets up and flees (peds ragdoll and get-up);
  - seats are drawn in the store's merged meshes; a seat becomes its own drawn piece only after it moves, so idle seats cost nothing;
  - checked at Café Colada (`r14_looseseat.jpg`); same-session A/B with `tools/v2/npcs/looseseat-perf.mjs`: draws off 548 and 537, on 542 and 558; frame time off 24.8 and 32.5 ms, on 29.8 and 21.0 ms (the second page load was slower whichever mode ran second);
  - `?looseseats=0` gives the old behavior.
- **Evidence:** `docs/v2/shots/falls_nov22/r3_*.jpg`, made with `tools/v2/player/falls-shots.mjs` and `tools/v2/npcs/seatfall-shots.mjs`. 0 console errors.
- **Rough:**
  - outdoor street cafe seating (`stripmall/cafe.js`, `dynProps` chairs) still has no seat falls;
  - V2 loose chairs slide and turn on the floor but never tip over;
  - legacy guests mostly use the procedural back or prone get-up (their rig has no captured LayToIdle);
  - the 3 m landing and the roll were checked on Nico only; Mari uses the same code and clips but wasn't filmed.

## Streets play-test fixes: lamps, lot grass, lot lines, hospital ground, curbs, plates, load pop-in (streets agent)
Commits 8f68a7789, 587397d7f, daf4873e7, 32676390c. Shots: `docs/v2/shots/ground/st_before_*` / `st_after_*` /
`st_after2_*` / `st_curb_*` (tool: `node tools/v2/ground/gshots.mjs --set X --spots tools/v2/streets/spots.json`). 0 console errors in every run.
- **Lamp posts:** the city's curb / median lamps are now the user's Street Lamp Set 1 (curved single / twin arm on a square cast
  base, 7.6 m, near-black satin) instead of the Road 7 tube on a concrete plinth (`tools/v2/streets/build_lamps.sh`). Other
  street furniture was already library (benches, bins, hydrants, meters, carts, patio sets, bike racks); only the tree-pit
  grates and dunes are code-built.
- **Grass on the parking lot:** it was the MoneyShift strip mall's own weed cards in the lot joints; off (`?lotweeds=1` = back).
- **Lot lines flicker:** the strip mall lot asphalt and its paint sat on weaker polygon offsets than the city sidewalk slab under
  them; now on the depth-ladder rungs (asphalt -14 / -1.75, paint and yellow curbs -21 / -2.25).
- **Hospital forecourt:** stall / lane stripes were drawn under the asphalt at range (now visible), and the lot asphalt (hospital
  forecourt, ER lane, police station cruiser lot) had no collider, so feet and parked cruisers' tires stood 6-10 cm under it.
  Slab colliders at the drawn height (player measured at 0.11 m = drawn top).
- **Curbs:** a cruiser placed half on the sidewalk rides up on the curb (rear shot); street curbs were fine, the sunk tires were
  the station lot above.
- **Plates:** police cruiser rear plate is centered in the recess; the Nov 22 plate sheet shows every library car's plate on the body.
- **Load pop-in:** `game.city.streamer.nearRingReady(x, z, { r: 220, maxMs, renderer: game.renderer })` -> Promise
  `{ ready, ms, jobs, textures }`, flag `game.city.streamer.nearRing.ready`. Waits for near builds, queued jobs and road /
  sidewalk textures (uploaded) in the ring. `readyAround(x, z, 220)` stayed false for 30 s at the robbery block (nearR / collider
  reach smaller than 220), so loads relying on it just ran their cap. The story loading screen should await nearRingReady.
- **Still rough:** feet / foot IK were not changed (IK error measured 1.5 mm on the street and the hospital lot; the remaining
  "feet through the ground" is likely the depth-ladder slope pull at range). Not checked: other strip-mall-like set lots citywide.

## Opening cinematic: a film, not stills (intro2.opening, Nov 22 night)

- Street part of `opening.meet` (src/story/missions/intro2.opening.js + new src/story/missions/lib/openingFx.js):
  falling rain lit by the streetlight and the police lights (the weather's own streaks read black at night), splash rings
  on the wet asphalt, two rotating red/blue beams from the parked cruiser's light bar with haze shafts that sweep the
  street, cars and buildings, a mist cone under the streetlight, a second cruiser rolling in toward the camera through the
  first shot (kinematic, on rails), stronger red/blue strobe on faces, rain drops on the lens in the two handheld
  close-ups, a typed "LITTLE HAVANA, MIAMI / 11:36 PM" card, a little more bloom and grain for the street.
- Every shot moves: low push-in with a rack from the police lights to the pair, over-the-shoulder push with a rack from
  Nico to Mari for her answer, handheld close-ups, a slider along the car for the two-shot, the crane out. Shot
  boundaries unchanged (Brown Plains still lands on the two-shot at 22.7 s, score.v2.js untouched).
- Performance: breathing, head drift, nods and jaw rhythm on each speaker's lines, Mari glancing up the street at the lights.
- Sound design (ambience bus, under the lines and score): close and far rain beds, city bed, two thunder rolls (the second
  on the Brown Plains cut), the cruiser's siren arriving, police radio chatter with key clicks, a dog, a distant siren and a
  passing siren panned left to right, wet footsteps, car door open/close and the engine idle on "Get in".
- cutscene.js: shots pass `focus1` (rack focus) and `roll`; the "Hold Enter to skip" prompt shows only for the first 4 s
  and while held (was on screen for the whole film).
- Verified: tools/v2/story/opening_film.mjs films the scene headless (~10 fps of scene time, slowed 3x) and builds
  docs/v2/shots/opening_nov22/sheet.jpg; 0 console errors. Rough: the over-the-shoulder onto Mari has a bright flat wall
  behind her (the ambulance bay), the reverse on Nico stays fairly flat-lit; sound mix not heard (headless is muted).
- **Update Nov 23 (story loading agent):** re-run with 0 console errors (`docs/v2/shots/storyload/after2.json`): menu -> first shot 35.9 s, all on the loading screen (load breakdown: cast 5.9 s, prison 2.4 s, streets 12.2 s, shaders 3.0 s); waits on black: opening setup 10.5 s (under the screen), prisonCell 2.5 s, prisonWalk 4.1 s, counselor1 3.8 s (before 5.9 s). The save/Continue check `freeroam_save.mjs` PASSES on HEAD; it could not be made to fail here. Hardening in 70b71d96a: a slow IndexedDB open at boot (over 2.5 s on a loaded machine) now waits for the same probe instead of falling back to an empty localStorage store, which would make the saves look gone.

## Seat tips and street cafe seat falls (Nov 23, player/NPC animation agent)
Commits d60ed90a4 and 44fff9d3f. Both on by default.
- **Tipping V2 loose chairs and stools (`src/world/interiors/looseSeats.js`, `?seattip=0` = the Nov 22 slide only):**
  - a light bump (under 2 m/s on the floor, a walk) only slides and turns the seat: a 1.2 m/s bump slid 0.47 m and stayed upright;
  - a hard hit (a run or sprint into it, a car, a shove) makes the same body a full rigid body:
    - gravity and all rotations, a box from the floor up;
    - the center of mass at seat height, a little to the back, with solid-box inertia;
    - friction 0.9, damping 1.2 / 1.0, CCD;
  - it gets a tipping spin of about 2.2 to 3.4 rad/s, just over what carries it past its legs, and keeps a third of its floor speed;
  - a 4.5 m/s hit laid a dining chair on its back (upY 0), 0.36 m from where it stood, asleep again;
  - whoever sat on a tipped seat falls right away;
  - the first try flipped chairs fully upside down: the center of mass was given in the body frame but Rapier reads it in the collider frame (so it sat above the chair), now fixed.
- **Street cafe seat falls (`dynamicProps.v2.js`, `peds.js`, one tag in `tilebuild.js`; `?cafefall=0` = nobody sits there):**
  - people sit on the upright, unmoved sidewalk cafe chairs as bench spots, with their capsule off. These are tilebuild's `work` props whose library part is `chair`, now tagged `part`;
  - a chair knocked more than 0.3 m, or tipped past 35 degrees, drops its sitter through the indoor code (`seatFall`): ragdoll at 0.16 s, get-up at 7.1 s, flee at 9.7 s;
  - the strip mall cafe (`stripmall/cafe.js`) chairs are static decor with no collider and nobody sits on them, so they are not covered.
- **Evidence:** `docs/v2/shots/falls_nov22/r5_tip.jpg` and `r5_tip_rest.jpg` (the chair tips and lies on its back) and `r3_cafefall.jpg` (a guest at Salsa Shack falls, lies, gets up and leaves). All made with `tools/v2/npcs/seattip-shots.mjs --part tip|cafe|perf`. 0 console errors in every run.
- **Idle cost** (Café Colada, same session, 0 awake bodies):
  - off first: off 521 draws, 25.4 ms; on 508 draws, 46.4 ms;
  - on first: on 525 draws, 26.0 ms; off 511 draws, 30.1 ms;
  - draws are unchanged; the frame time follows load order (the second page load is slower), not the flag.
- **Rough:**
  - bullets don't tip seats (about 0.3 m/s from a bullet, under the tip speed);
  - the tip threshold was checked with set velocities, not a real sprint through the character controller;
  - a street cafe sitter uses the bench sitting pose.
## physq: Rapier "recursive use of an object" panic (QA #14)
- **Cause:** not true re-entrancy (world.step has no JS callbacks here). A Rapier call panicked inside wasm, most often a method on a body / collider that was already removed (a boat, car or prop removed while some code still held it). The panic was caught by a try/catch somewhere, but wasm had left the body / collider set borrowed, so every later call (boats, fx, the step) threw "recursive use..." and physics died. Shown in Node: with `?physq=0`, one caught `translation()` on a removed body makes the next `updateSceneQueries()` throw "recursive use".
- **Fix:** `src/physics/rapierSafe.js` (installed in `src/main.js` right after the world is created; `?physq=0` = old). `removeRigidBody` / `removeCollider` mark the JS objects dead. Later calls on them are skipped and return a harmless value. `createCollider` / joints on a dead body, character-controller moves of a dead collider, vehicle updates of a dead chassis and NaN / Infinity poses are also skipped. Each skip is logged once as a `[physq]` warning with the caller's stack. Query callbacks can no longer throw through wasm. Removals during a query are deferred until it returns, and creates during a query are refused. The first Rapier exception is logged once with its stack. Counters: `game.physq`.
- **Verified (headless, port 5231):** `tools/v2/physics/physq_check.mjs` boots the game, runs the poisoning calls, then spawns and removes 12 boats between frames. Result: 0 console errors, `physicsDead` empty, the player body still reads, 12/12 boats made and removed. No `[physq]` skips came from game code during boot or the boat churn. Report: `docs/v2/reports/physq-on.json`.
- **Still open:** the original culprit in the intro (switchNico -> smuggling) was not reproduced. The intro2 chain was not re-run. If a stale-object call happens there now, it shows up as a `[physq] ... on a removed object: skipped` warning with a stack instead of killing physics. Rebuilding a poisoned world was not added; the guard prevents the poisoning instead.
