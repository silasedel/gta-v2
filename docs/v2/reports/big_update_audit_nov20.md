# Big update audit, Nov 20: is everything in the plan built?

Read-only check of every plan sheet against the code on `stage-1` (HEAD 4f5e610d). Static analysis only: no browser, no game run.
Sources: `docs/v2/plan/BIG_UPDATE_PLAN.md` (§12-14 win over older text), `STORY_START_PLAN.md`, `INTRO_V2_PLAN.md`,
`STORY_INTRO_SCRIPT.md`, `MISSION_SCHOOL_ABANDONED_CLASSROOM.md`, `DISTRACTION_FIRE_ALARM.md`, `NEXT_AFTER_RESET.md`,
`PLAN_NOV18.md`, `MORNING_NOV18.md`, `nov19_playtest.md`, `docs/v2/briefs/STAGE_1-4`, `NEXT_DAD_missions.md`,
`NEXT_FRIEND_*.md`, `OVERNIGHT_NOV19_FRIEND.md`, `STATUS_stage1.md`, `STATUS_friend_nov20.md`, `docs/v2/reports/bugs_nov20.md`.

**Status rules:** DONE = implemented and reachable by a player (loaded through the `*.v2.js` glob or `main.js`, has a trigger,
not behind an off-by-default flag). PARTIAL = something real exists but a planned part is missing or switched off.
MISSING = no implementation. UNKNOWN = can't be decided without playing it.
"DONE" here means "built and wired", not "the user approved it in the Mac app". Almost nothing has that approval yet.

**Short answer:** no. The 14-mission intro is built and wired, and so are most of the sandbox systems (police, shops you can buy in,
side jobs, vehicles, weather). Almost none of the missions after the intro exist. That covers the three optional missions
(Weapon Purchase, Collecting Money, Diving Job), the "steady stream of small missions", car-theft orders, the school mission and
the casino heist (the heist has no interior, no prep missions and no finale).

**Scope conflict to settle with the user:** §13 and §14 keep a casino heist, but commit 734bfaac (Nov 19) and STORY_START_PLAN E4
say "no big bank or casino heist; drop it; many small missions instead". The list below treats the heist as optional and the
small missions as the priority, following the newer decision. Separately, §13 says "no collectibles", but the game has
"Southline Shells" collectibles (`src/gameplay/activities.js`).

## 1. Summary by plan area

| Area | DONE | PARTIAL | MISSING | UNKNOWN |
|---|---|---|---|---|
| A. Missions, story, heist (§7, §13, §14, STORY_START, INTRO_V2) | 4 | 3 | 9 | 0 |
| B. Side jobs, activities, street events | 7 | 3 | 2 | 0 |
| C. Police, wanted, crime | 8 | 3 | 2 | 0 |
| D. Shops, interiors, NPC interaction | 6 | 6 | 2 | 0 |
| E. Vehicles, water, air, radio | 8 | 4 | 5 | 2 |
| F. Weapons, combat, other §6c features | 7 | 3 | 5 | 0 |
| G. Rendering, map, roads, house, HUD | 9 | 8 | 1 | 1 |
| H. Known bugs (§8, Nov 18-19 playtests) | 8 | 9 | 1 | 3 |
| I. Nov 19 playtest work streams W1-W7 | 5 | 2 | 0 | 0 |
| **Total (136 items)** | **62** | **41** | **27** | **6** |

Missions (area A) is the weakest area: 9 of 16 items are missing.

## 2. Full checklist

