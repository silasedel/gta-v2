# GC round (perf): resume brief, Nov 20 08:30

Report: `docs/v2/reports/perf_nov20.md` section 7.

## Done (stage-1, committed)
- 89d8ab3a: `src/render/texCpuDrop.v2.js`, which drops the CPU copy of uploaded GLB bitmaps (Blob + 64 px thumbnail,
  re-decode on any later upload). Imported first by `texJanitor.v2.js`; the janitor re-hooks after a context restore.
  `?texdrop=0`.
- 4f5e610d: big static canvases -> PNG Blob (`?texdropcanvas=0`).
- 94bf4486: `<img>` textures (re-fetched from their URL) and never-drawn cached-model bitmaps after 120 s
  (`?texdropimg=0`, `?texdropnever=0`); `game.texDrop.census()`.
- e9465e9f: PNG encode in a worker (`src/render/texEncodeWorker.js`).
- Results: V8 global memory 10.4 -> 4.5 GB. Night trace: 82 GCs / 3.8 s -> 25 GCs / 36 ms. Bench `gcfix-final`:
  p50 25.0, p99 75, max 258, 32 frames > 100 ms (was 24.9 / 100 / 357 / 53). Shots `docs/v2/shots/perf/gcfix_*.jpg`.

## Not done
- 20-minute memory drive: stopped at ~11 min for the shutdown, and no data was written (appdrive reports only at the
  end). Re-run from the repo root:
  `perl -e 'alarm shift; exec @ARGV' 2400 node tools/v2/perf/appdrive.mjs --web desktop/dist/web --laps 5 --wait 20 --set gcfix-20min`
  To track external memory during the drive, use the gctrace2 sampler (scratch only); appdrive's port is 9461.
- p99 <= 50 / no frame > 100 ms: not met. The remaining long frames are not GC. In the night trace they are GPU waits
  (`WaitForToken`, `CommandBuffer::Flush`), shader compiles, `RasterCHROMIUM` (2D canvas raster on the main thread), and
  110-130 ms rAFs. Next: trace downtown and night, then look up which canvas rasters ~69 ms (HUD / minimap / signs?) and
  which shader compiles mid-drive.
- ArrayBuffers 2.7 GB: the ground / wall / prop texture arrays (~470 MB) are still resident. The ground arrays can be
  dropped with a rebuild on `webglcontextrestored` (`loadGroundArrays` is deterministic).

## Notes
- `desktop/dist` holds the clean build of HEAD 17508b20. A working-tree build fails right now: the interiors agent's
  uncommitted `src/world/interiors/interact.js` imports a missing `./counters.js`. The clean build came from
  `git archive HEAD src index.html vite.config.js package.json CREDITS.md`, with node_modules and public symlinked,
  then `node desktop/scripts/build.mjs --skip-web`.
- Uncommitted files of mine: none.
