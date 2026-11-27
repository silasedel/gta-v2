# Crash report, Nov 21: the desktop app dying in the robbery / payday-loans part of the intro

## What happened on the user's Mac

These sources were checked: the Electron logs (`~/Library/Application Support/Port Solana/logs/app.log`, `crash.log`), Crashpad, `~/Library/Logs/DiagnosticReports` and the macOS unified log.

- **No native crash.** Crashpad is empty, there is no `.ips` for Electron, and `crash.log` has no `renderer gone` or `GPU gone` line for today. The unified log shows that the app was **quit**: at 08:03:29 it logged `Checking whether app should terminate ... App termination approved` (a Cmd-Q or a menu Quit), followed by a normal `QUITTING`.
- **Right before the quit, the game froze.** From 08:03:19 the GPU helper (pid 7375) was compiling Metal shaders back to back, each taking 200–330 ms in `MTLCompilerService`. At 08:03:22 the audio stopped (`Released NoIdleSleepAssertion "Playing audio"`) and the window went not-visible. It was quit 7 s later. To the player, that looks like a crash.
- **Shader compile storms through the whole session.** Metal compiles from the game's GPU process, per minute (count, then compiler seconds):
  - 07:08 (boot): 725 compiles, 128 s
  - 07:50: 480 compiles, 123 s
  - 07:51: 580 compiles, 59 s
  - 07:57: 405 compiles, 54 s
  - 08:00: 136 compiles, 12 s
  - 08:03: 39 compiles, 10 s, in the 4 s before the freeze

  Each compile ties up the GPU process, and the main thread blocks on it.
- **Memory was very high and climbing.** The memory sampler showed the renderer ("Tab") at 5.9–8.2 GB and the GPU process at 3.4–5.4 GB today. The Nov 20 session that hung (`renderer unresponsive` at 00:42) had reached Tab 14.4 GB and GPU 6.6 GB.

## Reproduction (headless, `tools/v2/perf/soak_nov21.mjs`)

The soak runs these phases in order, sampling every 10 s:

1. The intro auto-played from `intro2.opening` to `counselor2`: prison, counselor, payday robbery, rooftop escape, arrest.
2. Two laps in and out of 8 downtown stores.
3. A sedan drive with 5 hops across the city.
4. A 3-star chase.
5. The intro again.

Each sample records the JS heap, renderer.info (geometries, textures, programs), the live lights, the decoded audio still alive, frame stalls over 250 ms, WebGL context loss, and the vmmap footprint of its own GPU and renderer processes.

**Before** (10-minute run, old code: `&gpujanitor=0&gatevariants=0&precompileinst=1`):

| | boot | end of intro pass | 10 min |
|---|---|---|---|
| shader programs | 998 | 1,705 | 1,725 |
| geometries | 1,363 | 3,241 | 3,539 |
| textures | 1,114 | 1,911 | 2,309 |
| decoded audio | 282 MB | 596 MB | 708 MB (max 761) |
| JS heap + ArrayBuffers (`performance.memory`) | 2,838 MB | 3,364 MB | 4,196 MB (max 4,315) |

The program count grew by about 700 during the intro (prison +400, robbery and escape +100) and never came down. Decoded audio rose by about 100 MB in the robbery alone. The heap sat right at the 4 GB `--max-old-space-size` of the desktop app.

### Causes found

1. **Shader program explosion.** A census of `renderer.info.programs` by cache key, after the first intro pass, counted 1,725 programs. 539 of them were the variant actually drawn (sRGB-linear HDR target, 4 directional, 10 point and 4 spot lights). About 300 were dead variants that nothing draws:
   - 154 built at boot before the light rig was complete (3 directional lights, 1 point, 0 spot; the weather lightning light and the spare lights arrive later);
   - 69 + 45 + 6 built for the canvas with tone mapping (ACES, then Neutral) instead of the HDR target;
   - 10 + 4 built for odd light counts.

   On top of those, `render/precompile.v2.js` compiled every loaded model material **three times** (plain, instanced, instanced with colors). three.js keeps every program a material was ever built with until `material.dispose()`. On Metal each program is several pipelines, about 0.5 s of compiler time, and they stay in GPU memory. These are the compile storms and the freeze.