### A. Missions, story and heist (plan §7, §13 Missions, §14, STORY_START_PLAN, INTRO_V2_PLAN, NEXT_DAD_missions, NEXT_FRIEND_gameplay, school and fire-alarm sheets)
| Status | Item | Evidence | What's missing |
|---|---|---|---|
| DONE | Story framework: state, mission runner, checkpoints, fail and retry, Mission Passed, autosave, Continue, skip with flags (Phase A1) | `src/story/index.js`, `runner.js`, `state.js`; loaded by `src/story/story.v2.js` (order 940, auto-glob) | — |
| DONE | Cutscene sequencer with hold-to-skip (A2) | `src/story/cutscene.js`, `ui.js` | — |
| DONE | Main menu: Play / Free Roam / Restart Story (A3) | `src/ui/menu/frontend.v2.js:342-360` | Multiplayer button only opens a "Coming soon" card (`:542`) |
| DONE | Intro v2, 14 missions in order (Mari: opening, cell, walk, counselor, robbery, escape, arrest, counselor 2; Nico: switch, smuggling, packages, swamp, seaplane, home) | `src/story/intro.js`, `src/story/missions/intro2.*.js`; Play starts it (`INTRO_ON` default on, `frontend.v2.js:344`); full chain passed 3x (`docs/v2/reports/intro2-play-chain4/6/7.json`) | Not judged by the user in the Mac app yet; cell bunk and toilet-sink still code-built; opening tee is a tint (STATUS_friend_nov20 "Still open" 4) |
| PARTIAL | B5 Free-roam unlock: arrival, Vale's call, notice, **mission markers on the map** | `intro2.home.js:113-138` (call, notice, unlock) | There are no post-intro story missions, so no markers appear after the intro |
| MISSING | C1 Weapon Purchase mission (gun store, buy, ambush) | no file in `src/story/missions/` | Whole mission |
| MISSING | C2 Collecting Money mission (chase the owner, collect) | no file; nearest thing is the "Debt collection" side job (`src/jobs/jobs.v2.js:164`) | Story mission version |
| MISSING | C3 Diving Job (shipwreck, oxygen timer, cargo) | no file; dive props listed in `src/story/props.js` only | Whole mission |
| MISSING | E4 "steady stream of short, varied missions" (deliveries, repo, chases, boat runs, escorts, races) on the story framework | only `_test.js` besides intro2 | Every mission |
| MISSING | Story arc of 8-12 Nico missions after the intro (§7; ~6 story missions in NEXT_DAD) | none | Every mission (note: §12 says "no long story chain", so a short arc is the most this needs) |
| MISSING | Casino heist: Prep 1 case the floor, Prep 2 getaway, Finale with 3 distractions, vault window, duffel, dock escape (§13, §14, STAGE_4 job 4) | `grep -ri heist src` finds only economy labels; casino exists only as an exterior model (`src/world/miami/bldmodels.js:551`) | Everything. **Conflict:** commit 734bfaac (Nov 19) "Plan: no big heist (many small missions instead)" and STORY_START_PLAN E4 drop it; §14 still describes it. Needs the user's call |
| MISSING | Casino interior (floor, slots, roulette, cage, staff corridor, security room, vault, loading dock) | no `src/world/interiors/types/casino.js` | Whole interior |
| MISSING | Fire alarm pull station distraction | no code (only a brand string) | Pull, evacuation, fire truck, `false_alarm` crime |
| MISSING | School mission "The Abandoned Classroom" | site record only (`public/assets/world/layout.json` setpieces[2] `school`); no building, no mission | School building with schedule, suspicion, door locks, mission |
| PARTIAL | Second protagonist Mari, switching, phone contacts and calls (Phase F1, F2) | `src/player/characters.v2.js` (hold O wheel, sky cut, follower call), `src/ui/phone/storyCalls.js` (Vale, Dex, Lou, Cisco) | F3 "her missions" outside the intro: none |
| PARTIAL | Multiplayer + proximity voice (Phase D) | `src/net/mp.v2.js` (only with `?mp=` URL), `server/server.js`, `server/room.js` | Host/Join menu, room codes, WebRTC voice (no RTCPeerConnection anywhere), cloud deploy config |

### B. Side jobs, activities and street events (§7, §12, §13, STAGE_4 job 2)
| Status | Item | Evidence | What's missing |
|---|---|---|---|
| DONE | Taxi fares | `src/gameplay/activities.js:291`, J menu (`:1148`, binding `src/ui/input/bindings.js:46`) | — |
| DONE | Bounty targets (alive pays more) | `activities.js:840` | — |
| DONE | Delivery jobs | `activities.js:398` (J menu) and parcel run on the K job board (`src/jobs/jobs.v2.js:116`, also in phone Work app `src/ui/phone/apps/work.js`) | — |
| DONE | Street races | `activities.js:550`, race flags on big roads (`:1170`) | — |
| MISSING | Car theft orders (§13 side job) | no code (`grep "theft order"` empty) | Order board, target car, drop-off, payout |
| MISSING | Boat races | only a phone text and an economy label | Whole activity |
| PARTIAL | Wanted-level challenges | "Hit list: rob a marked store, then lose the heat" (`activities.js:696`) | Only one variant; depends on store robbery (see D) |
| DONE | Armored truck intercept | `activities.js` REG `armored` | — |
| DONE | Debt collection, shop protection side jobs | `src/jobs/jobs.v2.js:164`, `:258` (K board, phone Work app) | — |
| DONE | Random street events: muggings, chases, breakdowns, racers | `src/gameplay/world.js:385-720` | — |
| PARTIAL | Property and business income | `src/gameplay/business/business.v2.js`, `src/systems/business.js` | §12 put "owning a business" out of scope; fine as is |
| PARTIAL | Collectibles ("Southline Shells") exist | `activities.js` shell tick | §13 says "No collectibles, secrets or easter eggs": conflicts with the plan; remove or ask |

