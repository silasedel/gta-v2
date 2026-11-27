# Overnight: real 60 fps in the Mac app (Nov 22)

User (going to bed, films tomorrow): "Make sure it actually runs at 60 FPS though. So keep working on it till it works at
60 FPS somehow."

## Where it stands (clean bench of the built app, Nov 21 22:30, `docs/v2/reports/bench-final_nov22.json`)
Electron app, fullscreen 1512x949 CSS at 2x DPR, preset high, internal render scale 0.63 with TAA, `?benchroute=full`.

| segment | p50 ms | p95 | p99 | cpu50 | draws | top CPU (ms/frame) |
|---|---|---|---|---|---|---|
| downtown | 34.3 | 91.7 | 190.7 | 34.4 | 762 | render 19.4, upd:anon#2 9.7, upd:anon#76 3.0, world.step 2.6 |
| night | 33.4 | 83.3 | 124.4 | 30.1 | 771 | render 16.1, upd:anon#2 4.4, world.step 3.8, interiors 2.8 |
| brickell | 42.4 | 100 | 149.6 | 32.1 | 582 | render 13.2, world.step 7.9, upd:Jo 4.9, upd:anon#2 3.4 |
| keys | 42.5 | 85.1 | 124.9 | 41.5 | 1081 | render 21.1, world.step 6.6, upd:Jo 4.1, upd:anon#2 2.8 |
| glades | 23.8 | 32 | 38.8 | 19.7 | 449 | render 9.6, world.step 2.4 |
| chase | 41.7 | 83.5 | 108.6 | 39.4 | 782 | render 17.4, upd:Jo 5.2, upd:anon#2 4.6, world.step 4.4 |
| interior | 31.5 | 41 | 48.6 | 29.4 | 661 | render 14.9, world.step 4.3, peds 2.0 |

Many of the worst frames have a big gap with little JS work (e.g. gap 566 ms, work 33 ms): something outside the measured
updaters (GC, texture/geometry upload, shader compile, or the compositor) stalls the frame.

## Target
In the built app on this route: **p50 ≤ 16.7 ms in every segment** (60 fps), p95 ≤ 25 ms, no frame > 100 ms while
driving. The look must not visibly drop: same cameras before/after (downtown street with distance, Keys bridge,
glades, a night shot), no missing objects, no new popping, resolution stays ≥ the current internal scale with TAA.
If a segment truly can't reach it without visible loss, get as close as possible and say exactly what's left.

## Rules for the three overnight agents
- Read `docs/v2/reports/perf_60fps_plan.md` (all of it: measurements, what's done, what failed) and
  `/private/tmp/claude-501/-Users-silasedel-Downloads-Apps-Games/c2505566-8dff-41fa-a915-5c2b9754c105/scratchpad/common.txt`.
- The machine is otherwise idle overnight. Before any benchmark, quit the user's open game (`osascript -e 'quit app "Southline"'`).
- **One benchmark at a time across all agents:** hold `BENCH_LOCK` (mkdir
  `/private/tmp/claude-501/-Users-silasedel-Downloads-Apps-Games/c2505566-8dff-41fa-a915-5c2b9754c105/scratchpad/BENCH_LOCK`,
  rmdir when done; wait if it exists and its owner pid is alive). Headless correctness checks don't need the lock.
- Bench your change the same way: `npx vite build --outDir <yours>` then
  `node tools/v2/bench.mjs --label <x> --web <yours> --q "&benchroute=full"` (one warm-up launch first, then measured), or a
  single segment for iteration. Compare old vs new by flag in the same session.
- Every change behind a URL flag that restores the old path, default on only after before/after screenshots match.
- Own only your files (below). Commit each step with exact paths; Co-Authored-By line; don't push.
- Append your results to the "Overnight Nov 22" section of `docs/v2/reports/perf_60fps_plan.md` (create it; add only
  your own subsection) with before/after numbers.
- Work until the target is met or about 7 hours pass, then stop and report.

## Ownership
- **Agent R (render submission):** `src/render/**`, material/batching code in `src/world/miami/tilebuild.js` and
  vegetation/prop pools. Cut render CPU (13-21 ms) and draws (450-1,080): shadow pass cost (caster counts, cascade update
  rate, static shadows cached), material/program variants, atlas + merge for street props and library buildings, one
  shared fade shader for shrub LOD bands, far HLOD proxies, frustum/occlusion culling of interiors and hidden sets,
  `renderer.info` per pass.
- **Agent U (update loop + physics + GC):** identify and fix the anonymous updaters (`upd:anon#2`, `upd:Jo`,
  `upd:anon#76`, `upd:anon#39`, `upd:anon#41`) and `world.step` / `fixed:vehiclesFixed`: time-slice, distance LOD for
  peds/traffic/props, fewer physics bodies and sub-steps far away, zero-allocation hot loops (car damage raycasts caching
  first). Files: `src/vehicles/**` (not lamps/plates), `src/npc/**`, `src/physics/**`, `src/gameplay/**` updaters.
- **Agent S (stalls + streaming + frame pacing):** the big gap-with-little-work frames: trace them in the app (CDP
  Tracing with GC, GPU and compositor categories), then fix: spread texture/geometry uploads, prewarm shaders before
  they're needed, slice tile builds under 4 ms, move geometry building to a worker, avoid main-thread GC spikes. Also make
  the frame pacing steady at 60 on the 120 Hz display. Files: `src/world/miami/stream.js`, tile build scheduling,
  `src/render/perfGuards.v2.js` warm-up, `desktop/app/main.cjs` flags.
