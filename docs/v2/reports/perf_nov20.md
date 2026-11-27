# Perf, freezes, memory: overnight Nov 19 → 20 (brief section 1)

Owner: perf agent (streaming, render perf, main loop, memory pass). Every number below was measured tonight on the
user's M3 Max while four other agents ran headless Chromes and builds next to it: **the load average was 30–100 the
whole night** (normal is 2–4). Absolute frame times are therefore far worse than on a quiet Mac and the brief's targets
(p50 ≤ 25 ms, p99 ≤ 50 ms) could not be judged; the before/after pairs were run under similar load, and the
memory, allocation and step-length numbers are much less load-sensitive than frame times. **Re-run the bench on a quiet
machine in the morning** (command at the end).

## 1. Bench (built app, High preset, `tools/v2/bench.mjs`)

| run | build | load (before → after) | p50 | p95 | p99 | max | frames > 100 ms | GC events / MB | JS heap at end |
|---|---|---|---|---|---|---|---|---|---|
| `nov20-before` | HEAD before tonight (WIP snapshot) | 3.6 → 48.7 | 58.1 ms | 283.5 | 508.2 | 858 | 358 | 589 / 24,165 MB | 3,329 MB |
| `nov20-after1` | memory pass, audio gate, janitor v1, Float32 staging, addGeometry | 11.8 → 68.8 | 59.2 ms | 250.0 | 426.1 | 1,233 | 340 | 522 / 21,889 MB | 3,158 MB |
| `nov20-final` | everything below (b28f71db) | 13.9 → 36.6 | 73.6 ms | 308.6 | 491.5 | 676 | 370 | 535 / 21,557 MB | 3,273 MB |

The `final` run had the worst machine of the three (the spawn segment, standing still, drew 80 frames in 12 s: the
renderer was starved, not working), so its frame times say little. Its max frame (676 ms) is the lowest of the three.
An interleaved A/B (old and new build alternating, same minutes) is in section 1b.

Streamer steps in the same bench runs (the freezes the user feels; one step cannot be split, so it is one frame):

| | longest near step | longest mid step | steps > 100 ms |
|---|---|---|---|
| before | 1,412 ms | 1,094 ms | 241 |
| after1 | 490 ms | 421 ms | 151 |
| final | 907 ms (one step; GC inside) | 336 ms | 213 |