### C. Police, wanted and crime (§6, §6c, §12, §13, STAGE_3 job 4, E1)
| Status | Item | Evidence | What's missing |
|---|---|---|---|
| DONE | Six-star wanted state machine, HUD stars driven by it | `src/gameplay/wantedCore.js`, `src/ui/hud/corner.js` | — |
| DONE | Escalation: helicopter 3+, spike strips at roadblocks, SWAT 4+, star 6 second heli + statewide bounty | `src/gameplay/police/response.js:1-5`, `law.js:124` bounty | — |
| MISSING | Military response at 5 stars (GTA V scale, §12 round 3) | only inside the air-base stealth zone (`src/gameplay/stealth/zone.js:624`) | Military units in general pursuit at 5 |
| DONE | Witnesses report crimes; security cameras; speed and red-light cameras (dense core only) | `src/gameplay/wantedSense.js:732-960`, `evidence.js` | — |
| DONE | Police remember face, clothes and vehicle; vehicle swap helps escape | `src/gameplay/evidence.js`, `wantedSense.js:291` | — |
| PARTIAL | Mask hides your face; hat as a simple toggle (§12 round 3) | sensing supports `masked` (`wantedCore.js:218`, `wantedSense.js:109-121`) | No wearable mask or hat toggle in the wardrobe/items, so the player cannot be masked |
| DONE | No chase without a known crime; steady gun grips; search last known position | 44e586b6, 37cd4e5c | — |
| DONE | Arrest (Busted) and death (WASTED) outcomes with respawn | `src/gameplay/gameplay.js:503-560`, `src/ui/hud.js:307` | — |
| PARTIAL | Short jail scene after arrest (STAGE_3, §13 "jail scenario") | respawn at precinct with a notice (`gameplay.js:543-558`) | No jail scene; no city police-station / jail interior |
| MISSING | Play the user's death sound `public/assets/audio/sfx/southline_death.mp3` on death (STAGE_3 job 4) | the file is not referenced anywhere in `src/` (only a perf test tool) | Hook it to `playerDied` |
| PARTIAL | Police motorcycles, K9 | K9 model and radio lines exist (`police/modelsAir.js:615`, `radio.js:116`) | Motorcycles not found; K9 rig still on the Nov 18 open list |
| DONE | Police air units (no news choppers) | `response.js` Skywatch | — |
| DONE | Wanted star animation: gain flash, search pulse, fade on loss | `src/ui/hud/corner.css:47-110` | — |

