# 60 fps plan (Nov 21): measured in the Mac app at the user's resolution

## How it was measured

```
node tools/v2/bench.mjs --label full_before --web <vite build> --q "&benchroute=full"
```

This runs Electron (unpackaged) on a fresh production build, fullscreen at 1512×949 CSS, 2× DPR (a 3024×1898 canvas), 120 Hz display paced to 60. The route is the new `?benchroute=full` in `src/perf/bench.v2.js`:

1. downtown, day (drive)
2. downtown, night (drive)
3. Brickell (drive)
4. the Keys bridge (drive)
5. the Everglades (airboat, NPC pilot, chase camera)
6. a 3-star chase downtown
7. a store interior (walk)

Each teleport has a settle window that is reported apart and kept out of the gate. Report: `docs/v2/reports/bench-full_before.json`.

**The machine was not quiet.** Load average was 12.5 at the start and 29 at the end, because about 13 other agent processes were running. The CPU numbers below are inflated, probably 1.5–2×. The shape of the problem is still clear. Re-measure each step with the same route, ideally with the other agents paused.

## Results (preset "high", internal render scale 0.63 with TAA already on, MSAA 2)

| segment | p50 | p95 | p99 | >33 ms | CPU p50 | draws | tris | programs | textures | heap MB | GCs | top CPU systems (ms / frame) |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| downtown | 74.9 | 366 | 1009 | 257/257 | 66 | 755 | 8.0 M | 1284 | 2098 | 3559 | 33 | render 47.3, vehicles 17.7, physics 15.9, city 4.3 |
| night | 58.5 | 125 | 167 | 367/370 | 49 | 773 | 8.6 M | 1320 | 2272 | 4336 | 46 | render 25.7, physics 12.4, city 4.3, vehicles 4.2 |
| brickell | 74.9 | 179 | 407 | 279/279 | 68 | 599 | 4.5 M | 930 | 2053 | 3367 | 28 | render 28.9, physics 17.4, peds 7.8, vehicles 4.7 |
| keys | 74.8 | 142 | 325 | 364/364 | 69 | 1125 | 8.3 M | 895 | 2096 | 3708 | 48 | render 41.2, physics 8.4, veg wind 5.5, peds 2.9 |
| glades | 46.6 | 59 | 71 | 612/634 | 42 | 464 | 5.2 M | 825 | 1820 | 3869 | 40 | render 19.6, physics 6.5, everglades 3.5 |
| chase | 75.0 | 159 | 825 | 250/250 | 70 | 791 | 8.7 M | 774 | 1867 | 3937 | 28 | render 29.7, physics 21.3, vehicles 18.1, city 4.9 |
| interior | 56.7 | 74 | 77 | 268/271 | 53 | 667 | 6.3 M | 787 | 1699 | 3799 | 15 | render 23.9, physics 9.9, peds 4.0 |

- Gate: 2,425 frames, p50 58.6, p95 126, p99 367 ms, 2,397 frames over 33 ms. **Fail.**
- GC: 519 collections and 31.7 GB allocated over the run, about 65 MB/s of garbage. The JS heap plus array buffers sits at 3.4–4.3 GB.
- The GPU timer is not available under ANGLE-Metal (`gpu null`).

## What the numbers say

1. **The game is CPU-bound, not pixel-bound.** CPU work per frame (p50 42–70 ms) is almost the whole frame. The app already renders at 0.63 internal scale with TAA, so lowering resolution further would cost image quality and buy almost nothing. What matters is CPU time per frame.
2. **Draw submission (`render`, 20–47 ms CPU)** is the biggest single cost. Every three.js draw costs program, uniform, VAO and state calls through ANGLE. There are 460–1,125 draws, 775–1,320 live programs and 8 M triangles a frame.
3. **Physics (`world.step`, 6.5–21 ms)** is the second biggest. Rapier steps every body and collider in the streamed area, plus traffic, peds and the chase's police cars, at a fixed rate with catch-up sub-steps.
4. **Vehicles update (`upd:Zt` = `vehicles.js update()`, 4–18 ms, with spikes up to 700 ms).** The worst downtown frame was 748 ms of work, 700 ms of it in this updater.
5. **Garbage at about 65 MB/s** means frequent scavenges plus major GCs on a 3.5–4 GB heap. That shows up as the 0.6–3 s gaps.
6. **Streaming steps** of up to 154 ms (near tiles) and 122 ms (mid) in one frame.
7. Smaller items: crowd and peds 3–8 ms, city traffic and lights (`He.update`) 4–10 ms, vegetation wind 2–5 ms.

## What AAA open-world games do, and the plan in payoff order

Each step goes behind a flag and is re-benched on this route at the user's resolution. Every step gets before/after screenshots at the same cameras, with distant detail kept and no visible popping.

| # | Bottleneck (measured) | AAA technique | Concrete step here | Expected |
|---|---|---|---|---|
| 1 | render CPU 20–47 ms, 460–1,125 draws | Static batching and GPU instancing; one material per (shader, texture set); HLOD proxies for far blocks | (a) Merge each streamed tile's static meshes per material into one batch (three `BatchedMesh` or merged geometry), and instance repeated props across tiles. (b) `matrixAutoUpdate = false` and frozen world matrices for static content. (c) Cut material and program variants: one shared material per look, through the program census from the crash pass. (d) Far tiles: one HLOD proxy mesh per block (merged, baked lighting) instead of the chunk meshes. | render CPU −50 %, draws under 300 |
| 2 | physics 6.5–21 ms | Simulate only near the player; sleeping; LOD for physics (kinematic or no body far away); budgeted sub-steps | Bodies past 120 m: parked cars and props sleep or become fixed. Traffic past 80 m drives on rails (kinematic, no contacts). At most 2 catch-up sub-steps. Trimesh colliders only for the near ring. | −60 % |
| 3 | vehicles update 4–18 ms, 700 ms spikes | Time-sliced AI and traffic with a per-frame budget | Profile `vehicles.js update()`. Spread per-car work (bush check, paint, lamps, wheel sync) over frames. Remove the spike source (the bush recycle or `removeVehicle` path). | −10 ms, no spikes |
| 4 | GC at 65 MB/s | Zero-allocation frame loop, pooled temporaries | Allocation sampling (CDP HeapProfiler) per updater. Kill per-frame `new Vector3`, closures, `slice()` and string keys in the hottest updaters. | major GCs gone |
| 5 | streaming steps up to 154 ms | Streaming under a frame-time budget; work in workers; uploads spread over frames | Split near and mid tile builds into slices under 4 ms. Geometry building in a worker (transferable buffers). Texture uploads one per frame, compressed. | no >33 ms hitches on drives |
| 6 | 8 M triangles a frame, alpha-tested foliage | HLOD and impostors; dithered crossfades | Impostor cards for far vegetation and city blocks with dithered transitions, as the cypress and countryside crossfade already do. | GPU headroom for item 7 |
| 7 | resolution | TAA upscaling with dynamic resolution held at 0.75–0.85 | Once the CPU is fixed, raise the internal scale from 0.63 to 0.75–0.85 for sharpness, with dynres guarding 16.7 ms. The scale never changes visibly. | sharper image |
| 8 | VRAM and upload hitches | KTX2 / Basis (UASTC for detail, ETC1S for bulk) | Convert the large library and model textures. | −50–75 % texture memory |
| 9 | interiors | Portal and cell visibility | Interiors: cull the outside world while inside, and the inside when out of view (partly done: `viewCull`). | interior render −30 % |
| 10 | shadows | Cached and static shadow maps, movers only | Already split into far static, near static and a dynamic 42 m map. Keep it, and check the near map is not re-rendered every cell at airboat speed. | small |
| 11 | shaders | Prewarm every permutation under the loading screen | Done this week: precompile, shader gate and variant gate, program sweeper. | done |

