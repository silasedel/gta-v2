# Overnight brief (Nov 19 → Nov 20 morning): make Southline insane and perfect

You are the friend's Claude Code account, taking over from the lead account for the night. **Your usage limit just reset, so
you can work the whole night.** The user is asleep and wants to wake up to a game that is absolutely insane, polished and
perfect. Read `READ_ME_FIRST.md` (the mission and permissions) and `docs/v2/CONVENTIONS.md` (how systems connect, code
style in section 0), then this file. This file wins wherever they disagree.

## How to work tonight
- **Run agents in parallel** (4–5 at most), one per section below, each owning its files. You review their screenshots
  yourself and send them back until it is right. Never accept "it basically works".
- **The Mac is free overnight:** in `tools/v2/browser.mjs` you may raise `SLOTS` from 1 to 3. **Set it back to 1 before
  the morning**, because the user uses this Mac during the day and testing made it unusable.
- **Test browsers:** `tools/v2/browser.mjs` (headless Chrome, `withBrowser`, `startGame`). Dev server: `npx vite` on port
  5200 (never touch 5173). Desktop app: `npm run desktop:build` (copies to `~/Desktop/Southline.app`). App logs:
  `~/Library/Application Support/Port Solana/logs/app.log` and `crash.log`. macOS has no `timeout`; use
  `perl -e 'alarm shift; exec @ARGV' 180 node ...`.
- **Git:** you are on branch `stage-1`. Commit often with `git add <exact files>` (never `-A`; other people's edits may
  be in the tree). Readable, Prettier-formatted code (`npm run format` style, one statement per line). End commit
  messages with your own co-author line. You may push at the end: `git push gtav2 "$(git rev-parse HEAD):refs/heads/main"`
  (remote `gtav2` = github.com/silasedel/gta-v2).
- **Usage:** leave about 5% of the account's weekly usage unused.
- **Morning hand-back:** `docs/v2/briefs/STATUS_friend_nov20.md` (what changed, measured numbers, what is still open)
  plus fresh contact sheets (see "Sheets" below). Then launch the built desktop app so it is ready for the user.

## What is in the tree right now
The last commit before you is a **WIP snapshot** of six agents stopped mid-work (all files parse, nothing in it is
verified in game). Check it first: boot the game, fix what is broken, keep what works.
- `src/render/fsr.js` + `post.js`: an FSR1-style EASU upscale + RCAS sharpen (on when render scale < 0.97; `?fsr=0` =
  old bilinear). A/B tool: `tools/v2/perf/fsrab.mjs`. Not measured yet.
- `src/story/sets/prison.js`, `prisonOffice.js`, `prisonLook.js`, `setKit.js`: the prison cell, corridor and counselor
  office were **being rewritten with detailed rounded and textured props** when the agent was stopped. Finish it.
- `src/world/setpieces/nicoHouse/parts/r14_57_frontroad.js`, `yard.data.js`, `05_site.js`, `50_plants.js`: house-front
  round f11 in progress.
- `src/story/missions/intro2.smuggling.js`, `intro2.home.js`, `intro2.seaplane.js`: Nico-part review fixes in progress.
- Parked patches that were never applied (read each, apply what is right, verify): `docs/v2/patches_nov19/`
  - `memory-pass.patch`: frees CPU and GPU copies of geometry when LOD tiles drop (the memory leak, see 1).
  - `nov19b_all.patch`: earlier water fixes, partly superseded by commits 899cb0c8 and ee52b995.
  - `ground.patch`: ground and road-edge fixes.
  - `city_nearcut.patch`: hides the far terrain mesh under canal water per pixel; it cleaned the canal but exposed bare
    seabed on land at the bank. Do the safer version: cut only the underwater part, only inside the seabed's 240 m square.
  - `waves_bandlimit.patch`: fades out waves too short for the wave mesh (distant swell flicker on boats). Untested;
    test with `?waves=2`.

## The to-do list, in priority order

