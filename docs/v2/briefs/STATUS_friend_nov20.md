# Status, morning of Nov 20 (overnight run on the friend's account)

The overnight brief (`OVERNIGHT_NOV19_FRIEND.md`) was worked in order by 8 agents, up to 5 at a time:
- perf (×2 rounds),
- intro panels 1–7,
- intro Nico part and full chain,
- Nico's house front,
- world bug sweep,
- world polish.

The lead reviewed every contact sheet and sent agents back until the shots held up (house front: 4 rounds, robbery: 3).

**105 commits on `stage-1` since the WIP snapshot (e5bb8e29). Nothing pushed.**

## What it is like now
- **Play starts the 14-mission intro.** One run goes:
  - opening night street,
  - prison cell, walk and counselor,
  - robbery flashback, rooftop escape and arrest,
  - back to the counselor,
  - switch to Nico: smuggling run, bale pickup, swamp rescue firefight, seaplane escape, pay-off at the dock and night at the house,
  - then free roam.

  It passed end to end in one session three times (chain4, chain6, chain7: 14/14, nothing forced, 0 console errors, 8–12 minutes with auto-play). Free Roam on the menu still skips straight to free roam; `?intro=0` restores the old Play.
- **Smoother and much less leaky:**
  - A clean bench of the built app on High has a median frame of **24.9 ms** (target ≤ 25 ms).
  - Physics per frame dropped from 12–15 ms to 3.5–8 ms.
  - GPU memory stays flat over a 25–34 min tour instead of climbing to a crash.
- **The likely cause of the freezes and the ~24 min crash is fixed:** the Key West air base spawned aircraft without end (canvas, model and physics body each), until the page drowned in garbage collection.
- **Audio** goes silent when the window is hidden or the game hangs, and comes back after.
- **Nico's house front** now reads like the reference photo:
  - gravel drive to the paved road with ruts, stones and dark puddles,
  - a white lot fence to the road,
  - a jungle across the street (no neighbors in the front view),
  - a big low dish, a weathered board fence, a real downspout,
  - a clean dock: wooden chairs, a rod on the boards, no yellow boards.
- **World:**
  - Keys storefronts are real board and stucco shops with trim, shutters, AC units and signs that light at night.
  - Palms are back in the town tree grates.
  - Bridges have real asphalt with lane lines and parapets.
  - The canal seawall line is gone; no floating trees on the horizon.
  - Purple UI accent.
  - Nico is no longer too dark.
  - Night is moonlit instead of black.

## Measured numbers
| | before (Nov 19 WIP, busy machine) | morning-final (quiet-ish machine) | target |
|---|---|---|---|
| p50 frame | 58.1 ms | **24.9 ms** | ≤ 25 |
| p99 frame | 508 ms | 100 ms | ≤ 50 |
| max frame | 858 ms | 357 ms | ≤ 100 |
| frames > 100 ms | 358 | 53 | 0 |
| longest streaming step | 1,412 ms | 171 ms | — |
| physics step per frame | 12–15 ms | 3.5–8 ms | — |
| GPU textures over a long tour | 4,750 and rising | 2,000–2,500, flat | flat |

Part of the p50 gain is a quieter machine. The before run had load 30–100 from test browsers. Full tables and the 20+ min memory curves are in `docs/v2/reports/perf_nov20.md`.

## Sheets and reports (all refreshed)
- **Intro:**
  - `docs/v2/shots/intro2/sheet_opening_prison.jpg`
  - `docs/v2/shots/intro2/sheet_robbery.jpg`
  - `docs/v2/shots/intro2/sheet_nico.jpg`
- **House front:**
  - `docs/v2/shots/house_front_nov19/f22_sheet.jpg` (target | game | top)
  - `docs/v2/shots/house_front_nov19/f22_side_sheet.jpg` (stairs, hoop, dock)
- **Perf:** `docs/v2/reports/perf_nov20.md`
- **Bugs:** `docs/v2/reports/bugs_nov20.md`, every reported bug with fixed / open and proof; polish shots are in `docs/v2/shots/polish_nov20/`.

## Still open (honest list)
1. **p99 and no-frame-over-100 ms are not met.** The remaining long frames (about 60 ms full GCs between frames) come from V8 "external memory pressure":
   - The renderer holds about 9–10 GB outside the JS heap: about 3.4 GB of ArrayBuffers, 1.3 GB of canvases and about 3 GB of decoded model textures.
   - The fix is freeing the CPU copies of textures after GPU upload. It was not shipped because of re-upload cases (texture janitor, clones, context loss) that would turn textures black.
   - This is the next job.
2. **Streaming placeholder:** the dirt placeholder ground shows for about 4 s after a long teleport.
3. **Nico's house:**
   - the blue cottage across the canal still shows from the hoop,
   - city power lines cross the top of the front-door view,
   - part of the drive is in the house's shade at the shot time.
4. **Intro:**
   - the cell bunk and toilet-sink are still built in code; model requests are in `REQUESTS.md`,
   - the opening tee is a white tint on the open-collar shirt shape.
5. **Never reproduced** in any shot tonight: the sky shards over the Keys highway.
6. **Not tested in the built app at speed:** GPS flip-flop, camera pumping and hovering cars.
7. **Map:**
   - Marathon has no town (the town planner fails there),
   - the HUD calls part of the Everglades "Miami International Airport".
8. **Mari's name** clashes with the "Marisol Vega" contact. Noted, not renamed (your call).

## Size of the game
- Game code: **437,565 lines** of JavaScript in 742 files under `src/`.
- Tools: 77,138 lines.
- Desktop app: 1,540 lines.
- Shaders, CSS and HTML: 15,504 lines.
- Total about **531,700 lines**.
- Tonight's diff in code: +6,965 / −882 lines over 113 files.

## Housekeeping
- `SLOTS` in `tools/v2/browser.mjs` is back to 1.
- The desktop app was built at 06:12 from the latest code and copied to `~/Desktop/Southline.app`.
- Nothing pushed. The brief allows `git push gtav2 "$(git rev-parse HEAD):refs/heads/main"` when you want it.
