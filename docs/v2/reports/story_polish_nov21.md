# Story polish, Nov 21 night

The intro (Mari, then Nico) has 14 missions. All of them were played end to end, headless, twice:

- a **before** run on the code as it was;
- an **after** run once the fixes were in.

Each run filmed one still for every cutscene shot and one for every playable step, with subtitle and camera checks. The work then grew to cover the lead's Nov 21 instructions: no arrival cutscenes, and a few big moments instead.

- **Stills:** `docs/v2/shots/story_nov21/before/` and `docs/v2/shots/story_nov21/after/` (JPEG). Each file is named `<scene>_s<shot>.jpg` or `<mission>_<step>_<id>.jpg`.
- **Reports:**
  - `docs/v2/reports/intro2-play-nov21-before.json` and `intro2-play-nov21-after.json`: per-shot camera and actor diagnostics, the subtitle timing lint, and every score cue with the scene time it started at;
  - `story_polish_nov21_music.json` (the loop and Retry checks);
  - `story_polish_nov21_moments.json` (the arrival card, the yacht party and the fail beat).
- **Tools:**
  - `tools/v2/story/intro2_play.mjs --pershot --shotdir <dir> --ext jpg`
  - `tools/v2/story/moments_test.mjs`
  - `tools/v2/story/score_story_test.mjs`

## Result

- **The whole chain passes.** Restart Story, then Play: all 14 missions pass in one session. Nothing was forced, nothing failed, and no step soft-locked (before, after and final).
- **Console:** the final run, with every fix in, had 0 console errors (`intro2-play-nov21-final.json`, 1097 s). The before and after runs each had 2 shader errors from the shop interiors, not from the story (see Open).
- **Before / after pairs:** `docs/v2/shots/story_nov21/compare_*.jpg` (smuggling opening, Dex shot, seaplane pay-off, swamp arrival, opening two-shot, guard in the cell door, prison HUD, radio call).
- **Music:** every intro cue started on its scene or step, including the music pass's new tracks. A long bed loops cleanly past its end. A Retry from every intro checkpoint brings that part's music back.

## Fixed, per mission

| Mission | What was wrong | Fix |
|---|---|---|
| intro2.opening | The two-shot across the car roof was framed at roof height: the roof hid both of them to the chest and filled half the frame. | The camera is lifted over the roofline (`opening.meet_s4`). |
| intro2.prisonCell | 1. Dolores' last line was cut off 1 s early by the guard's call. 2. In the door shot the guard stood behind the jamb, so the open door showed an empty corridor. 3. The objective and the subtitle were drawn over each other. 4. A stale "Destination reached" chip showed at the mission start. | 1. Lines retimed, and the door shot lengthened 0.4 s. 2. The guard now waits in the door's east half, so the shot finds him; the west half stays free for her. 3–4. See "All missions". |
| intro2.prisonWalk | The banner, the subtitle and the objective were stacked on top of each other. | Fixed by the layout change under "All missions". |
| intro2.counselor1 | Four lines ran at 19–23 characters a second. | Trimmed and retimed. The music cue points were kept. |
| intro2.robbery | 1. A Retry from the 'aim' checkpoint was silent until 'take'. 2. The police radio ticker showed inside the letterboxed police scene. | 1. The hold-up steps re-name the cue (score rule). 2. The ticker is hidden under every cutscene. |
| intro2.escape | 1. The objective ring kept the first roof's height (it hung 1.7 m over the lower roof). 2. "Lose the police" cleared by itself after 45 s, even with a unit watching her. | 1. The ring follows the target's height and lies on the real surface (a physics ray). 2. She now also has to be out of sight for 4 s. **New big moment:** coming over the parapet onto the roofs (7.6 s). |
| intro2.arrest | No problems found. | — |
| intro2.counselor2 | 1. Three lines ran at 20 characters a second or more. 2. The last line ran past the end of the scene. | Trimmed and retimed. |
| intro2.switchNico | 1. The "Dex at the rail" camera stood inside Lou's head and filmed the back of Dex's. 2. Nico's close-up camera stood inside Dex. 3. Lou's second line was on screen for 1.4 s. | 1. The camera is now in front of Dex. 2. The close-up camera is moved clear of Dex. 3. Lines retimed. The music pass's beat-aligned shot lengths (4.67 s) are kept. |
| intro2.smuggling | **The opening scene played entirely black.** A scene with `fadeIn: false` never lifted the black that the mission start leaves. | A scene now lifts an inherited black (cutscene.js). The storyboard shot of the boat under the plane shows again. |
| intro2.packages | 1. Lou's call ran at 21–23 characters a second. 2. The second radio-call camera sat in the T-top frame. | 1. Trimmed and retimed. 2. That camera now stands off the side, low. |
| intro2.swamp | The arrival's last shot looked for Nico 35 m away while he was hidden, so it filmed the back of the boat. | He is put on the landing for that shot, and the camera frames him there. Cisco's line is trimmed. |
| intro2.seaplane | Out of the plane, Nico landed in the water. The scene locks the player, so he stayed in the swim pose a metre down beside the crew through the whole pay-off. | He climbs onto the pier before the scene. |
| intro2.home | One line ran at 20 characters a second. | Trimmed. |

