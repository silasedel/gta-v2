# Morning smoke test, Nov 21

Branch `stage-1` at `10326074` (the Prettier reformat on top of the overnight work). Dev server at 127.0.0.1:5200, browser SLOTS = 1, one test at a time. Nothing was fixed. Shots, per-test reports and logs: `docs/v2/shots/smoke_nov21/`.

| # | Test | Result | Console errors | Time |
|---|---|---|---|---|
| 1 | Intro chain (`intro2.opening`, `prisonCell`, `prisonWalk`) | **PASS** | 0 | 136 s |
| 2 | Casino job (`story3.casino`) | **PASS** | 0 | 199 s |
| 3 | Subway: sit, ride one segment, stand | **PASS** | 0 | ~5 min |
| 4 | 2-star chase (`chase.mjs chase2`) | **FAIL** (2 of 4 checks, twice) | 0 | ~2.5 min x2 |
| 5 | Respawn: death to a hospital, bust to a station (3 districts) | **PASS** (all 27 checks) | 0 | ~6 min |

## Commands

1. `node tools/v2/story/intro2_play.mjs --to intro2.prisonWalk --shots --shotdir docs/v2/shots/smoke_nov21/intro --tag smoke-nov21`
2. `node tools/v2/story/story3_play.mjs --missions story3.casino --shots --tag smoke-nov21`
3. `node tools/v2/metro/ride_nov20.mjs`
4. `node src/gameplay/police/tests/chase.mjs chase2` (run twice)
5. `node src/gameplay/police/tests/chase.mjs respawn`

The casino, metro and police scripts write into their own tracked shot folders (`missions_nov20/story3_casino`, `metro_nov20/ride`, `police_nov20`). Their output was copied here and those folders were put back as they were.

## Details

1. **Intro:** three missions passed in order from Restart Story. Nothing forced (`forced: []`), no fails. Stills: `intro/`.
2. **Casino:** passed with money 21000. Nothing forced, both moments (going loud, getaway) played. Two stills are black frames with only the HUD, probably taken during a fade: `casino/02_case.jpg` and `casino/11_car.jpg`. This is a note, not a fail.
3. **Subway:** sat down (`sitBench`), the train ran 101 s to the next stop with a top speed of 80 km/h, he stayed seated the whole way, then stood up (`stands: 1`, not jumping).
4. **2-star chase: FAIL.** The test is in `src/gameplay/police/tests/chase.mjs`, `part === 'chase2'` (lines 319-395):
   - `FAIL 2 stars: a cruiser within 60 m in about 15 s`: run 1 `firstNear: 33`, run 2 `firstNear: null` (the limit is 20 s; checked at line 375).
   - `FAIL 2 stars: units get eyes on him and pursue`: `firstSeen: null` in both runs (checked at line 382).
   - In both runs the player's car stops about 4-5 s after the wanted level is set. It was going 42-48 km/h, then 0-15 km/h for the rest of the run. In run 1 the car is on the sidewalk against a storefront (`chase2/chase2_end.jpg`). The nearest cruiser held at 42-120 m and never saw him, and the stars stayed at 2 (`SEARCHING`).
   - The autopilot (`window.__ap`, `A.tick` at line 53) or the car getting blocked may be the cause, not the police response. This was not investigated.
5. **Respawn:** downtown, Keys and Everglades all passed. Each death went to the nearest hospital with full health and wanted cleared, weapons kept and a $300 bill. Each bust went to the nearest station with weapons taken, $450 bail and the car impounded. Every spot was on land and off the road.

## Console errors

None in any run.
