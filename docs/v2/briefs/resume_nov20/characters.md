# Characters agent: resume notes (Nov 20, 08:25, paused for the laptop shutdown)

## Done (committed on stage-1)
- `544b7d42` Dual-quaternion skinning (`src/player/dqSkinning.js`) for people (`src/npc/people/lib.js`) and heroes
  (`src/player/nicoTripo/index.js`). `?dq=0` = old skinning. The lead approved the NPC elbow and shoulder sheet.
- `17508b20` Jiggle rework: shared springs `src/player/softTissue.js`, Mari `src/player/mari/jiggle.js`, NPCs
  `src/npc/people/jiggle.js` + `src/npc/arch/character.js` (30 m, LOD0/1, hit kicks, never kids/teens). `?jiggle=0`.
- `5fca5591` Armpit holes capped (`apose_lifeguard.py` leftover pass), Mari's corrective unfold, Mari + c01 rebuilt.
  **The lead rejected Mari's result:** flaps and dark slots remain at both armpits (worse on the right).
- `0f064c01` Shots and sheets in `docs/v2/shots/characters_nov20/`.
- This note's commit: `tools/v2/player/char-closeups.mjs` (adds `--only poses`: run and pistol-aim close-ups) and
  c01 close-ups at `docs/v2/shots/characters_nov20/after2/c01_*.jpg` (front, side and back of both armpits; idle,
  walk, run). These shots are not reviewed yet.