### All missions

- **Subtitles:**
  - In cutscenes, a line stays on screen at least as long as it takes to read (15 characters a second), until the next line replaces it.
  - In play, the subtitle sits above the objective line instead of on it, and the mission banner sits higher.
- **Objective markers:**
  - There is no GPS route to a target a few metres away, so no stale "Destination reached".
  - A raised target's ring lies on the real roof, deck or floor.
- **Police radio ticker:** hidden under cutscenes.

## Lead's instructions (Nov 21)

- **No arrival cutscenes.** Reaching a special place now shows a quiet HUD name card, in the district card's style (district, name, tagline), once per place.
  - Checked: walking up to The Coralline showed the card and no cutscene (`after/moment_arrival_card.jpg`).
  - The filmed version stays behind `?arrivals=film`.
- **Big moments** (`src/story/moments.js`, all skippable, 5–10 s). Each is wired to the music pass's cues (`game.score.MOMENTS`):

| Moment | Length | Shots | Music | Checked |
|---|---|---|---|---|
| Joining the yacht party | about 10 s, once per save | low on the pier under the stern; then over his shoulder onto the dancers; then a crane up over the deck | Frigga starts on the scene clock, so the reveal cut lands on its drop at 2.55 s | yes (`after/moment_yacht_s0..2.jpg`) |
| A failed mission (not a death or an arrest, which have their own sequences; `failBeat: false` on a mission turns it off) | about 5.4 s | close on him, then the camera lifts up and away; in a car or a boat, only the lift-away. The Mission Failed card follows. | the fail sting lands on it | yes (`after/moment_fail_*.jpg`) |
| The casino job going loud | 8.5 s | out of the loading dock with the bag: low on him, then high over the plaza, then over his shoulder to the getaway car | heistLoud | yes (`after/moment_casino_loud.jpg`) |
| The casino getaway, once the police are lost | 6 s | the camera rides with the car | bigSuccess | yes (`after/moment_casino_getaway.jpg`) |
| Mari coming over the parapet in the escape | 7.6 s | (described in the intro2.escape row above) | | yes |

## Music checks the music pass left open

- **The full chain.** Every cue started on its scene, at the planned time:
  - `open_street` at 0, Ashes of a Melody under "Two years later";
  - Brown Plains in the counselor's office;
  - Pulse Pressure, then `robbery` and `chase`;
  - `arrest` at 5.5 s;
  - Dragonfly on the dock;
  - `smuggle`, `bales`, `glades`, `swamp`;
  - 2nd Street Shuffle in the rescue;
  - `flight`, and `home` at 5 s.
- **A long bed past its end** (`bales`, 152 s, sought to 26 s before the end). The next pass was buffered 20 s ahead and started under the old one's fade at the loop point (146.8 s, then 1.0 s). There was no gap and no stop.
- **Retry from a checkpoint** (a fail, then Retry):
  - robbery from 'aim' brings back `robbery`;
  - escape from 'roofs' brings back `chase`;
  - swamp from 'approach' brings back `swamp`;
  - swamp from 'escape' brings back `rescue`;
  - seaplane from 'fly' brings back `flight`.
  All pass with 0 console errors.

