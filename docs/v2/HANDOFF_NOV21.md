# Southline handoff, Nov 21 (for the next AI session)

Branch `stage-1`, nothing pushed. Everything below is committed with pathspec commits. A few files in the tree belong to in-progress work: `src/gameplay/headwear/*`, `src/world/interiors/types/{boutique,shoes}.js` and `docs/v2/CONVENTIONS.md`. Check `git status` before committing anything.

## Start here
- **Progress:** the tracker artifact is https://claude.ai/artifact/NHKNqUKwTraDm5vZT96Xsp. Its source is `docs/v2/tracker_nov20/index.html`. It reads 75% after the full audit.
- **What's left:** the "Completeness audit Nov 21" section at the end of `docs/v2/briefs/TODO_NEXT.md` lists every item that's not done or partial, with sizes. The estimate is about 200 agent-hours.
- **What the user must supply:** `docs/v2/briefs/WANTED_FROM_USER.md`, which the agents keep current.
- **Rules:** `docs/v2/CONVENTIONS.md`.
  - Commit with pathspec only.
  - American English.
  - Never use `pkill -f`.
  - Use library models first; the user dislikes code-built props and guns.
  - Every item is verified in game with screenshots before it counts as done.

## How to run and test
- **Dev server:** `npx vite --port 5200 --host 127.0.0.1`.
- **Desktop app:** `npm run desktop:dev`.
- **Headless tests:** `tools/v2/browser.mjs`. `SLOTS` is set to 3; the Mac has 128 GB.
- **Benchmark lock:** while the perf agent runs app benchmarks, other runs wait on `BENCH_LOCK` in the session scratchpad. A new session can drop this lock.
- **App benchmark:** `?benchroute=full`. Always do one warm-up launch first, because the first launch is 35–40% slower. See `docs/v2/reports/perf_60fps_plan.md`.

## Top priorities, in order
1. **60 FPS in the Mac app** (the user's must-have). It's about 30 FPS once warm, limited by the CPU at about 30 ms per frame.
   - The next step is cutting draw calls: merge each tile's static meshes by material, instance repeated props, reduce material variants, replace distant blocks with merged proxy meshes using crossfade so nothing pops.
   - After that: garbage-collection pressure and time-sliced tile streaming.
   - Plan and resume notes: `docs/v2/reports/perf_60fps_plan.md`.
   - KTX2 needs the user to install the tool with their admin password.
2. **Guns:**
   - The user's new gun downloads are sorted in `Models/_Inbox/nov21_guns/`, with `INDEX.md` there.
   - Use only the user's models. Replace the code-built shotgun, sawed-off, revolver, knife, bottle and Molotov, and the gray Handgun 5, Rifle 4 and Rifle 6.
   - Pipeline: `tools/v2/weapons/`, and the `LIB` table in `src/gameplay/gunModels.js`.
3. **Gun holds:**
   - The pistol is fixed by moving the wrist joint (`src/player/wristFix.js`).
   - Still open: the shotgun trigger hand, the rifle foregrip support hand, Mari's rifle, and cops' fingers and uniform shards.
   - Notes: `docs/v2/briefs/resume_nov20/combat.md`.
4. **MoneyShift strip mall moving downtown** next to a custom overpass, with the escape re-authored on the mall. See `docs/v2/briefs/resume_nov20/stripmall.md`. The kit is in `src/world/stripmall/`.
5. **Car headlights** on sedan4, super3, truck3, truck10, van3 and van6: see `docs/v2/briefs/resume_nov20/cars.md`.
6. **Trailer for the Fish Audio sponsor:** `docs/v2/trailer/TRAILER_PLAN.md`.
   - The Fish Audio MCP is added to Claude Code (`fish-audio`). It needs a one-time sign-in in a new session.
   - The voice API key is in `~/.config/southline/fish_audio_key`. The free model `s2.1-pro-free` works at $0.
7. **The rest of the audit list:**
   - multiplayer;
   - the school day route;
   - fences, bushes and plants that bend and break;
   - boat races, taxi fast travel, gym, drive-through, airliners;
   - a walk-in police station and jail;
   - police motorcycles and K9, carjacking;
   - more mission types;
   - district detail passes.

## Done this session (highlights)
- **Voices:** a full voice bank of 16,415 clips (`public/assets/audio/voice`). Regenerate story lines after text edits with `node tools/v2/voice/extract.mjs` then `node tools/v2/voice/generate.mjs --only story --model s2.1-pro-free`.
- **Music:** the user's songs are cut on the beat for the cutscenes (`src/audio/score.v2.js`).
- **Story and missions:**
  - intro plus 14 missions verified;
  - surprise cutscenes;
  - the Hall Pass school mission (night route);
  - free roam, autosave and Continue;
  - the police tackle;
  - the robbery redesign, with aim and E to grab;
  - the floor safe in Nico's bedroom.
- **Characters:**
  - all 209 people re-weighted;
  - Mari: finger bones, armpits, jiggle, shoulders;
  - 39 more animations (Quaternius and CMU mocap);
  - prison bunks.
- **Prompts and UI:** world-space key prompts on objects (`src/ui/worldPrompt.js`).
- **Interiors, props and stability:**
  - the user's props (fans, lockers, pool table and others);
  - the crash fix (shader storms, GPU and audio leaks);
  - shoplifting;
  - guards that block the player;
  - payday loans fixes.
- **World and look:**
  - Everglades: tea-brown water, a climbable lookout tower;
  - night grade, rural nights, foliage at night;
  - car wheels, glass and lamps.

- **Jet ski buying:** an untested patch is in `docs/v2/briefs/resume_nov20/patches/jetski_buy.patch`. Apply it, test it, then commit.
- **Robbery bag:** needs a duffel bag model from the user (added to the wanted list).

## Latest at handoff (Nov 21, late afternoon)
- **Trailer:** the rough cut is `docs/v2/trailer/rough_cut.mp4` (60 s, 1080p, beat-synced, 3 gaps for AI shots and the end card). The plan and run commands are in `docs/v2/trailer/TRAILER_PLAN.md`. Re-shoot the swamp firefight; action icons are now hidden.
- **Car headlights:** fixed on all six cars (`b7d09da9e`). The daytime look of van3 and truck3 still needs a check.
- **Working-tree leftovers that aren't ours to decide:**
  - The deletion of `public/assets/miami/b20261118-000412/` (an old map build; newer builds exist) is uncommitted.
  - `src/gameplay/headwear/*` and `src/world/interiors/types/{boutique,shoes}.js` contain someone's untested in-progress edits.
  - Review these before committing.
- **Guns:** shotgun, sawed-off, revolver and switchblade are now your models. The next swaps are in `docs/v2/briefs/resume_nov20/guns_inbox_index.md` (APX for Handgun 5, AK-74M for Rifle 4, and a molotov whose beer label needs repainting).