**Order of work:**
1. Physics (2) and the vehicles spike (3): smallest change for the biggest CPU payoff.
2. GC (4).
3. Draw submission (1), the largest project, done tile batch by tile batch.
4. Streaming slices (5).
5. Re-measure, then raise the internal scale (7).

## Progress log

### Technique 1: hitch sources found by CPU profile (Nov 21, afternoon)

Tool: `tools/v2/perf/cpuprof_nov21.mjs`. It records 8 s of a downtown drive with the CPU profile (self, total and call paths) and the allocations, garbage included. Report: `docs/v2/reports/cpuprof-*.json`.

**Physics census** (`tools/v2/perf/physcensus_nov21.mjs`, `physab_nov21.mjs`):
- 18–30 dynamic bodies (almost all asleep), 38–65 kinematic, 1.9–3.8 k colliders.
- `world.step` costs 2.3–3.8 ms per step once the area has settled. Bursts of up to 21 ms average come in the first seconds after arriving downtown, while something wakes about 32 single-collider bodies.
- Solver iterations 4 → 2 saved about 10 %.
- In the app, physics is 2 steps a frame only because frames are over 16.7 ms. At 60 fps it would be 1 step. Physics is not the first lever.

**Main-thread hotspots on a downtown drive (dev build):**
- `texCpuDrop.v2.js` canvas snapshots and thumbnails: `createImageBitmap` 0.6–1.2 s per 9 s. These run in a `setInterval` between frames, so they show up as gaps rather than frame work.
- NPC bench and chair seat probes (`furnitureSeat.js`): three.js ray-tested every instance of any instanced mesh near a seat. About 0.7 s per 9 s.
- Uploads (`bufferData`, `texSubImage2D`): about 0.9 s per 9 s while streaming.
- Garbage leaders:
  - seat-probe raycasts: about 130 MB per 9 s;
  - `vegGround csJobs`: 40 MB;
  - three.js uniform setters: 35 MB;
  - skin-weight normalization on character load: 25–33 MB.

**Changes:**
- `src/npc/furnitureSeat.js`: only the instances whose bounds reach the seat are ray-tested, each as a plain mesh. `?fsinst=0` = old.
- `src/render/texCpuDrop.v2.js` and `texEncodeWorker.js`: a canvas is read back once, and the worker makes both the PNG and the thumbnail. That removes the second main-thread `createImageBitmap(canvas)`. `?texthumbmain=1` = old.

**App A/B (benchonly downtown, Brickell, chase; lock held, load 6.6–11):**

| run order | build | gate p50 | p95 | p99 | >33 ms |
|---|---|---|---|---|---|
| 1st | old flags | 59.2 | 150 | 208 | 1006 / 1055 |
| 2nd | new | 33.4 | 84 | 142 | 934 / 1807 |
| 1st | new | 50.0 | 108 | 159 | 1194 / 1385 |
| 2nd | old flags | 34.1 | 83 | 133 | 1061 / 1853 |

**Finding: the second launch is always about 35–40 % faster than the first**, whichever variant runs second: Metal pipelines and GPU caches are warm. The two fixes are within that noise in the app. In the headless profile, the seat-probe triangle tests dropped by about two thirds, and one canvas readback per encode is gone.

**Warm steady state at the user's resolution:** p50 33–42 ms and p95 67–100 ms, with CPU per frame about 29–34 ms. The game still runs at about 30 fps when warm.

From now on, every app A/B runs one warm-up launch first and then alternates the variants.

### Technique 2: spikes and per-frame work outside the renderer (Nov 22)

Tools (all take `--port`; run one at a time):
- `tools/v2/perf/drawowners_nov22.mjs`: main-pass draws by owner, with distance and on-screen size; `--detail <owner>`, `--drive`, `--ab "<js>"` (census again after the expression, same session).
- `tools/v2/perf/updspikes_nov22.mjs`: every updater's mean, max and spike counts on a drive (`--wanted 3` for a chase).
- `tools/v2/perf/progkeys_nov22.mjs`: three.js program look-ups per frame (about 18, not a lever).
- `tools/v2/perf/seatsoup_check.mjs`: seat-probe A/B, old rays against the new triangle soup.
- `cpuprof_nov21.mjs` now takes `--port`, `--wanted` and `--top`.

**Found and fixed (all behind flags, default on):**
1. **The 700 ms vehicles spike** (`?spotfix=0` = old). `trySpecials` places the two hero cars near the boot spawn for the first 90 s. After the player teleports away, every spot is refused because its tile is not streamed, but that refusal came after the Rapier shape query and was never charged to the 2 ms spot budget. So each try ran up to 960 `intersectionWithShape` calls in one frame. `spotFree` now checks the tile first (a cheap lookup) and charges every refusal. In the headless profile the vehicles share of the main thread fell from 12 % to 2 %. In the app, downtown, `upd:_i` (vehicles) went from 20.8 to 2.5 ms a frame.
2. **Far-LOD plate color** (`?platecache=0` = old). Every new car ran `getImageData` on its freshly drawn GPU decal sheet. It is now read once per plate style.
3. **Canvas read-backs while moving** (`?texquiet=0` = old). `texCpuDrop` canvas drops (`createImageBitmap` of a 4+ MB GPU canvas, tens of ms between frames) wait until the camera has moved less than 5 m/s for 3 s.
4. **Seat probes** (`?fssoup=0` = old). This was 10 % of the main thread in a headless chase. The ~40 vertical rays per bench or chair probe test a binned, world-space triangle soup instead of every triangle of every nearby mesh. On 7 seated people the time fell from 1,069 to 156 ms, and the results are identical to 1e-14 m.

**Checked, already in place (no change needed):** physics LOD (traffic is kinematic "ghost" past 95 m, `SIM_R`; parked cars freeze; far awake bodies are put to sleep by `physicsGuard`), at most 2 catch-up sub-steps (`MAXS`), frozen matrices (`matrixSkip.v2.js`), cross-tile batching of plain tile meshes (`tileBatch.js`), one prop pool per (geometry, material) across all near tiles (`tilebuild.js getPool`), screen-size detail culling (`detailCull.v2.js`). Raising `detailCull.mainPx` from 1.6 to 3 px changed nothing (census A/B).

**Draw census, downtown standing (`drawowners-nov22_before.json`): 498 main-pass draws.**