### D. Shops, interiors and NPC interaction (§6, §6c, §12, §13, STAGE_2 jobs 2 and 4, STAGE_4 job 1)
| Status | Item | Evidence | What's missing |
|---|---|---|---|
| DONE | Enterable shop interiors with staff and shoppers: convenience/gas/pharmacy, grocery, liquor, pawn, gun shop, barber (walk-in), fast food, restaurant, cafe, bar, nightclub, boutique/clothing, hotel/office/bank lobbies | `src/world/interiors/types/*.js` (15 types, eager glob in `interiors/index.js`), people via `venuePeople.js:58-73` | Interiors README "Not finished" list (stairs, elevators, upper floors) |
| DONE | Buy in shops: take item, pay cash or card, eat/drink, shoplifting as a crime | `src/world/interiors/interact.js:1-3, 202` | — |
| PARTIAL | Rob a store: threaten the clerk, cash, alarm, police (§12, STAGE_4 job 1) | full robbery only in the legacy v1 manager (`interiors/legacy/manager.js:2225-2792`) | The V2 shop types that now claim almost every storefront (convenience, liquor, pharmacy, grocery, pawn, gun, clothing, food) have no gunpoint robbery; only `robbedUntil` bookkeeping (`engine.js:239, 828`) |
| PARTIAL | Required shoe store (enterable, shoes bought or stolen and kept at home) | `boutique.js` has a shoe-store variant for `kind` `shoes` (`:144-166`) | No storefront on the current map has kind `shoes` (`public/assets/miami/b20261119-010725/spots.json`: 0 of 4,543), so no shoe store exists in game; no "keep shoes at home" shelf |
| PARTIAL | Gun store sells weapons (C1 needs it) | legacy gun purchase (`legacy/manager.js:2335`); V2 gunshop says "buying works through the counter" (`fixtures/specialty.js:220`) | Confirm a weapon purchase UI in the V2 gun shop; none found in `interact.js` |
| MISSING | Police station interior and jail cells in the city (STAGE_2 job 2) | stations are dispatch points only (`src/gameplay/police/stations.js`) | Interiors |
| DONE | Dialogue wheel (friendly, rude, threaten, ask) with rough memory | `src/npc/talk.js:277, 497-512`, created in `src/npc/people.v2.js:2129` | "Trade" option from STAGE_2 not seen |
| PARTIAL | Side missions discovered through NPC conversations (§6c) | none in `talk.js` | Talk does not hand out jobs |
| PARTIAL | Smart NPCs: schedules, reactions, memory (E2) | reactions exist (flee, call 911: `talk.js:644-649`); smart walking is **off by default** (`people.v2.js:587-589`, `?pedsmart=1`) | Turn on after it is verified; daily schedules not found |
| DONE | 100+ unique people with roles and district casting | 200 `p*.glb` in `public/assets/npc/people/`, `src/npc/people/casting.js` | — |
| PARTIAL | Pedestrians sit, jog, talk, shop, walk dogs | sitting (`npc/furnitureSeat.js`), dogs and joggers (`npc/peds.js:6, 946`), shoppers (`venuePeople.js:220`) | Not verified together in one district |
| DONE | Safe house: save, sleep, TV, wardrobe at Nico's house | `src/world/setpieces/nicoHouse/parts/r8_70_interior.js:1556, 1934, 1969, 1995` | Item stash interaction not found in the r8 house |
| DONE | Clubs: licensed songs, crowds, bar, bouncer | nightclub type + `public/assets/audio/music/club_licensed/` (14 songs), yacht party bouncer | — |
| MISSING | Store-wide "one store system" API `game.stores.open(id)` (E3) | not defined anywhere | Only needed by planned missions |

### E. Vehicles (§6, §6c, §6d, §12, §13, STAGE_3 jobs 1-3, W2, W6)
| Status | Item | Evidence | What's missing |
|---|---|---|---|
| PARTIAL | ~100 car models (§13); ~60 in STAGE_3 | 65 car GLBs in `public/assets/vehicles/cars/` | ~35 more for the §13 target |
| DONE | Per-model real handling, top speed, sound; EV instant torque; exotics by district | 35ae948d (`src/vehicles/glb/perf.js`), 6b0448a5, 929ca042, 7e137dfb | — |
| DONE | Theft: smash a window, then hotwire minigame | `src/vehicles/ui/hotwire.js`, `vehicles.js:1204, 1426`, b0c00268 | — |
| PARTIAL | Security by car age/value (older easier, expensive better) | locks are random 40 % (`vehicles.js:2672, 3373`) | No age/value rule; no relay hack or key-fob path |
| MISSING | Car alarms and trackers | no vehicle alarm code (`grep tracker` empty) | Alarm on break-in by value, tracker that reports location |
| PARTIAL | Ownership / register a stolen car to keep it; garage | garage backend `src/systems/property.js:644-1035` (`register`, `store`, `impound`) | Nothing in game calls `game.garage.register`; no in-world garage or "keep this car" flow |
| MISSING | Cars left in the open reported stolen and found by police (§13) | none | Whole rule |
| MISSING | Fuel and EV charging (§6c) | none (gas pumps are decor) | Whole system |
| MISSING | Trunks that hold weapons and equipment; weapons stored in vehicles | generic containers exist (`src/systems/inventory.js:163`), never opened from a car | Trunk interaction |
| DONE | Carjacking (pull the driver out) and door-only entry | `src/gameplay/gameplay.js:388-432`, `atDriverDoor` (`:876`) | Opening door parts in the car pipeline (NEXT_AFTER_RESET 7) |
| DONE | Real damage: dents, glass, smoke, fire, parts off; burning wheels no longer glow | `src/vehicles/physics/impacts.js`, 81957168 | — |
| DONE | Boats, jet ski rental, yacht party (sneak aboard) | `src/activities/jetski/jetski.v2.js`, `src/activities/yacht/yachtParty.v2.js` | Jet ski purchase (only rental) |
| DONE | Helicopter (stealable at the Keys helipad), seaplane and small planes flyable | `src/world/airport/heli.v2.js`, `src/vehicles/air/air.v2.js` | — |
| MISSING | Airliners flyable (NEXT_AFTER_RESET 4) | `air.v2.js:6` "parked airliners ... not flyable" | Flight model for airliners |
| DONE | Military air base with fence climb, guards, cameras, jets, Humvees (W6) | 49182a81, dde44c59, `src/gameplay/stealth/zone.js` | — |
| DONE | Radio station bar with icons (W2) | 22cccedb, `src/vehicles/ui/radio.js` | — |
| PARTIAL | Several radio stations with the user's music-folder songs (§13, STAGE_4 job 3) | 3 streamed stations (latin, neon, lowtide), `src/audio/radio.js` | They play Kevin MacLeod CC BY tracks (`music/index.json`); the user's licensed songs (`club_licensed`) only play in clubs |
| UNKNOWN | Boat wave physics, driver seat, boats driving onto land (W2) | no commit found after Nov 19 | Needs an in-game check |
| UNKNOWN | Car mesh "diamonds", z-fighting layers, plain white interiors (W2) | no commit found | Needs an in-game check |

