# Full QA sweep (Nov 22 evening): find and fix everything the user would see

User: "There's tons of bugs already just in the first minute of the intro, and there's always so many bugs I see
immediately. Do a whole run-through and make sure everything is perfect and polished: every road, every store interior,
the animations and intelligence of cops and NPCs, the detail of the airport and the base, everything."

## How to work
1. Read `/private/tmp/claude-501/-Users-silasedel-Downloads-Apps-Games/c2505566-8dff-41fa-a915-5c2b9754c105/scratchpad/common.txt`
   (rules) and `docs/v2/CONVENTIONS.md` for the systems you touch.
2. **Play your area like the user would**, in the real game in a headless browser (tools/v2/browser.mjs, `startGame`,
   existing test drivers in tools/v2/**). Look at every screenshot yourself, at normal play distance and up close.
3. **Log every problem** in `docs/v2/reports/qa_nov22_<area>.md`: what, where (coordinates / mission step), severity
   (blocker, ugly, minor), screenshot path. Count as bugs: soft locks, wrong behavior, console errors, things floating /
   sunk / clipping / z-fighting / flickering, popping, boxy code-built props where a library model exists, untextured or
   stretched textures, wrong scale, T-poses and foot sliding, NPCs walking into walls or standing in odd places, bad
   camera framing, unreadable text, placeholder text, invisible walls, missing colliders, lights in wrong places.
4. **Fix them**, most visible first. Verify each fix with a re-shot from the same camera. Commit in small batches with
   exact paths. Mark each item fixed / not fixed in the report with the reason.
5. Two test-browser slots are shared by all agents and one agent benchmarks performance with a lock: keep every run
   under ~4 minutes, never run app benchmarks, never touch `~/Desktop/Southline.app` or `desktop/dist`.
6. Finish within about 3 hours. Report the counts (found / fixed / left) and the worst remaining items.

## Areas (one agent each)
- **intro**: the 14 intro missions start to finish from the menu (New Game), first minute especially: every cutscene shot,
  subtitle, character placement, prop, transition, prison sets, robbery, escape, swamp, seaplane, home.
- **roads**: drive every district (downtown, Brickell, Miami Beach, Little Havana, the causeways, the Keys and Overseas
  Highway, Homestead, the Everglades roads, Naples / Fort Myers, Clewiston): road surfaces and edges, sidewalks,
  intersections, signs, signals, lane markings, bridges and ramps, guard rails, grass on roads, bumps, invisible walls,
  traffic behavior (stopping, turning, crashes, stuck cars), GPS routes.
- **stores**: every enterable interior type (gas station, grocery, liquor, gun shop, clothes, shoes, boutique, barber,
  pharmacy, payday loans, bank, bar / club, restaurant, hotel lobby, office, police station, casino, garage):
  furniture and props (library models, scale, placement), lighting, doors, counters, clerks, shopping / robbing flow,
  enter / exit transitions, collisions.
- **people**: cops and NPCs: walking, idles, sitting, reactions (fear, fleeing, fighting), crowds, pathing around
  obstacles, crossing streets, driving AI, police response from 1 to 5 stars, chases, arrests, combat (taking cover,
  aim, hit reactions, deaths, ragdolls), animations (foot sliding, T-poses, popping between animations).
- **air**: Miami International and the other airports, the Key West air station: buildings, hangars, runways and
  markings, parked and flying aircraft, ground vehicles, fences and gates, security and military behavior, stealing and
  flying planes, landing, plane and helicopter details.
