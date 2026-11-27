# QA sweep Nov 22: intro (New Game from the menu)

Driver: `tools/v2/story/intro2_first_minute.mjs` (new): `?menu=1`, Enter on Play, one still every N s with the
subtitle / mission / camera logged, nothing skipped; `--probe a,b` logs every browser frame of the cutscene clock
between a and b s (camera, black overlay, place card). Stills in `docs/v2/shots/qa_nov22/intro/` (r1 = before fixes).
Dev server of my own on :5237 (`SL_PORT=5237`).

## First minute (menu -> opening cutscene -> prison cell)

| # | What | Where | Severity | Shot | Status |
|---|------|-------|----------|------|--------|
| 1 | The full HUD (minimap, money, wanted stars, clock, the district card "LITTLE HAVANA / County Road 846", the mouse-capture hint "Welcome to Southline. Click to play.") sat on the black for the whole load of the opening (10-45 s headless) | intro2.opening setup, before the ready gate | ugly (first thing the user sees) | `r1/fm_00.png`, `r1/fm_01.png` | fixed: `src/story/runner.js` hides the HUD (`pm-intro st-cutscene`) before the fade to black instead of after `setup()`; verified `r3/fm_00..02` |
| 2 | A door's world prompt "F Enter" floated in the middle of the black screen and over the SOUTHLINE title card | opening, store door next to the curb | ugly | `r1/fm_02.png`, `r1/fm_05.png` | fixed: `src/ui/worldPrompt.js` hides prompts while the body has `st-cutscene` / `pm-intro` (JS check + CSS rule); verified `r3/` |
| 3 | The black after the street lifted while the camera was still on the street crane shot: "Two years later / Women's Correctional Facility" faded in over Little Havana and the red car, then the cut to the prison | opening, STREET_T (39.4 s) | ugly | `r2/fm_10.png` | fixed in `src/story/cutscene.js` (all cutscenes): (a) the shots now end on the timeline's own clock instead of a sleep per shot (the per-shot sleeps drifted ~3 s behind the lines and events on slow frames: the cut to the prison came at 42.6 s instead of 39.4 s); (b) the timeline is held while a far cut waits for the city under the black. Frame probe after: cut at 39.42 s under full black, the card on black, the black lifts on the prison (`r6/first_minute.json`) |
| 4 | The car Mari boosts is a random pick of the `sports` class per run: a C8 Corvette in one run, a red sedan in another (the crane shot then reads like a family car) | opening, street | minor | `r1/fm_07.png` vs `r6/fm_06.png` | not fixed (left: per-run variety, the dialogue fits both) |
| 5 | Nico's "plain white tee" is a tint over his scanned palm shirt: the palm print still shows in the close-ups | opening close-ups | minor | `r2/fm_10.png` | not fixed (needs a real white-tee garment) |
| 6 | The opening waits 10-45 s on black before the first shot (the ready gate: Little Havana, the prison set, the cast); headless software GL, much shorter on the Mac's GPU | menu -> opening | minor (headless) | `r1/` timeline | not fixed (the black is now clean, no HUD) |

## Prison (intro2.prisonCell, prisonWalk, counselor1, counselor2)

| # | What | Where | Severity | Shot | Status |
|---|------|-------|----------|------|--------|
| 7 | The talk tag "Dolores" floated over the top bunk (fixed 1.95 m over the root of a seated actor) instead of over the seated cellmate | prisonCell step talk | ugly | `A/intro2.prisonCell_0_talk.png` | fixed: `src/story/runner.js` hintPoint puts the tag 0.42 m over the actor's head bone (all talk triggers); verified `B/intro2.prisonCell_0_talk.png` |
| 8 | Minimap in the prison is a blank blue square (the set is 300 m over the Gulf) | prisonCell, prisonWalk | minor | `A/intro2.prisonWalk_0_follow.png` | fixed: `enterPrison` (lib/intro2Prison.js) hides `.ps-minimap` while the prison set is in use |

## Robbery flashback and escape (intro2.robbery, intro2.escape)

| # | What | Where | Severity | Shot | Status |
|---|------|-------|----------|------|--------|
| 9 | The break-free prompt "Space  Mash to break free" sat on the subtitle line, on top of "Customer: Oh no you don't!" (anchored knee-high on the player) | robbery step grab | ugly | `C/intro2.robbery_4_grab.png`, `C_grab_crop.png` | fixed: anchored at her shoulders (`intro2.robbery.js` qtePrompt) |
| 10 | The auto-driver standing still in the alley at "Lose the police" gets cuffed ("The police caught Mari") within ~50 s | escape step lose | driver only (a player keeps moving) | `C/intro2.escape_4_lose.png` | not a game bug; noted |
| 11 | The cash bag in her hand reads as a flat gray wedge | escape | minor | `C/intro2.escape_4_lose.png` | not fixed |

## Nico's side (intro2.switchNico, intro2.smuggling, intro2.packages)