### F. Weapons, combat and other §6c features
| Status | Item | Evidence | What's missing |
|---|---|---|---|
| DONE | Pistols, shotguns, rifles, melee | `src/gameplay/weapons.js:31-547` (fist, knife, bat, crowbar, pistols, SMGs, rifles, shotguns, sniper, LMG, grenade, molotov) | Melee runs on a fallback (`weapons.js:2337`; `combat/melee.v2.js` named in the header never existed) |
| MISSING | Limited carrying: only a few weapons at once | no limit found | Slot rule |
| DONE | Civilians react to visible large weapons | `wantedCore.js` `armedVisible` | — |
| MISSING | Non-lethal takedowns | none | Whole feature |
| PARTIAL | Suppressing fire, enemies take cover | police cover and flanking (`src/gameplay/police.js:283-318, 744`) | Gang / mission enemies not checked |
| DONE | Dynamic traffic with rush hours and zone density | `src/vehicles/vehicles.js:3302-3331` | — |
| MISSING | Drive-through restaurants | only map/brand strings | Whole feature |
| MISSING | Gym (strength, stamina, look) | `needs.js` models fat/lean but no gym | Gym place and workout |
| DONE | Food and health with temporary effects | `src/systems/needs.js:1-3` (coffee sprint, alcohol, sickness) | — |
| DONE | Money: cash, bank, hot (stolen) cash | `src/systems/money.js`, systems README §wallet/bank, phone Bank app | — |
| MISSING | Fast travel by taxi or rideshare (as a passenger) | none | Whole feature |
| PARTIAL | Animals | dogs with walkers (`npc/peds.js:946`), Everglades wildlife (`src/world/everglades/wildlife.js`) | The main wildlife module is disabled (`src/world/wildlife/wildlife.v2.js.off`) |
| DONE | Day/night (48-minute day) and weather incl. storms and fog | `src/world/env/weather.v2.js`, STATUS_stage1 job 2 | — |
| DONE | Save and load | `src/systems/save.js`, Continue in the menu | — |
| PARTIAL | §6d choices: doors (knock, pick, kick), haggle, comply / talk your way out | carjack, window smash, hotwire, yacht entry choices, bribes (`police/lowlevel.js`) | Door lockpick/kick, haggling, shop "try on" not found |

