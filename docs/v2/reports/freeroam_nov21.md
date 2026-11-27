# Free roam, autosave, Continue and the police tackle (Nov 21)

Two Phase B / police items from `docs/v2/briefs/TODO_NEXT.md`, built and verified in the running game.
Shots: `docs/v2/shots/freeroam_nov21/`. Data: `freeroam_nov21_save.json`, `freeroam_nov21_tackle.json` (this folder).

## 1. Free roam unlock, autosave and Continue

New file `src/story/freeRoam.js` (created from `src/story/index.js`); details in `src/story/README.md`
("Free roam and autosave").

- **Free roam gate:** `game.story.roamLocked()` is true while the intro chain is being played. During that time:
  - the pause map shows a "map opens" veil;
  - the K job board refuses (`src/jobs/jobs.v2.js`);
  - activity sites don't build (`src/activities/common.js`).

  A game with no story progress (tests, dev boots) is never locked.
- **Unlock moment:** when `intro2.home` passes, or Free Roam is picked from the menu:
  - a "FREE ROAM UNLOCKED" card shows;
  - the GPS routes once to the next story mission;
  - a **NEXT STORY** HUD card appears above the minimap with the giver's letter, the title and the distance (Hardware, Lou).
- **Autosave policy:** all saves go through `freeRoam.js`, which wraps `game.save.save`.
  - **When it saves:** after every mission passed (the runner's own save), on entering a safehouse, and on the 3-minute timer in `src/systems/save.js` (free roam only).
  - **When it holds back:** mid-mission, in a cutscene, while wanted, and while dead, busted or down. A save held back this way is written the moment it's safe again.
  - **Dev mode:** while `game.dev.on`, nothing is written at all: no autosave, manual save or exit snapshot. Saves only ever contain real, non-dev state. This is the coordination point with the dev-mode agent; no dev-mode code was edited.
  - **Restart Story:** calls `game.dev.setOn(false)` and emits `story:restart`.
- **Safehouses** are Nico's house, Mari's place above the dive shop, and any owned or rented property. The house set piece and its own property record count as one safehouse.
- **What is saved:**

  | State | Save slice |
  | --- | --- |
  | Story | `story` |
  | Cash and bank | `money` |
  | Weapons, ammo, clips, attachments | **new `loadout` slice** (before this, only the weapon in hand was saved) |
  | Owned and garaged cars | `property` |
  | Position (always a safe spot) | `player` |
  | Clock and weather | `core` |
  | Stats | `stats` |
- **Continue on the title menu:**
  - It's the first item. With an autosave it is the big item, showing the save's day, place, cash and save time.
  - Without one, it is greyed out and can't be selected.
  - It loads the newest autosave or manual save exactly as it was (`game.story.continueSave()`). It never loads the exit snapshot, which can be taken mid-chase.
  - Play is still there and starts the next story mission.
- **Desktop app:**
  - `desktop/app/saves.cjs` writes save records to `<userData>/saves/*.sav` (atomic temp file plus rename; only `save.*` keys are accepted).
  - The preload exposes them as `window.southlineSaves`.
  - `src/systems/storage.js` (`withDesktopFiles`) mirrors every save write to those files, and restores records the browser store has lost.

**Test:** `tools/v2/story/freeroam_save.mjs` uses the real menu (`?menu=1`). **PASS, 0 console errors.**

| Check | Result |
| --- | --- |
| Continue greyed out on a fresh profile | yes |
| Free Roam: gate open, unlock card, next card = Hardware | yes |
| Hardware passed with 2 stars on: autosave held ("wanted"), written once the stars cleared | yes |
| Dev mode on: save refused, exit snapshot refused, nothing written | yes |
| Walking back into Nico's yard: safehouse autosave | yes |
| Reload, Continue is live, then load | yes |
| Same state: cash 5,321, bank, pistol 192 + shotgun 14, weapon in hand, the garaged pickup, position, day, hour (within the running clock), stat, 15 finished missions, free roam | all equal |

## 2. Police tackle a fleeing player on foot

New file `src/gameplay/police/tackle.js`. It runs every frame from `arrest.js` and reuses the grapple system: `game.grapple.npcTackle` and `copDive` were added to `src/gameplay/grapple/grapple.v2.js`.

- **Who:** from 1 star up, with the suspect running (>3 m/s) and both on foot. An officer who can see the suspect and is 1.2–5.2 m away commits.
  - One dive at a time, 2.5 s between dives, 9 s cooldown per officer.
  - At 1 star the "Stop right there!" window comes first.
- **Wind-up (0.5 s):** the officer shouts ("Get down!" and similar), a red mark pulses over his head, and a **SPACE · DODGE** prompt shows. The prompt turns red while the dodge window is open. He puts on a burst of speed.
- **Dodge window:** from the last 0.3 s of the wind-up to the first 0.15 s of the dive. Space (or Left Alt) in the window gives a 2.3 m sidestep across his line, toward the side the player is already drifting (or away from a wall). The officer dives past and ragdolls face-first.
  - Pressing too early burns the dodge for that dive.
  - If the suspect gets more than 4.6 m away during the wind-up, the officer calls the dive off.
- **Hit:** the player falls in the active ragdoll; the officer kneels over him.
  - The existing break-free meter shows: "Tackled! Mash G to break free" (G or Space).
  - Fill it within 2.8 s and he shoves the officer off into a ragdoll and gets 4 s of grace, during which officers won't tackle him and standing still won't get him cuffed.
  - If he doesn't, he's cuffed where he lies, then **BUSTED**.
- **Fixes in the same area:**
  - The 1–2 star police grab no longer fires on top of a wind-up.
  - Pre-existing bug: `game.police.arrest.busy` was always false, because `Object.assign` copied the getter's value once. It is now a live getter, so the grab also stands down during cuffing, stuns and jail.

**Test:** `tools/v2/police/tackle.mjs` uses real key presses on Pelican Point Ln, 2 stars, one officer behind the running player.

| Case | Result |
| --- | --- |
| dodge: Space in the window, officer dives past and ragdolls | pass |
| early: Space too soon, dodge burned, tackle connects | pass |
| escape: tackle connects, mashing G breaks free, not cuffed | pass |
| natural: no forcing, officer commits on his own | pass in run 5 only |
| pinned: no mashing, cuffed on the ground, busted | pass |

0 console errors in every run.

**Runs.** The machine was shared with other agents' test browsers, so the headless game ran at a few frames per second and the timing cases are flaky under that load. Results of the last runs (all with 0 console errors):

| Run | dodge | early | escape | natural | pinned |
| --- | --- | --- | --- | --- | --- |
| 4 | pass | pass | pass | (state left over) | (state left over) |
| 5 (natural, pinned only) | | | | pass | pass |
| 8 | pass | pass | pass | (cuffed: stood still) | pass |
| 9 | pass | missed the press (slow frames) | pass | outran the officer | pass |
| final (dodge, escape) | pass | | pass | | |

Every case has passed at least once. Natural has passed in only one run, so it needs another check on a quieter machine. The fails in runs 6–9 were the test's own setup:
- the player standing still next to an officer at 2 stars, which `arrest.js` rightly treats as giving up;
- state carried over from the case before.

The test now gives a setup grace and runs away after a break-free. Natural tackles only happen once the officer is within 5.2 m: patrol officers run 3.6 m/s in the 2.2–7 m band, so a player sprinting in a straight line usually stays ahead, and the tackle comes when he is cut off, turns or slows. That is by design.

Debugging also turned up and fixed:
- the tell mark is now a HUD element projected over the officer's head (a world-space sprite did not land where it was placed);
- the escape grace went from 4 s to 6 s, because the player's own get-up takes about 3 s of it.

## Shots (`docs/v2/shots/freeroam_nov21/`)

- `save_01_menu_no_autosave.jpg`: Continue greyed out
- `save_02_freeroam_unlocked.jpg`: the unlock card
- `save_03_next_story_card.jpg`: the NEXT STORY card above the minimap
- `save_04_mission_passed_autosaved.jpg`
- `save_05_safehouse_autosave.jpg`
- `save_06_menu_continue.jpg`: Continue with the save's line
- `save_07_continued.jpg`: back in the game after Continue
- `tackle_00_windup_mark.jpg`: the wind-up, with the red mark over the officer's head and the dodge prompt
- `tackle_01_windup_tell.jpg`: the dodge prompt and the officer's shout
- `tackle_02_dodge_sidestep.jpg`
- `tackle_03_dodge_cop_missed.jpg`
- `tackle_04_tackled_down.jpg`
- `tackle_05_break_free_meter.jpg`
- `tackle_06_broke_free.jpg`
- `tackle_07_up_and_away.jpg`
- `tackle_08_pinned_cuffed.jpg`
- `tackle_09_busted.jpg`

## Notes and open points

- The red mark follows the officer's head every frame. At the few frames per second of the loaded test machine it trails during the 8 m/s dive; at normal frame rates it stays on him.
- Desktop file mirroring is unit-checked in Node (mirror, delete, restore into an empty store). It was not run in a packaged Electron build.
- After a break-free the player still plays the full ragdoll get-up (about 3 s). Shortening it needs a hook in `src/player/ragdoll.v2.js`.

## Lead review follow-ups (Nov 21, later)

1. **Tackled pose.** On a connect the player goes down in a loose ragdoll, hit at the hips and pitched forward (`tackleFall` in grapple.v2.js). The officer goes down with him in his own ragdoll and gets up in time to cuff; if no ragdoll is available he kneels over the player instead. The "Tackled! Mash G" meter only comes up 0.35 s into the fall, once the player is down. See `tackle_04_tackled_down.jpg`. The break-free window went from 2.8 s to 3.4 s, because the meter only starts counting 0.3 s into the fall.
2. **Stale toast.** "Welcome to Southline. Click to play." (`src/main.js`) and "Click the game view to capture the mouse" (`src/ui/hud.js`) are now focus hints:
   - they don't show if the game already has the mouse;
   - a shown or queued one is dropped on pointer lock or on the first key press or click in play.
3. **Retest of the "officer tackles you on his own" case:** passes **3/3** (`--cases escape,natural --repeat 3`), escape passes, 0 console errors. Getting there turned up three real bugs, all fixed:
   - **Pooled officers stayed frozen.** An officer despawned while lying in a grapple ragdoll kept `staggerT = 99`, so the next officer from the pool never moved (grapple.v2.js `copDownTick`).
   - **Stale tackle cooldown.** A pooled officer inherited the previous officer's 9 s cooldown. The cooldown now counts only for the same spawn.
   - **Runners got away too easily.** Officers slowed to 3.6 m/s within 7 m of any unarmed suspect. A suspect who is running is now run down at 5.8 m/s (`src/gameplay/police.js`, one branch).
4. **Quicker get-up after a break-free.** `game.playerRagdoll.hurry(rate)` (`src/player/ragdoll.v2.js`) shortens the settle and plays the get-up clip 1.7× faster, through `anim.getUpRate` (one line in `src/player/characterModel.js`). Control comes back when the faster clip ends, so there is no cut. Break-free to control back is now **2.1 s** (measured in the page), down from about 4 s. Only an escaped tackle uses it.