### 1. Frame rate, freezes, crash (most important)
The user's Mac (M3 Max, 128 GB) crashed after about 24 minutes: tab memory 9.7 → 15.2 GB and GPU memory 3.6 → 8 GB, then a
renderer hang. Main-thread work is CPU-bound: GC took 45–50% downtown (~100 MB/s allocation), and single streaming steps
took up to 437 ms (building one shop-front in a mid-detail tile in `src/world/miami/stream.js`).
- Fix the leak (start with `memory-pass.patch`). Measure with a 20-minute drive in the **built desktop app**.
- Kill the long frames: split shop-front and other mid builds into small budgeted steps; cut per-frame allocations.
- Keep the image sharp: the floor is 1080p internal (`quality.v2.js` High `minPx 1920*1080`); use the FSR pass so the
  game renders less but looks high-res. Add a 60 fps cap and drop to ~10 fps (or pause) when the window is hidden or
  unfocused. Run bloom and other post passes at half res; don't redraw static shadow maps every frame.
- **Targets (built app, High preset, quiet machine):** `node tools/v2/bench.mjs --label <x> --app
  desktop/dist/mac-arm64/Southline.app --preset high` → p50 ≤ 25 ms and p99 ≤ 50 ms; no frame over 100 ms while driving
  fast; memory flat over 20 minutes; nearby tiles complete within ~2 s. Tools: `tools/v2/perf/sysprobe.mjs` (ms per system), `tools/v2/freeze-probe.mjs`,
  `game.perf.sysAvg`, `game.city.streamer.stats`.

### 2. The new intro (14 missions), cinematic and bug-free
Plan and storyboard: `docs/v2/plan/INTRO_V2_PLAN.md` (read all of it). Missions in `src/story/missions/intro2.*.js`, the
chain in `src/story/intro.js`. Test: `tools/v2/story/intro2_play.mjs` (end to end), `intro2-test.mjs`, `intro2-stills.mjs`.
Shots: `docs/v2/shots/intro2/`. Today every mission passes on its own, but **the full chain has never finished in one
run** (the test page froze at the start of the swamp, and once in the seaplane, after ~20 minutes; probably memory, see 1).
- **User's words:** cutscenes and missions "perfect and polished", "insanely cinematic" lighting, "insane amount of detail
  with really good textures", "perfectly rounded edges with textures", "I don't want to see any generic boxes and shapes
  at all", "no very generic ground".
- **Prison (panels 2–4):** the cell was flat and over-bright: make it moody (sun shafts through the high barred window,
  dust, real concrete block, stained mattress, steel sink/toilet). The counselor shot showed Mari instead of the counselor:
  real over-the-shoulder shots both ways. Mari's hair rendered wrong in close-ups. Finish the set rewrite in the WIP.
- **Robbery (panels 5–7):** five steps had no auto-play hook in the test (robbery aim and break-free, escape fire escape
  and roof door), so they were forced past: add hooks and make them really pass. Night wet streets, police light bounce.
- **Nico part (panels 8–12), review of `sheet_nico.jpg`:** the plane is not visible in the smuggling shots (keep it low
  ahead of the bow); remove the random floating pilings and cooler next to the boat; the "job done" dock shot is blocked by
  a mangrove; the night shot at Nico's house is almost black (porch lights, window glow, moonlight); the seaplane liftoff
  shot is missing; swap the white plastic lawn chair in the camp for a weathered one.
- **Flip Play to the intro** (`INTRO_ON` in `src/ui/menu/frontend.v2.js` line 343, and the two `!INTRO_ON` checks near
  lines 734 and 748) **only after one full 14-mission run passes in a single session.** Skip must still go to free roam.

### 3. Nico's house front must match the user's reference image
Target: `docs/v2/plan/nico_house/front_door_south_view_TARGET.webp` (standing at the front door, looking south). Latest
side-by-side: `docs/v2/shots/house_front_nov19/f10_sheet.jpg`; tool: `tools/v2/keys/frontdoor/` (`shot.mjs`, `sheet.py`).
Gap today: the game camera sits higher and more central than the target (porch rail should run down the left edge); the
yard is bare and open, with neighbors and an exposed street visible; the light is flat. The user's exact asks:
- A **simple white fence** that runs along the whole edge **all the way to the road**, with the flowers on the corner.
- The **driveway longer, all the way to the paved road**, made of **packed dirt and real gravel** (tire tracks, puddles),
  with **real grass on both sides** of it.