| owner | draws | note |
|---|---|---|
| countryside (vegetation slots) | 81 | one draw per (plant class, LOD band); slots span the camera, so frustum culling cannot help |
| city prop pools (`city/Mesh`) | 69 | 69 distinct (geometry, material) pairs, already shared across tiles |
| library buildings | 65 | per (model, material, LOD, condition) per 900 m cell; 51 materials |
| set:civic-police | 32 | 274 m away, 58 px |
| airport | 17 | 2.1 km, 605 px (visible) |
| shop interior near the player | 17 | live interior within 80 m |
| fuel station, Keys bar | 25 | 5.6–6.1 km, 3 px |

Getting under 400 draws needs asset work: one material (texture atlas) per library building and prop model, or merged car parts. Every cheap lever is already pulled, so this was not attempted the day before filming.

**App A/B, Nov 22** (same build, downtown + chase, alternated after a warm-up launch). **The machine was very busy:** load average 25–75 from other agents, Blender and Minecraft. Absolute numbers are 2× too slow, so read the A/B only.

| run (order) | downtown p50 / p95 / p99 / max | CPU p99 | vehicles ms | chase p50 / p95 / p99 / max |
|---|---|---|---|---|
| old flags (2nd) | 72.9 / 317 / 567 / 592 | 559 | 20.8 | 83.7 / 166 / 208 / 325 |
| new (3rd) | 66.7 / 150 / 200 / 267 | 160 | 2.5 | 83.1 / 142 / 200 / 267 |
| old flags (4th) | 90.9 / 175 / 267 / 466 | 265 | under 3 | 83.5 / 200 / 250 / 425 |
| new (5th) | 74.9 / 142 / 217 / 492 | 162 | 3.4 | 66.8 / 122 / 175 / 267 |

Reports: `docs/v2/reports/bench-n22_{warm,old,new,old2,new2}.json`. The tail is clearly better: downtown p95 and CPU p99 roughly halved, and the 500+ ms vehicle frames are gone. The median is within the load noise. Before/after screenshots at the same camera: `docs/v2/shots/perf_nov22/downtown_{old,new}.png`.

### Technique 3: empty draws, GC census, streaming steps (Nov 22, evening)

- **Empty draws skipped** (`src/render/emptySkip.v2.js`, `?emptyskip=0` = old). three.js ran `setProgram` and the uniform upload for instance pools with count 0 before drawing nothing. Main-pass draws, measured with the census A/B in one session:

  | camera | before | after |
  |---|---|---|
  | downtown wall | 596 | 519 |
  | downtown street, wide view with distance | 541 | 453 |
  | Brickell lobby | 566 | 498 |

  Screenshots are identical apart from walking people: `docs/v2/shots/perf_nov22/*_skip.png` (skip on) and `*_skip_ab.png` (skip off).
- **Still above 450 at two of three cameras.** The rest is one draw per distinct material:
  - city prop pools: about 62;
  - library buildings: about 55, one pool per 900 m cell;
  - `set:civic-police`: 32 at 274 m;
  - library shrubs (`countryside`): about 30, one slot per model part per LOD band, each band with its own fade material;
  - fuel station and Keys bar: 25 at 6 km.

  Merging these needs atlas materials and a shared fade shader. Not done before filming.
- **Warm-up guard** (`perfGuards.v2.js` `safeCompileAsync`, `?safecompile=0`). A material disposed during `compileAsync` (a tile unloading on a teleport) threw from three.js's timer. The checks are now guarded.
- **GC.** A headless chase drive with crashes measured 106–148 MB/s (dev build), with no measurable change from the reuse tweaks, so the `csJobs` job-object reuse was reverted.
  - The leader in crash-heavy runs is the car-damage raycasts: `impacts.js damageAt` through three's `getVertexPosition`, up to 30 MB/s while the test car keeps hitting walls.
  - Then: tile-build bounds (`fromBufferAttribute`), generator iterator results in `vegGround csJobs` (about 3 MB/s), and three's uniform setters.
  - Next: a per-car-model BVH or a cached triangle soup for `damageAt`, like the seat soup.
- **Streaming steps.** `tools/v2/perf/streamdiag_nov22.mjs` drives downtown and prints the longest streamer steps. Headless under load: the longest near step is 267–272 ms, mid 131–139 ms.
  - Labeling the yields showed long steps in the facade/sign/shop-room block of `buildNear` and in mid `buildBuildingSliced` and attribute copies.
  - Extra yields between the sign, shop-room and facade builds did not lower the maximum, so they were reverted. The long steps are probably major GCs landing inside a step.
  - Needs a step-level trace with `--trace-gc` in the app. (The Keys leg of the probe did not move the car, so it measured nothing.)

## Resume here (Nov 22)

**Nov 22 update.** The vehicles spike, the seat-probe cost and the per-car plate read-back are fixed (Technique 2 above). Under a load average of 25–75, the app A/B halved downtown p95 and CPU p99, and vehicles fell from about 21 to 3 ms a frame. Quiet-machine numbers were not taken: the machine was never idle.

The remaining per-frame CPU, from the warm app bench of Nov 21 and the headless profiles:

| system | ms per frame | note |
|---|---|---|
| render | 12–15 | about 700 draws; `setProgram` and uniform upload are about 70 % of `renderObject` |
| `world.step` | 4–5 | 2 sub-steps at 30 fps; 1 at 60 fps |
| city update | about 5 | streaming jobs |
| peds | 1.5–3 | |
| vehicles | about 3 | |

**Next steps, in order:**
1. A quiet-machine bench of `benchroute=full` to replace the Nov 21 table.
2. Draws (the largest item). Give each library building and street-prop model a single material: a texture atlas in `tools/v2/buildings/convert_v2.sh` and the prop converter, so a model is one draw per LOD. Then merge car parts per material at the far LOD.
3. Streaming steps under 4 ms (`stream.js runJobs` already budgets the frame; single generator steps are still 30–150 ms).
4. `nearMeshes` in `furnitureSeat.js` traverses the whole scene per probe (about 10 ms). Index the instanced furniture pools by cell.

**Current numbers (Nov 21)** (Mac app, 1512×949 at 2×, preset high, internal scale 0.63 with TAA, warm second launch):
- downtown, Brickell and chase: p50 33–42 ms, p95 67–100 ms, p99 92–150 ms;
- CPU work about 29–34 ms a frame, so the game is CPU-bound;
- 580–790 draws and 4–9 M triangles a frame.

The first launch after a build is about 35–40 % slower (cold Metal pipelines). The full-route numbers taken under heavy machine load are in `bench-full_before.json`.

**Done today, all committed and behind flags:**
- **Crash pass:**
  - `gpuJanitor.v2.js` (frees forgotten GPU objects, sweeps stale shader programs);
  - plain-variant precompile;
  - shader-gate variant compile;
  - audio bank cap;
  - soundscape release;
  - game stats in `app.log`.
- **Everglades:**
  - cypress mid-LOD to 380 m (`?glmid=500`);
  - ground cover view-culled (`?gcview=0`);
  - far cars culled past 900 m (`?carcull=0`);
  - fern clumps view-culled (`?fernview=0`).