2. **Forgotten GPU objects.** Mission sets, cutscene props and pooled meshes are removed from the scene without `dispose()`. three.js never frees those geometries' buffers or those materials' programs, and its VAO cache keeps the attribute arrays alive on the CPU as well. Geometries rose from 1.4k to 3.5k.
3. **Decoded audio never released.** `core/audio.js` banks keep every decoded recording, and so do the story soundscape beds. They are decoded as 32-bit float at 48 kHz, roughly 10× the file size: a single ambience bed is 13–29 MB, the ambience bank alone is 433 MB and vehicles 139 MB. By URL, after a run: ambience 326 MB, music 163 MB (three club tracks while near the club), vehicles 112 MB (police radio 56 MB), combat 52 MB, footsteps 24 MB, voices 22 MB.
4. **Not the cause:**
   - no WebGL context loss in any run;
   - lights stay at the fixed budget (perfGuards spares);
   - the 19 retargeted clips and the 209 re-rigged people showed no growth of their own;
   - interiors are flat: lap 2 matched lap 1 (programs 1,729 → 1,732).

## Fixes

| File | Change |
|---|---|
| `src/render/gpuJanitor.v2.js` (new) | (a) A geometry, material or instanced mesh is freed after it has gone 90 s without a draw **and** the last object that drew it is no longer under any Scene. Owner-managed objects (their own dispose listeners) and geometry whose CPU arrays were dropped are never touched. (b) **Stale program sweeper:** every 30 s, a material's programs other than its current one that have gone unused for 150 s are dropped. A program no material uses is deleted, exactly as three.js does on dispose. Released programs report `isReady()` so no wait loop hangs. Stats: `game.gpuJanitor`. Off: `?gpujanitor=0`, `?progsweep=0`. |
| `src/render/precompile.v2.js` | Compiles only the variant a model is loaded as. The two speculative instanced variants per material are gone. `?precompileinst=1` = old. |
| `src/perf/shaderGate.v2.js` | A known material drawn as a new kind of object (instanced, instance colors, skinned, batched) used to link that variant synchronously inside the draw. Now the variant is compiled in the background and drawn once it has linked, the same way as a new material. `?gatevariants=0` = old. |
| `src/core/audio.js` | Decoded-bank cap of 160 MB. Past it, the least recently played recordings of the lazily loaded banks (ambience, vehicles, venues…) are dropped after 90 s unused. Footsteps, voices and combat stay. A dropped recording reloads when asked for. `audio.debug.bank`; `?audiocap=0` = old. |
| `src/story/soundscape.js` | A bed that stops, and the last scene's spot sounds, leave the decode cache. |
| `desktop/app/main.cjs` | The 60 s memory line in `app.log` now also logs `game heap / prog / geo / tex / calls / fps / mission / inside / lost`, so the next report names the mission and shows what was growing. |

## Proof: 20-minute soak with all fixes (`docs/v2/reports/soak-final.json`)

The run covered intro, 2 interior laps, drive, chase and the intro again: 1,122 s and 100 samples. It finished with **0 console errors and 0 WebGL context losses**.

| | boot | end of intro pass 1 | end (20 min) | max | before (10 min) |
|---|---|---|---|---|---|
| shader programs | 992 | 735 | **681** | 1,321 | 1,725 |
| textures | 1,089 | 1,332 | **657** | 2,456 | 2,309 |
| geometries | 1,332 | 2,200 | 3,264 | 3,746 | 3,539 |
| decoded audio | 282 MB | 306 MB | **443 MB** | 473 MB | 708 MB (max 761) |
| JS heap + ArrayBuffers | 2,786 MB | 3,387 MB | 3,893 MB | 4,732 | 4,196 |
| GPU process footprint | 10.0 GB | 10.4 GB | **9.3 GB** | 16.1 GB (intro, 215 s) | (not measured) |
| renderer footprint | 8.6 GB | 6.6 GB | **6.9 GB** | 8.6 GB | (not measured) |

