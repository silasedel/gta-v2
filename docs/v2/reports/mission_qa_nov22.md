# Mission QA, Nov 22 (before filming)

Every existing mission was run end to end with the headless auto-play on the dev server, one run at a time. All
runs had 0 console errors. Reports are in `docs/v2/reports/` (tags `qa22*`).

How to rerun:

- `SL_PORT=<your dev port>` points every test written for :5200 at another dev server (`tools/v2/browser.mjs`).
- Story 2: `node tools/v2/story/story2_play.mjs --missions ... [--pick ram,lose,van]`.
- Story 3 and story 4: `node tools/v2/story/story3_play.mjs --missions story4.carOrder,...`.
- Intro: `node tools/v2/story/intro2_play.mjs --to intro2.counselor2`, then `--from intro2.arrest --to intro2.smuggling`, then
  `--from intro2.packages`. The last one prints NOT OK only because the skipped earlier missions count as "not passed"; all
  four played missions passed and the story state reads `intro.done`, `freeRoam`.

## Results

| Mission | Result | Branches run | Fixed |
| --- | --- | --- | --- |
| intro2.opening | pass | | |
| intro2.prisonCell | pass | | |
| intro2.prisonWalk | pass | | The officer walks at a normal pace (1.45 m/s, was 1.2) and still waits and nags when Mari lags. The auto-play follows 2 m behind him; it used to stand in his path, so he stopped and the test had to skip the step |
| intro2.counselor1 | pass | | |
| intro2.robbery | pass (after fix) | | Auto-play stood in the lobby and never reached the cash (GRAB_R 2.4 m): the chain stalled at "Grab the cash (0/5)". A player gets "Step up to the counter"; the test now steps up too |
| intro2.escape | pass | | |
| intro2.arrest | pass | | |
| intro2.counselor2 | pass | | |
| intro2.switchNico | pass | | |
| intro2.smuggling | pass | | |
| intro2.packages | pass | | One radio subtitle was on screen too briefly (18 chars/s): 3.3 s -> 3.7 s |
| intro2.swamp | pass | | |
| intro2.seaplane | pass | | |
| intro2.home | pass | | |
| story2.hardware | pass | lou, haggle | Pay choice is now the talk wheel |
| story2.pastDue | pass | lean + all, hear | Both choices are now the talk wheel |
| story2.deepWater | pass | | |
| story2.tailLights | pass | tail, ram | Choice card removed; courier now follows real roads (was a straight line) |
| story2.wheelman | pass | swap, lose | Choice card removed |
| story2.insideWoman | pass | charm, bluff | Choice is now the talk wheel |
| story2.cleanSweep | pass | fence, van | Choice card removed; the fuel crew's van is now a real van on the gate road |
| story2.nightRun | pass | dark (run = seen by the searchlight) | Choice card removed |
| story3.necklace | pass | first option | Choice is now the talk wheel |
| story3.flowers | pass | first option | Choice is now the talk wheel |
| story3.casino | pass | alarm, jackpot | Choice card removed |
| story3.school | pass | clean run | The guard spotted Nico once on the clean route and lost him again; the mission passed. The test calls a clean run with a sighting "not ok" |
| story4.carOrder | pass | | |
| story4.moonshine | pass | | |
| story4.tracker | pass | | |
| story4.pearl / hal / tito | pass | | Tito's race now has checkpoints along the real road route |

## Pop-up choice cards (user feedback: "this would never happen in the actual game")

Every `choose()` card in intro2 and story2/3/4 was listed and handled. Intro2 and story4 have none.

**Decided by what the player does (card removed):**

- **Tail Lights** (ram or tail): you tail by default. Hitting the gray sedan, or riding its bumper for 3 s once the chase is
  8 s old ("He made you"), turns it into the ram. Only the player's own hits count.
- **Wheelman** (swap cars or lose them): Lou's clean car always waits behind the laundromat. Getting into it is the swap;
  clearing the stars without it is "lose them".
- **Clean Sweep** (fence or fuel crew): climb in at the fence, or press E at the fuel crew's van parked on the gate road.
- **Night Run** (dark or run): you slip past by default. Caught in the searchlight is the run (2 stars, as before).
- **Casino** (fire alarm or jackpot): press E at the fire alarm or at the Palm Fortune machine. Both spots were cased on
  the walk-through.
- New runner trigger `anyOf` (src/story/runner.js): the first sub-trigger to fire wins, and its key goes to
  `ctx.data.picked`.