- **Technique 1:**
  - seat probes test only nearby instances (`?fsinst=0`);
  - canvas drops read back once (`?texthumbmain=1`).

**Exact next step: draw submission** (20–47 ms CPU per frame).
1. `node tools/v2/perf/cpuprof_nov21.mjs --drive --out x` (headless, dev server on :5200). Read `total` for the split between `renderObject`, `setProgram` and `projectObject`. Use the per-pass census in `tools/v2/perf/glades_nov21.mjs` (the `passes` block) at downtown to split main pass from shadow passes.
2. Start with the largest draw-count owners downtown: city tile batches (`src/world/miami/tilebuild.js`), instanced prop pools, and cars (about 10–14 draws per near car). Merge static meshes per material per tile, and instance repeated props across tiles. Keep the dithered crossfades so nothing pops.
3. Then:
   - garbage: seat probes, `vegGround csJobs`, uniform setters;
   - an async GPU read-back (PBO plus fence) for `texCpuDrop` canvas snapshots, so the remaining `createImageBitmap(canvas)` read-back leaves the main thread;
   - stream steps under 4 ms.

**How to run the bench:**
1. Build: `npx vite build --outDir <dir> --emptyOutDir`.
2. Lock: `touch <scratchpad>/BENCH_LOCK`, then wait for `uptime` load under about 8 (10 min max).
3. Run: `node tools/v2/bench.mjs --label NAME --web <dir> --q "&benchroute=full[&benchonly=downtown,brickell,chase][&flag=0]" --max 900`.
   - Do a warm-up launch first.
   - Then alternate old and new.
   - Keep each locked window under 10 minutes.
4. Release: `rm <scratchpad>/BENCH_LOCK`.

The report lands in `docs/v2/reports/bench-NAME.json`, with p50 / p95 / p99, >33 ms counts, CPU, draws, triangles, heap and the top systems per segment.

## Overnight Nov 22

### Agent U: update loop, physics and garbage

**Which updater is which.** `tools/v2/perf/updmap_nov22.mjs` lists every `game.updaters` / `game.fixedHooks` entry with its index and source line (CDP `[[FunctionLocation]]`), then times each on a drive. The bench's minified names map to:

| bench label | source | what it is |
|---|---|---|
| `upd:anon#2` | `src/world/miami/city.js:951` | `city.update`: 98 % of it is `streamer.update` (tile streaming, budget 4-5 ms a frame while driving, 14 ms after a teleport) |
| `upd:Jo` (later `Gt`, `Io`, `No`: the minified name changes per build) | `src/vehicles/vehicles.js` `update()` | per-car visuals, crash detection, drivers, traffic manager |
| `upd:anon#76` | `src/world/metro/metro.v2.js` `metroTick` | station build (6 ms budget, once per station) and the platform rig |
| `upd:anon#39` | `src/world/vegetation/vegetation.v2.js:905` | wind uniforms, vegetation fields, and the countryside streamer (`cs.update`) |
| `upd:anon#41` | `src/world/vegetation/vegGround.v2.js:570` | the plant-grounding sweep |

`?vehprof=1` splits the vehicles updater, `metroTick` and the vegetation updater into `veh:*`, `metro:*` and `veg:*` keys in the bench report (`game.perf.PT` is now exposed by `main.js`).

**What the sections showed (Mac app, vehprof bench):**
- `veh:c.hit` (crash detection) was 3-4.5 ms of the 4-5 ms vehicles updater. The bench drives its car as a kinematic body. Its velocity jumps at curbs and ground steps read as crashes several times a second, each with dent and decal ray casts against the full car mesh, sparks and garbage. This was a bench artifact, but it was in every drive segment's numbers.
- `veh:cars.drivers` 1.3-1.8 ms: seated people animated every frame, and up to three people built in one frame.
- `upd:anon#41` 1-3.5 ms: the sweep re-walked every countryside plant continuously, and its 0.7 ms budget was only checked every 64 jobs (a judged plant casts up to 30 rays).
- `veg:countryside` about 3 ms on the Keys drive (streamer work budget 2.5-6 ms plus `rebucket` on every 5 m of camera travel). This is `countryside.js`, owned by Agent R, and was not changed here.
- `metroTick` stayed under 0.3 ms in these runs.

**Changes (all behind flags, default on; old path in brackets):**
1. Kinematic bodies don't count as crashes (`?kinhit=1`). This affects only the bench car: the player's car is always dynamic, and AI ghosts were already excluded.
2. Seated drivers and passengers past 25 m animate every third frame with the summed time, staggered across cars (`?drvlod=0`). Passengers are built on the frames after the driver, one person per frame (`?paxslice=0`).
3. The car-damage contact ray uses a cached triangle grid per body geometry (`src/vehicles/physics/rayGrid.js`, `?dmggrid=0`). Dented clones share it. `tools/v2/perf/raygrid_check.mjs` cast 300 rays per car on four car types: 1,200 of 1,200 hits identical (0 mm), 13-18× faster (three.js: 5-15 ms per ray on a full car).
4. vegGround sweep: it rests until the camera moves 12 m or 2.5 s pass, and checks its budget after every judgment (`?vgsweep=0`).
5. Zero-allocation fixes: the crowd hit test (`people.v2.js hitAt`, squared distances), `hitTravel`, cached skid keys, the `hitPeds` quaternion and vector. Sleeping parked cars skip the per-step bush look-up.

**App A/B, full route, alternated after a warm-up launch** (`bench-U_full_{new,old,new2,old2}.json`, same build, old = `&drvlod=0&vgsweep=0&kinhit=1&paxslice=0&dmggrid=0`). The machine was busy: load 6-23 from the other agents' benches, test browsers and Chrome. Two segments of the first new run had the window throttled (p50 about 105 ms with CPU at 22-48 ms), so frame-time p50s are not comparable. The per-system CPU numbers are:

| ms / frame (new vs old) | downtown | night | brickell | keys | glades | chase | interior |
|---|---|---|---|---|---|---|---|
| vehicles updater | 1.0-2.5 vs 3.1-4.5 | 0.8-1.6 vs 3.9-4.3 | 0.8-1.4 vs 1.7-4.0 | 0.9-1.5 vs 1.5-1.6 | 0.3-0.4 vs 0.4-0.5 | 1.8-2.1 vs 2.1-2.5 | 0.9-1.3 vs 0.7-0.9 |
| vegGround (`#41`) | 0.3-0.7 vs 1.4-1.7 | 0.2 vs 1.8-2.4 | 0.2 vs 2.1-2.7 | 0.4-0.8 vs 0.8 | 0 vs 3.2-3.6 | 0.4 vs 2.3-2.6 | 0 vs 2.5-2.6 |

- Garbage over the route: 26.4-27.2 GB (new) against 32.9-34.7 GB (old), about −20 %.
- Together that is 2-5 ms of CPU per frame off the update loop, depending on the segment.
- `world.step` moved between 5 and 22 ms for the same segment from run to run with the machine load, so no physics change was attempted or claimed.

