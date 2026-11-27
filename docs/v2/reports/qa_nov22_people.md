# QA sweep Nov 22: people (cops and NPCs)

Driver: `tools/v2/qa_nov22/people_run.mjs <scenario>` (own dev server, `--port`, default 5244), scenarios in
`tools/v2/qa_nov22/people_<scenario>.steps.mjs`: `street` (noon crowds downtown / Brickell / Miami Beach, normal camera
and close-ups, placement probe), `police` (on foot, 1 -> 3 -> 5 stars, surrender), `copdeath` (who kills officers),
`copfire` (4 stars: officers firing, cruisers arriving). Shots: `docs/v2/shots/qa_nov22/people/`. Results:
`docs/v2/reports/qa_nov22_people-<scenario>.json`. Every run: 0 console errors.

## Problems found

| # | What | Where | Severity | Shot | Status |
|---|------|-------|----------|------|--------|
| 1 | Officers shoot straight through car bodies (tracers through a stopped civilian SUV between them and the player) | downtown (430, -139), 5 stars | ugly | `copdeath_5.jpg` | **fixed** 8faee072: `police.js lineClear` also holds fire while a car body is in the line (`?copcarlos=0` = before). Officers still fire: 4 stars, 40 s: 19-40 tracers, 5-11 hits on the player |
| 2 | Cruisers homing on a player on foot keep 25 km/h into him: he was run over / ended up standing on the cruiser's roof | downtown, 4 stars | blocker-ish (looks broken on camera) | `copfire_4.jpg` (before: player on the roof) | **fixed** 8faee072: `vehicles.js chaseDrive` eases off and brakes 8 m short when police set `v.chaseArrive` (`?copstopshort=0` = before). Re-run: closest car 38 m, cops come on foot, player never lifted (maxUp 0) |
| 3 | Seated people (cafe chairs, benches) who cower / film / call after gunfire get that pose where the seat is: a woman kneeling inside a plastic cafe chair | Brickell cafe (-76, 1700) | ugly | `combat_victim_close.jpg` | **fixed** 6ad843b7: a seated person's reaction other than flee / swim away becomes flee (`peds.js`, `?seatflee=0` = before). Verified: gunfire next to a hotel-lobby sofa sitter -> `flee`, gets up (`seatpanic_2s.jpg`) |
| 4 | An officer died at 5 stars while the player was unarmed and standing still and the player was charged with `cop_murder` (5 -> 6 stars, "Officer down. An officer saw it.") | downtown, 5 stars, ~25 s in | wrong behavior | `police5_overview.jpg` | **fixed** 6c75501d: `damageCop` records the source (`u.lastHit`); only damage the player caused (his shots, blows, car, blasts he set off) reports `cop_murder` / `cop_shot` and starts combat; other callers pass `byPlayer: false` (`ragdollApi` `opts.byPlayer`). `?copblame=0` = before. Verified: an officer killed with `byPlayer: false` -> no crime, level stays 3; a player kill -> `cop_murder`, 4 stars. The original killer was not identified |
| 5 | 1 star (officer-witnessed assault): the first unit (a car, "search") is there only after ~28 s, nobody on foot | downtown | minor | `police1_b.jpg` | **fixed** 6c75501d: the first car of a fresh call starts 70-130 m out on a road out of view, 0.5 s after the stars (`?copfirst=0` = before). 1 star: first car within 40 m at 15-18 s (was ~28 s), officers out and walking up by 18-21 s. 3 stars: first car 3 s, officers on foot 6 s (`p2_star1_30s.jpg`, `p2_star3_40s.jpg`) |
| 6 | Police cars within 70 m drive straight at the player and get stuck behind blocks at ~38 m (every run), then the officers come on foot from there | downtown, 3-5 stars | minor | `copfire_4.jpg` | **fixed** 6c75501d: within 70 m a cruiser drives straight only with line of sight (checked every 0.4 s); otherwise it takes the road graph to the road point nearest the suspect, stops there and the officers get out (`?copnavnear=0` = before). Cruisers now stop 10 m short of a suspect on foot. 3 stars, 40 s: nearest cars 24 / 38 m, all deployed, officers at 8 m |
| 7 | Two talkers stand 0.34 m below the physics ground (inside a raised collider) | downtown (413, -84), (407, -83) | minor | (probe only) | not reproduced: re-probed (410, -90), Brickell and (300, -300) with colliders ready: 0 sunk / floating. The first run's area load had timed out (47 s), so the colliders were still streaming in; standing people re-snap to the collider top every 16 frames (`peds.js groundAt / surfaceNear`) |
| 8 | Barber waiting room: both sitters lean far back with the head tipped up (look asleep) | Miami Beach barber (2319, -662) | minor | `beach_stander_close.jpg` | **fixed** 333c0aa6: the lean-back sit variant reclines 12-17 deg (was 20-26; `furnitureSeat.js`, `?sitrecline=old` = before). Re-shot: `barber_sitters_after.jpg`, upright on the seat, feet on the floor |
| 9 | A walker in heels brushes the base of a street-light pole (foot behind the base plate) | Brickell (-14, 1742) | minor | `brickell_walker_close.jpg` | not fixed: obstacleSteer avoids poles by a small margin; one frame |

Not bugs (checked): bench / sofa sitters 0.13-0.27 m over the ground (seated root, `__qn.people` counts them as
floating), no wanted level after the scripted kill in the `combat` scenario (the driver called `game.peds.damage`
directly; crimes are reported by `weapons.js` when the player fires), shot ped died and ragdolled, nearby crowd
reacted (flee 3, call 911 3, film 1), panic placement probe after the shooting: 0 floating / sunk / in a wall.
Foot sliding was not re-measured: `tools/v2/npcs/foot-slide.mjs` got 0 near-walker samples at the downtown spot this
run (Nov 21 figure stays: 16 % of body speed, `npc-footslide-after.json`). No T-poses seen in any shot.

## Counts
Found 9, fixed 7 (round 1: cops shooting through cars, cruisers running the player over, seated people cowering inside
chairs; round 2: blame rule for officer deaths, road routing to a suspect on foot, faster first unit, upright sitters),
not reproduced 1 (#7), left 1 (#9, minor).

## Worst remaining
1. Who killed the officer in #4 is still unknown (seen once); the player is no longer blamed for non-player damage.
2. A cruiser can still pull up close (center ~3 m) when it arrives fast; it stops and does not hit him.
3. #9: walkers pass light-pole bases by a few centimeters.
Round 2 driver: `node tools/v2/qa_nov22/people_run.mjs police2|barber|sunk`. All runs: 0 console errors.