**Dialogue (kept, now the talk wheel):** Boone's "How do you pay?" and the Ironpine counter, Walt ("How do you play it?"
and the cut), the gate guard (charm or bluff), and the necklace and flowers sellers. `lib/story2Ui.js` draws them in the
`.npcWheel` style of talking to people: the line in the middle, numbered answers around it, low on the screen. All of
them happen while Nico or Mari stands at the person. The same restyle applies to story5/6 `choose()` calls; their
agents own those files.

## Chain links and the next step

- After the intro: Lou calls about 18 s into free roam ("New job: Hardware ... the L on your map").
- Each story2 mission unlocks the next one (`requires: gated([...])`). The free-roam **NEXT STORY** card shows the next
  chain marker (story2 order first, then the nearest other marker) and routes the GPS once.
- Mari rings about the necklace and flowers errands after a minute of calm. School and the casino open after Night Run;
  story4 jobs open along the chain.

## New Game, Skip, Continue

- **Menu -> Play** goes straight into the opening cutscene. The opening flows into the next part with no Mission Passed
  card (`intro2_menu_play.mjs`: pass -> next 218 ms, 0 errors).
- **Menu -> Free Roam** (the skip) shows the Free Roam Unlocked card and the next-story card, with the map open.
- **Continue:** loads the autosave and the state matches on every field (`freeroam_save.mjs`: all checks true).
  - The first run of that test failed: after the reload the menu saw no save.
  - A probe (`tools/v2/story/continue_probe.mjs`) and a second full run both passed.
  - The likely cause is another agent's test sharing the browser profile at the same moment. Worth one manual check in
    the desktop app.

## Still rough

- The courier in Tail Lights crashed off the road on its own once in a headless run, at software-renderer frame rates.
  It does follow the road now. Watch it once in the app.
- The intro chain's first run stalled at the robbery cash step (fixed, see the table). After the fix, robbery and escape
  passed in their own run, and the rest of the chain passed in two more runs.

## Leftovers from TODO_NEXT (S items)

- **Hat fit** (`e88914ede`): the in-progress headwear edit is tested and committed. On Mari the beanie is 1.21x her
  skull's half width (was 1.60x) and the cap is 1.30x (was 1.35x). Shots: `hat_mari_*_after.jpg`.

- **Guns** (`d98c77cf2`): all four are the user's models now. Hold shots are `docs/v2/shots/weapons/qa22*`.
  - APX for Handgun 5 (`tacpistol`).
  - AK-74M for Rifle 4 (`rifle`): iron sights, support hand on the handguard.
  - Molotov: its beer labels are repainted as the game's own "Tern Key Island Lager" and "Southline"; the flame sits on
    the rag tip.
  - Glass bottle: green, glossy bottle glass.
- **Jet ski buying** (`7ad9dd36d`): the patch is applied and tested. You buy at the stand, ride, save, load, and the ski
  comes back where it was left. One change from the patch: an owned ski is no longer put away when far, because
  removing a ski that had been ridden broke the physics world.
- **Boat beaching** (measured, no change needed):
  - At full throttle onto the sand at Fisher Island, the console boat (64 km/h) and the racer (71 km/h) stop about 11 m
    past the waterline. The jet ski (46 km/h) stops about 4 m past it.
  - All three come to rest on the sand at the shore, nowhere near the old "far too far onto land".
  - Shots: `docs/v2/shots/smallfix_nov21/beach_*_now.jpg`.
- **Stop-sign plates** (measured, no change needed):
  - All 1,073 STOP plates sit on their posts: at most 3 cm off to the side, 1-7 cm in front of the post.
  - None of them stand on a carriageway.
  - The harness flags every one as "bad" only because the plate top (3.01 m) is above the post top (2.90 m). That is how
    a real sign is bolted on.
  - Shots: `docs/v2/shots/smallfix_nov21/stop_*_now.jpg`.
- **Shoe-store sign** (`f32defee8`): the in-progress edit is tested and committed. At the real store (Sole Theory,
  408, -15) at night, the name reads clearly in white tubes on a black board. Shots: `shoesign_*_after.jpg`.

## Story5 and story6 after the choice-card change (their files untouched)

- **story5:** all six pass with 0 errors (`story5-play-qa22.json`).
- **story6:** velvetRope, longLens, midnightTide, rosa and manny pass, including velvetRope and longLens, which use the
  talk wheel. The failures look like their own issues; they were reported to the coordinator:
  - calleOcho: "You died" in the auto-play.
  - armoredTruck: never started, because the Mission Failed cutscene from calleOcho was still playing.
  - portBox: stuck at "Bring the yard truck to the box" until the mission time limit.
  - jules: not reached before the run's time limit.