**Not reached: p50 ≤ 16.7 ms.** Even on the best runs, render alone is 13-25 ms and `world.step` is 4-9 ms (two 1/60 s sub-steps while frames are over 16.7 ms; it halves at 60 fps). Left in this area:
- `upd:anon#2`, streaming at 2-6 ms (Agent S, `stream.js`).
- `veg:countryside`, about 3 ms on the Keys drive (Agent R, `countryside.js`): its `rebucket` runs on every 5 m of camera travel.
- Chase physics: dispatched police are fully dynamic out to 450 m (`vehicles.js physicsRange` `chaseR`). A kinematic lane-follow tier for far police would need their chase AI to drive on rails. Not attempted the night before filming.
- Peds, 1.5-3 ms: animation LOD and KCC turn-taking are already in place.

**Tools:**
- `tools/v2/perf/updmap_nov22.mjs`: the updater map and timings.
- `tools/v2/perf/hbench_nov22.mjs`: the bench route in the headless browser, to split CPU sections by flag.
- `tools/v2/perf/raygrid_check.mjs`.

Screenshots of a downtown drive with flags on and off: `docs/v2/shots/perf_nov22/U_drive_{new,old}.jpg`. They match: same street, plants grounded, no missing objects. Traffic and the spawned car model are random.

### Agent R: render submission (draws, shadow passes)

**Per-pass census** (`tools/v2/perf/passes_nov22.mjs`: the bench route headless, mid-segment, every `renderer.render` and shadow light split; `docs/v2/reports/passes-R_base2.json` before, `passes-R_new1.json` after). Downtown / Keys, before:
- main pass 745 / 1,082 draws, 233 / 236 programs; main render CPU = projection + sort 6.2 / 9.4 ms (of it `updateMatrixWorld` 2.3 / 3.3 ms) + submission 9.1 / 20.1 ms (headless, machine load 10-18, so read the split, not the totals);
- dynamic sun map every frame: 12-21 draws, but three.js walked the whole visible scene (about 5,000 objects) for it;
- near static map: 211 / 425 draws per re-render, on 19 % / 29 % of driving frames; far static map: 214 / 446 draws per re-render, 6-12 % of frames, and on those frames the near map re-rendered in the same frame (about 900 shadow draws in one frame at the Keys);
- post passes: about 20 draws, under 0.3 ms. Velocity pass: 13 draws.
- CPU profile at the Keys (`setProgram` is 65-80 % of draw submission): a third of `setProgram` was texture uploads. 16-24 small `RED_INTEGER` uploads a frame were the city tile batches' indirect textures, re-sent every render even when unchanged; the rest are streamed 2048 px library textures (Agent S's area: about 0.15 such uploads a frame, tens of ms each).