### G. Rendering, map, roads and world (§1, §2, §3, §4b, STAGE_1)
| Status | Item | Evidence | What's missing |
|---|---|---|---|
| PARTIAL | Remove dithering everywhere | dithers made TAA-friendly (`src/render/frameNoise.js`), specular AA; STATUS_stage1 job 1 | Plan asked for no dither at all; bugs_nov20 §6 pixelation/grain "OPEN" |
| DONE | Locked 1080p-class internal resolution, FSR-style upscale | STATUS_stage1 job 1, `src/render/fsr.js`, `quality.v2.js` | — |
| PARTIAL | 60 fps on ordinary hardware | built app on M3 Max: p50 24.9 ms (~40 fps), p99 100 ms (STATUS_friend_nov20) | Not 60 fps even on the M3 Max; p99 ≤ 50 ms not met; no M1/M2 test |
| DONE | No film grain in gameplay; TAA always on | STATUS_stage1 job 1 | — |
| PARTIAL | Pop-in: nothing visibly changes within ~60 m | longer veg LOD bands (10d3b16d) | Dirt placeholder ground for ~4 s after a teleport (STATUS_friend_nov20 open 2) |
| DONE | Lighting: sunset and night grade, moonlight, wet roads, reflections | 07cf16b4, `src/render/wetSurfaces.js` | User approval in the Mac app |
| UNKNOWN | Consistent material profile for every imported model | `docs/v2/briefs/ART_STYLE.md`, 92638c02 | No audit result tied to the current fleet |
| DONE | Map traced from the user's road map at ~11 m/px, ~7x smaller | STATUS_stage1 job 3 (overlay recall 97.2 %, precision 98.4 %) | `docs/v2/plan/map_scale.json` was never written |
| DONE | Required places: downtown towers, beach strip, marina, residential, port, swamp, small towns, airport | districts in `places.json`, airports, Everglades, Keys | — |
| PARTIAL | Small towns finished | `src/world/setpieces/towns/towns.js` | Marathon has no town (planner fails); HUD names part of the Everglades "Miami International Airport" |
| PARTIAL | Real-Miami districts (downtown, Brickell, South Beach, Wynwood, Little Havana) hand-checked | Brickell row set piece (7c28197b) | No per-district hand pass on record besides Brickell |
| DONE | Road system: merged junctions, crosswalks, curbs, signals, AI obeys lights and stop signs | STATUS_stage1 job 4, `src/world/miami/roadgeo.js` | — |
| PARTIAL | Signs never in the road; stop-sign plates on posts | yard signs fixed (23810038), map audit (f10b6c2a) | Street-kit plates and "a sign in the middle of a road" still on NEXT_AFTER_RESET |
| DONE | Keys bridges: arc ~7.6 m crest, asphalt deck with lines, parapets | 506c3f08, d9589836 | Column bents / one continuous twin bridge not confirmed |
| DONE | Corner HUD exactly like the target (6 stars, 5 badges, 20/73, pistol art) | 291b97e8, `src/ui/hud/corner.js` | — |
| DONE | `docs/v2/CONVENTIONS.md` | exists | — |
| PARTIAL | Nico's house matches the six references and r4 mock-ups | front matches (STATUS_friend_nov20), r10 changes (e433178f) | Blue cottage from the hoop, power lines (fixed c1f91ce4), interior never judged in game (NEXT_AFTER_RESET 2) |
| PARTIAL | Garage-like area under the house for parked cars (§13) | under-house passage and ute pad | No garage function (see E) |
| MISSING | KTX2 texture compression (website size) | none | Needs KTX-Software install (user's admin password) |

### H. Known bugs (§8, Nov 18 and Nov 19 playtests)
| Status | Item | Evidence | What's missing |
|---|---|---|---|
| PARTIAL | Cars pass through pedestrians | low-speed hits fixed (33ae7546) | Swept car-vs-capsule test (NEXT_AFTER_RESET systems) not done |
| DONE | Walking into a car pushes it | ae8e8c2e | — |
| PARTIAL | Tree crowns over roads | 827e4d0, 4502e995, 2dc250ee | Never re-verified map-wide |
| PARTIAL | Sign in the road, random points along roads | f10b6c2a, 10d3b16d (tactile dots only at ramps) | Street stop-sign plates |
| DONE | Crosswalks at odd junctions; grass over roads in towns | STATUS_stage1 job 4, bugs_nov20 §3 | — |
| DONE | Shoreline ground flicker | 44a88f27, 55085659, 899cb0c8 | — |
| PARTIAL | Objects pop in close to the player | LOD bands, tile pop fixes | Teleport placeholder ground (~4 s) |
| PARTIAL | Camera sees through walls | interior ceiling colliders (e6bf9100), camera wall pull-in (8295e8c4) | No map-wide check |
| UNKNOWN | Sliding-door glass looks wrong | no commit found | Check in game |
| PARTIAL | NPCs slide their feet, fall | player foot locking (a912edc9) | NPC foot sliding not addressed |
| UNKNOWN | Nico stops before his animation does | no commit found | Check in game |
| DONE | Unpausing in a car replays the engine start | a2795029 | — |
| DONE | Burning-car wheels glow red | 81957168 | — |
| DONE | Old "CALORA / CLICK TO PLAY" overlay | 291b97e8 | — |
| DONE | Beach volleyball group removed | 291b97e8 | — |
| UNKNOWN | Ramp lips at 2 interchanges, prop at (-14800, -1652) | map was rebuilt (coordinates no longer exist); drive test passed | Re-run `drive-probe.mjs` on the new map |
| PARTIAL | GPS flip-flop, camera pumping, hovering cars at speed | fixes 13fb2201, 8295e8c4, 710ff2e6 | Not driven in the built app (bugs_nov20 §5) |
| DONE | Police chase with no crime; hands twisting on guns | 44e586b6 | — |
| PARTIAL | Wire fences stop cars dead; bush squash; foliage bend | energy model (056ca5a9) | Chain-link mesh and bend/break for wire fences, bush squash, foliage bend not built (only "Next steps" commits a9aef7b3, f5f6a98e) |
| MISSING | Per-area "no two identical models nearby" ring for cars | no commit | Variety ring |
| PARTIAL | Placement / grounding systems (one ground-snap service) | `src/world/placement.v2.js` used by vegetation | Yard, parked cars and props not migrated; ground-snap service not built |

### I. Nov 19 playtest work streams (nov19_playtest.md)
| Status | Item | Evidence | What's missing |
|---|---|---|---|
| DONE | W1 house rotate, back stairs, hoop, gym deck, plant pots, terrarium, sink, mirrored rooms, gray door, dock | e433178f | Pause-map canal shape not confirmed |
| PARTIAL | W2 vehicles (handling, exotics, hotwire, radio bar, Humvee) | 35ae948d, 929ca042, b0c00268, 22cccedb, dde44c59 | Boat physics, mesh glitches (UNKNOWN above) |
| DONE | W3 menus and HUD (tab order, dev mode, mute, WASTED, one-key prompts) | 4629f5a8, 7508eff6 | — |
| DONE | W4 world (z-fight ladder, bridges arc, tactile dots, veg LOD, tree grates, palm colliders, Brickell row, Everglades textures, walking on water) | 10d3b16d, 506c3f08, 2dc250ee, 7c28197b, 6c209f9b, 3c3d1321 | — |
| DONE | W5 player (lighting, get-up, camera ceiling indoors) | 8073463b, 5ac82fb8, e6bf9100 | — |
| DONE | W6 military base, helipad heli, jets stealable, main airport security | 49182a81, `heli.v2.js`, `air.v2.js` | Cargo plane placement not confirmed |
| PARTIAL | W7 driving at 30 fps minimum, camera jitter | 8295e8c4; bench p50 24.9 ms | Not measured while driving in the built app |

## 3. To finish the big update (ranked)

Ranked by what makes it play like a GTA game and by the user's stated priorities: graphics first (§12); filmed up close
first: driving, police chases, **robbing a store**, Nico's house (§12 round 4); then missions (§13 side jobs; the Nov 19
"many small missions" decision). Size: S = under half a day of agent work, M = about a day, L = several days.