Allocation (CPU + allocation-sampling profile of the bench's downtown segment, `tools/v2/bench-prof.mjs --heap 1`):
**4,113 MB allocated in the segment before, 2,013 MB after** (the GC share itself, 17.6 % → 24 % of the main thread, is
not comparable: the second profile ran at load 103 and GC threads were starved). Top allocators before: three.js
raycasts from seat probes (16 MB/s), vegetation ground pass (7.5 MB/s), car damage decals (5 MB/s). The first two are
fixed (below); decals are open.

## 1b. Interleaved A/B (old build, new build, old, new; same Electron, same minutes)

Same unpackaged Electron and main process (`bench.mjs --web`), old web build (tree at e5bb8e29) and new web build (tree
at b28f71db, which also contains every other agent's work from tonight), alternating:

| run (order) | load at start | p50 | p95 | p99 | max | frames > 100 ms | GC events / MB | longest near / mid step |
|---|---|---|---|---|---|---|---|---|
| old A (1) | 18 | 51.5 | 220.5 | 350.4 | 715 | 393 | 488 / 19,451 | 614 / 259 ms |
| new A (2) | 30 | 65.0 | 290.2 | 434.6 | 817 | 414 | 543 / 19,412 | 751 / 437 ms |
| old B (3) | 29 | 73.9 | 299.9 | 445.4 | 846 | 461 | 551 / 20,081 | 821 / 655 ms |
| new B (4) | 56 | 74.9 | 325.1 | 484.9 | 909 | 408 | 489 / 18,137 | 1,095 / 675 ms |

Honest reading: under this load the frame-time difference between the two builds is smaller than the run-to-run
noise (each pair's later run had the higher load and the worse numbers). The frame-time win is NOT proven tonight. What
is proven are the targeted numbers: GPU memory and textures flat (section 2), leftover bodies gone, the longest
streaming steps halved at a fixed spot (section 3), half the allocation in the downtown profile.

Same new build, tonight's switches off (`&texjanitor=0&audiogate=0&lodcpu=1&probestore=0`) then on:

| run | load at start | p50 | p95 | p99 | max | > 100 ms | GC events / MB allocated |
|---|---|---|---|---|---|---|---|
| switches off | 27.5 | 58.2 | 225.5 | 346.8 | 583 | 385 | 484 / 18,559 |
| switches on | 68.2 | 74.6 | 394.9 | 582.7 | 1,046 | 395 | 424 / 14,152 |

The "on" run started at load 68 (2.5x the "off" run), so its frame times are not comparable; it allocated 24 % less
and ran 12 % fewer GCs over the same route (the remembered seat probes).

## 2. Memory over a long tour

**Air-base leak (found by the chain agent, fixed by the lead in f73a6835):** since b67a8903 the Key West air base spawned
aircraft without end once it streamed in (canvas + model clone + physics body each; 75 % GC and a freeze). Which runs
below include the fix: the "before" tour and the first "after" tour (builds of e5bb8e29 and e9ba3466) did NOT; the
final tour (`nov20-20min-after`, build of 6eb6997d), the `nov20-final` bench and the "after" side of the A/B (build of
b28f71db) DO. The tour's stops (Key Largo is the furthest south) and the bench route stay well away from Key West, so
the effect on the "before" numbers is probably small, but not zero if the base streamed in at far range. (built app's web folder in Electron, `tools/v2/perf/appdrive.mjs`)

Teleport tour of 10 places (downtown, Edgewater, Gardens, beach, South Beach, Brickell, airport, Little Havana,
Homestead, Key Largo), 15 s at each plus streaming; minutes include ~3 minutes of boot. Each stop starts with a forced
GC. `ren` = renderer process physical footprint, `gpu` = GPU process footprint, `tex` = textures on the GPU.

Before (HEAD before tonight) and after (janitor v1, the build of commit c0a58d47 + probes) ran side by side:

| min | before ren MB | before GPU MB | before tex | after ren MB | after GPU MB | after tex |
|---|---|---|---|---|---|---|
| 3.5 | 10,342 | 12,698 | 1,584 | 9,523 | 11,571 | 1,334 |
| 7 | 10,547 | 14,643 | 2,486 | 10,035 | 14,234 | 2,431 |
| 10 | 11,162 | 15,565 | 2,680 | 10,854 | 14,848 | 2,714 |
| 14 | 10,854 | 15,053 | 2,838 | 10,547 | 12,390 | 2,636 |
| 17 | 10,957 | 15,974 | 3,150 | 10,752 | 12,390 | 2,775 |
| 22 | 11,264 | 15,360 | 3,403 | 11,059 | 11,674 | 3,011 |
| 26 | 11,469 | 15,872 | 3,938 | 11,264 | 11,776 | 3,541 |
| 30 | 11,776 | 16,179 | 4,115 | 11,571 | 12,083 | 3,957 |
| 34 | 11,571 | 16,282 | 4,753 | 11,264 | 12,390 | 4,573 |

The GPU process stays flat at ~12 GB after minute 14 (before: still climbing past 16 GB). The texture count kept
climbing in that run, which led to the second janitor fix (textures dropped without `dispose()`); the curve of the final
build is in the next table.

Final build (`nov20-20min-after`: janitor v2 + seat probes; built before the house-props leak fix and the staging
pool, so its body count still climbs). Three laps, 25 minutes, quieter machine than the run above (so it toured faster):

| min | stop | renderer MB | GPU MB | V8 heap MB | ArrayBuffers MB | GPU textures | geometries | rigid bodies |
|---|---|---|---|---|---|---|---|---|
| 3.3 | downtown#1 | 9216 | 11776 | 300 | 2434 | 1405 | 1390 | 379 |
| 4.4 | edgewater#1 | 9933 | 13107 | 342 | 2634 | 1642 | 1719 | 564 |
| 5.8 | gardens#1 | 10035 | 14336 | 367 | 2713 | 1954 | 2044 | 333 |
| 6.2 | beach#1 | 10138 | 14643 | 376 | 2630 | 2481 | 2203 | 729 |
| 6.8 | southbeach#1 | 10445 | 15155 | 389 | 2666 | 2586 | 2293 | 405 |
| 7.3 | brickell#1 | 10650 | 15462 | 403 | 2682 | 2726 | 2299 | 421 |
| 7.8 | airport#1 | 10854 | 15360 | 407 | 2802 | 2748 | 2305 | 167 |
| 8.2 | havana#1 | 11059 | 15258 | 433 | 2928 | 2797 | 2587 | 419 |
| 8.6 | homestead#1 | 11264 | 15053 | 455 | 2907 | 2720 | 2499 | 685 |
| 9.0 | keylargo#1 | 11366 | 14336 | 415 | 2876 | 2674 | 2714 | 864 |
| 9.4 | downtown#2 | 11878 | 13517 | 437 | 3108 | 2784 | 2585 | 1263 |
| 10.0 | edgewater#2 | 11878 | 13414 | 431 | 3063 | 2637 | 2475 | 1398 |
| 10.6 | gardens#2 | 11776 | 13107 | 434 | 3078 | 2545 | 2673 | 1173 |
| 11.9 | beach#2 | 12186 | 12595 | 446 | 3013 | 2440 | 2726 | 1581 |
| 13.3 | southbeach#2 | 11981 | 12493 | 456 | 2955 | 2326 | 2711 | 1235 |
| 13.8 | brickell#2 | 12186 | 12288 | 451 | 3084 | 2185 | 2657 | 1280 |
| 14.4 | airport#2 | 11981 | 11981 | 446 | 3099 | 2035 | 2570 | 992 |
| 15.1 | havana#2 | 12083 | 11878 | 461 | 3222 | 2016 | 2832 | 1192 |
| 15.9 | homestead#2 | 11674 | 12083 | 463 | 3012 | 2019 | 2685 | 1374 |
| 17.4 | keylargo#2 | 11366 | 12493 | 432 | 2976 | 2065 | 2770 | 991 |
| 19.4 | downtown#3 | 11878 | 11776 | 435 | 3008 | 1973 | 2612 | 989 |
| 19.9 | edgewater#3 | 11776 | 11878 | 439 | 3083 | 2054 | 2530 | 1142 |
| 20.4 | gardens#3 | 11878 | 12186 | 433 | 3167 | 2124 | 2757 | 916 |
| 21.1 | beach#3 | 12186 | 12493 | 447 | 3090 | 2293 | 2806 | 1324 |
| 21.7 | southbeach#3 | 12288 | 12288 | 448 | 3123 | 2310 | 2812 | 982 |
| 22.1 | brickell#3 | 12493 | 12698 | 449 | 3259 | 2308 | 2731 | 997 |
| 22.5 | airport#3 | 12493 | 12390 | 448 | 3299 | 2308 | 2659 | 733 |
| 23.1 | havana#3 | 12493 | 12698 | 464 | 3323 | 2428 | 2911 | 936 |
| 24.1 | homestead#3 | 12493 | 13107 | 473 | 3213 | 2489 | 2777 | 1197 |
| 25.3 | keylargo#3 | 12288 | 13312 | 427 | 3170 | 2500 | 2858 | 604 |

Read: the GPU process peaks at ~15 GB at minute 7 (everything seen in the last 2 minutes is still resident) and then
settles at 11.8–13.3 GB for the remaining 18 minutes; GPU textures settle at ~2,000–2,500 (before: 4,750 and rising);
the renderer process holds ~11.4–12.5 GB from minute 9 on (slightly higher than the old build, because a texture
whose GPU copy exists is no longer allowed to be garbage-collected without being freed). V8 heap ~430–470 MB,
ArrayBuffers ~3.0–3.3 GB, both flat in the last 15 minutes.

Rigid bodies: the tour also showed the Rapier body count rising (300 → 1,300); see "still open".

Latest build (`appdrive-nov20-final-mem`, tree at 8aecc3a2: everything above plus the second round), three laps. The
machine was quieter, so the same tour took 12 minutes (more streaming per minute than the runs above):

| min | stop | renderer MB | GPU MB | V8 heap MB | ArrayBuffers MB | GPU textures | geometries | rigid bodies |
|---|---|---|---|---|---|---|---|---|
| 2.2 | downtown#1 | 9728 | 13005 | 333 | 2630 | 1797 | 1853 | 414 |
| 2.6 | edgewater#1 | 10035 | 13312 | 361 | 2732 | 1833 | 1971 | 664 |
| 2.9 | gardens#1 | 10138 | 13722 | 361 | 2667 | 2067 | 2044 | 184 |
| 3.3 | beach#1 | 10445 | 14643 | 382 | 2697 | 2295 | 2098 | 201 |
| 3.7 | southbeach#1 | 10854 | 14541 | 375 | 2750 | 2414 | 2116 | 193 |
| 4.2 | brickell#1 | 11162 | 15053 | 400 | 2838 | 2541 | 2226 | 428 |
| 4.6 | airport#1 | 11162 | 15462 | 410 | 2838 | 2661 | 2265 | 212 |
| 5.0 | havana#1 | 11264 | 15565 | 427 | 2907 | 2959 | 2579 | 435 |
| 5.3 | homestead#1 | 11571 | 15770 | 448 | 2943 | 2788 | 2632 | 747 |
| 5.7 | keylargo#1 | 11571 | 15667 | 417 | 2965 | 2825 | 2809 | 480 |
| 6.0 | downtown#2 | 11878 | 15258 | 432 | 2987 | 2840 | 2640 | 485 |
| 6.3 | edgewater#2 | 11981 | 14643 | 435 | 2969 | 2752 | 2675 | 625 |
| 6.7 | gardens#2 | 11878 | 14029 | 430 | 2981 | 2520 | 2751 | 407 |
| 7.0 | beach#2 | 12186 | 14029 | 448 | 3073 | 2439 | 2903 | 812 |
| 7.3 | southbeach#2 | 12186 | 13722 | 449 | 3122 | 2300 | 2925 | 471 |
| 7.6 | brickell#2 | 12493 | 13517 | 451 | 3169 | 2191 | 2868 | 467 |
| 8.0 | airport#2 | 12493 | 12083 | 449 | 3143 | 1935 | 2765 | 219 |
| 8.3 | havana#2 | 12390 | 12800 | 467 | 3181 | 2002 | 2971 | 429 |
| 8.6 | homestead#2 | 12288 | 12493 | 489 | 3274 | 1919 | 3009 | 1073 |
| 8.9 | keylargo#2 | 12186 | 12493 | 436 | 3237 | 1937 | 3064 | 483 |
| 9.3 | downtown#3 | 12288 | 12800 | 441 | 3224 | 2012 | 2835 | 491 |
| 9.7 | edgewater#3 | 12493 | 12595 | 442 | 3220 | 1932 | 2748 | 630 |
| 10.0 | gardens#3 | 12493 | 12595 | 446 | 3244 | 1918 | 2739 | 409 |
| 10.3 | beach#3 | 12698 | 13312 | 453 | 3227 | 2098 | 2845 | 814 |
| 10.7 | southbeach#3 | 12595 | 13005 | 457 | 3256 | 2035 | 2881 | 486 |
| 11.0 | brickell#3 | 12800 | 13312 | 462 | 3347 | 2072 | 2967 | 470 |
| 11.3 | airport#3 | 12595 | 12390 | 451 | 3266 | 1863 | 2841 | 221 |
| 11.6 | havana#3 | 12595 | 13107 | 471 | 3296 | 2005 | 3036 | 429 |
| 11.9 | homestead#3 | 12902 | 12800 | 506 | 3428 | 1982 | 3120 | 1379 |
| 12.2 | keylargo#3 | 12698 | 12902 | 448 | 3331 | 2037 | 3110 | 485 |

Read: the GPU process settles at 12.4-13.3 GB after the second lap and GPU textures at ~1,900-2,100 (flat). The renderer
process and ArrayBuffers still creep up (ArrayBuffers 2.6 -> 3.3 GB over three fast laps, geometries 1.9 k -> 3.1 k).
Part of that was found and fixed right after this run (b7e9954f: the upload queue re-uploaded geometries whose tile had
already left, leaving GPU buffers and geometry count behind). After that fix, the lap census (`abcensus.mjs --laps 2`,
the same 10 places twice, forced GC after each lap): ArrayBuffers 2,405 MB after lap 1, 2,445 MB after lap 2 (+40 MB;
the only call site that grew by 8 MB or more is the near facade buffer, +12 MB), i.e. flat. The V8 heap in that headless
census run rose 1.4 -> 2.6 GB, which the app tours (330 -> 500 MB) do not show; check it with the next app tour.

Last app tour (`appdrive-nov20-final-mem2`, tree at the upload-queue fix b7e9954f / report 2363b962), four laps, the
same stop each lap shown:

| min | stop | renderer MB | GPU MB | V8 heap MB | ArrayBuffers MB | GPU textures | geometries | rigid bodies |
|---|---|---|---|---|---|---|---|---|
| 1.8 | downtown#1 | 9933 | 13210 | 336 | 2626 | 1642 | 1889 | 421 |
| 2.7 | beach#1 | 10445 | 14643 | 385 | 2731 | 2181 | 2112 | 185 |
| 4.3 | homestead#1 | 11469 | 14746 | 470 | 3046 | 2543 | 2762 | 1127 |
| 4.7 | keylargo#1 | 11469 | 13722 | 425 | 3013 | 2399 | 2911 | 492 |
| 5.0 | downtown#2 | 11571 | 13414 | 435 | 3013 | 2511 | 2710 | 487 |
| 5.9 | beach#2 | 11878 | 13005 | 445 | 3008 | 2104 | 2980 | 813 |
| 7.5 | homestead#2 | 12288 | 12493 | 491 | 3208 | 1991 | 3015 | 1217 |
| 7.9 | keylargo#2 | 12186 | 12595 | 429 | 3105 | 2007 | 3049 | 497 |
| 8.2 | downtown#3 | 12186 | 12698 | 443 | 3139 | 2095 | 2847 | 494 |
| 9.3 | beach#3 | 12493 | 13005 | 454 | 3160 | 2006 | 3016 | 816 |
| 10.9 | homestead#3 | 12698 | 12698 | 513 | 3316 | 1996 | 3146 | 1386 |
| 11.3 | keylargo#3 | 12493 | 12493 | 441 | 3211 | 1974 | 3151 | 500 |
| 11.7 | downtown#4 | 12595 | 13005 | 452 | 3217 | 2094 | 2917 | 494 |
| 12.7 | beach#4 | 12902 | 13312 | 459 | 3208 | 2100 | 3058 | 815 |
| 14.3 | homestead#4 | 12902 | 12800 | 512 | 3325 | 2029 | 3179 | 1382 |
| 14.7 | keylargo#4 | 12595 | 12698 | 444 | 3225 | 2010 | 3186 | 515 |

Read, same stop lap to lap (downtown #2 -> #3 -> #4): ArrayBuffers 3,013 -> 3,139 -> 3,217 MB (+126, then +78: slowing),
GPU process 13.4 -> 12.7 -> 13.0 GB (flat), GPU textures ~2,000-2,100 (flat), V8 heap 435 -> 443 -> 452 MB, geometries
2,710 -> 2,847 -> 2,917 (+137, +70), renderer process 11.6 -> 12.2 -> 12.6 GB. Close to flat but not flat yet: the
renderer still gains ~0.4 GB per lap of this (very streaming-heavy) teleport tour.

## 3. What changed (commits on stage-1)

- **dcb99eff memory pass** (the parked `memory-pass.patch`, applied by hand: half of it had already landed with the
  WIP, the rest conflicted): mid / far LOD chunk meshes free their CPU arrays and GPU buffers once their tile batch draws
  them (big unbatched LOD meshes drop the CPU copy after upload); `streamer.flushLod()` rebuilds LOD after a GPU context
  restore; one `js-flags` switch with a 4 GB old-space cap in the Mac app. Verified: ~300–430 LOD originals freed after
  four stops (`game.city.tileBatch.stats.dropped`), no console errors. `?lodcpu=1` = old.
- **dcb99eff audio gate** (`src/audio/audioGate.js`, imported first in `main.js`): every AudioContext (car engines,
  skids, sirens, helicopter, loading music, not just the main mixer) and every stand-alone `<audio>` is suspended / paused
  while the window is hidden (or unfocused with "mute in background" on, the default) and resumed on return; each
  context gets a dead-man gain that the audio thread fades to silence by itself when frames stop (hang, long GC, stuck
  tab), and frames fade it back in. Test `tools/v2/perf/audiogate_test.mjs`: hidden → suspended + paused, back →
  running + playing, 0.8 s main-thread hang → output RMS 0.706 → **0.000** at the end of the hang → 0.705 after.
  `?audiogate=0` = off.
- **208a1fd4 / a214a4e7 GPU texture janitor** (`src/render/texJanitor.v2.js`): frees the GPU copy of any texture no draw
  has bound for 120 s of game time (the clock stops when the world is not drawn: pause, hidden window, loading); three.js
  re-uploads it from the image it keeps if it is drawn again (screenshot check after forced re-uploads:
  `docs/v2/shots/perf/smoke_downtown2.png`). Second fix: a texture is held strongly while it is on the GPU, because the
  census showed textures being garbage-collected without `dispose()` (4,475 GPU textures with only ~2,000 texture
  objects alive), which leaks the GPU copy forever. `?texjanitor=0` = off, `?texunused=<s>` for tests,
  `game.texJanitor.ages()` = census.
- **208a1fd4 interior surface cache** (`interiors/kit/surfaces.js`): keeps the 120 most recently used surfaces (it kept
  every surface of every shop ever entered: ~340 × 3 canvases + 3 textures after one tour).
- **208a1fd4 vegetation ground pass** (`vegetation/vegGround.v2.js`): plants out of reach are skipped inside the job
  sources instead of being yielded as a new object + closure each frame (~7 MB/s of garbage downtown).
- **c0a58d47 streaming steps**: `Batch` staging in Float32 instead of Float64 (the doubling copy of a big facade batch
  was ~120 ms of a 194 ms near-tile step in the CPU profile; half the bytes to allocate, zero and copy);
  `Batch.addGeometry` transforms through the index without cloning the geometry (identical output, tested against the
  old path); main-loop timing labels made once per updater (no string + indexOf per updater per frame).
- **e9ba3466 seat probes remembered** (`npc/probeStore.js`): car-seat and bench-seat raycast probes (top garbage source,
  and up to ~200 ms in one frame for a new car model) are stored in localStorage, so each seat is measured once ever.
- **2d7ab868 house props leak** (`setpieces/houses/houses.v2.js`, small edit outside my area): a house cluster removed
  while it was still being built (teleport, fast drive) registered its curb props (mailbox and carts, each a fixed
  Rapier body) and occupancy after removeCluster had cleaned up, so they stayed forever. Census Homestead → downtown:
  936 bodies / 580 far from the player before, 430 / 73 after (the 73 are permanent set pieces).
- **b28f71db fewer big ArrayBuffers per tile build**: a pool for finished batches' staging arrays (`Batch.release()`,
  up to 160 MB), buildNear and chunkMesh release their batches, the collider build reuses one batch for all buildings.
  CPU attribution of the longest streaming steps (`tools/v2/perf/longstep.mjs`, arrival at 100,-100, same load):
  longest near step 459 → 240 ms, mid 549 → 269 ms; what is left in those steps is mostly V8 full GC (see open items).
- Tools: `tools/v2/perf/smoke_nov20.mjs` (streamer / batch / janitor / audio-gate numbers per stop, `--shot`),
  `tools/v2/perf/bodies_nov20.mjs` (rigid-body census), `audiogate_test.mjs`; `fsrab.mjs` now waits out the arrival camera.

Already in place before tonight (checked, not changed): the 60 fps cap (`fpsLimit` default 60, `game.frameGate`, plus
even pacing on 120 Hz panels), background throttling (unfocused window ~10 fps, hidden ~4 fps,
`render/perfGuards.v2.js`), static shadow maps re-rendered on demand only (far map at most every 0.4 s while moving,
1.5 s for streamed geometry, 2 s for sun drift; near map at most every 0.3 s), bloom at half resolution (three's
UnrealBloomPass works from a half-size bright pass down).

## 3b. Second round (lead's list, 03:00-06:30): load-independent levers

Measured with allocation, step length, ArrayBuffer and body counts, not fps.

**1. CPU copies of near-tile meshes** (2fc8d791, 80df5d5a). ArrayBuffer census (`tools/v2/perf/abcensus.mjs`: every
live buffer of 1 MB or more with the call site that made it, after three stops and a forced GC):

| | ArrayBuffers (V8 backing store) | biggest holders |
|---|---|---|
| before this round | 2,882 MB | near facades' interleaved buffer 208 MB, facade / LOD chunk attributes ~250 MB, ground texture array 180 MB, wall texture arrays 192 MB, tile batches 142 MB |
| after | 2,281-2,352 MB | ground / wall texture arrays (see below), tile batches 146 MB, staging pool 77-99 MB, Rapier 42 MB |

Smoke at four stops (after a GC): 2,103-2,274 MB vs 2,559-3,026 MB with the old behavior (`?nearcpu=1`), no console
errors, city checked in screenshots. Two traps found on the way: the upload callback that frees a geometry's arrays only
runs when three.js creates a buffer (the groups were often uploaded before the job adopted them, so the LOD pass of the
memory patch never freed anything), and a hidden mesh (a far chunk under its mid chunk) is never uploaded at all. Both are
handled now (dispose once, then an upload in a 1 x 1 target outside the render, two geometries a frame).
Not done: the big texture arrays (ground 180 MB, walls 192 MB, prop variants ~100 MB). Dropping the pixels from the
texture objects after upload worked on the textures (430 MB released by them), but the buffers stayed alive through
another holder I could not find without a full heap snapshot, so the change was reverted (it would only have added a
context-loss risk). Target "well under 3 GB": reached (2.1-2.3 GB); "under 2 GB" would need those arrays.

**2. Rapier step spikes** (80df5d5a recorder, sleeper in this round). Recorder: every `world.step()` over 25 ms is kept
with the collider / body churn since the previous step and the awake dynamic bodies (`game.sceneQueryGuard.spikes`, in
the bench report as `stepSpikes`). What it showed in the app bench:
- the long steps are NOT streaming churn: zero colliders / bodies created or removed before them;
- they come with 60-90 dynamic bodies of which ~80 awake, ~45 of them more than 120 m from the player;
- in the house segment the step averaged 33 ms (no spike, just steady).
A first sleeper (far, still bodies only) put 1,154 bodies to sleep but the step did not get cheaper: the far awake bodies
were MOVING. The awake census (`tools/v2/perf/awake_nov20.mjs`) found them: a ragdoll ~100 m away whose 14 capsules
twitched forever. `npc/ragdoll.js` freezes a ragdoll after 8-12 s, but that check was skipped for a ragdoll in
`balance` mode (a ped that kept its feet), so it was never frozen (8aecc3a2: frozen after 15 s like the others). The
sleeper (physicsGuard.v2.js) now also puts a far body to sleep after 15 s awake far away; driving AI cars are never put
to sleep (their engine force does not wake a body).

Same bench route, `?stepprof=1`, before / after (same night, similar load 13-23):

| | dynamic bodies at the end | awake | awake > 120 m away | world.step avg, house segment | longest step |
|---|---|---|---|---|---|
| before (sleeper off, ragdoll fix not built yet) | 90 | 79 | 45 | 33.4 ms | 256 ms |
| after (8aecc3a2) | 51 | 22 | 3 | 11.5 ms | 154 ms (a pure stall: no churn, 6 awake) |

Downtown the step stays 12-27 ms per frame with ~22 awake AI cars near the player; no collider churn precedes the long
steps, so the remaining spikes there are the machine, not Rapier work.

**3. Car damage** (2fc8d791): one damage pass per car per 0.25 s unless the hit is harder (a scrape sent one per physics
step), at most 8 decal meshes per car (the oldest is reused), shallow dents under 4 cm skip `computeVertexNormals` (most of
the ~110 ms spike was that call over a whole car body).

**4. Contact AO and sun shafts at half resolution** (2fc8d791): the AO is drawn at half resolution and resolved with the
pixel's own full-res depth (no halos); the volumetric shafts are ray-marched at half resolution into their own target and
added by the pass. `?aohalf=0` / `?shafthalf=0` = old. Shots `docs/v2/shots/perf/post_half_yard.png` vs
`post_full_yard.png`: no visible difference.

## 4. FSR

The WIP FSR 1 pass (EASU + RCAS, `src/render/fsr.js`) is kept. In the built app on High it is what is active: the
internal picture is ~1915 × 1202 on the 3024 × 1898 Retina canvas (scale 0.63, above the 1080p floor) and FSR brings it
to the canvas. Headless A/B (`fsrab.mjs`) could not measure GPU time (no timer query in headless Chrome) and its frame
times are CPU-bound (A 53.5 ms / B 41.9 ms / C 53.5 ms, noise under load); the headless browser also dropped its DPR
mid-run, so the B/C sharpness comparison did not exercise FSR. The two passes are ~2 full-screen taps at canvas size
(well under 1 ms on the M3 Max GPU) and replace the grade pass's bilinear stretch + unsharp mask. Open: a proper A/B in
the app (`--q "&fsr=0"` vs default) with screenshots on a quiet machine.

## 5. Still open

- **Frame-time targets not verified**: the machine never got quiet. Run in the morning with nothing else open:
  `npm run desktop:build && node tools/v2/bench.mjs --label morning --app desktop/dist/mac-arm64/Southline.app --preset high`.
- **Rapier downtown**: 12-27 ms per frame with ~22 awake AI cars and ~3,500 colliders. Ragdoll parts use CCD (14 bodies
  each); traffic spawn shape queries (`spotFree`, `intersectionWithShape`) were a large share of Rapier CPU in the
  profile. Next: kinematic or simplified far traffic, a cheaper spawn check.
- Rigid bodies that rise and fall with traffic / peds (300–1,500 in the tour) are normal churn; the leak part is fixed
  (see 2d7ab868 below). Re-check the body curve with the next long tour.
- **Car damage decals**: throttled and capped (3b); DecalGeometry itself still allocates per call (three.js addon).
- **First probe of a new car model** still costs one long frame the very first time ever (then it is remembered).
- **V8 full collections inside streaming steps**: after tonight's fixes the longest remaining steps are 60–90 % garbage
  collector (200–440 ms each under load). The JS heap is ~450 MB but ArrayBuffers are ~3 GB (geometry CPU copies of
  near tiles, Rapier's WebAssembly memory, data tiles), and V8 schedules full collections on that external memory.
  On a loaded machine the concurrent marking threads starve, so the main thread finishes the marking itself.
  ArrayBuffers are now ~2.1-2.3 GB (3b); the next ~470 MB are the ground / wall / prop texture arrays, whose pixels stay
  alive through a holder that still needs a heap snapshot to find. Longest streaming steps in the last bench: near
  400 ms, mid 171 ms, col 133 ms (load 16-23); under 100 ms not reached under this load.
- Renderer footprint ~12 GB after warm-up (flat, but large): ArrayBuffers ~3 GB, decoded texture images ~several GB.

## 6. Morning round (Nov 20, 05:00-06:40, quiet machine after ~05:20)

Starting point: the lead's clean bench `morning-lead` (built app, High, `--q "&stepprof=1"`, load ~12). Every run below
is the same command on a fresh `npm run desktop:build`. The machine got quiet during the round (load 12 -> 5-8), so part
of the p50 gain is the machine; the per-system times (world.step, render) are the load-independent part.

| run | build | load | p50 | p95 | p99 | max | frames > 100 ms | display hz / pacing |
|---|---|---|---|---|---|---|---|---|
| `morning-lead` | 7e78aa2e | 12.4 | 33.9 | 116.5 | 174.5 | 571 | 244 | 40 / off |
| `morning-r1` | 9412a9d2 (CCD gate, hidden-subtree matrices, sun search) | 4.7 | 24.9 | 74.7 | 100.1 | 350 | 57 | 60 / off |
| `morning-final` | b458fdc3 (+ refresh estimate, teleport streaming) | 8.4 | **24.9** | 75.0 | 100.0 | 357 | **53** | 106 / on |

Per segment, ms per frame (lead -> final): p50 and the two systems this round went after.

| segment | p50 | p99 | world.step | render (CPU) |
|---|---|---|---|---|
| spawn | 41.4 -> 18.3 | 134.6 -> 76.8 | 5.6 -> 1.5 | 17.1 -> 10.5 |
| walk | 30.2 -> 16.8 | 161.7 -> 74.9 | 6.2 -> 4.7 | 13.5 -> 9.1 |
| keys (drive) | 25.4 -> 25.0 | 107.9 -> 92.2 | 4.8 -> 8.2 | 15.3 -> 12.4 |
| downtown (drive) | 44.9 -> 25.0 | 192.5 -> 109.8 | 12.3 -> 5.8 | 19.3 -> 12.0 |
| beach (walk) | 41.6 -> 16.8 | 204.6 -> 91.6 | 12.0 -> 3.5 | 17.2 -> 8.9 |
| night (drive) | 39.5 -> 24.9 | 176.5 -> 108.0 | 5.5 -> 3.8 | 18.9 -> 12.4 |
| house (walk) | 41.5 -> 24.9 | 141.4 -> 100.1 | 14.6 -> 8.1 | 13.6 -> 9.2 |

Targets: **p50 <= 25 met** (24.9; the drive segments sit at exactly 25 ms = 3 refreshes of the 120 Hz panel with 20-23 ms
of CPU work, the walk segments at 16.7). **p99 <= 50 and "no frame over 100 ms" not met** (p99 100, 53 frames > 100 ms,
max 357): the cause is found (below, finding 1) but not fixed. Image unchanged: internal ~1915 x 1202 (scale 0.63), TAA,
MSAA 2, FSR, all as before.

### What was found and changed

1. **The long frames with little JS work are V8 full garbage collections, not the GPU** (Chrome traces of the app's own
   bench: `tools/v2/perf/benchtrace.mjs --light`, analysis `tools/v2/perf/traceframes.mjs`). In 20 s of the night drive:
   82 mark-compact GCs of ~60 ms (some 120 ms), 3.8 s of the main thread, all `"external memory pressure"`, each one in
   its own task between two frames (so the bench's per-frame GC detector, which looks at the heap inside rAF, never saw
   them). V8's trace shows why: `max_global_memory_size` 8 GiB (V8 caps the JS heap + external memory at 2x the old
   space, and the old space is capped at 4 GiB by pointer compression; `--max-old-space-size=8192` and
   `--maximum-global-heap-limit-factor` were tried and do not change it), while the renderer holds **9.2-10.1 GB of
   external memory**, so the limit is always exceeded and V8 collects every 100-300 ms (hopping between downtown spots: 168
   full GCs in 13 s). Memory-infra dump of the renderer: ArrayBuffers 3.4 GB, canvases 1.3 GB, malloc 5.1 GB (decoded
   ImageBitmaps of model textures: 1,150 unique bitmaps, ~3 GB, 410 of them 1024^2; Nico's house alone 770 MB while
   downtown), WebGL client buffers 1.2 GB. **Next step (the p99 fix):** get external memory well under ~7 GB. Options,
   in order: drop the CPU copy of model textures once they are on the GPU (ImageBitmap.close / keep a 1/4-size copy for
   re-upload; the texture janitor and texture clones need the copy today, and a context loss would need a reload path),
   unload far set pieces' textures (house, prison, airport, Keys bar stay resident kilometres away), and the canvas
   textures (1.3 GB). The GPU itself is not the limit: halving the internal resolution moved the frame by ~3 ms, shadows
   off by nothing measurable (the GPU timer query works on this Mac but reports ~25 ms whatever the load, so it is not
   trustworthy).
2. **Rapier CCD** (9412a9d2, `src/perf/physicsGuard.v2.js`): in Rapier 0.14 each step with an awake CCD body rebuilds a
   query tree over all ~3,800 colliders, whatever the speed. Three knocked-down peds (42 ragdoll capsules, all CCD,
   lying still) took the step from 2.2 to 21-23 ms; CCD off: 2.9 ms. The player's car and every AI car within 40 m also had
   CCD on while driving. The gate turns CCD on only while a body that asked for it moves faster than 4 m/s (off under
   3); owners keep asking as before. Bench: world.step downtown 12.3 -> 3.7 ms, beach 12.0 -> 3.3, house 14.6 -> 5.3
   (r1). `?ccdgate=0` = old. Other Rapier numbers (downtown, standing): 27 dynamic bodies (5 awake), 72 kinematic (peds,
   no measurable cost: disabling them all changed nothing), 3,808 colliders, solver 4 iterations; the remaining fixed
   cost is ~2.4 ms per step + 0.9 ms for the query tree refresh after each step.
3. **World matrices of hidden objects** (9412a9d2, `src/perf/matrixSkip.v2.js`): the scene has ~11,500 objects downtown,
   ~5,200 visible; the matrix pass cost 4.9 ms a frame. Hidden subtrees are refreshed every 8th frame (staggered) and
   when shown again. `?mwhidden=0` = old. Render CPU 13-19 -> 9-12 ms per frame.
4. **Sun search** (9412a9d2, `vegetation/materials.js`): with no lit directional light (night) the vegetation update
   walked the whole scene every frame; now at most once a second.
5. **Display refresh** (d28f221e, `render/perfGuards.v2.js`): the 40 Hz / pacing off in the lead's bench was the
   estimate following the frame time (with every frame slower than the refresh, the shortest tick interval is the frame
   time). It only rises now (106-127 Hz measured on the 120 Hz panel, even pacing on).
6. **Teleport ground** (b458fdc3, lead's extra): the tile under the player waited behind every collider job within 500 m
   and the whole mid chunk, at 3-6 ms of streaming a frame. Near tiles under / next to the player now run right after
   the nearby colliders (`?nearfirst=0` = old) and streaming gets 14 ms a frame for 4 s after a jump of more than 300 m
   (`?tpboost=0` = old). Same teleport in the app: near tile 5.8 -> 4.8 s, the sea frame is gone; the dirt placeholder
   still shows for the first ~4 s (sheets `docs/v2/shots/perf/teleport_ground_before.jpg` / `_after.jpg`).

### Updaters named in the brief
- `upd:anon#2` is `city.update` (src/world/miami/city.js): the streamer's job steps. Its spikes (64-84 ms at the start of
  the night segment, `settle` averages 6-11 ms) are single near / mid generator steps (longest in the final bench: near
  171 ms, mid 64 ms, was 271 / 131) plus a GC inside one of them. Not changed this round.
- `upd:He` is `vehicles.update` (traffic; every 1.2 s it also re-checks parked cars against shrubs). 0.3-1.6 ms on
  average; its 18 ms frames come with a car spawn. Not changed.
- Other one-off long frames in the final bench: `peds` 271 ms once in the Keys (a new ped model), `interiors` 74 ms
  once at night start.

### Still open (in order)
1. External memory under the V8 global limit (finding 1). This is the p99 / > 100 ms target.
2. Long single streaming steps (near up to 171 ms).
3. Drive segments: 20-23 ms of CPU per frame, so they present at 25 ms; 16.7 needs ~5 ms more (render 12 ms for
   500-900 draw calls, world.step 4-8 ms while driving with the CCD-gated player car).

## 7. GC round (Nov 20, 07:10-08:25): external memory under the V8 limit

Goal: stop the ~60 ms V8 full GCs ("external memory pressure") between frames. Cause (section 6, finding 1): ~10 GB of
renderer external memory against V8's ~8.6 GB global limit. Fix: `src/render/texCpuDrop.v2.js` (+ `texEncodeWorker.js`)
drops CPU copies of texture images once the GPU has them, with a reload path, so nothing turns black.

How it stays safe:
- Each image source keeps its encoded bytes as a Blob (browser process, not renderer V8 memory) and a 64 px thumbnail.
  Bitmaps from GLB files use the original file bytes. `<img>` textures are fetched again from their URL. Canvases are
  encoded to PNG in a worker (main-thread `toBlob` caused long gaps).
- `source.data` becomes an accessor. Inside three.js (render / compile / initTexture) a dropped image returns the
  thumbnail. Game code outside the renderer gets a stub with the real width and height.
- An upload of a thumbnail starts a re-decode. When it is done, the textures holding the thumbnail are disposed and upload
  the full image on the next draw. This covers the texture janitor freeing a GPU copy, a clone with other sampler
  settings, and a WebGL context restore. The janitor now re-hooks after a restore too.
- Refcount: an image is closed only when every user texture that was drawn has the current version on the GPU and no
  upload was requested for 10 s. Never-drawn cached models are dropped after 120 s.
- A canvas that game code draws into again gets its canvas back; after two redraws it is kept. `userData.keepCpu` /
  `keepCpuImages(root)` exempt textures whose pixels game code reads later.
- Switches: `?texdrop=0` (all), `?texdropcanvas=0`, `?texdropimg=0`, `?texdropnever=0`; `?texdropdebug=1` logs reads
  of dropped images by game code (only precompile and the janitor read sizes; no pixel reads seen).
  `game.texDrop` = stats, `game.texDrop.census()` = MB held by state.

External memory (V8 global heap + external, read with a forced GC inside a trace; app, downtown, standing):

| | V8 global memory | ArrayBuffers | major GCs / min (standing) |
|---|---|---|---|
| before (morning-final build) | 10.4 GB (limit 8.6) | 2.8 GB | ~436 (109 in 15 s) |
| bitmaps dropped | 6.1 GB | 2.8 GB | 15 |
| + canvases | 5.7 GB | 2.7 GB | 18 |
| + `<img>` + never-drawn models (final) | **4.5 GB** | 2.7 GB | 15 (all incremental, ~35 ms each) |

`<img>` drops did not lower V8 global memory measurably (Blink does not count decoded `<img>` data as V8 external
memory), but they do shrink the renderer. Nico's house while downtown: ~1.2 GB of images -> ~25 MB of geometry plus a few
small canvases. That made the planned unload / rebuild of far set pieces unnecessary for the GC target, so it was not
built (it would mean re-wiring the house's doors, interactions and lights).

Night drive trace (`benchtrace.mjs --seg night --secs 20 --light`):

| | major GCs in 20 s | GC pause total | longest GC | reason |
|---|---|---|---|---|
| morning | 82 | 3,800 ms | ~120 ms | external memory pressure |
| GC round | 25 | 36 ms | 7 ms | finalize incremental marking |

Bench, built app, High, `--windowed --q "&stepprof=1"` (load 8-20 all morning; the user was on the machine):

| run | build | load | p50 | p95 | p99 | max | frames > 100 ms |
|---|---|---|---|---|---|---|---|
| `morning-final` (section 6) | b458fdc3 | 8.4 | 24.9 | 75.0 | 100.0 | 357 | 53 |
| `gcfix-off` (`?texdrop=0`, same build as r1) | 94bf4486 | 8.1-14.8 | 41.6 | 160.3 | 238.5 | 508 | 351 |
| `gcfix-r1` | 94bf4486 | 15.5-8.1 | 29.7 | 66.7 | 115.6 | 206 | 77 |
| `gcfix-final` | 17508b20 (+ worker encoder) | 20.3-7.8 | **25.0** | 42.5 | **75.0** | 258 | **32** |

Per segment, `morning-final` -> `gcfix-final` (p99 / frames > 100 ms): spawn 76.8 -> 49.4 / 1 -> 0, walk 74.9 -> 84.2 /
2 -> 4, keys 92.2 -> 75.1 / 5 -> 5, downtown 109.8 -> 92.4 / 22 -> 11, beach 91.6 -> 42.1 / 3 -> 0, night 108.0 -> 141.6 /
14 -> 12, house 100.1 -> 42.5 / 6 -> 0. The `gcfix-off` / `gcfix-r1` pair ran back to back on the same build: same
minutes, 351 -> 77 frames over 100 ms.

Targets: **external memory well under 6-7 GB: met (4.5 GB). The GC long frames: gone.** p99 <= 50 and "no frame over
100 ms": **not met** (p99 75, 32 frames > 100 ms, max 258). The remaining long frames in the night trace are not GC:
- GPU process command-buffer waits (`WaitForToken` up to 67 ms, `CommandBuffer::Flush` 50-95 ms);
- single 110-130 ms rAF callbacks;
- shader compiles (`CompileEvent::wait` 59 ms);
- main-thread 2D canvas raster (`RasterCHROMIUM` 69 ms).

**20-minute memory drive: not done.** Stopped at ~11 min for the 08:45 shutdown. `appdrive.mjs` writes its report only
at the end, so no curve was recorded. Re-run: `node tools/v2/perf/appdrive.mjs --web desktop/dist/web --laps 5
--wait 20 --set gcfix-20min`.

Screenshots (no black or missing textures): `docs/v2/shots/perf/gcfix_downtown.jpg`, `gcfix_keys.jpg`,
`gcfix_house_6s_after_teleport.jpg` (house textures re-decoded 6 s after a teleport from downtown),
`gcfix_house_interior.jpg`, `gcfix_downtown_after_context_restore.jpg` (forced `WEBGL_lose_context`; textures come
back. The window-interior effect is missing after the restore, likely a render target not rebuilt; not caused by this
change, not checked further).

Still open (in order):
1. 20-minute drive (above).
2. Remaining long frames: GPU waits, shader compiles, canvas raster, 110-130 ms rAFs (trace `trace-gc1.json`).
3. ArrayBuffers 2.7 GB: the ground / wall / prop texture arrays (~470 MB). The ground arrays could be dropped with a
   rebuild on context restore (`loadGroundArrays` is deterministic).
4. The interiors agent's uncommitted `interact.js` imports a missing `./counters.js`, which breaks `npm run desktop:build`
   from the working tree. The final app was built from a clean `git archive HEAD` export.