## In progress (NOT committed, not verified in game)
The lead's bigger fix: bind Mari in her own arms-down scan pose, with no cut-and-cap and no T-pose lift.
- `tools/v2/player/rebind_armsdown.py` (new, untracked): the clean scan takes the T-pose rig's weights through
  index and UV twins. Every bone is Kabsch-posed onto the scan, and the shoulder zone weights are smoothed. That
  pose is applied as the bind, and LOD1/2 are decimated from the scan. The nodes are put back in the T-pose and
  exported with `export_rest_position_armature=False`. The node rest matches the old GLB exactly (checked), so
  the runtime retarget, IK and ragdoll stay unchanged; only the skin's inverse bind matrices are arms down.
  Log: posed rig vs scan median 4.5 mm, p95 1.8 cm; 21 of 52 bones fitted (the rest have too few dominant
  vertices and keep their parent's pose).
- `tools/v2/npcs/apose_lifeguard.py` (modified): with `--orig 1` it also writes `<id>_scan.npz` and
  `<id>_tpose_src.npy`.
- `tools/v2/player/build_mari.sh` (modified): the corrective step is removed and a rebind step runs after the
  underarm fix. Do not commit it until the game check passes.
- Built output, unverified, kept outside git: `tools/v2/npcs/out/mari_armsdown/staged/` (GLB, json, textures)
  and `.../apose/` (npz/npy intermediates). `public/assets/characters/mari/` is back to the committed build.
- `tools/v2/player/seatfit.mjs` (untracked) belongs to another agent. Don't touch it.

## Next steps
1. `cp tools/v2/npcs/out/mari_armsdown/staged/* public/assets/characters/mari/`, then run
   `node tools/v2/player/char-closeups.mjs --tag after2 --only mari,poses,strips`. Check the console errors in
   `after2_hero.json`, then check the underarms from front, side and back while standing, walking, running and
   aiming.
   Watch for: the hands and fingers (the scan's wrist and finger pose is now the bind), the aiming armpit (the arm
   now swings up from the bind), and the jiggle masks (`paintWeights` assumed T-posed arms are far from the chest).
2. If it is clean: rebuild through `build_mari.sh` (or reuse the staged output), refresh `sheet_mari_underarms.jpg`
   with `/private/...scratchpad/sheets.py` (recreate it: rows of before/after crops), and commit the Mari assets,
   `rebind_armsdown.py`, `build_mari.sh` and `apose_lifeguard.py` with pathspecs.
   `src/player/mari/shoulders.js` turns itself off when meta has no `corrective`.
3. If it is not clean: fall back to the Blender repair (bridge the armpit loops, re-weight with a smooth falloff).
4. c01: review `after2/c01_*.jpg`. If c01 has flaps, give it the same rebind (it goes through
   `rig_person.py`, Draco, people pipeline).

## Next (user, Nov 20 ~08:50)
Per-woman jiggle scaling by body size and clothing; see the README in this folder for the spec. Tuning baseline: commit 24655226 (softTissue.js).

## Update Nov 20 (afternoon)
- Done: per-woman jiggle `9d41dec9` (softFactors.js, factor table and clip in docs/v2/shots/characters_nov20/).
- Mari arms-down rebind, checked in the game (`after2/sheet_armsdown_*.jpg`): **arms hanging, walking and running are
  clean from the side** (no flaps or slots), **but aiming is broken**: with the arm 90 degrees from the bind, the back
  of the shoulders balloons out (reproduced offline: `after2/blender_armsdown_aim_vs_down.jpg`; removing the
  weight smoothing does not fix it: `blender_aim_smooth6_vs_0.jpg`). The back view also still shows dark baked texture
  marks at the back of the armpits (albedo, not geometry). **Not committed**; `public/assets/characters/mari` is back
  to HEAD. Builds: `tools/v2/npcs/out/mari_armsdown/staged` (smoothing 6), `staged_smooth0`.
- Next options: (a) a "raised arm" corrective on the arms-down bind: per scan vertex, the delta between the old
  T-bound rig posed to the aim pose (clean there) and the new bind posed the same way, blended in by arm elevation
  (shoulders.js already blends by arm direction; flip it); (b) bind at a 45-degree A-pose (halves both errors);
  (c) paint the dark posterior-armpit texels (underarm_fix.py faces were chosen on the T-pose mesh).

## Update Nov 20 (evening): raised-arm corrective + armpit repaint (lead's pick), NOT committed
- New tools (untracked): `tools/v2/player/raised_corrective.py` (keys armUpSide/Fwd L/R = T-bound shape - arms-down
  shape at the T and aim poses, refined against DQ x0.85 skinning; numeric gap p95 2.2 -> 0.5 cm),
  `tools/v2/player/armpit_paint.py` (repaints the dark baked texels at the back of the armpits: skin tone + own
  detail). `build_mari.sh` (modified) runs rebind -> raised -> merge; `apose_lifeguard.py` (modified) writes the scan.
  `src/player/mari/shoulders.js` (modified, backward compatible): drives armUp* by upper-arm elevation 30->80 deg
  (smoothstep), split side / forward; the old armDown path still works for the committed build.
- In game (`after3/sheet_raised_corrective.jpg`): **standing, walking, running, back and side: clean** (no flaps,
  no dark slots: the repaint works). **Aiming: the shoulders still balloon**, as without the keys. Unknown whether the
  keys are active while aiming: the logging run (`--only poses` prints `aim morphs`) died waiting 25 min for the
  browser slot. Offline (Blender's own DQ) the keys barely change the balloon either, so the target / delta model
  may not match three's skinning. Next: get the influence log; if they are ~0 fix the driver; if ~1, compute the
  delta with the game's exact skinning (or bind halfway, ~45 deg, rebind_armsdown with a partial pose).
- Built output: `tools/v2/npcs/out/mari_armsdown/staged_raised/` (GLB + painted albedos + tbind). Public assets are at
  HEAD.

## Update Nov 20 (12:30)
- Driver fix committed `6ee1cb32` (shapes were set before the aim pose existed; now onBeforeRender). Repaint `39f72453`.
- Arms-down build with game-pose correctives (`tools/v2/npcs/out/mari_armsdown/staged_final/`): side underarms
  clean, back flaps much smaller, walking / running better; **aiming looks the same as the committed build**
  (`committed_aim/` vs `after5/`: the round shapes in the close over-shoulder aim shots are the upper arms seen
  end-on plus the same small tear; not a regression). A dark crease remains where the arm meets the back (geometry,
  the ORM has no AO). Not shipped (lead rule: clean from every angle); `public/assets/characters/mari` is at HEAD.
  To ship: `cp tools/v2/npcs/out/mari_armsdown/staged_final/mari.{glb,json} public/assets/characters/mari/`.

## Update Nov 20 (13:05): back crease / rifle tear round, no clean improvement shipped
- New offline loop: `tools/v2/player/pose_render.py` renders the hero GLB in poses captured from the game
  (`char-closeups.mjs --only poses` now also writes pose_idle / pose_walk), skinned exactly like the game. The game
  and the offline renders agree (docs/v2/shots/characters_nov20/poses2/ has the captured poses).
- Tried: (a) relaxing folds in the posed space and mapping back (made dark holes; dropped); (b) stronger weight
  smoothing in the shoulder zone at rebind (REBIND_SMOOTH=8): offline slightly softer idle crease and a cleaner right
  rifle armpit, but in game (after6/ vs after5/) the difference is marginal, so not shipped.
- What the crease / tear are: the back crease is the posterior armpit skin folding as the relaxed arm hangs ~10 deg
  further out than the scan; the jagged bits are the tank top's armhole rim (raised cloth edge) separating from the
  skin under it when the arm swings back or forward. Next ideas: weld / shrink-wrap the armhole rim onto the skin
  in the scan before binding, and a pose-space corrective for the relaxed idle arm (target: scan surface).

## Update Nov 20 (13:40): hem weld + relaxed-hang corrective (2 attempts), NOT shipped
- Attempt 1 (`rebind_armsdown.py` hem weld 14 mm, bright cloth; `raised_corrective.py hang=<pose_idle.json>`
  delta-mush key armHangL/R, `meta.hang` = arm elevation in the scan / the relaxed stance; driven in
  `src/player/mari/shoulders.js`): offline (pose_render, game poses) the standing back crease and the back-side flap
  are clearly softer (`docs/v2/shots/characters_nov20/weld_hang/cmpw_idle.jpg`); the rifle tear is unchanged
  (`cmpw_rifle.jpg`). Attempt 2 (wider weld 20 mm): ragged hem lines, tear still there (`cmpw2.jpg`).
- The in-game check of attempt 1 never ran (browser slot busy 25 min), so per the lead's rule nothing shipped;
  `public/assets/characters/mari` = c99a26b0. Built output: `tools/v2/npcs/out/mari_armsdown/staged_weld_hang/`.
  To test: copy mari.glb + mari.json from there, `node tools/v2/player/char-closeups.mjs --tag after7 --only
  mari,poses`, compare after7/ with after5/ (c99a26b0).
- Rifle tear: not the hem (the weld did not touch it); it sits along the tank's side seam under the raised arm.
  Likely the scan's own side-seam fold; next idea: include it in the raised-arm key's relax (game rifle pose) or
  weight the side seam to Spine2 only.

## Update Nov 20 (14:05): weld + hang checked in game, NOT shipped; Mari work paused
- In game (`after7/sheet_c99a26b0_vs_weld_hang.jpg`, standing / walking / running, back and both underarms): the
  difference from c99a26b0 is marginal (right underarm a little cleaner, back crease about the same), so per the
  lead's rule it was not shipped. The aim shots did not complete (the game took 316 s to boot; the 420 s browser
  watchdog ended the session). Not verified: whether armHangL/R are actually on in game (the offline renders forced
  them to 1); log `mesh.morphTargetInfluences` in the standing pose first if this is picked up again.
- Later items: (1) the side-seam tear under the raised arm when aiming the rifle (tank side seam, not the hem);
  (2) the back crease where the hanging arm meets the back (check the hang key's influence in game, then tune).