| # | Item | Why it ranks here | Size |
|---|---|---|---|
| 1 | **Store robbery in the V2 shops** (aim at the clerk, hands up, cash from the register, alarm, police, `robbedUntil`), ported from `interiors/legacy/manager.js` | One of the four "film it first" items, and almost every shop is now a V2 type without it. The Hit List activity depends on it | M |
| 2 | **Post-intro missions on the story framework**: 5-8 short missions (Weapon Purchase, Collecting Money, Diving Job, then repo, escort, boat run, chase), with map markers after `intro2.home` | Today the story ends after the intro. This is the user's Nov 19 plan (E4) and the §13 "missions" answer | L |
| 3 | **Car theft orders** side job (§13 lists it by name) | Core GTA loop; it reuses the hotwire, police and garage backend that already exist | M |
| 4 | **Wearable mask and hat toggle** wired to `masked` in wanted sensing | §12 round 3; needed for the robbery to work as designed. The sensing side already exists | S |
| 5 | **Death sound**: play `southline_death.mp3` on `playerDied` | The user asked for this exact file (STAGE_3); a one-line hook | S |
| 6 | **Place a real shoe store** (force one downtown storefront to `kind: 'shoes'` / boutique shoe variant) plus a shelf at home for bought or stolen shoes | "Required shop (user requirement)": in §6c, §12 and E3. The type exists, but no lot uses it | S |
| 7 | **60 fps / p99 work**: free the texture CPU copies (in progress, 89d8ab3a, 4f5e610d), teleport placeholder ground, a measured drive in the built app | §0 and §12: "60 fps stays a hard rule"; the user reported ~20 fps driving. Today p50 is about 40 fps on an M3 Max | L |
| 8 | **Garage and keep-a-stolen-car flow** (call `game.garage.register`, store under Nico's house, "reported stolen" if left in the open) | §13 parking answer; the backend is already written (`src/systems/property.js`) | M |
| 9 | **Military at 5 stars and a short jail scene after Busted** | §12/§13 GTA V scale and "jail scenario"; the escalation already reaches SWAT and star 6 | M |
| 10 | **Gun store purchase UI in the V2 gun shop** (if missing) and weapon carry limit | Needed by Weapon Purchase; §6c limited carrying | S-M |
| 11 | **Swept car-vs-pedestrian hits** and **NPC foot sliding** | §8 bugs; seen on every drive and in chases | M |
| 12 | **Turn on smart pedestrians** (`?pedsmart=1`) after a fix, plus daily schedules | E2; shows on camera in every city shot | M |
| 13 | **Radio on the user's own songs** (add stations from the user's music folder, not only CC BY tracks) | §13: "all using the user's music-folder songs" | S |
| 14 | **Casino heist** (casino interior, 2 prep missions, finale with jackpot / roulette / fire-alarm distractions), only if the user still wants it after the Nov 19 decision | §14 vs 734bfaac; the largest single item | L |
| 15 | **Marathon town, Everglades label, small-town finish** | §12: "every map area gets finished detail" | M |
| 16 | Vehicle alarms and trackers; security by car age and value | §6c / §6d theft depth | M |
| 17 | Fuel and EV charging at the existing gas stations | §6c | M |
| 18 | Trunk storage (weapons in vehicles) | §6c | S-M |
| 19 | Wire-fence break/bend with chain-link mesh, bush squash, foliage bend | Nov 18 playtest; visible while driving | M |
| 20 | Boat races; boat wave physics and boats beaching (W2) | §7 side activity; W2 | M |
| 21 | Multiplayer menu, room codes, WebRTC proximity voice, deploy config (Phase D) | Planned for the friend's account; not part of the single-player core | L |
| 22 | Fast travel by taxi / rideshare | §6c | M |
| 23 | Non-lethal takedowns; gym; drive-through | §6c, lower priority | M each |
| 24 | School mission and fire-alarm distraction | User designs, but they need a full school interior first | L |
| 25 | Airliners flyable | NEXT_AFTER_RESET 4 | M |
| 26 | Re-enable or replace the wildlife module (`wildlife.v2.js.off`) | §12 "animals" | S-M |
| 27 | Remove or confirm the "Southline Shells" collectibles | §13 says none | S |
| 28 | Police station / jail interiors, casino interior (if heist), `map_scale.json`, KTX2 (needs the user's admin password) | Housekeeping and dependencies | M |
| 29 | UNKNOWN items to check in the Mac app: sliding-door glass, Nico stopping early, car mesh "diamonds" and white interiors, ramp lips, material profile, GPS / camera / hover at speed | Need one play session each | S each |

## Notes on method
- Module loading: `src/main.js:1706` globs `./**/*.v2.js`; story missions load from `src/story/missions/*.js` (`src/story/index.js`); interiors types from `types/*.js`; gameplay activities from `createGameplay` in `main.js:346`.
- Flags checked: `INTRO_ON` (on by default), `?pedsmart=1` (off by default), `?mp=` (multiplayer off by default), `wildlife.v2.js.off` (not loaded).
- Bug statuses lean on `docs/v2/reports/bugs_nov20.md` and commit messages where the code alone can't show visual results.
