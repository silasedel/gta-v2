# Southline: the master to-do list (from Nov 20, ~09:00)

The user's goal: over the next day or two, finish almost everything in the big update plan. About 18% of the weekly usage is used so far.

How we work:
- **3–4 agents at a time** so every agent can actually test. With one test slot, 13 agents tested almost nothing.
- **Overnight:** use 3 test slots (`SLOTS = 3`) and set it back to 1 by morning.
- **Every item is checked** in the running game with screenshots before it counts as done; the lead reviews every sheet.
- **Resume notes** for paused work are in `docs/v2/briefs/resume_nov20/`, with the overview in that folder's README. The ranked audit is `docs/v2/reports/big_update_audit_nov20.md`.

## Phase A: finish and verify the paused work (first)
0. **Hotwire (user, Nov 20):** replace the spark-timing minigame in `src/vehicles/ui/hotwire.js`. Get in the stolen car, then **hold H for 2 s**. A small "HOTWIRE" fill bar fills up while H is held and resets if it's released early. When full, the car is wired and can drive. Keyboard only, so it works on a trackpad (no mouse buttons). Keep the existing skill speed-up as an optional shorter hold.
1. **Jiggle per woman** (Mari and all adult women NPCs):
   - Chest and glutes are scaled separately by size (how far they stick out) and by clothing.
   - Tight clothing (jeans, leggings, tight top) only reduces it by **10–20%**; most of the motion stays.
   - Bikinis and loose clothes get full motion.
   - Mari gets about 85–90% even in her tank top.
   - Baseline is commit 24655226; kids and teens are always excluded.