## Open

- **Escape (fixed later in the night):** the 'roof door' ring used to sit partly inside the stair house and hang over the roof edge. It now lies on the roof (the surface ray starts under the door hood) and is smaller (`ringRadius: 1.0`). Checked in `after/intro2.escape_2_roofDoor.jpg`.
- Casino auto-play (`story3-play-nov21-moments.json`): it passes with both moments watched and 0 console errors. The first casino run caught the "going loud" moment filming the corridor's EXIT sign: the dock door is a fade that the runner does not wait for. Fixed: the moment now waits until he is outside.
- The test driver's `--missions a,b` can stall when a passed intro part chains into the next one by itself. Running one mission per call works.
- Shot timing was checked on the scene clock (cues fire on `cs.t`, the same clock as the cuts). How it sounds was not checked: the test browser is muted.

## Round 2 (lead review, Nov 21 night)

- **Yacht party:**
  - The guests are a fixed list of the user's people aged about 21–45, dressed for it: cocktail dresses and open shirts on the dance floor and at the bar (drinks in hand), swimwear in the hot tub and on the sun pads, and a couple at the flybridge rail. Each one is staged only once that person has loaded, so no street stand-ins (no children, no grannies, no camo).
  - A DJ works the decks.
  - The dancers mix the NPC pass's new `dance_ual` loop with the older dances.
  - Arriving by day, the scene opens at dusk: the clock moves under its black, the string lights come on, and the pink DJ wash runs after 19:00.
  - The pier shot is farther back and higher, on the side away from the bouncer, so the flybridge guests are whole in frame.
  - No guest chatter plays over the scene.
  - Re-shot: `after/moment_yacht_s0..2.jpg` and `moment_yacht_after.jpg`, 0 console errors.
- **Robbery customer:** he now drops to one knee with his hands up, turned toward Mari, chin lifted. He uses the existing `kneel` clip plus the hands-up bone overlay. Checked in a live session (`after/robbery_customer_kneel_hands_up.jpg`).
- **Shop shader error** (`'uMcA' : redefinition`), in `src/world/shops/roomGlass.js`:
  - **Cause:** the `shops:rooms` clone compiles through the base room-glass material. The metro street cut (`src/world/metro/streetCut.js` `patchMaterial`) patched both the base and the clone near a metro entrance, so its uniforms were declared twice.
  - **Fix (one line):** the clone is marked as already cut.
  - **Checked:** in code only. The error only shows near a metro entrance, and the runs since then had 0 errors.
- **Arrest:** found in the final run's stills. Mari's "cuffed" overlay bent her forearms forward (hands at her belly) in the cuffed-from-behind shots. It now puts her wrists together at the small of her back (checked from behind: `after/arrest_cuffs_behind_back.jpg`, right). The low shot of the officers coming at her is aimed more toward her, so they are in frame.
- **Name pool:** the lead fixed it in 7587e639.
- **Also this round:**
  - The police radio ticker steps aside while a mission title banner is up (it ran through "OVER THE ROOFTOPS").
  - Slowed test scenes keep each subtitle up for its slowed share of the timeline (the stills had caught lines already fading).
- **Other story missions** (no fixes needed): story2 (all 8), the story3 errands and the casino job, and the six story4 jobs all pass auto-play with 0 console errors. Reports: `story2-play-nov21-check.json`, `story3-play-nov21-check.json`, `story3-play-nov21-moments.json` (the casino job), `story2-play-nov21-check4.json`.

## Morning check (Nov 21, 04:10–04:30 MST)

A full intro chain on the current stage-1 (Restart Story, then Play): all 14 missions pass, nothing was forced, no fails and 0 console errors (`intro2-play-nov21-morning.json`, 1021 s).

Stills of every cutscene shot and every step: `docs/v2/shots/story_nov21/final/`. They confirm:
- the smuggling opening is visible;
- the customer kneels with his hands up;
- Mari's cuffs are behind her back;
- the guard shows in the cell door;
- Nico is on the pier for the pay-off;
- the banner is clear of the radio ticker.