**Changes (all behind flags, default on, old path in brackets; commits 6534080d7, 77dc2f1dc):**
1. `src/render/batchIndirect.v2.js` (`?batchind=0`): a BatchedMesh's indirect texture is uploaded only when its instance list changed. Keys: 16.4 → 0.27 uploads a frame (95 % kept). Draws are identical.
2. `src/world/env/shadows.js` (`?dynskip=0`): the dynamic map's walk skips top-level roots verified to hold no layer-7 caster (243 of 385 roots at the Keys). Measured under 0.1 ms either way headless: small.
3. `src/world/environment.js` (`?nearstagger=0`): after a far static re-render the near map re-renders on the next frame (same light direction), so the two biggest shadow renders never share a frame. A new sun direction still renders both together.
4. `src/world/vegetation/countryside.js` (`?vegbounds=0`) and `src/world/miami/tilebuild.js` (`?poolbounds=0`): countryside slots and city prop pools get a bounding sphere around their instances (base + the model's full reach × scale), so shadow maps cull them. Near-map draws per re-render: downtown 211 → 169, Keys 425 → 335 (countryside 177 → 131, prop pools 135 → 90).
5. `src/render/farProxy.v2.js` (`?farproxy=0`): HLOD for aircraft and far set pieces. Past 1.2 km (zoom-aware), a unit's eligible parts draw as one merged mesh with one shared vertex-color material; colors are sampled per vertex from a 32 px copy of each map, made off the main thread. Originals leave camera layer 0, and visibility is not touched. Parts that move or are swapped by LOD trigger a re-bake, sliced over frames. Downtown air traffic: 37 → 19 draws. The airport itself is not helped from downtown: its parts are within 1.1 km of the camera or spread across the site.

**Look.** Fixed-camera shots (`tools/v2/perf/rshots_nov22.mjs`, `docs/v2/shots/perf_nov22R/`): downtown, Keys and night, with all flags on and off. Where the session's weather matched, the difference was mean 0.3-2.8 / 255, coming only from wind sway, clouds, people, the minimap and cars. No missing objects, and shadows are identical. One aircraft proxy, checked at about 250 m with a 20° lens (far closer than it is ever used), matched the original's colors; only the window row and door lines are lost.

**App bench** (`bench-R1_{warm,new,old}.json`, downtown + Keys, alternated after a warm-up). Load was 25-37 (other agents' runs plus my headless checks), so treat this as direction only. `render` was 22.8 vs 32.0 ms downtown and 35.2 vs 39.7 ms at the Keys (new vs old); draws were 690 vs 708 and 1,030 vs 1,124. The bench was stopped before a quiet re-run because the user started playing.

**Tried and dropped:**
- A texture-array merge of countryside bark parts: the fan-palm bark maps are non-square (32×1024), so exact tiling needed 1024² layers, and the gain was about 15 draws at the Keys.
- Hierarchical view culling of whole set pieces: it hid 2-5 roots. The gain was within noise, and a stale box could pop a newly streamed house. Both were reverted.

**Not reached: p50 ≤ 16.7 ms.** Render is still about 13-21 ms of CPU in the app. What is left is draw count by material: city prop pools (175 pools at the Keys, 175 distinct geometries, 110 distinct material signatures), countryside (about 200: one draw per model part per LOD band), near houses (85-120), cars (37-68). Getting under about 400 draws needs asset work: atlased materials per library prop and building, or prop pools moved into BatchedMeshes per material. Each draw costs about 12-25 µs in `setProgram` (the material uniform upload), and the projection walk over about 5,000 visible objects is 3-6 ms.

### Agent S: stalls, streaming hitches, frame pacing

**What fills the 200-570 ms gaps with ~35 ms of JS work.** App trace of the downtown drive (`tools/v2/perf/benchtrace.mjs --web <build> --light`, now runs unpackaged builds; analysis `tools/v2/perf/stallcensus.mjs` and `traceframes.mjs`):

- The GPU process main thread spends about 70 % of the time in `SkiaOutputSurfaceImplOnGpu::SwapBuffers` →
  `IOSurfaceImageBacking::WaitForCommandsToBeScheduled` (waiting for the GPU to take the WebGL frame). While it waits it
  reads no commands from the renderer.
- Every synchronous WebGL call in the renderer then waits behind it: `CommandBufferProxyImpl::WaitForToken` (a texture
  upload that does not fit the transfer buffer) or `GetProgramiv` / `WaitForCmd` (program status, uniform tables).
  In 15 s of driving: 2.5 s of the long intervals were these waits, against 0.2-1.1 s of GC.
- The worst gaps were not in the frame at all:
  - `TimerFire` in `render/precompile.v2.js` (its background texture upload): 60-200 ms each;
  - promise continuations (`PerformMicrotaskCheckpoint`) uploading people's hi-res textures (`npc/people/lib.js hiRes`):
    100-210 ms each.
- `?slowgl=1` (new, `src/perf/slowGl.v2.js`) times every blocking WebGL call over 8 ms with its JS stack. Downtown + chase,
  about 2.5 min with settles: **12 s blocked**. First use of a program (`getUniforms`) 3.2 s, first texture upload inside
  the frame 2.4 s + texture arrays 0.8 s, background `initTexture` 3.1 s, geometry `bufferData` 1.8 s.
- **The ~105 ms frames with an idle CPU** (agent U's lead) are the game's own background throttle
  (`perfGuards.v2.js` pump): an unfocused window runs at 10 fps. Any other window taking focus during a bench (another
  agent's app or browser) throttled whole segments. It is now off in the built-in benchmark (`?bench=`). In normal play it
  still applies: **if the recording software takes focus while filming, the game drops to 10 fps** (`?bgfps=0` turns it
  off).

**Streaming hitches.** `tools/v2/perf/longsteps_nov22.mjs` (headless drive with the CPU profiler at 0.5 ms, samples
inside the streamer's long steps, clock-calibrated): **95 % of the time inside near / mid steps over 30 ms is the garbage
collector**, not tile code. With `--gctrace`: 7-14 `MajorGC "external memory pressure"` per 25 s, 100-270 ms each. They come
from large typed-array garbage (ArrayBuffer backing stores count as external memory). `?abtrace=1` (large typed-array
allocations by stack): 1,270 MB of 64 KB+ arrays in 40 s of driving; the leader was the facade attribute array in
`perfGuards.v2.js` (doubling growth plus an exact copy, ~580 MB), then car far-LOD merges (`vehicles/glb/farLod.js`, about
100 MB, built again for every car: worth caching per model), mid chunks, BatchedMesh slots.

**Changes** (all behind flags, default on; old = flag):

| change | file | flag (old) |
|---|---|---|
| GPU fence after each frame: `game.gpuFence.ready()` / `idle()` | `src/perf/gpuFence.v2.js` | `?gpufence=0` |
| background texture uploads only when the GPU has caught up (max 1.5 s wait), own loop | `render/precompile.v2.js` | `?gpufence=0` |
| program readiness and first-use uniform tables fetched between frames (`game.progPoll`); draws skip until then; safe `compileAsync` and the tile warm-up use it | `perf/shaderGate.v2.js`, `render/perfGuards.v2.js` | `?progpoll=0` |
| material whose version changed (needsUpdate) is recompiled between frames before its next draw (at most 1 s; materials changing more than 20 times are left alone). **Opt-in** (`?vergate=1`): headless-checked, same-camera shots not yet taken | `perf/shaderGate.v2.js` | default off |
| first texture upload of an object over 25 m away happens between frames (draw held at most 1 s) | `perf/shaderGate.v2.js` | `?texgate=0` |
| CPU-freeing geometry uploads between frames on the fence, up to 6 / ~6 MB a call | `world/miami/tileBatch.js` | `?upidle=0`, `?upbytes=0` |
| big near-tile meshes uploaded once, between frames, before the tile completes (the mid LOD draws the tile until then); they were uploaded in a frame, then disposed and uploaded again. **Opt-in** (`?preup=1`), same reason | `world/miami/tileBatch.js`, `stream.js` (`'psWait'` yield) | default off |
| pooled facade attribute arrays: about 270 MB less large-array garbage per 40 s | `render/perfGuards.v2.js` | `?fxpool=0` |
| people's hi-res textures wait for the fence | `npc/people/lib.js` | `?gpufence=0` |
| bounds computed before a geometry's arrays are dropped (tileCull computed NaN boxes from emptied arrays) | `world/miami/tileBatch.js` | - |
| no background throttle in the benchmark | `render/perfGuards.v2.js` | - |
| app switches `--ps-disable-features` / `--ps-enable-features`, bench `--appargs`, benchtrace `--web/--delay/--cats` | `desktop/app/main.cjs`, tools | - |

**Tried and dropped:** Skia Graphite off (`--ps-disable-features=SkiaGraphite`): worse (downtown p95 92 → 117, frames
over 100 ms 25 → 48, alternated pairs). V8 `--external-memory-max-growing-factor=2/4`: total GC time about −40 % headless,
but the long "external memory pressure" collections stayed (11-13 per 25 s); no clear effect in the app; not shipped.
Internal scale forced to ~1 MP (from 0.60): downtown p50 66.6 / 59.1 → 66.8 / 50.8 ms in alternated pairs under load:
the frame is CPU-bound, not GPU-bound.

**Numbers.** The machine never got quiet: load average 15-40 all night (other agents' headless browsers and benches),
then the user started playing and app benches were paused. App A/B pairs drifted by 15-20 ms in p50 between identical
runs, so frame percentiles cannot resolve these changes. The mechanism numbers:

| measure | old flags | new | note |
|---|---|---|---|
| precompile texture-upload timer tasks blocked (trace, 15 s) | 60-200 ms each, ~1.3 s | none over 25 ms | first trace (old build) vs `s1new`; the same-build `gpufence=0` trace had an empty upload queue, so not a clean pair |
| `?slowgl=1` blocked WebGL time, downtown + chase run | 10.8 s | 9.9 s | `bench-s9_B1` / `s9_A1` (builds before vergate / preup) |
| of it: first-use `getUniforms` | 3.6 s | 3.2 s | vergate added after this run |
| of it: first texture uploads inside frames | 3.0 s | 1.9 s | |
| large typed-array garbage, 40 s headless drive | 1,274 MB | 1,005 MB | `?abtrace=1` |
| console errors, headless drive | 0 | 0 | |

Same-camera shots for the default-on flags (downtown, Keys, glades, night; `docs/v2/shots/perf_nov22R/*_Snew|Sold`):
pixel difference mean 1.8 / 3.0 / 15.8 / 1.0; no missing objects, the differences are people, traffic and wind-blown
leaves (glades). The shot run for `?preup=1` / `?vergate=1` was stopped when the user started playing.

**Target status: not met / not measured.** No clean app bench of the final build exists. What is left in my scope:
1. A quiet-machine full-route bench of the final build, old flags vs new, alternated after a warm-up; same-camera shots
   for `?preup=1&vergate=1`, then default them on.
2. Geometry first uploads inside the frame (`bufferData`, 1.8 s per run): three.js uploads in `projectObject`, before any
   gate can skip the draw; needs a pre-upload of new non-tile meshes (cars, people) between frames.
3. "External memory pressure" collections inside streaming steps: cache car far-LOD geometry per model (agent U's file),
   pool mid-chunk and BatchedMesh slot arrays.
4. The background throttle while filming (above).

### "60 FPS" mode (Nov 22 evening): the default preset

User: "Make sure it actually runs at 60 FPS. Keep working on it till it works at 60 FPS somehow." The engineering cuts
above are mostly in, so this pass changes how much is drawn and simulated. It is a graphics preset, `perf60`, shown as
**"60 FPS"** in Settings → Graphics → Preset and **made the default**. High and Extra High stay selectable and are
unchanged.

**What the mode does** (`src/render/perf60.js` holds the values; `src/render/quality.v2.js` has the preset):

| cut | 60 FPS | High | flag that keeps High's value |
|---|---|---|---|
| full-detail city tiles / mid tiles | 260 m / 1,150 m (far chunks keep the skyline to 9 km) | 350 / 1,500 m | `?p60tiles=0` |
| streaming budget while driving | 3 ms a frame | 4-5 ms | `?p60tiles=0` |
| LOD bias (cars, props, people, screen-size cull) | 1.3, not divided by the render scale | off | `?p60lod=0` |
| detail cull base: min. on-screen size / shadow caster size / shadow caster range | 2.1 px / 14 px / 110 m | 1.6 / 10 / 180 | `?p60shadow=0` (range, size), `?p60lod=0` (px) |
| sun shadow: far map radius, dynamic map | 130 m; 1,536 px over ±32 m | 150 m; 2,048 over ±42 m | preset |
| static shadow re-render (cell, min. interval) | far 30 m / 0.9 s, near 16 m / 0.6 s | 24 m / 0.4 s, 10 m / 0.3 s | `?p60shadow=0` |
| set pieces (police, hospital, Keys bar, fuel station, airport) as one merged far proxy | from 420 m | from 1.2 km | `?p60proxy=0` |
| vegetation: library plants' LOD1 band | skipped (full mesh to 70-88 m, then the impostor) | full → LOD1 → impostor | `?p60nomid=0` |
| vegetation impostors end / shrubs end | 1 km / 330 m | 1.3 km / 440 m | `?p60veg=0` (load time) |
| people (crowd target), character full-detail budget | 125, 4 full / 260 k tris | 180, 6 / 380 k | preset |
| traffic count, wheel-ray physics radius | ×0.72, 75 m | ×1, 95 m | `?p60traffic=0` |
| point lights per lit shader | 6 nearest | 10 | `?p60lights=0` (load time) |
| scene MSAA | off (TAA every frame resolves edges) | 2× | `?p60msaa=0` |
| internal resolution, TAA, sharpen, bloom, AO | **unchanged** (same 0.60-0.67 scale as High) | | |

- `?perf60=0` starts on the old default (High). `?benchpreset=<name>` now applies that preset from the start, with no
  auto-measuring (deterministic A/B runs and shots). Stored presets from before the mode move to it once
  (`portsolana.v2.gfxrev` 4, quality `rev4`); a manual choice after that is kept. "Detect best settings" picks 60 FPS on
  capable machines.
- Vegetation bands, the light count and the stream radii at boot are read once at load; switching between High and
  60 FPS in the menu changes everything else live, and the vegetation and light count after a restart.

**App benches** (built bundle, unpackaged Electron, fullscreen 1512×949 @2x, `?benchroute=full`, same session; the
machine was not idle: load 7-10, other agents' builds and browsers):

| segment | High p50 / p95 | 60 FPS p50 / p95 | High cpu50 → 60 FPS | draws High → 60 FPS |
|---|---|---|---|---|
| downtown | 50 / 133 | 41.7 / 125 | 31.5 → 29.5 | 703 → 649 |
| night | 58.4 / 133 | 41.7 / 124 | 34.8 → 30.6 | 738 → 658 |
| brickell | 24.9 / 50 | 25 / 58 | 20.4 → 20.6 | 485 → 451 |
| keys | 66.6 / 108 | 66.7 / 100 | 39.1 → 35.0 | 1,024 → 916 |
| glades | 17.0 / 31.6 | 18.1 / 34.6 | 17.0 → 17.3 | 452 → 461 |
| chase | 41.7 / 92 | 33.3 / 67 | 39.9 → 29.5 | 748 → 664 |
| interior | 33.3 / 42 | 25 / 34 | 30.5 → 23.7 | 649 → 595 |

(`bench-p60_high1.json`, `bench-p60_full1.json`; this 60 FPS run is before MSAA off, LOD1 skip and 6 lights.)
Then, downtown / keys / chase only: MSAA off `bench-p60c_msaa0` 25 / 33.4 / 50 ms p50, repeated `p60c_msaa0b`
42.6 / 50 / 50 ms; plus LOD1 skip `p60c_nomid` 34.1 / 33.4 / 50 ms, Keys draws 916 → 834. Identical builds moved
cpu50 by 8 ms between runs, so only the draw counts and big steps are trustworthy. A final full-route run of the last
build could not be made: from 18:00 the machine ran at load 30 (other agents' ffmpeg and browsers) and the bench app
closed itself seconds to two minutes after start, five times in a row (the window closed, no crash report, nothing in
the app log). A control with an older build (agent U's `webU4`) closed the same way, so this is outside the game (load
45-52 at the time). **To do when the machine is quiet:** `npx vite build --outDir <dir>`, then
`node tools/v2/bench.mjs --label p60_final --web <dir> --q "&benchroute=full"` (the default is now 60 FPS) and the same
with `&benchpreset=high`, alternated after one warm-up launch.

**Look** (`docs/v2/shots/perf60_nov22/`, fixed cameras, `tools/v2/perf/rshots_nov22.mjs --out`): downtown 60 FPS vs
High mean difference 1.2 / 255 (people and traffic only). Keys and night differ by weather (random haze and rain per
session), not by content: the same palms, houses and street furniture. Re-shot with the final default build
(`*_final2` vs `*_high2`): `downtown2` mean 2.4 / 255; `downtown` and `keys` differ because the teleport landed the
player on a different deck of the parking structure in one session and by the weather; no missing objects. The LOD1 skip at the Keys (`keys_p60b` vs
`keys_nomid`) shows the same far palms. 0 console errors in every headless run.

**Not reached: p50 ≤ 16.7 ms in every segment.** Glades is at 17-18 ms. Brickell and interior are at 25 ms. Downtown,
night, chase and the Keys are at 33-42 ms (Keys 50-67 in some runs). The frame pacing on the 120 Hz panel presents on
every second refresh, so p50 snaps to 16.7 / 25 / 33.3 / 41.7 / 50 ms, and a 60 fps frame needs CPU + GPU under about
15 ms. The CPU per frame while driving downtown is still about 24-32 ms: render submission 15-17 ms (600-650 draws),
streaming 7-9 ms (`upd:anon#2`: the budget is 3 ms but single tile jobs and the urgent collider passes run over it),
`world.step` 3-6 ms (two physics sub-steps per frame below 60 fps; one at 60). What is left, largest first:
1. Draws: city prop pools (100-150 draws: one per prop type), countryside (about 100 at the Keys after the LOD1 skip),
   library buildings (about 70). Below ~350 draws needs the asset work Agent R listed (atlased materials, prop pools
   batched per material).
2. Streaming steps that overrun their budget (GC from tile builds, Agent S's notes) and the collider passes.
3. Physics: a cheaper far tier for police in chases and fewer character controllers.

### Draw merge pass (Nov 22 night, 60 FPS preset)

Measured headless at fixed cameras with `?benchpreset=perf60` (deterministic counts, not frame times):
`tools/v2/perf/poolmats_nov22.mjs` (every main-camera draw grouped by owner and by "merge signature": material type, maps
present, alpha / side / instancing flags, program key, with texture sizes, colors and roughness / metalness per group) and
`tools/v2/perf/rshots_nov22.mjs`, which now also logs draws per camera (main camera, shadow cameras, frame total).

**Where the draws are** (`docs/v2/reports/poolmats-J_dt.json`, `poolmats-J_keys.json`; main camera, one main render
per frame):
- Downtown (~530 main draws, ~186 distinct programs): library buildings 57 (28 of them untextured, 14 materials drawn in
  two cells each), vegetation ~113 (countryside impostors 48, city plant pools: leaves 40, bark 18, impostors 7), civic
  police 32, airport 17, shop interiors seen through the glass 26.
- Keys (~610-700): **vegetation ~296 a frame** (city plant pools 120, countryside 118, Keys bar plants 21, houses 11,
  hibiscus field 12, towns 10). 258 distinct vegetation materials over 136 distinct maps, and each material has its own
  per-species uniform set (`uShape`, crown, spread, base clamp). The map images on the CPU are the shrunken stand-ins
  (2-64 px: `texCpuDrop`), so a texture array has to be filled on the GPU (framebuffer blits into array layers).
- No `needsUpdate` churn: 0 material version bumps per frame downtown. Program switches: 216 a frame for 521 draws over
  ~186 programs, so sorting by program cannot save much; only 6 of 186 programs have byte-identical sources (no dedup win).

**Change (commit 4c3245aae, `src/world/miami/bldmodels.js`, `?bldcells=0` = old):** library buildings were one
InstancedMesh per part **per 1.5 km cell**; the instance lists are already frustum-culled per instance, so the cell split
only narrowed shadow culling. Now one InstancedMesh per part for all cells (`?bldcells=1` merges only the far level
without shadows).

| camera | main-camera draws old → new | frame calls old → new |
|---|---|---|
| downtown | 607 → 538 | 568 → 499 |
| downtown, 90° turned | 550 → 542 | 516 → 507 |
| Keys | 730 → 704 | 668 → 658 |
| night (downtown) | 622 → 588 | 585 → 555 |
| rooftops, 45 m up (after change 2 below) | 444 → 419 (libbatch on vs off) | 394 → 376 |

Shots (`docs/v2/shots/perf_nov22J/`): downtown mean difference 1.1 / 255 (people, traffic); the Keys pair differs only by
the session's random haze (same palms, houses, signals, poles); downtown2 1.97; night 6.9 / 255 (the new session had
rain, which tints the lit brick; same buildings and windows). 0 console errors. At ~25 µs a draw, the 30-70 fewer draws
downtown are worth roughly 1-1.7 ms of CPU a frame.

**Change 2 (commit 4fc2a0e5d, `src/world/miami/libBatch.js`, `?libbatch=0` = old):** the untextured library-building
parts (plain MeshStandardMaterial, no maps; 16 draws downtown, 11 of them the satellite dish model) are drawn as one
BatchedMesh per shader variant and shadow class. Material color, roughness and night-window glow are baked per part as
vertex attributes (`color`, `aLibRG`), the per-building tint is the batch's instance color, and the variant's own shader
(weathering, night windows) reads them; the instance matrix comes from `batchingMatrix`. Library-building draws at the
downtown camera: **68 → 54** (4 batch draws replace 18). Rooftop cameras (new in `rshots_nov22.mjs`: `roofs`,
`roofsnight`, 45 m up looking across downtown): day mean 3.0 / 255 (only far background seen through gaps between
towers: haze and streaming timing), night 1.1; tanks, dishes and AC units identical. 0 console errors. Shadow draws of
the library group also fell (about 10 a frame at the downtown camera).

**Vegetation impostor merge: designed, not built** (stopped for time). The plan, checked against the code:
- Library impostor maps are DataTextures with hand-built mips (`models.js compactImpostor`, the CPU copy is dropped after
  upload). At that point, copy every mip level into a GPU `TEXTURE_2D_ARRAY` per size class (width × height × levels),
  raw `texSubImage3D`, `TEXTURE_MAX_LEVEL` = levels - 1, the same clamp / anisotropy; grow by doubling with
  `copyTexSubImage3D` from a layer-attached framebuffer (RGBA8, no sRGB: exact). Hand the GL texture to three through a
  `DataArrayTexture` with version 0 and `properties.get(t).__webglTexture`.
- Every impostor uses the same quad (`field.js bakeImpostor`); only `aWind` differs (bottom / top height): compute it
  from `position.y` and two per-species values. So one InstancedMesh per (size class, defines, colored) with one extra
  instance attribute: the species row in a float data texture holding uImp, uImpA (+ layer), lean, sway, transl, wear,
  tint, baseAO, barkDet, bloom, fade, jitter, grade (fetched with `texelFetch` in both stages; the uniform declarations
  removed and `#define`d to the fetched values). `textureGrad(map, uv` becomes `textureGrad(uImpArr, vec3(uv, layer)`,
  `textureSize(map, 0)` becomes `textureSize(uImpArr, 0).xy`; keep a 1×1 dummy map so USE_MAP / vMapUv stay.
- Producers keep their own culling: `tilebuild.js cullPools` and `countryside.js Slot.end()` fill their arrays as now,
  then push them into the merged mesh and hide their own. Expected: Keys ~87 impostor draws → under 10, downtown ~55 →
  under 10. Code-built countryside impostors (render-target textures with auto mips) stay as they are.
- Then the same for leaf / bark with a BatchedMesh (per-geometry species row), where the near-band geometry differs.

**Not reached: ≤ ~350 draws.** What it would take, in payoff order (not started: each is several hours with checks):
1. Vegetation into texture-array BatchedMeshes per family (leaf / bark / impostor): copy each species map into a
   2D-array layer on the GPU (blit, then mipmaps), move the per-species uniforms (`uShape`, crown, spread, base clamp,
   roughness, normal scale) into a per-geometry vertex attribute or a small data texture indexed by geometry id, and
   drive `setVisibleAt` from the existing `cullPools` loop (LOD bands become per-instance visibility). Both
   `tilebuild.js` pools and `countryside.js` slots need it; depth materials too. Keys: ~296 → ~10-20 draws.
2. Library buildings: the untextured `libbld7-w-0` group (14 materials, now 14 draws downtown) is the easy part of a
   BatchedMesh merge (color / roughness / metalness / glow as vertex attributes); the textured ones need the same
   texture-array work.
3. Streaming jobs over 2 ms and the worker geometry build (job 2 of the brief): not started in this pass.