- **Flat across the second intro pass.** The robbery and escape replayed after 13 minutes of other play:
  - programs 729 → 681, going down;
  - geometries 3,105 → 3,266 (+160; the first pass added +815);
  - audio 332 → 376 MB;
  - heap 3.81 → 3.84 GB.
- **What the janitor freed** in 20 min: 793 geometries, 1,123 materials, 64 instanced meshes, 847 shader programs (3,169 stale references).
- **Frame stalls over 250 ms:** before, 13 per minute (120 in 9.3 min); after, 9.4 per minute (176 in 18.7 min). The machine was shared with other agents' browsers, so these are indicative only.

### Not done / open

- About 3.2 GB of ArrayBuffer backing store stays in the renderer (`Runtime.getHeapUsage`: 0.62 GB of JS objects plus 3.25 GB of backing store). Only 0.86 GB of it is geometry still in the scene. The rest was not attributed: a heap snapshot of that size was too heavy for the shared machine. Likely holders are WASM memory (Rapier) and model / texture caches outside the scene. This is the next memory item.
- Geometry still grows with **new** places visited: 1.3k → 3.3k over the tour. It is bounded per place (interior laps and the second intro pass are flat).
- The Metal compile counts could not be compared headless (macOS caches compiled Metal shaders system-wide across runs). The program counts above are the reliable measure. On the user's Mac, check the `game ... prog` lines that now appear in `app.log`.
- The desktop app was not re-run (`npm run desktop:dev`); every run here was the headless dev server.

## Everglades frame time (to-do item: 31–39 ms in the app, target 20 ms)

Tool: `tools/v2/perf/glades_nov21.mjs`. It runs an airboat chase down a glades waterway, counts triangles per pass and per object, and A/Bs each system at a fixed camera (`--static --reach x,z,h`). Reports: `docs/v2/reports/glades-*.json`; shots: `docs/v2/shots/perf_nov21/`.

**Where the frame goes (river at -2397, -1026, looking downstream).** The main pass is 9 M triangles and 430–520 draws:

| Source | Triangles |
|---|---|
| countryside vegetation (marsh / hammock plants) | 2.2 M |
| cypress mid-LOD model, bark + needles | 1.26 M |
| far car impostors (`car-far`) | 0.6–0.7 M |
| ferns | 0.48 M |
| far city tile batches | 0.3 M |
| oak bark | 0.27 M |

Shadow passes are small: 0.34 M triangles in the 4096 map and 0.11 M in the 2048 map. The airboat run's CPU side is about 10–15 ms (render 10–11 ms, physics 3–4 ms), so the frame is GPU-bound on vegetation geometry and alpha-tested foliage.

**Change.** In `src/world/everglades/cypress.js`, the decimated cypress model now runs to 380 m instead of 500 m, and the card trees take over beyond that. A 20 m cypress at 380 m is under about 45 px tall. `?glmid=500` = old.

| | before | after |
|---|---|---|
| cypress mid-LOD triangles at the same camera | 1.26 M | 0.78 M (**−0.48 M, −38 %**) |
| look | `glades_before.jpg` | `glades_after.jpg`: same tree line, no visible pop |

**Frame time: not proven.** Headless frame and GPU-timer numbers swung from 18 to 109 ms between identical samples. Three to four test browsers were sharing the GPU, so ms before and after cannot be compared honestly. The triangle numbers are deterministic. Measure in the app with the in-game bench (`tools/v2/bench.mjs`, glades segment) on a quiet machine.