2. **Mari's armpits:** verify the arms-down rebind and commit it (`characters.md`).
3. **Cutscene ready gate:** everything is loaded before any cutscene plays. Also the walk-up talk with Dolores (`cutscene_prison.md`), the final cell shots and the prison sheet.
4. **Nico's house:**
   - the driveway to match the target exactly (pale packed gravel with grass tufts, soft ruts, rock border, in sun);
   - the orange/yellow car (ute1) moved to the side spot;
   - "extend the dock" (likely Nico's dock; confirm).
5. **Nico's silhouette:** confirm the hero-texture fix (fe5bb918) in the built app. Then the night grade (lift crushed blacks, lamps light people), detailed street and sidewalk textures, sharpness (no dotted look, no pixelation), and better grass (`render.md`).
6. **Car flicker and Nico's truck grille:** test and commit (`cars.md`).
7. **Seating in every vehicle:** head inside the roof, level, hands on controls, boats not crooked (`seating.md` and `seating_wip.patch`).
8. **NPCs:** casting by area, groups of the same type, natural talk and walk animations, smart walking. Test with `?npc20` and commit (`npcs.md`).
9. **Walk-in subway:** street entrance, doors fully open, walk on and off, detailed stations and trains, riders seated and moving with the train (`subway.md`).
10. **Water:** swimming instead of walking on the sea floor (fix the seabed shelf slope), splashes and ripples, buoyancy, seaplanes (`water.md`).
11. **Everglades:**
    - match the turquoise target,
    - cut the frame cost there (~36 ms),
    - airboat tour and jacking, boat wakes (`everglades.md`).
12. **Shops:**
    - robbery in every shop, masks and hats wired to the police, shoe store, gun-store menu, carry limit, death sound;
    - the untracked files must be committed together (`shops.md`).
13. **Stutters:** the remaining 32 frames over 100 ms come from GPU waits, shader compiles and 2D canvas. Then run the 20-minute memory drive in the built app (`gc.md`).

## Phase B: the whole story works end to end
14. Play all **8 post-intro missions** with auto-play:
    - Hardware, Past Due, Deep Water, Tail Lights, Wheelman, Inside Woman, Clean Sweep, Night Run;
    - fix each until it passes with 0 errors;
    - make a contact sheet per mission;
    - turn on `?story2` by default and chain it after `intro2.home`.
15. Run **intro, then the 8 missions** in one session end to end. Then flip it on in the built app.
16. Check the intro against the storyboard again: every sheet, plus the newly loaded-gate cutscenes.

## Phase C: more missions and heists (the user wants them back)
17. **Casino job, as ONE mission (user, Nov 20):** not a big heist with preps. A single, slightly more complicated mission at the casino (getting in, the floor, a distraction such as the fire alarm or a jackpot, getting out).
18. **Small personal missions with Mari (user):** buy Mari a necklace (jewelry store), buy her flowers (florist), and similar errands with cutscenes and dialogue, mixed between the crime jobs.
18b. **The school mission** (user design: `docs/v2/plan/MISSION_SCHOOL_ABANDONED_CLASSROOM.md`, `DISTRACTION_FIRE_ALARM.md`): sneak into the Edgewater school (police substation 179 m away), hide in the abandoned classroom until after hours, take the item and get out. The school building and interiors need to be built first; the site is reserved in layout.json at about (457, -1354).
19. **More missions:**
    - car theft orders,
    - side-job streams (deliveries, repo, bounty, boat races, street races),
    - random street events with choices,
    - the school mission and fire-alarm distraction (needs a school interior).

## Phase D: rest of the big update audit (ranked list, section 3 of the audit)
20. Garage and keeping a stolen car, with "reported stolen" if left in the open.
21. Better police AI and military at 5 stars, plus a short jail scene after an arrest.
22. Car-vs-pedestrian hits and NPC foot sliding.
23. Smart pedestrians on by default, with daily schedules.
24. Radio with the user's own songs.
25. Marathon town, the wrong Everglades map label, and finishing the small towns.
26. Vehicle alarms and trackers; fuel and EV charging; trunk storage.
27. Fence, bush and foliage physics; boat races; boats beaching.
28. Fast travel by taxi; non-lethal takedowns, gym, drive-through; flyable airliners.
29. Wildlife module back on (gators, egrets, birds).
30. Southline Shells collectibles: remove them, since the plan says no collectibles.
31. Housekeeping: police station and jail interiors, `map_scale.json`, KTX2.

## Phase E: polish everywhere (continuous)
- No generic boxes, no flat textures, at least 1080p sharp, cinematic day and night.
- Fix every `REQUESTS.md` model as the user delivers it.

### Polish items finished Nov 21 (verified, shots in `docs/v2/shots/polish_nov21/`)
- [x] **Prison cell lights and ceiling:** the ceiling at 3.1 m (a foot higher) and two of the user's caged fluorescent fixtures (the only caged light in `Models/catalog.csv`), re-shot in the current build (`cell_sheet.jpg`; c49b4674).
- [x] **Shadows for everyone, palms:** vegetation casts at its mean sway, so palm shadows no longer jump at each static shadow re-render (pixels changing per re-render 0.54 % -> 0.14 %); contact shadows under the feet of every skinned character (`src/render/contactShadows.v2.js`; `palm_shadow_sheet.jpg`, `contact_sheet.jpg`; c8dc871d).
- [x] **Player swim:** the crawl is the default; a teleport into the water no longer leaves him under the seabed (he fell through at the shelf); head out of the water, swim -> wade -> walk without a jump, feet never in the seabed; stroke splashes; a wooden crate floats (`swim_sheet.jpg`; 268730a0).
- [x] **Rifles in fast aim turns:** the chest turns with the gun; gun inside the torso 4.6 - 8.1 cm -> 0 - 1.8 cm, support palm off the handguard 15 - 20 cm -> 6.4 - 10 cm, aim accuracy unchanged; Nico's sheets re-shot (`rifle_aimturn_sheet.jpg`; fbcf87c4). Walking-aim support stays 6.6 - 9 cm, but that figure is palm center to handguard axis and a palm resting on the handguard reads 5.5 - 6 cm, so the real walking gap is 0 - 1 cm.

## Waiting on the user
- **Fish Audio:** keys in `~/.config/southline/`, then film the integration (`docs/v2/VOICE.md`, `tools/v2/voice/INTEGRATE.md`). Not wired in until then.
- **Model requests** in `docs/v2/briefs/REQUESTS.md`: swim animations, subway items, prison extras.
- Confirm which dock to extend.

## Docs coverage (user, Nov 20: "check the docs and make sure you complete all that")
Every item from these documents must end up done and verified in the game:
- **The plans:** `BIG_UPDATE_PLAN.md` (all sections, §12–14 win), `STORY_START_PLAN.md` (phases A–F), `INTRO_V2_PLAN.md`, `MISSION_SCHOOL_ABANDONED_CLASSROOM.md`, `DISTRACTION_FIRE_ALARM.md`, `NEXT_AFTER_RESET.md`, `nov19_playtest.md`.
- **The audit:** `big_update_audit_nov20.md`.

Explicitly, beyond the phases above:
- **Intro (14 missions):** the full chain passes again after today's changes (ready gate, cell rebuild, prison models). Play from the menu, check Skip goes to free roam, and check autosave and Continue resume at the right mission (STORY_START_PLAN A1).
- ~~**Free Roam Unlock** (B5): arrival cutscene, a phone call about more work, the "Free roam unlocked" notice, mission markers on the map.~~ **Done Nov 21** (`src/story/freeRoam.js`): map, side jobs and activities gated until the intro is over, "Free roam unlocked" card, next-story HUD card above the minimap. Shots `docs/v2/shots/freeroam_nov21/`, report `docs/v2/reports/freeroam_nov21.md`.
- ~~**Autosave and Continue** (Phase B).~~ **Done Nov 21:** autosave after every mission passed, on entering a safehouse and every 3 min in free roam; never mid-mission, in a cutscene or while wanted (held and written once safe); nothing saved in dev mode; Restart Story leaves dev mode. Saves story, cash and bank, weapons and ammo (new `loadout` slice), owned and garaged cars, position, clock, stats. Title menu "Continue" (greyed out without an autosave). Desktop app mirrors saves to `<userData>/saves`. Verified: `tools/v2/story/freeroam_save.mjs` (pass, reload, Continue, same state).
- ~~**Police tackle a fleeing player on foot.**~~ **Done Nov 21** (`src/gameplay/police/tackle.js`, `game.grapple.npcTackle`): 1+ stars, on foot, visible 0.5 s wind-up, dodge window (Space / Left Alt), per-officer cooldown, break-free on the ground (mash G) or busted. Verified: `tools/v2/police/tackle.mjs` (dodge, early press, escape, natural, pinned).
- **Optional missions** C1–C3 (Weapon Purchase, Collecting Money, Diving Job). These are covered by Hardware, Past Due and Deep Water; confirm each meets its C spec.
- **Police AI v2** (E1): better chase AI, search, roadblocks, helicopters; military at 5 stars; a short jail scene after an arrest.
- **Small money jobs** (E4): deliveries, repo jobs, chases, boat runs, collections, escorts, races and odd jobs from several mission givers, as a steady stream.
- **Mari** (F): her phone, calls from her and to her (voiced or subtitled), her own mission steps, and the small errands (necklace, flowers).
- **The air force base:** the stealth zone exists (fence climb, guards, cameras, jets, Humvees). Add missions and activities there beyond Clean Sweep (for example steal a jet or Humvee, plant a tracker, photograph the hangar), and make sure jets and vehicles can be stolen and flown.
- **Swamp and Everglades:** turquoise rivers, the airboat tour, gator and egret wildlife (wildlife module back on, with the iguana in `Models/_Inbox`), swamp people, and a swamp mission or two (moonshine, poachers, a gator hunt).
- **Before calling the big update done:** a fresh agent re-reads every doc above, lists anything still missing, and appends it here.

## Code style (user, Nov 20 evening)
- Write normally formatted, readable code with short lines: Prettier with printWidth 100, one statement per line, no packed one-liners.
- **Morning, with all agents paused:** set `.prettierrc` printWidth to **80** (the industry default: Prettier's default and the Google JavaScript style guide; user: "whatever real devs use"). Then run `npm run format` over the whole repo in one commit. Measured on a copy: JS 525,610 → 596,868 lines.

## QA sweep (user, Nov 20 evening): run once the current batch lands
A dedicated pass over the whole map and all missions:
- **Visual glitches:** z-fighting and layered flicker, missing or low-res textures, flat untextured surfaces.
- **Placement:** wrong heights, floating or sunken objects, clipping props, things placed oddly instead of "like a human designed it".
- **Collision:** invisible walls, holes, falling through.
- **Gameplay:** unreliable interactions.
Each finding gets a screenshot, a fix and a re-check. Use the combat range and the phantom-collider audit for the collision side.
- User's placement standard (Nov 20): everything placed smart and intentional, faded and realistic, "like the cement was actually poured and put there a specific way, not slapped-on AI layers". Edges where materials meet get wear, grime and transitions; nothing floats, pokes through the ground or water, or sits offshore by mistake.

## Completeness audit Nov 21 (fresh agent, ~16:30, HEAD 1013be2c)
Re-read every doc listed above plus `OVERNIGHT_NOV20.md`, `MORNING_NOV21.md`, the resume notes, `qa_nov21.md` and
`perf_60fps_plan.md`, then checked each item against git log, the code and the shots / reports. A feature with code but
no shot or test counts as PARTIAL. The tracker's "done" was not taken on trust.

**Count (85 items: TODO 0-31 split into parts, the "Docs coverage" list, plan items not in the TODO, Nov 20-21 asks):**
33 done and verified, 34 partial, 18 not started.
Done with evidence includes: hotwire, jiggle, armpits, ready gate, driveway / ute / dock, seating, NPCs, subway, swim,
shops / robbery / masks / shoe store / gun counter / death sound, the 8 story2 missions (C1-C3 spec met by Hardware,
Past Due, Deep Water), the casino job, the necklace and flowers errands, garage / alarms / trackers / fuel / trunk,
police AI v2 + military + respawn, tackle, smart peds + schedules, radio on the user's songs, Marathon and the
Everglades label, wildlife (Keys birds, iguanas, gators, glades egrets), Shells off (code kept behind `?shells=1`),
free roam unlock, autosave and Continue, Mari's own mission (Inside Woman), the voice bank and the printWidth-80 format.

Size: S = under 1 hour of agent work, M = a few hours, L = a day or more.

### TODO 27-31 (the five called out)
- [ ] NOT STARTED **Wire / chain-link fences** bend and break with the user's mesh model (energy model only; no commit since Nov 18). M
- [ ] NOT STARTED **Bush squash** under cars (vertex bend field, spring-back; `shrubs.js` is still the slowdown zone only). M
- [ ] NOT STARTED **Foliage bend and branch break** when pushed through (no code). M
- [ ] NOT STARTED **Boat races** (only an economy label and a phone text). M
- [ ] NOT STARTED **Boats beaching**: `boats.js` beach logic dates from Nov 13; nothing since the Nov 19 "boats drive far too far onto land". S
  Nov 21 small-fix agent: the W2 aground plow (de99f21b, `boatTick2`, `?aground=0` = old) is already in; not yet measured. Harness written, not run (usage ran out): `tools/v2/smallfix/beach.mjs --tag before` (uncommitted).
- [ ] NOT STARTED **Fast travel by taxi / rideshare** as a passenger (no code). M
- [ ] PARTIAL **Non-lethal takedowns**: a choke-out from behind exists only inside Hall Pass (`lib/schoolWatch.js`); not in free roam or vs police. M
- [ ] NOT STARTED **Gym** (place, workout, stat effects; `needs.js` has the body model only). M
- [ ] NOT STARTED **Drive-through** ordering from the car (brand strings only). M
- [ ] NOT STARTED **Flyable airliners** (`fleet.js` / `air.v2.js` still say "not flyable"). M
- [x] DONE **Southline Shells** off (b6bc1438, booted with 0 errors).
- [ ] PARTIAL **Police station and jail interiors**: only the arrest cutscene's holding-cell set floating over the precinct (`police/holdingCell.js`); no walk-in station or cell block. M
- [x] DONE **`docs/v2/plan/map_scale.json`** (176240e4): downtown px box + street pitch, real downtown spans / block pitch from the OSM cache (1154 x 1860 m; 167 x 107 m blocks), chosen 11 m/px and the transform. Nothing at runtime reads it (live transform: `layout.json imageTransform`). Overlay: `docs/v2/shots/smallfix_nov21/map_scale_boxes.png`.
- [ ] NOT STARTED **KTX2** textures: blocked on KTX-Software (user's admin password). M

### Other TODO items still open
- [ ] PARTIAL **11 Everglades frame cost**: 17 ms in headless tests, but the Mac-app bench has the glades at p50 46.6 ms. Part of the 60 FPS work.
- [ ] PARTIAL **13 Stutters**: p99 <= 50 ms / no frame > 100 ms not met (Mac bench p99 367 ms, GC ~65 MB/s). Part of the 60 FPS work.
- [ ] PARTIAL **18b School mission**: Hall Pass is night-only through a fixed broken window; missing the day route (occupancy schedule, suspicion and "who are you?" talk, hide until after hours, random abandoned room, door lock schedule, school alarm with high-priority dispatch). The rooms are a floating set, not inside the building. L
- [ ] PARTIAL **19 Random street events with choices**: the old events (muggings, chases, breakdowns) have no choices. M
- [ ] PARTIAL **21 Jail**: arrest is a night-in-the-cell cutscene; §13's "break out or stay" choice is missing. The long 2-star chase with a line-of-sight escape is not re-tested after 854a6f03. M
- [ ] PARTIAL **22 NPC foot sliding**: down from 22-25 % to 16 % of body speed (npc-footslide-after.json), not gone. M

### Docs coverage items still open
- [ ] PARTIAL **Fire alarm as a system** (DISTRACTION_FIRE_ALARM): it exists only inside the casino job; no pull stations in other buildings, no seen / unseen `false_alarm` crime, no fire truck, no school use. M
- [ ] PARTIAL **E4 small-job stream**: deliveries, repo, car orders, boat run and a race exist; escorts, chases and repeatable collections from givers are missing. M
- [ ] PARTIAL **Air force base**: Clean Sweep and The Tracker only; no steal-a-jet / Humvee job or hangar photo job. M
- [ ] PARTIAL **Swamp**: Moonshine Run only; no poachers or gator hunt mission. M
- [ ] PARTIAL **QA sweep leftovers** (qa_nov21.md): Everglades shore z-fight, sky / ocean horizon check in motion, facade near / mid LOD overlap on towers, storefront `shop:id1971` coplanar with the facade (likely the "unreproducible" flicker), two gas sites without a canopy (re-check after e073503f), crouched targets never hit, combat range lane faces a wall. M

### Plan items not in the TODO (BIG_UPDATE_PLAN, STORY_START_PLAN, NEXT_AFTER_RESET, nov19_playtest)
- [ ] PARTIAL **60 FPS on ordinary hardware** (§1, §12): Mac bench p50 47-75 ms, CPU-bound; in progress (perf_60fps_plan.md). No M1 / M2 or Windows test. L
- [ ] NOT STARTED **Multiplayer and proximity voice** (Phase D): no Host / Join, room codes, WebRTC or deploy config; the menu shows a placeholder. L
- [ ] PARTIAL **Remove dithering** (§1): foliage uses a jittered alpha that TAA resolves, not alpha-to-coverage or blending everywhere. M
- [ ] PARTIAL **Pop-in**: placeholder dirt ground for ~4 s after a teleport, not addressed. M
- [ ] NOT STARTED **Material profile audit** of the current fleet and props (§1, §11). M
- [ ] PARTIAL **Real-Miami districts** hand pass (§2.3): only the Brickell row on record; Downtown, South Beach, Wynwood, Little Havana not. L
- [ ] PARTIAL **Street stop-sign plates** off their posts and the sign in the road (street kit, `regulatory.v2.js` unchanged since Nov 18). S
  Nov 21: a centering fix (`streetkit.js` parts on x = z = 0, `?mapfix=0` = old) already exists; not re-measured. Harness `tools/v2/smallfix/stops.mjs` (per-sign plate-vs-post offset, height, on-road) written, not run (uncommitted).
- [ ] PARTIAL **Keys overpass** as one continuous twin bridge with column bents and no water on the deck (NEXT_AFTER_RESET 3, Nov 18 list): the arc is in, the bents and continuity are not confirmed. M
- [ ] PARTIAL **Nico's house**: interior never judged in game (r4 mock-ups 04-07, 09); skiff model, dark interior / red floor, floating dish, fence-rail shimmer. M
- [ ] PARTIAL **Placement and ground-snap service**: house lots, parked cars, yard data, street props and signs not migrated onto `game.placement`; no ground-snap service. L
- [ ] NOT STARTED **Variety ring**: no two identical cars or people near each other. M
- [ ] PARTIAL **~100 car models** (§13): 65 GLBs. Needs more models from the user. L
- [ ] PARTIAL **Interiors**: no stairs, elevators or upper floors; banks and houses not enterable (§13 "almost everything"). L
- [ ] PARTIAL **Police motorcycles and K9** (§13): K9 model and radio lines only, no motorcycles. M
- [ ] PARTIAL **Planes** (NEXT_AFTER_RESET 4): fly the jet in game, landing rollout, aircraft audio, gates on service roads. M
- [ ] PARTIAL **Car doors and the full carjack sequence** (doors split out in the car pipeline, door open, driver pulled out onto a placement-safe spot). M
- [ ] NOT STARTED **Door choices** (§6d): knock, pick, kick. M
- [ ] NOT STARTED **Side jobs from NPC talk** (§6c). M
- [ ] PARTIAL **Jet ski purchase** (§6, rental only). S
  Nov 21: code written but NOT verified, so reverted; patch kept at scratchpad `jetski_buy.patch` (menu row "Buy one to keep" at the ANCHORS jet_ski price, wallet pay, `game.garage.register(b, { how: 'bought', kind: 'jetski' })`, owned skis stream back near the player, `?jetskibuy=0`). Test: `tools/v2/smallfix/jetski.mjs` (uncommitted).
- [ ] NOT STARTED **Model studio** editor (`tools/v2/modelstudio`, §11). M
- [ ] PARTIAL **Car model leftovers**: raised logos on van6 / suv7 / suv6, super5 grille, suv7 headlight housing, sedan1 windshield and sedan8 hood saw-teeth, super4 / van1 / truck5 wheel fits, suv5 conversion. M
- [ ] PARTIAL **In-game checks never run**: sliding-door glass, Nico stopping early, car "diamonds" and white interiors, ramp lips (`drive-probe.mjs` on the new map), GPS / camera / hover at speed, gang and mission enemies taking cover, the hero-texture fix in the built app, the swamp start's 10-13 s first compile on the Mac. M

### Nov 20-21 asks still in progress (tracker "work")
- [ ] PARTIAL **Wrists**: pistol done; rifle, shotgun and the cops left; long guns still clip at the shoulder on fast turns. M
- [ ] PARTIAL **Payday-loans strip mall** moving downtown by the overpass (`stripmall/overpass.js`, `cafe.js` uncommitted). M
- [ ] PARTIAL **Car lights only on the real lamps** (night sweep). M
- [ ] PARTIAL **Trailer kit** for the sponsor video. M
- [ ] PARTIAL **User's library models** (fans, lockers, barber, pool table, sofa, EXIT, batons): the remaining swaps. S
- [ ] PARTIAL **Shop polish**: unreadable shoe-store neon, caps and beanies big on Mari's bun, code-built robbery bag. S
  Nov 21: hats measured with the old hull fit: on Mari the cap is 1.35x and the beanie 1.60x her skull's half width (Nico 1.20 / 1.24); before shots `docs/v2/shots/smallfix_nov21/hat_*_before.jpg`, `hats_before.json`, harness `tools/v2/smallfix/hats.mjs`. The uncommitted skull-cap fit (`headwear/fit.js cappedFit`) is still untested and left as it was. Shoe sign: someone's uncommitted board + white-tube edit in `types/shoes.js`, untested; likely cause: the name is squeezed into a 2:1 neon canvas (0.92 x 0.46 m), so long names come out a few cm tall. Robbery bag: BLOCKED, `Models/catalog.csv` and `_Inbox` have no duffel or bag model (only a suitcase and cash briefcases); needs a download from the user.

**Size totals:** 6 S, 37 M, 7 L (11 and 13 are folded into the 60 FPS item). At about 0.75 h per S, 3 h per M and
12 h per L, that is about 200 agent-hours, of which about 25-35 h is the 60 FPS CPU work. With 4-6 agents in parallel
and one test slot each, plan on about 4-6 working days, or about 3 if multiplayer and the large district / interiors
passes are deferred.
