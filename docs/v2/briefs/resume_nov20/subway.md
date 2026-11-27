# Subway (Southline metro) rework — resume note, Nov 20 08:35

## Done (committed)
- `tools/v2/metro/hd_textures.py` + `public/assets/metro/hd/*` — 2K station surfaces with normal + roughness maps
  (glazed wall tiles with grout, coral accent tiles, terrazzo floor, tactile edge, stair nosing, brushed steel, slat
  ceiling, concrete), detail from the library's Concrete 3 PBR scan.
- `tools/v2/metro/convert_s1train.py` + `public/assets/metro/s1_train.glb` (20 MB, 221k tris) — the user's Subway 1 kit
  car pair with full interior; door leaves split per side (`cN_door_<k>_<p|n>_<a|b>`), real-brand ad cards dropped.
- `tools/v2/metro/nov20_before.mjs` + `docs/v2/shots/metro_nov20/before_*.jpg` (before_01 is black: title overlay).
- `docs/v2/briefs/REQUESTS.md` — 5 model generation requests (fare gates, screen doors, LED pendant, signs, totem).
Nothing here is loaded by the game yet; the old metro still runs.

## In progress (UNCOMMITTED, never run in the game yet)
- `src/world/metro/metro.next.js` (the rewritten metro.v2.js, parked under a name the module loader ignores so the
  running game keeps the old metro; to resume: `mv metro.next.js metro.v2.js`), new `line.js`, `station.js`, `train.js`, `tunnel.js`, `riders.js`,
  `mat.js`, `art.js`: real underground stations under the kiosks (walk down, no teleport/prompt), closed-loop line with
  4 timetabled trains, platform screen doors, walk-on boarding, player carried in the car frame, staged riders seated /
  holding poles, made-up brand art. Bundles cleanly with esbuild; untested at runtime.
- `src/main.js` hooks: `game.playerColliderFilter` (KCC + ground rays + skip liftOutOfGround / probeWater / y<-20
  respawn while set) and `game.carryPlayer(dx, dy, dz, dyaw)`.
- `src/world/environment.js`: no underwater look while `game.metro.cameraInside`.
- `tools/v2/metro/nov20.mjs` — test: `--only smoke` (build + free-camera shots) and full walk-down / board / ride / exit.

## Next steps
1. `perl -e 'alarm shift; exec @ARGV' 2400 node tools/v2/metro/nov20.mjs --only smoke --st 2` (slot is often busy).
   Fix console errors; check `[metro] line ...` log, kiosk end-wall cut count, station build, lighting levels
   (LIGHT_ROWS intensities in station.js, RIG.uAmb in mat.js), the shader compiles (mat.js onBeforeCompile).
2. Verify the kiosk stair -> passage junction (cutEndWall in metro.v2.js removes the Base end wall below ground).
3. Full run without `--only`: walk-down frames, doors fully open, boarding, 30 s ride drift (report.json rideDrift /
   riderDrift should be ~0), walk off. Tune seat positions in train.js SEATS against shots.
4. Check boards.v2.js / subwayLife.v2.js still work (they read S.mode/here/root/T/kit.station).
5. Before/after sheet, CONVENTIONS.md metro section, then commit metro files + main.js + environment.js together.