- **Move the dumpster** over into the corner (behind the trees, like the target).
- The **road runs out diagonally** like the target and is **not blocked by trees or sand**; a normal, good paved road.
- **No neighbors visible:** the house is surrounded by palms and dense tropical greenery (flowering red trees, shrubs).
- Truck placement like the target, the white lattice planter with red flowers, the satellite dish on the rail.
- Sunny, warm, cinematic light. No generic boxes anywhere.
Keep iterating (shot → side-by-side → fix) until a stranger would say it is the same place.

### 4. Bugs the user reported (verify each in game, fix what remains)
- **Invisible walls / false hitboxes / driving through things:** commits 6a53f17e, 9851f754, ea47c4e3, 32f36f0f fixed most.
  Still open: 3 tree colliders with no drawn tree (Key Largo buttonwood and gumbo, Clewiston), 2 street bins in Key Largo
  town with colliders but no drawn bin, 1 house collider box beside a trash can, traffic cars possibly trailing their
  physics bodies. Run `node tools/v2/physics/phantoms.mjs --stops 3 --tag after` (now tags off-screen phantoms).
  Re-measure Homestead and Clewiston shop fronts.
- **NPCs half in the ground or walking through walls:** ground snap landed (ea47c4e3); smart peds are off by default
  (`?pedsmart=1`); check whether turning them on fixes walking through walls.
- **Grass over roads, triangle patterns on the ground, bad road edges, glitched railings, sidewalks and concrete that look
  bad, flickering layers:** 16fc1e22 (grass on slabs), c8659e2b, 4509b180, 603a6239. Test spots in two-ground-type
  areas. The Homestead town square mesh is missing from the road and pavement mask.
- **Water:** canal triangles (far mesh showing through, see the patch above); floating mangroves on the horizon from the
  Keys shore near Nico's house (source not found: check city-tile vegetation, far LOD impostors, set-piece mangroves);
  harsh water edges; things loading in at the last second.
- **Driving:** GPS route flip-flop (13fb2201), camera pumping (8295e8c4, 918d17d0), hovering cars (710ff2e6, ccadb923):
  verify in the built app at speed.
- **Pixelation / grain / lines:** must be sharp, at least 1080p, no shimmering lines.

### 5. Polish everywhere
Replace any remaining box-like props with detailed, rounded, textured ones (chairs, tables, crates, barrels), make
lighting cinematic (golden hour and night grades, motivated light), and kill generic flat ground textures. Look at
screenshots of the house, downtown, the Keys towns, the beach and the Everglades.

## Sheets (refresh all of these by morning)
Each sheet puts the target or storyboard next to the current game. Regenerate every one after your fixes:
- `docs/v2/shots/intro2/sheet_*.jpg`: one per intro part (opening + prison, robbery, Nico). Only `sheet_nico.jpg` exists;
  make the other two with `tools/v2/story/intro2_sheet.py` style layout.
- `docs/v2/shots/house_front_nov19/f<N>_sheet.jpg`: target vs game.
- A perf sheet: `docs/v2/reports/perf_nov20.md` with bench numbers before and after and the 20-minute memory curve.
- A bug sheet: `docs/v2/reports/bugs_nov20.md`, every bug above with fixed / still open and proof (shot or number).

## Characters and models
New intro people: p194 counselor, p195 corrections officer, p196 cellmate, p197–p199 inmates, cashier (commit 20985b68;
pipeline `tools/v2/npcs/build.sh`). Tripo sources: `Models/_Incoming_nov19_intro/`. If you need a model you can't build,
add it to `docs/v2/briefs/REQUESTS.md` with exact wording for the user to generate in the morning.

## Also open (lower priority)
- Mari's name clashes with the "Marisol Vega" contact: note it for the user, don't rename on your own.
- `public/assets/miami/b20261118-000412/` shows as deleted in `git status` (an old build). Leave it alone.