**Next, by size** (owned by the vegetation and vehicle tracks, not touched here):
- countryside plants in the glades: 2.2 M triangles. Thin the mid band or use impostors past ~150 m.
- `car-far`: 0.6–0.7 M triangles of far cars in a swamp view, probably the highway. These should be impostors or culled behind the tree line.
- ferns: 0.48 M.

### Round 2 (lead: the vegetation and vehicle cuts are mine now; measured with one test browser on a quiet machine)

Run: `node tools/v2/perf/glades_nov21.mjs --plan "old:&glmid=500&fernview=0&gcview=0&carcull=0,new:" --static --run --noprofile --secs 44 --reach "-2396.59,-1025.88,0.3927"`. It plays the same river view, then a 44 s airboat run, in one browser at 1280 x 720. Reports: `glades-old.json`, `glades-new.json`.

**Cuts**
- **Marsh and hammock plants (`world/vegetation/countryside.js`).** Ground cover in the near cells (tall grass, fill, half grass, pebbles) was never view-tested, so every plant around the camera was drawn. Each plant is now sphere-tested against the view. The margin grows with distance (1.2 m + 13 %), which covers the 6° turn or 5 m move before the bucket is rebuilt, and everything within 4 m is always kept. Ground cover casts no shadows, so nothing hidden behind the camera can show up as a missing shadow. Trees and shrubs are unchanged because their shadows can fall into view. `?gcview=0` = old.
- **Far cars (`vehicles/glb/glbCar.js`).** The far mesh was drawn at any range: 22–26 car meshes 6.3–6.5 km away, one of them 229 k triangles. Each car LOD now has an empty level past 900 m (× 2.2 for heavy vehicles), where a car is about 3 px. Culled counts as far for `vehicles.js`, so it does no per-frame wheel or driver work. `?carcull=0` = old.
- **Ferns (`world/everglades/springs.js`).** The 1.4 k-triangle clumps stood all around the camera out to 100 m. The laid-out set is kept, but only clumps inside a frustum 28° wider than the camera's, plus everything within 8 m, are written to the pools. This is redone after a 9° turn or a 6 m move. `?fernview=0` = old.
- **Cypress mid-LOD** to 380 m, from round 1.

**Same river camera (static census)**

| | old | new |
|---|---|---|
| tall grass (`gc:tall`) | 8,938 plants, 1.18 M tris | 1,335 plants, 0.18 M |
| fern clumps | 359 (0.50 M tris) | 108 (0.15 M) |
| far car meshes | 22 (0.76 M tris) | 0 |
| whole frame | 9.3–9.4 M tris, 480–545 draws | 7.4–7.5 M tris, 435–475 draws |

**Airboat run (44 s, ~1,600 frames each)**

| | old | new |
|---|---|---|
| median frame | 18.7 ms | **17.1 ms** |
| p95 frame | 26.8 ms | **22.2 ms** |
| GPU timer (median) | 19.9 ms | **15.9 ms** |
| triangles / frame (avg) | 6.59 M | **5.70 M** |
| draws / frame (avg) | 403 | 394 |
| console errors | 0 | 0 |

**Look.** `docs/v2/shots/perf_nov21/glades_old_vs_new.jpg` stacks old over new. The banks, grass at the waterline, ferns and the tree line match. Three things differ, and none of them comes from the cuts:
- the morning mist over the far bank: the game clock is 9:28 in the old shot and 10:11 in the new one, and the mist fades with the hour;
- an NPC airboat in the new shot;
- the player standing in the water in the new shot (the test rig).

Nothing pops while the view turns: the margins cover the rebuild step.

**Caveat on the target.** These numbers are headless at 1280 × 720. The user's app renders 1512 × 949 at 2×, about 6× the pixels, so the in-app frame is still above 20 ms wherever it is fill-bound. The next lever there is resolution (dynamic resolution or render scale in the glades). Check in the app with `tools/v2/bench.mjs`.