| # | What | Where | Severity | Shot | Status |
|---|------|-------|----------|------|--------|
| 12 | The mission title ("LOU / NICO") sat alone on the black for missions that open on a cutscene, while the scene's own ready gate loaded | every intro mission start after the opening | ugly | `E/intro2.switchNico_0_dock.png` | fixed: `src/story/runner.js` shows the banner once the black has lifted (cap 30 s); the opening keeps its SOUTHLINE card on the black (`titleOnBlack`) |
| 13 | `TypeError: Cannot set properties of null (setting 'inCutscene')` when a mission ends during its opening cutscene | runner runSteps | console error | `reports/intro2-play-qaF.json` | fixed: guard after the cutscene await |
| 14 | Rapier panic "recursive use of an object detected which would lead to unsafe aliasing in rust" (first from `[boats]` update, then `[fx]` and every physics call), the chain stalled in intro2.smuggling's opening chase | switchNico -> smuggling, one run of two | blocker when it hits (physics dead) | `reports/intro2-play-qaF.json` | not fixed: did not reproduce in the other run (qaE passed both with 0 errors); needs the first error's origin |
| 15 | A fresh start of intro2.packages (Retry / resumed save / `--missions`) spawns a new console boat and boards Nico, but nobody is drawn at the helm (the chain from intro2.smuggling keeps his boat and shows him) | packages, fresh start | ugly | `G_helm.jpg` | fixed: `src/player/seat.js` keeps retrying the helm seat for up to 8 s while the just-spawned hull is not in yet (it hid him for the ride after one failed try at 0.5 s); verified `I/intro2.packages_2_glades.png` |
| 16 | The boat name under the speedometer runs off the right edge ("TIDEWRIGHT BLUEWRIG") | every boat | minor | `E/intro2.smuggling_1_follow.png` | fixed: `src/ui/hud.css` `.ps-vname` overflows to the left (rtl box, LRM marks keep the quotes in place); verified `J_vname.png` ("TIDEWRIGHT BLUEWRIGHT 26 \"LA NEGRA LINDA III\"" fully on screen) |

## Swamp and seaplane (intro2.swamp, intro2.seaplane)

| # | What | Where | Severity | Shot | Status |
|---|------|-------|----------|------|--------|
| 17 | **The whole 3D picture is black** through the swamp and the seaplane missions: HUD, subtitles, minimap and banners draw, the cinema black overlay is at opacity 0, the GL context is alive and ~550 draw calls go out per frame, but the frame is near-black navy. Reproduced twice (chain run qaH and a fresh-start probe). The prison, Miami Beach and Key Largo water scenes render fine in the same session type | Everglades camp (-2000, -708), all steps | **blocker** | `H_sheet.jpg`, `P_sheet.jpg`, probe `scratchpad/swamp_probe.mjs` | **fixed** (round 3): bisected over 169 src commits from Nov 21 06:37 (each commit's src archived into a scratch dir, its own vite, the swamp probe) to f102a95ed (60 FPS mode: no MSAA on the scene target). Without MSAA the scene drew straight into the composer buffer, and in the Everglades (the water's soft-edge depth / SSR colour blit out of the target being drawn, `world/env/ocean.js`) the frame came out black. `src/render/post.js` now always renders the scene into its own target (single-sample when MSAA is off) and copies it into the composer buffer, the same path the MSAA presets took (`?scenert=0` = direct). Verified: swamp mean brightness 52 (was 8.5), seaplane dock 90 (`FIX_swamp/v0.png`, `FIX_seaplane/v0.png`), 0 console errors. Cost: one full-screen copy per frame in the 60 FPS preset. Older notes: Suspect the "60 FPS mode" default preset landed ~2 h ago (81934870b lights, f102a95ed no MSAA, f68f2ec46 preset): retest the swamp with the High preset / `?p60msaa=0`; otherwise the swamp's own lighting (night/fog setup in intro2.swamp.js) |
| 18 | intro2.home and intro2.arrest not played this sweep (time) | | | | not checked |

## Round 2 (after the coordinator's follow-up)

**#17 swamp black, findings so far (not fixed):**
- Not the 60 FPS preset: `?perf60=0` is just as black (`S1/`). Not the auto exposure: making its GPU feedback state NaN-proof changed nothing (`S4/`, reverted). Not any single post pass: turning off each pass, and all of them at once (AO resolve, shafts, SSR, TAA, cinema, sun rays, bloom, grade) still gives black (`s5.log`).
- A direct `renderer.render(game.scene, game.camera)` to the canvas draws the swamp fine (`S2.jpg`, middle frame).
- The composer's scene pass target reads exactly (0, 0, 0, 0) at five points right after the RenderPass (`s6.log`): the scene pass draws nothing at all (not even sky, alpha 0), with the same scene and camera objects, 307 children, ~550 draw calls counted, no console errors.
- Next to try: whatever the post scene pass does that the direct render does not (`LOOK_V[2] = 1` ambient-to-alpha in look3.js, the msaa / depth texture target, the TAA jitter / near-plane changes at post.js ~2491-2560), or an object whose `onBeforeRender` switches the render target mid-pass. Probe: `scratchpad/swamp_bisect.mjs` (PASSES=1 / DIAG=1).
- Side find in the direct render: Spanish moss strands float in the sky over the camp (`S2.jpg`).

## Summary

Found 17 problems (+1 area not checked), fixed 11 (#1, 2, 3, 7, 8, 9, 12, 13, 15, 16, 17), left 6 (#4, 5 tee (a hard-mask shader tweak in nicoTripo was tried but not verified, reverted), 6, 10 driver-only, 11, 14 Rapier). Home and arrest still not played.
All fixes verified by re-shots / frame probes in the headless game, 0 console errors in the verifying runs.

Worst remaining:
1. #14 intermittent Rapier "recursive use" panic between switchNico and smuggling (physics dead when it hits).
