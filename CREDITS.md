
## Environment / graphics (GRAPHICS agent)
- public/assets/env/waternormals.jpg — three.js examples texture (https://github.com/mrdoob/three.js/blob/dev/examples/textures/waternormals.jpg), MIT License (three.js authors).
- Ocean shader: three.js `examples/jsm/objects/Water.js` (MIT). Sky scattering math adapted from three.js `Sky.js` (Preetham model, MIT).
- Sky gradient, clouds, stars, moon, fog, distant mountains/skyline, post-processing grade: procedural, original code.

## City (src/world/city.js, public/assets/city/) — CITY agent
All textures CC0 (public domain) from Poly Haven (https://polyhaven.com/license), 1k JPG (diff / nor_gl / rough):
- asphalt_02 — https://polyhaven.com/a/asphalt_02 (roads, parking lots)
- concrete_floor_worn_001 — https://polyhaven.com/a/concrete_floor_worn_001 (rooftops)
- concrete_tiles_02 — https://polyhaven.com/a/concrete_tiles_02 (sidewalks, plazas)
- coast_sand_01 — https://polyhaven.com/a/coast_sand_01 (beach)
- aerial_grass_rock — https://polyhaven.com/a/aerial_grass_rock (parks, outer land)
- brown_planks_03 — https://polyhaven.com/a/brown_planks_03 (boardwalk)
- white_plaster_02 — https://polyhaven.com/a/white_plaster_02 (trim normal detail)
Procedural (generated at runtime, original): building facades/windows, storefronts, palm trunk/frond textures, billboard ads (all brand names fictional), helipad.

## UI (src/ui)
- Fonts: bundled locally in `public/assets/fonts/` (no font CDN at runtime), all SIL Open Font License 1.1 (license text in `public/assets/fonts/OFL.txt`): "Archivo Black" (Omnibus-Type), "Barlow Condensed" Bold and Bold Italic and "Barlow Semi Condensed" ExtraBold (The Barlow Project Authors, https://github.com/jpt/barlow), "Inter" (The Inter Project Authors, https://github.com/rsms/inter).
- All HUD graphics (icons, logo, palm silhouettes, minimap rendering) are original, drawn in code/inline SVG for this project.

## Characters (CHARACTER agent) — public/assets/characters/
- `readyplayer.me.glb` — Ready Player Me sample avatar, taken from the three.js repository examples (https://github.com/mrdoob/three.js/tree/dev/examples/models/gltf). Ready Player Me avatar terms apply; used here as a demo asset (as distributed with three.js examples). Player + male pedestrians; outfit re-coloured/re-patterned procedurally (tropical shirt, tee, jeans, sneakers, hair are shader-generated, original).
- `Michelle.glb` — Mixamo character "Michelle" (https://www.mixamo.com), from three.js examples. Mixamo assets are royalty-free for use in projects per Adobe's Mixamo FAQ. Female pedestrians (trouser colour variants generated at runtime).
- `Soldier.glb` — Mixamo model + Idle/Walk/Run animations (https://www.mixamo.com), from three.js examples. Used ONLY as an animation source (retargeted at load time).
- `Xbot.glb` — Mixamo "X Bot" + idle/walk/run animations (https://www.mixamo.com), from three.js examples. Used ONLY as animation source / canonical rig for procedural clips.
- Jump, fall, punch (L/R), driving-sit and two death-fall clips are original, procedurally authored in `src/player/proceduralClips.js`.
- **Universal Animation Library 1 and 2 (Standard)** by Quaternius (https://quaternius.com, https://www.patreon.com/quaternius) — **CC0 1.0** (License.txt in the packs). People's idle variety (folded arms, phone talk, leaning on a rail, talking), sitting (enter / idle / talking / exit), swimming, hit and knockback reactions, push, a dance loop, a formal walk, climb-up and get-up; since Nov 21 pm also the crouch walk and idle (player sneak, NPC crouch), jog, sprint, a carrying walk, jab / cross / hook punches, head shake / nod and the treading-water idle on the player: retargeted offline by `tools/v2/npcs/bake_ual.mjs` into `src/npc/arch/mocap_ual.data.js` (only the processed rotations ship; the source packs are not in the repo).
- **CMU Graphics Lab Motion Capture Database** (http://mocap.cs.cmu.edu), Carnegie Mellon University, BVH conversion by Bruce Hahne (cgspeed, mirrored at https://github.com/una-dinosauria/cmu-mocap) — free to use: "This data is free for use in research and commercial projects worldwide" (mocap.cs.cmu.edu; the conversion adds no restrictions). The database was created with funding from NSF EIA-0196217. Takes used (Nov 21 pm), cut and retargeted offline by `tools/v2/npcs/bake_cmu.mjs` into `src/npc/arch/mocap_cmu.data.js` (only processed rotations ship; the BVH files stay in the git-ignored `Models/_Incoming_nov21_anims/web/cmu_bvh/`): front crawl and breaststroke 126_10 / 126_04 (swimmers, the player under water), ladder climb 13_33, wading walk 77_28, grab-and-pull / struggle / breaking free 18_03 / 19_03 / 19_05 (grapple base layer), stumble back 91_59 (shoved), fall onto the back 90_18 (tackled), diving fall 90_16 (tackle), ducking 77_09, boxing stance 13_17, kicks 143_24 / 135_04, laugh 79_70, argue 80_48, wave 141_16, smoking gestures 80_28, answering a phone 79_36, shrug 141_21, waiting idle 40_10, sitting with a leg crossed 14_30, sitting on the ground 82_05, lying on the back 114_11 (the prison bunks, with a hand behind the head), limp 91_24, drunk walk 91_09, crouched sneak walk 136_09.
- three.js (MIT) addons: GLTFLoader, SkeletonUtils.
- Character update: no new downloaded assets. Clothing (tops, shorts, sandals, stubble, short-hair shell) is generated by shaders/geometry in `src/player/characterMaterials.js` + `src/player/hairShell.js`; ped accessories (caps, bucket/straw hats, sunglasses, headphones, phones) are original procedural meshes in `src/player/pedStyle.js`; idle-style clips (phone, talk, film, cower, hands-up flee) are original in `src/player/proceduralClips.js`.
- FX (src/fx/fx.js): splash/spray/foam rings, ripples, dust, sparks, smoke, muzzle flash, bullet impacts/decals, wet-sand band and underwater grade — procedural, original code (no external assets).

## Audio (PLAYER agent)
- All sound effects, footsteps, sirens and ambience in `src/core/audio.js` are original, synthesised at runtime with the Web Audio API (no sample files). Kenney audio packs were not used (download blocked).
- Wave 2 (CHARACTER agent): no new downloaded assets. Ragdolls (`src/npc/ragdoll.js`), police cap/duty belt, briefcases/bags, beach towels, lying/sitting clips and business/night/cop outfits are original procedural work. (Checked three.js `kira.glb` as a second female model: its source is a Unity Asset Store pack, so it was NOT used.)

### City wave 2 — 3D models (public/assets/city/models/), all CC0
- Poly Haven (https://polyhaven.com/license, CC0): painted_wooden_bench, fire_hydrant (decimated → hydrant_lo), metal_trash_can (decimated → trash_can_lo), shrub_02 (decimated → shrub_a_lo), fern_02, planter_box_01, planter_pot_clay, potted_plant_04, wild_rooibos_bush, calathea_orbifolia_01, anthurium_botany_01.
- Kenney (https://kenney.nl, CC0): nature-kit (palms, bushes), city-kit-commercial (parasols), city-kit-suburban (planter), city-kit-roads (dumpster).
- Graffiti tags in-game are original, canvas-generated.

## Audio wave 3 (AUDIO agent) — public/assets/audio/
Real recordings, trimmed / loop-crossfaded / loudness-normalised with ffmpeg + a small script (22.05 kHz mono WAV engines, 44.1 kHz mono WAV guns). Vehicle names in the source titles are only where the recordings came from; nothing in the game references them.
Engines (public/assets/audio/engines/), all from Wikimedia Commons:
- `i4_idle/mid/high.wav` — "Kia Ceed - engine and exhaust sound (YouTube g1jq9DLf0l8).opus", Digital Car Promotion (YouTube), **CC BY 3.0** — https://commons.wikimedia.org/wiki/File:Kia_Ceed_-_engine_and_exhaust_sound_(YouTube_g1jq9DLf0l8).opus
- `v6_idle/mid/high.wav` (inline-six recording used for the V6 class) — "BMW 330i - engine and exhaust sound (YouTube brjd2SF0OPM).opus", Foot to Pedal (YouTube), **CC BY 3.0** — https://commons.wikimedia.org/wiki/File:BMW_330i_-_engine_and_exhaust_sound_(YouTube_brjd2SF0OPM).opus
- `v8_idle/mid/high.wav` — "Oldsmobile 442 - engine and exhaust sound (YouTube xqK8IFpMdE4).opus", Luciano's Classics (YouTube), **CC BY 3.0** — https://commons.wikimedia.org/wiki/File:Oldsmobile_442_-_engine_and_exhaust_sound_(YouTube_xqK8IFpMdE4).opus
- `v10_idle/mid/high.wav` (also pitched up for V12) — "BMW M5 E60 - engine and exhaust sound (YouTube lFomO9-3vdM).opus", asTUBE (YouTube), **CC BY 3.0** — https://commons.wikimedia.org/wiki/File:BMW_M5_E60_-_engine_and_exhaust_sound_(YouTube_lFomO9-3vdM).opus
- `diesel_idle/mid.wav` — "Detroit62.ogg" (Detroit Diesel 6.2), User:Sixthstar, **CC0** — https://commons.wikimedia.org/wiki/File:Detroit62.ogg
Guns (public/assets/audio/guns/):
- `pistol_a.wav`, `pistol_b.wav`, `mech_a.wav` — "Gunshots 8.ogg", aradlaw, **Public domain** — https://commons.wikimedia.org/wiki/File:Gunshots_8.ogg
- `heavy_a.wav` — "9 mm gunshot-mike-koenig-123.wav", Mike Koenig (uploaded by User:Dantedun), **CC BY-SA 4.0** — https://commons.wikimedia.org/wiki/File:9_mm_gunshot-mike-koenig-123.wav (the trimmed derivative file is likewise CC BY-SA 4.0)
- `auto_a.wav`, `auto_b.wav`, `rifle_a.wav`, `explosion_a.wav`, `explosion_b.wav` — "Dragout - War sounds (cc0) (freesound).ogg", Dragout (freesound.org), **CC0** — https://commons.wikimedia.org/wiki/File:Dragout_-_War_sounds_(cc0)_(freesound).ogg
Still synthesised (no good permissive recording found in time): electric-motor whine, tire squeal, wind, turbo whistle/blow-off, overrun crackles (the backfire bang layers a pitched-down pistol sample), reload/empty clicks, ricochet. Revolver / microsmg / carbine / shotgun / sawnoff / sniper are built from the recorded shots above (rate-shifted and layered) plus a synthesised low-end body.

## Map data (DATA agent, wave 4) — public/assets/miami/*
- **© OpenStreetMap contributors**, licensed under the Open Database License (ODbL) 1.0 — https://www.openstreetmap.org/copyright
  - Extracted 2026-11-12 via the Overpass API (https://overpass-api.de) for bbox lat 25.7550–25.8030, lon -80.2020 – -80.1200 (Brickell, Downtown Miami, PortMiami/Dodge Island, Watson/Star/Palm/Hibiscus/Venetian islands, MacArthur & Venetian causeways, South Beach to ~23rd St; coastline with a 0.04° margin).
  - Derived database (projected, simplified, tiled, rasterised; heights/zones/sidewalks/storefront lots computed) produced by `tools/osm/*.py`; it remains under the ODbL. Shop/amenity POIs are used as types only (no business names shipped).
  - Attribution string shown in game: "© OpenStreetMap contributors (ODbL)" (`manifest.attribution`, `data.attribution`).

## Characters — wave 4 (CHARACTER agent)
- **MPFB2 2.0.18 / MakeHuman** (https://github.com/makehumancommunity/mpfb2 , https://static.makehumancommunity.org/) — base mesh, modelling targets and the `mixamo` rig: **CC0** (assets licence, LICENSE.ASSETS.md); MPFB code is GPL but only used offline in Blender, its output is not covered by the GPL.
- **MakeHuman system asset pack** (`makehuman_system_assets_cc0.zip`, files.makehumancommunity.org) — skins, hair, eyebrows, eyelashes, eyes, clothes (suits, blouse/skirt, sportswear, overalls), shoes, fedora: **CC0**.
- 121 people (`public/assets/humans/*.glb`, textures in `public/assets/humans/tex/`) generated headless with Blender 5.2 by `docs/showcase/characters/pipeline/gen_humans.py`; garment shells (tees, tanks, polos, shorts, board shorts, trunks, bikinis) are original, cut procedurally from each body.
- Draco decoder (`public/assets/humans/draco/`) — from three.js (MIT / Apache-2.0 Draco).
- Props (towels, umbrellas, volleyball net/ball, frisbee, procedural dogs, police cap/belt, briefcases) and all procedural animation clips: original.

## Audio wave 4 (AUDIO agent) — real recordings, public/assets/audio/{vehicles,footsteps,combat,ambience}/
All files: Ogg Opus, trimmed / sliced / looped / normalised with ffmpeg + numpy. Freesound sounds are CC0 only (licence checked on each sound page; 128 kbps previews used). Kenney packs (impact-sounds, rpg-audio) are CC0. Real impulse responses (ambience/ir_*) are recorded balloon pops / claps / sweeps (CC0). Electric-motor whine and a few fallbacks remain synthesised.

### vehicles
# Vehicle audio credits (public/assets/audio/vehicles/)

All files: mono Ogg Opus 48 kHz 64 kbps, DC removed, high-passed. One-shots: onset-trimmed, faded, peak-normalised to about -1 dBFS. Loops: RMS-normalised to about -20 dBFS, seamless crossfade.
freesound.org sounds below are all CC0 (licence checked on each sound page). Wikimedia Commons sounds carry the licence shown.

- vehicles/backfire_01.ogg, backfire_02.ogg, backfire_03.ogg, backfire_04.ogg — "S41-25 Car backfires; reverberant.wav", craigsmith, CC0 1.0 — https://freesound.org/people/craigsmith/sounds/675723/ (backfire_01: from 5.8s, trimmed/faded/normalised, pitch unchanged; backfire_02: from 5.04s, trimmed/faded/normalised, pitch unchanged; backfire_03: from 0.08s, trimmed/faded/normalised, pitch unchanged; backfire_04: from 1.8s, trimmed/faded/normalised, pitch unchanged)
- vehicles/blowoff_01.ogg, blowoff_02.ogg, blowoff_03.ogg, blowoff_04.ogg, blowoff_05.ogg — "Peugeot 406 Turbo (turbocharged, HKS blow-off valve) - engine and exhaust sound (YouTube kx0Tvu4 K04).opus", nick7100 (YouTube), CC BY 3.0 — https://commons.wikimedia.org/wiki/File:Peugeot_406_Turbo_(turbocharged,_HKS_blow-off_valve)_-_engine_and_exhaust_sound_(YouTube_kx0Tvu4_K04).opus (blowoff_01: from 9.846s, trimmed/faded/normalised, pitch unchanged; blowoff_02: from 32.291s, trimmed/faded/normalised, pitch unchanged; blowoff_03: from 41.986s, trimmed/faded/normalised, pitch unchanged; blowoff_04: from 66.461s, trimmed/faded/normalised, pitch unchanged; blowoff_05: from 68.061s, trimmed/faded/normalised, pitch unchanged)
- vehicles/bus_high.ogg, bus_low.ogg, bus_mid.ogg, bus_off_low.ogg — "G14-13-Old Bus Complete Sequence.wav", craigsmith, CC0 1.0 — https://freesound.org/people/craigsmith/sounds/438082/ (bus_high: 1 segment(s) at 29.98s, pitch-flattened, looped; bus_low: 1 segment(s) at 34.2s, pitch-flattened, looped; bus_mid: 1 segment(s) at 50.5s, pitch-flattened, looped; bus_off_low: 1 segment(s) at 85.6s, pitch-flattened, looped)
- vehicles/bus_idle.ogg — "Bus engine looped", yurkobb, CC0 1.0 — https://freesound.org/people/yurkobb/sounds/181900/ (bus_idle: 1 segment(s) at 2.43s, pitch-flattened, looped)
- vehicles/bus_start_01.ogg — "school bus truck int key turn start air release.flac", kyles, CC0 1.0 — https://freesound.org/people/kyles/sounds/451701/ (bus_start_01: from 9.95s, trimmed/faded/normalised, pitch unchanged)
- vehicles/car_start_01.ogg, ignition_02.ogg — "ignition turn car start.wav", greatsoundstube, CC0 1.0 — https://freesound.org/people/greatsoundstube/sounds/629313/ (car_start_01: from 5.88s, trimmed/faded/normalised, pitch unchanged; ignition_02: from 5.88s, trimmed/faded/normalised, pitch unchanged)
- vehicles/car_start_02.ogg — "Car starting, recorded from garage", giddster, CC0 1.0 — https://freesound.org/people/giddster/sounds/437352/ (car_start_02: from 0.75s, trimmed/faded/normalised, pitch unchanged)
- vehicles/car_start_03.ogg — "VEHCar_Hyundai IX53 Start Stop Engine Run_ladako_MONO.wav", ladako, CC0 1.0 — https://freesound.org/people/ladako/sounds/555319/ (car_start_03: from 0.5s, trimmed/faded/normalised, pitch unchanged)
- vehicles/car_start_04.ogg, ignition_04.ogg — "Key Ignition", microman502, CC0 1.0 — https://freesound.org/people/microman502/sounds/818297/ (car_start_04: from 1.62s, trimmed/faded/normalised, pitch unchanged; ignition_04: from 1.62s, trimmed/faded/normalised, pitch unchanged)
- vehicles/car_stop_01.ogg — "Turning off engine & removing the car key", Caitlin_100, CC0 1.0 — https://freesound.org/people/Caitlin_100/sounds/384412/ (car_stop_01: from 0.35s, trimmed/faded/normalised, pitch unchanged)
- vehicles/car_stop_02.ogg — "car, engine, start and stop, Chevrolet Lacetti 1.4", AlexanderChe, CC0 1.0 — https://freesound.org/people/AlexanderChe/sounds/362944/ (car_stop_02: from 3.7s, trimmed/faded/normalised, pitch unchanged)
- vehicles/clunk_01.ogg, clunk_02.ogg, clunk_03.ogg, clunk_04.ogg, clunk_05.ogg, clunk_06.ogg — "ride inside mostly empty delivery truck heavy pothole chain rattles and back door open close.flac", kyles, CC0 1.0 — https://freesound.org/people/kyles/sounds/455823/ (clunk_01: from 95.74s, trimmed/faded/normalised, pitch unchanged; clunk_02: from 152.25s, trimmed/faded/normalised, pitch unchanged; clunk_03: from 193.7s, trimmed/faded/normalised, pitch unchanged; clunk_04: from 213.5s, trimmed/faded/normalised, pitch unchanged; clunk_05: from 261.0s, trimmed/faded/normalised, pitch unchanged; clunk_06: from 353.38s, trimmed/faded/normalised, pitch unchanged)
- vehicles/crackle_01.ogg, crackle_02.ogg, crackle_03.ogg, crackle_04.ogg, crackle_05.ogg, crackle_06.ogg, crackle_07.ogg, crackle_08.ogg — "Car Antilag (No cleanup, 32float)", modusmogulus, CC0 1.0 — https://freesound.org/people/modusmogulus/sounds/797835/ (crackle_01: from 1.195s, trimmed/faded/normalised, pitch unchanged; crackle_02: from 1.385s, trimmed/faded/normalised, pitch unchanged; crackle_03: from 1.555s, trimmed/faded/normalised, pitch unchanged; crackle_04: from 1.755s, trimmed/faded/normalised, pitch unchanged; crackle_05: from 1.962s, trimmed/faded/normalised, pitch unchanged; crackle_06: from 2.37s, trimmed/faded/normalised, pitch unchanged; crackle_07: from 2.76s, trimmed/faded/normalised, pitch unchanged; crackle_08: from 5.035s, trimmed/faded/normalised, pitch unchanged)
- vehicles/crash_heavy_01.ogg — "Car Crash_EXT.wav", PauliusI, CC0 1.0 — https://freesound.org/people/PauliusI/sounds/346299/ (crash_heavy_01: from 3.6s, trimmed/faded/normalised, pitch unchanged)
- vehicles/crash_heavy_02.ogg — "Car accident. Real. Interior.", softwalls, CC0 1.0 — https://freesound.org/people/softwalls/sounds/449062/ (crash_heavy_02: from 0.6s, trimmed/faded/normalised, pitch unchanged)
- vehicles/crash_heavy_03.ogg — "S36-22 Car dirt skid; hits metal rail; glass.wav", craigsmith, CC0 1.0 — https://freesound.org/people/craigsmith/sounds/675907/ (crash_heavy_03: from 5.85s, trimmed/faded/normalised, pitch unchanged)
- vehicles/crash_heavy_04.ogg — "crash.wav", moxobna, CC0 1.0 — https://freesound.org/people/moxobna/sounds/40158/ (crash_heavy_04: from 0.45s, trimmed/faded/normalised, pitch unchanged)
- vehicles/crash_heavy_05.ogg, crash_light_06.ogg, crash_medium_03.ogg, crash_medium_04.ogg — "S36-09 Metal foley for car crash; much crunching.wav", craigsmith, CC0 1.0 — https://freesound.org/people/craigsmith/sounds/675475/ (crash_heavy_05: from 0.1s, trimmed/faded/normalised, pitch unchanged; crash_light_06: from 3.4s, trimmed/faded/normalised, pitch unchanged; crash_medium_03: from 6.4s, trimmed/faded/normalised, pitch unchanged; crash_medium_04: from 8.82s, trimmed/faded/normalised, pitch unchanged)
- vehicles/crash_light_01.ogg, crash_light_02.ogg, crash_light_03.ogg, crash_light_04.ogg, crash_light_05.ogg — "MTLimpt_Metal Impact Medium Bang Resonate x17", harrisonlace, CC0 1.0 — https://freesound.org/people/harrisonlace/sounds/798843/ (crash_light_01: from 1.41s, trimmed/faded/normalised, pitch unchanged; crash_light_02: from 4.9s, trimmed/faded/normalised, pitch unchanged; crash_light_03: from 7.915s, trimmed/faded/normalised, pitch unchanged; crash_light_04: from 17.665s, trimmed/faded/normalised, pitch unchanged; crash_light_05: from 23.400000000000002s, trimmed/faded/normalised, pitch unchanged)
- vehicles/crash_medium_01.ogg — "S37-14 Two cars crash foley; good metallic bump.wav", craigsmith, CC0 1.0 — https://freesound.org/people/craigsmith/sounds/675466/ (crash_medium_01: from 0.08s, trimmed/faded/normalised, pitch unchanged)
- vehicles/crash_medium_02.ogg — "Car Crash (with Glass)", magnuswaker, CC0 1.0 — https://freesound.org/people/magnuswaker/sounds/592388/ (crash_medium_02: from 0.08s, trimmed/faded/normalised, pitch unchanged)
- vehicles/crash_medium_05.ogg — "S021_Metal_Impact_Mono.wav", Pól, CC0 1.0 — https://freesound.org/people/P%C3%B3l/sounds/385937/ (crash_medium_05: from 0.1s, trimmed/faded/normalised, pitch unchanged)
- vehicles/diesel_high.ogg, diesel_idle.ogg, diesel_low.ogg, diesel_mid.ogg, diesel_off_high.ogg — "truck large diesel or military tank APC armored personnel carrier accelerate big rev and pull away then other distant engine rev and another one close pass by Saravena, Colombia 2016.flac", kyles, CC0 1.0 — https://freesound.org/people/kyles/sounds/405086/ (diesel_high: 2 segment(s) at 15.06s, 51.82s, pitch-flattened, looped; diesel_idle: 1 segment(s) at 2.86s, pitch-flattened, looped; diesel_low: 2 segment(s) at 12.18s, 40.94s, pitch-flattened, looped; diesel_mid: 3 segment(s) at 13.82s, 49.88s, 55.96s, pitch-flattened, looped; diesel_off_high: 2 segment(s) at 57.4s, 62.58s, pitch-flattened, looped)
- vehicles/diesel_start_01.ogg — "SFX_Car_Engine_Outside_Start.wav", GiocoSound, CC0 1.0 — https://freesound.org/people/GiocoSound/sounds/401558/ (diesel_start_01: from 0.0s, trimmed/faded/normalised, pitch unchanged)
- vehicles/diesel_start_02.ogg — "FORD LTL 9000_engine start and idle.wav", YellowJacketStudios, CC0 1.0 — https://freesound.org/people/YellowJacketStudios/sounds/435656/ (diesel_start_02: from 0.0s, trimmed/faded/normalised, pitch unchanged)
- vehicles/diesel_start_03.ogg — "Cold start of old diesel car", Mullumbimby, CC0 1.0 — https://freesound.org/people/Mullumbimby/sounds/622829/ (diesel_start_03: from 2.3s, trimmed/faded/normalised, pitch unchanged)
- vehicles/diesel_stop_01.ogg — "SFX_Car_Engine_Outside_Stop.wav", GiocoSound, CC0 1.0 — https://freesound.org/people/GiocoSound/sounds/401557/ (diesel_stop_01: from 0.25s, trimmed/faded/normalised, pitch unchanged)
- vehicles/door_close_01.ogg, door_close_02.ogg, door_close_03.ogg, door_close_04.ogg, door_close_05.ogg, door_open_01.ogg, door_open_02.ogg, door_open_03.ogg, door_open_04.ogg — "Car door opening and closing", wafflehamster2000, CC0 1.0 — https://freesound.org/people/wafflehamster2000/sounds/714215/ (door_close_01: from 14.305s, trimmed/faded/normalised, pitch unchanged; door_close_02: from 25.22s, trimmed/faded/normalised, pitch unchanged; door_close_03: from 39.515s, trimmed/faded/normalised, pitch unchanged; door_close_04: from 46.865s, trimmed/faded/normalised, pitch unchanged; door_close_05: from 54.525s, trimmed/faded/normalised, pitch unchanged; door_open_01: from 9.17s, trimmed/faded/normalised, pitch unchanged; door_open_02: from 18.905s, trimmed/faded/normalised, pitch unchanged; door_open_03: from 30.215s, trimmed/faded/normalised, pitch unchanged; door_open_04: from 43.865s, trimmed/faded/normalised, pitch unchanged)
- vehicles/door_close_06.ogg, door_open_05.ogg — "Car Volvo-XC40 ext door open close", DangerLaef, CC0 1.0 — https://freesound.org/people/DangerLaef/sounds/827291/ (door_close_06: from 6.435s, trimmed/faded/normalised, pitch unchanged; door_open_05: from 1.6s, trimmed/faded/normalised, pitch unchanged)
- vehicles/glass_shatter_01.ogg — "BROKEN CAR WINDOW.wav", thecommondanger, CC0 1.0 — https://freesound.org/people/thecommondanger/sounds/587928/ (glass_shatter_01: from 0.0s, trimmed/faded/normalised, pitch unchanged)
- vehicles/glass_shatter_02.ogg — "Windshield_Hit_02.wav", thefsoundman, CC0 1.0 — https://freesound.org/people/thefsoundman/sounds/118515/ (glass_shatter_02: from 0.0s, trimmed/faded/normalised, pitch unchanged)
- vehicles/glass_shatter_03.ogg — "Car Headlight Smashing Inside Garage", tonu.muzic, CC0 1.0 — https://freesound.org/people/tonu.muzic/sounds/877216/ (glass_shatter_03: from 10.15s, trimmed/faded/normalised, pitch unchanged)
- vehicles/glass_shatter_04.ogg — "Glass Break", unfa, CC0 1.0 — https://freesound.org/people/unfa/sounds/221528/ (glass_shatter_04: from 0.28s, trimmed/faded/normalised, pitch unchanged)
- vehicles/glass_shatter_05.ogg — "Glass Shattering and Falling", 221Beimesche, CC0 1.0 — https://freesound.org/people/221Beimesche/sounds/336425/ (glass_shatter_05: from 0.7s, trimmed/faded/normalised, pitch unchanged)
- vehicles/glass_shatter_06.ogg — "Glass panel shattering", LukaCafuka, CC0 1.0 — https://freesound.org/people/LukaCafuka/sounds/758207/ (glass_shatter_06: from 0.05s, trimmed/faded/normalised, pitch unchanged)
- vehicles/horn_bus_01.ogg — "school bus truck int horn honk.flac", kyles, CC0 1.0 — https://freesound.org/people/kyles/sounds/451697/ (horn_bus_01: trimmed honk, period-aligned loop points)
- vehicles/horn_compact_01.ogg — "boedie_alfa_romeo_MiTo_honking_car_horn.wav", boedie, CC0 1.0 — https://freesound.org/people/boedie/sounds/457425/ (horn_compact_01: trimmed honk, period-aligned loop points)
- vehicles/horn_compact_02.ogg — "Car Horn sound", Legnalegna55, CC0 1.0 — https://freesound.org/people/Legnalegna55/sounds/545015/ (horn_compact_02: trimmed honk, period-aligned loop points)
- vehicles/horn_compact_03.ogg — "car_horn-2x-mutetd.mp3", zerolagtime, CC0 1.0 — https://freesound.org/people/zerolagtime/sounds/66585/ (horn_compact_03: trimmed honk, period-aligned loop points)
- vehicles/horn_moto_01.ogg — "13FMikovaA_jawa klakson.wav", 13FPanska_Mikova_Adela, CC0 1.0 — https://freesound.org/people/13FPanska_Mikova_Adela/sounds/378336/ (horn_moto_01: trimmed honk, period-aligned loop points)
- vehicles/horn_moto_02.ogg, horn_moto_03.ogg — "13FMikovaA_simson klakson.wav", 13FPanska_Mikova_Adela, CC0 1.0 — https://freesound.org/people/13FPanska_Mikova_Adela/sounds/378351/ (horn_moto_02: trimmed honk, period-aligned loop points; horn_moto_03: trimmed honk, period-aligned loop points)
- vehicles/horn_sedan_01.ogg — "S63 AMG Horn Honking", marcelweiss, CC0 1.0 — https://freesound.org/people/marcelweiss/sounds/505322/ (horn_sedan_01: trimmed honk, period-aligned loop points)
- vehicles/horn_sedan_02.ogg — "Car Horn Mercury Marquis.mp3", DigPro120, CC0 1.0 — https://freesound.org/people/DigPro120/sounds/558842/ (horn_sedan_02: trimmed honk, period-aligned loop points)
- vehicles/horn_sedan_03.ogg — "Car Horn Honk.wav", DeVern, CC0 1.0 — https://freesound.org/people/DeVern/sounds/349922/ (horn_sedan_03: trimmed honk, period-aligned loop points)
- vehicles/horn_suv_01.ogg, horn_suv_02.ogg — "truck pickup horn honk aggressive annoyed various1.wav", kyles, CC0 1.0 — https://freesound.org/people/kyles/sounds/450821/ (horn_suv_01: trimmed honk, period-aligned loop points; horn_suv_02: trimmed honk, period-aligned loop points)
- vehicles/horn_truck_01.ogg, horn_truck_02.ogg — "air horn close and loud.WAV", goose278, CC0 1.0 — https://freesound.org/people/goose278/sounds/174819/ (horn_truck_01: trimmed honk, period-aligned loop points; horn_truck_02: trimmed honk, period-aligned loop points)
- vehicles/i3_idle.ogg, i3_mid.ogg — "BMW i8 - engine and exhaust sound (YouTube IzZtX5KCbvs).opus", Erwin Lindsen (YouTube), CC BY 3.0 — https://commons.wikimedia.org/wiki/File:BMW_i8_-_engine_and_exhaust_sound_(YouTube_IzZtX5KCbvs).opus (i3_idle: 1 segment(s) at 48.52s, pitch-flattened, looped; i3_mid: 3 segment(s) at 10.46s, 15.52s, 34.33s, pitch-flattened, looped)
- vehicles/i3_start_01.ogg — "Starting car engine", rodrigocswm, CC0 1.0 — https://freesound.org/people/rodrigocswm/sounds/584878/ (i3_start_01: from 3.1s, trimmed/faded/normalised, pitch unchanged)
- vehicles/i4_high.ogg, i4_idle.ogg, i4_low.ogg, i4_mid.ogg — "auto5.wav", escortmarius, CC0 1.0 — https://freesound.org/people/escortmarius/sounds/141459/ (i4_high: 1 segment(s) at 44.52s, pitch-flattened, looped; i4_idle: 1 segment(s) at 10.6s, pitch-flattened, looped; i4_low: 1 segment(s) at 27.6s, pitch-flattened, looped; i4_mid: 1 segment(s) at 36.24s, pitch-flattened, looped)
- vehicles/i4turbo_idle.ogg, i4turbo_mid.ogg — "WRX - Exhaust sounds", ulose2piranha, CC0 1.0 — https://freesound.org/people/ulose2piranha/sounds/273334/ (i4turbo_idle: 1 segment(s) at 5.16s, pitch-flattened, looped; i4turbo_mid: 22.35s +2.9s, crossfade loop, pitch unchanged)
- vehicles/ignition_01.ogg — "Car not starting.wav", Ika.Komura, CC0 1.0 — https://freesound.org/people/Ika.Komura/sounds/520773/ (ignition_01: from 0.0s, trimmed/faded/normalised, pitch unchanged)
- vehicles/ignition_03.ogg — "car_engine_won't start.wav", KRAFTWERK2K1, CC0 1.0 — https://freesound.org/people/KRAFTWERK2K1/sounds/32416/ (ignition_03: from 0.45s, trimmed/faded/normalised, pitch unchanged)
- vehicles/moto_high.ogg, moto_idle.ogg, moto_mid.ogg, moto_start_01.ogg, moto_stop_01.ogg — "bike, ignition, start, idle, working, rev, bmw f800gs", AlexanderChe, CC0 1.0 — https://freesound.org/people/AlexanderChe/sounds/641223/ (moto_high: 1 segment(s) at 192.96s, pitch-flattened, looped; moto_idle: 1 segment(s) at 88.38s, pitch-flattened, looped; moto_mid: 1 segment(s) at 41.62s, pitch-flattened, looped; moto_start_01: from 24.42s, trimmed/faded/normalised, pitch unchanged; moto_stop_01: from 210.9s, trimmed/faded/normalised, pitch unchanged)
- vehicles/moto_start_02.ogg — "KawasakiZX6RStart.wav", Sclolex, CC0 1.0 — https://freesound.org/people/Sclolex/sounds/211668/ (moto_start_02: from 0.35s, trimmed/faded/normalised, pitch unchanged)
- vehicles/moto_start_03.ogg — "Motorcycle Start Engine.wav", spenceomatic, CC0 1.0 — https://freesound.org/people/spenceomatic/sounds/119774/ (moto_start_03: from 0.4s, trimmed/faded/normalised, pitch unchanged)
- vehicles/scrape_metal_01.ogg — "MetalScrape_4.wav", deerlord, CC0 1.0 — https://freesound.org/people/deerlord/sounds/534853/ (scrape_metal_01: 2.8s +2.8s, crossfade loop, pitch unchanged)
- vehicles/scrape_metal_02.ogg — "Metal Grinding Very Slow", Ev-Dawg, CC0 1.0 — https://freesound.org/people/Ev-Dawg/sounds/336001/ (scrape_metal_02: 7.3s +3.0s, crossfade loop, pitch unchanged)
- vehicles/shift_01.ogg, shift_02.ogg, shift_03.ogg, shift_04.ogg, shift_05.ogg, shift_06.ogg — "Vitesses.aif", kougloff, CC0 1.0 — https://freesound.org/people/kougloff/sounds/117558/ (shift_01: from 1.055s, trimmed/faded/normalised, pitch unchanged; shift_02: from 7.55s, trimmed/faded/normalised, pitch unchanged; shift_03: from 11.95s, trimmed/faded/normalised, pitch unchanged; shift_04: from 16.475s, trimmed/faded/normalised, pitch unchanged; shift_05: from 20.815s, trimmed/faded/normalised, pitch unchanged; shift_06: from 23.835s, trimmed/faded/normalised, pitch unchanged)
- vehicles/siren_hilo_01.ogg, siren_wail_02.ogg — "Sirens.wav", deleted_user_2104797, CC0 1.0 — https://freesound.org/people/deleted_user_2104797/sounds/325280/ (siren_hilo_01: whole cycles from 40.75s, looped, pitch unchanged; siren_wail_02: whole cycles from 4.3s, looped, pitch unchanged)
- vehicles/siren_horn_01.ogg — "Whelen Horn.wav", Jefflix, CC0 1.0 — https://freesound.org/people/Jefflix/sounds/157869/ (siren_horn_01: trimmed honk, period-aligned loop points)
- vehicles/siren_wail_01.ogg — "Whelen Wail.wav", Jefflix, CC0 1.0 — https://freesound.org/people/Jefflix/sounds/157867/ (siren_wail_01: whole cycles from 5.6s, looped, pitch unchanged)
- vehicles/siren_yelp_01.ogg — "Whelen Yelp.wav", Jefflix, CC0 1.0 — https://freesound.org/people/Jefflix/sounds/157866/ (siren_yelp_01: whole cycles from 10.1s, looped, pitch unchanged)
- vehicles/siren_yelp_02.ogg — "Whelen Piercer.wav", Jefflix, CC0 1.0 — https://freesound.org/people/Jefflix/sounds/157868/ (siren_yelp_02: whole cycles from 10.1s, looped, pitch unchanged)
- vehicles/skid_concrete_01.ogg, squeal_asphalt_01.ogg — "car park skiding corner.wav", martian, CC0 1.0 — https://freesound.org/people/martian/sounds/178889/ (skid_concrete_01: 1.3s +2.2s, crossfade loop, pitch unchanged; squeal_asphalt_01: 4.3s +1.95s, crossfade loop, pitch unchanged)
- vehicles/skid_concrete_02.ogg — "AE0090 Volvo 740 GLE handbrake turn 01.flac", audible-edge, CC0 1.0 — https://freesound.org/people/audible-edge/sounds/76804/ (skid_concrete_02: 4.7s +2.0s, crossfade loop, pitch unchanged)
- vehicles/skid_gravel_01.ogg, skid_gravel_02.ogg — "S36-15 Car skids; dirt.wav", craigsmith, CC0 1.0 — https://freesound.org/people/craigsmith/sounds/675282/ (skid_gravel_01: 22.5s +2.2s, crossfade loop, pitch unchanged; skid_gravel_02: 35.5s +2.2s, crossfade loop, pitch unchanged)
- vehicles/squeal_asphalt_02.ogg — "Nissan Maxima burnout (04-25-2009).wav", audible-edge, CC0 1.0 — https://freesound.org/people/audible-edge/sounds/71740/ (squeal_asphalt_02: 3.4s +1.85s, crossfade loop, pitch unchanged)
- vehicles/squeal_asphalt_03.ogg — "Chrysler LHS tire squeal 04 (04-25-2009).wav", audible-edge, CC0 1.0 — https://freesound.org/people/audible-edge/sounds/71739/ (squeal_asphalt_03: 10.9s +2.6s, crossfade loop, pitch unchanged)
- vehicles/turbo_spool_01.ogg — "Import car revs on Chassis Dyno with Turbo.wav", editboy23, CC0 1.0 — https://freesound.org/people/editboy23/sounds/496171/ (turbo_spool_01: 23.1-25.3s, band-passed around the whistle, pitch-flattened, looped)
- vehicles/v10_high.ogg, v10_idle.ogg, v10_mid.ogg — "BMW M5 E60 - engine and exhaust sound (YouTube lFomO9-3vdM).opus", asTUBE (YouTube), CC BY 3.0 — https://commons.wikimedia.org/wiki/File:BMW_M5_E60_-_engine_and_exhaust_sound_(YouTube_lFomO9-3vdM).opus (v10_high: re-encoded from the previous pass loop engines/v10_high.wav (built from this source); v10_idle: re-encoded from the previous pass loop engines/v10_idle.wav (built from this source); v10_mid: re-encoded from the previous pass loop engines/v10_mid.wav (built from this source))
- vehicles/v10_start_01.ogg — "Lambo Start Up Sound", JaimeLopes, CC0 1.0 — https://freesound.org/people/JaimeLopes/sounds/564373/ (v10_start_01: from 0.0s, trimmed/faded/normalised, pitch unchanged)
- vehicles/v12_high.ogg, v12_idle.ogg, v12_mid.ogg, v12_off_high.ogg — "Lambo idle and rev.mp3", cheesepuff, CC0 1.0 — https://freesound.org/people/cheesepuff/sounds/112075/ (v12_high: 2 segment(s) at 50.1s, 54.96s, pitch-flattened, looped; v12_idle: re-cut by audio-clean from 2.7-7.45s (the old cut at 11.7s carried a bystander's voice), pitch-flattened to the old idle pitch, EQ-matched, looped; v12_mid: 3 segment(s) at 40.65s, 43.92s, 47.28s, pitch-flattened, looped; v12_off_high: 2 segment(s) at 51.82s, 56.56s, pitch-flattened, looped)
- vehicles/v6_idle.ogg, v6_start_01.ogg, v6_stop_01.ogg — "Jeep Wrangler Engine Start 2", Filmscore, CC0 1.0 — https://freesound.org/people/Filmscore/sounds/828777/ (v6_idle: 1 segment(s) at 18.21s, pitch-flattened, looped; v6_start_01: from 3.98s, trimmed/faded/normalised, pitch unchanged; v6_stop_01: from 32.78s, trimmed/faded/normalised, pitch unchanged)
- vehicles/v6_low.ogg — "Cars - truck interior while driving 2 (loud).wav", jodybruchon, CC0 1.0 — https://freesound.org/people/jodybruchon/sounds/519577/ (v6_low: 1 segment(s) at 50.34s, pitch-flattened, looped)
- vehicles/v8_high.ogg — "Acceleration 2.wav", biholao, CC0 1.0 — https://freesound.org/people/biholao/sounds/370277/ (v8_high: 3 segment(s) at 6.44s, 9.04s, 13.44s, pitch-flattened, looped)
- vehicles/v8_idle.ogg — "Oldsmobile 442 - engine and exhaust sound (YouTube xqK8IFpMdE4).opus", Luciano's Classics (YouTube), CC BY 3.0 — https://commons.wikimedia.org/wiki/File:Oldsmobile_442_-_engine_and_exhaust_sound_(YouTube_xqK8IFpMdE4).opus (v8_idle: re-encoded from the previous pass loop engines/v8_idle.wav (built from this source))
- vehicles/v8_low.ogg — "mustang 1.wav", VacekH, CC0 1.0 — https://freesound.org/people/VacekH/sounds/205504/ (v8_low: 1 segment(s) at 12.8s, pitch-flattened, looped)
- vehicles/v8_mid.ogg — "med.wav", cr4sht3st, CC0 1.0 — https://freesound.org/people/cr4sht3st/sounds/157144/ (v8_mid: 1 segment(s) at 2.98s, pitch-flattened, looped)

### footsteps
# Footsteps audio credits

All files: Ogg Opus mono 48 kHz, DC removed, high-passed at 40 Hz, peak-normalised to about -1.5 dBFS (headroom for Opus overshoot), short fade-out. Relative loudness is restored via the `gain` field in index.json.

- footsteps/bodyfall_concrete_01.ogg, footsteps/bodyfall_concrete_06.ogg — "Body falling to floor.wav", jmdh (freesound.org), CC0 1.0 — https://freesound.org/people/jmdh/sounds/181177/ (sliced into single body falls)
- footsteps/bodyfall_concrete_02.ogg — "Body fall.wav", DylanTheFish (freesound.org), CC0 1.0 — https://freesound.org/people/DylanTheFish/sounds/417994/ (trimmed)
- footsteps/bodyfall_concrete_03.ogg — "Body falling on the ground 1", ihitokage (freesound.org), CC0 1.0 — https://freesound.org/people/ihitokage/sounds/395331/ (trimmed)
- footsteps/bodyfall_concrete_04.ogg — "Body falling", NeoSpica (freesound.org), CC0 1.0 — https://freesound.org/people/NeoSpica/sounds/504617/ (trimmed)
- footsteps/bodyfall_concrete_05.ogg — "body falling to ground", MelvinJaepel (freesound.org), CC0 1.0 — https://freesound.org/people/MelvinJaepel/sounds/435504/ (trimmed to the impact)
- footsteps/bodyfall_grass_01.ogg, footsteps/bodyfall_grass_02.ogg, footsteps/bodyfall_grass_03.ogg, footsteps/bodyfall_grass_04.ogg, footsteps/bodyfall_grass_05.ogg, footsteps/bodyfall_grass_06.ogg, footsteps/bodyfall_grass_07.ogg, footsteps/bodyfall_grass_08.ogg — "A body falling to the ground, with leaf crush", Wigglesworth (freesound.org), CC0 1.0 — https://freesound.org/people/Wigglesworth/sounds/853591/ (sliced into single body falls)
- footsteps/bodyfall_metal_01.ogg, footsteps/bodyfall_metal_03.ogg, footsteps/bodyfall_metal_05.ogg — "Bodyfall_tile floor.wav", speedygonzo (freesound.org), CC0 1.0 — https://freesound.org/people/speedygonzo/sounds/235701/ (body falls layered with a metal plate impact)
- footsteps/bodyfall_metal_02.ogg, footsteps/bodyfall_metal_04.ogg, footsteps/bodyfall_metal_06.ogg — "Bodyfall_wood surface.wav", speedygonzo (freesound.org), CC0 1.0 — https://freesound.org/people/speedygonzo/sounds/235702/ (body falls layered with a metal plate impact)
- footsteps/bodyfall_sand_01.ogg — "BODY FALL - V HVY - DIRT", leonelmail (freesound.org), CC0 1.0 — https://freesound.org/people/leonelmail/sounds/504626/ (body fall layered with sand texture)
- footsteps/bodyfall_sand_02.ogg — "Body fall.wav", DylanTheFish (freesound.org), CC0 1.0 — https://freesound.org/people/DylanTheFish/sounds/417994/ (body fall layered with sand texture)
- footsteps/bodyfall_sand_03.ogg, footsteps/bodyfall_sand_05.ogg — "Body falling to floor.wav", jmdh (freesound.org), CC0 1.0 — https://freesound.org/people/jmdh/sounds/181177/ (body falls layered with sand texture)
- footsteps/bodyfall_sand_04.ogg — "A body falling to the ground, with leaf crush", Wigglesworth (freesound.org), CC0 1.0 — https://freesound.org/people/Wigglesworth/sounds/853591/ (body fall layered with sand texture)
- footsteps/bodyfall_tile_01.ogg, footsteps/bodyfall_tile_02.ogg, footsteps/bodyfall_tile_03.ogg, footsteps/bodyfall_tile_04.ogg, footsteps/bodyfall_tile_05.ogg, footsteps/bodyfall_tile_06.ogg, footsteps/bodyfall_tile_07.ogg, footsteps/bodyfall_tile_08.ogg — "Bodyfall_tile floor.wav", speedygonzo (freesound.org), CC0 1.0 — https://freesound.org/people/speedygonzo/sounds/235701/ (sliced into single body falls)
- footsteps/bodyfall_water_01.ogg, footsteps/bodyfall_water_05.ogg, footsteps/bodyfall_water_06.ogg — "Foley_Natural_Water_Jump_Mono.wav", Nox_Sound (freesound.org), CC0 1.0 — https://freesound.org/people/Nox_Sound/sounds/585744/ (big splashes sliced from water-jump recording)
- footsteps/bodyfall_water_02.ogg — "SPLASH.wav", petenice (freesound.org), CC0 1.0 — https://freesound.org/people/petenice/sounds/9508/ (trimmed)
- footsteps/bodyfall_water_03.ogg — "Splash (high fall).mp3", davidsonfreemedia (freesound.org), CC0 1.0 — https://freesound.org/people/davidsonfreemedia/sounds/504587/ (trimmed)
- footsteps/bodyfall_water_04.ogg — "Splash (low fall).mp3", davidsonfreemedia (freesound.org), CC0 1.0 — https://freesound.org/people/davidsonfreemedia/sounds/504588/ (trimmed)
- footsteps/bodyfall_wood_01.ogg, footsteps/bodyfall_wood_03.ogg, footsteps/bodyfall_wood_05.ogg, footsteps/bodyfall_wood_07.ogg, footsteps/bodyfall_wood_08.ogg — "Bodyfall_wood surface.wav", speedygonzo (freesound.org), CC0 1.0 — https://freesound.org/people/speedygonzo/sounds/235702/ (sliced into single body falls)
- footsteps/bodyfall_wood_02.ogg, footsteps/bodyfall_wood_04.ogg, footsteps/bodyfall_wood_06.ogg — "Run & Fall - Wooden surface", Vrymaa (freesound.org), CC0 1.0 — https://freesound.org/people/Vrymaa/sounds/810885/ (falls sliced from run-and-fall recording)
- footsteps/cloth_move_01.ogg, footsteps/cloth_move_06.ogg, footsteps/cloth_move_08.ogg — "Clothing rustles", trettfilms (freesound.org), CC0 1.0 — https://freesound.org/people/trettfilms/sounds/128233/ (sliced into single rustles)
- footsteps/cloth_move_02.ogg, footsteps/cloth_move_07.ogg — "clothing movement", Kodack (freesound.org), CC0 1.0 — https://freesound.org/people/Kodack/sounds/256310/ (sliced into single rustles)
- footsteps/cloth_move_03.ogg — "RPG Audio" (cloth1.ogg), Kenney (kenney.nl), CC0 1.0 — https://kenney.nl/assets/rpg-audio (trimmed)
- footsteps/cloth_move_04.ogg — "RPG Audio" (cloth2.ogg), Kenney (kenney.nl), CC0 1.0 — https://kenney.nl/assets/rpg-audio (trimmed)
- footsteps/cloth_move_05.ogg — "RPG Audio" (cloth3.ogg), Kenney (kenney.nl), CC0 1.0 — https://kenney.nl/assets/rpg-audio (trimmed)
- footsteps/land_concrete_01.ogg, footsteps/land_concrete_04.ogg, footsteps/land_concrete_05.ogg, footsteps/land_concrete_06.ogg, footsteps/land_concrete_07.ogg, footsteps/land_concrete_08.ogg — "Footsteps_Mountain_Boots_Rock_Jump_Sequence_Mono.wav", Nox_Sound (freesound.org), CC0 1.0 — https://freesound.org/people/Nox_Sound/sounds/558477/ (landings sliced from jump sequence (boots on rock))
- footsteps/land_concrete_02.ogg — "Landing On The Ground [6]", SoundDesignForYou (freesound.org), CC0 1.0 — https://freesound.org/people/SoundDesignForYou/sounds/646663/ (trimmed)
- footsteps/land_concrete_03.ogg — "Landing_Stone_1.wav", KieranKeegan (freesound.org), CC0 1.0 — https://freesound.org/people/KieranKeegan/sounds/422753/ (trimmed)
- footsteps/land_dirt_01.ogg — "Feet Landing On Ground", elynch0901 (freesound.org), CC0 1.0 — https://freesound.org/people/elynch0901/sounds/464489/ (trimmed)
- footsteps/land_dirt_02.ogg, footsteps/land_dirt_03.ogg, footsteps/land_dirt_04.ogg, footsteps/land_dirt_05.ogg, footsteps/land_dirt_06.ogg — "Running Dirt Tennis Shoes.wav", worthahep88 (freesound.org), CC0 1.0 — https://freesound.org/people/worthahep88/sounds/319225/ (heaviest run steps, layered with a low thump to form a landing)
- footsteps/land_grass_long_01.ogg, footsteps/land_grass_long_02.ogg, footsteps/land_grass_long_03.ogg, footsteps/land_grass_long_04.ogg, footsteps/land_grass_long_05.ogg — "FOOTSTEPS OF VARIOUS PACES THROUGH HIGH GRASS.WAV", ohmypro (freesound.org), CC0 1.0 — https://freesound.org/people/ohmypro/sounds/400705/ (rustle steps layered with a low thump to form a landing)
- footsteps/land_grass_short_01.ogg, footsteps/land_grass_short_02.ogg, footsteps/land_grass_short_03.ogg, footsteps/land_grass_short_04.ogg, footsteps/land_grass_short_05.ogg, footsteps/land_grass_short_06.ogg — "Footsteps_Mountain_Boots_Grass_Mono.wav", Nox_Sound (freesound.org), CC0 1.0 — https://freesound.org/people/Nox_Sound/sounds/556042/ (heaviest run steps, layered with a low thump to form a landing)
- footsteps/land_gravel_01.ogg, footsteps/land_gravel_03.ogg — "Jump Into Gravel.MP3", EchoCinematics (freesound.org), CC0 1.0 — https://freesound.org/people/EchoCinematics/sounds/132901/ (two landings sliced from jump-into-gravel recording)
- footsteps/land_gravel_02.ogg, footsteps/land_gravel_04.ogg, footsteps/land_gravel_05.ogg, footsteps/land_gravel_06.ogg — "Footsteps of a runner on gravel", florianreichelt (freesound.org), CC0 1.0 — https://freesound.org/people/florianreichelt/sounds/456038/ (heaviest running steps on gravel used as landing variants)
- footsteps/land_metal_01.ogg, footsteps/land_metal_03.ogg, footsteps/land_metal_05.ogg — "Metal Grate Running", Oilcan03 (freesound.org), CC0 1.0 — https://freesound.org/people/Oilcan03/sounds/786977/ (heavy stomps on metal grate, layered with a low thump)
- footsteps/land_metal_02.ogg, footsteps/land_metal_04.ogg, footsteps/land_metal_06.ogg — "footsteps-metal-surface-02.wav", audioninja001 (freesound.org), CC0 1.0 — https://freesound.org/people/audioninja001/sounds/455060/ (heaviest run steps on metal, layered with a low thump)
- footsteps/land_sand_dry_01.ogg — "Steps_Fine_Snow_Or_Sand_Strong_01", BlondPanda (freesound.org), CC0 1.0 — https://freesound.org/people/BlondPanda/sounds/778539/ (sand step layered with a low thump to form a landing)
- footsteps/land_sand_dry_02.ogg — "Steps_Fine_Snow_Or_Sand_Strong_02", BlondPanda (freesound.org), CC0 1.0 — https://freesound.org/people/BlondPanda/sounds/778540/ (sand step layered with a low thump to form a landing)
- footsteps/land_sand_dry_03.ogg — "Steps_Fine_Snow_Or_Sand_Strong_13", BlondPanda (freesound.org), CC0 1.0 — https://freesound.org/people/BlondPanda/sounds/778551/ (sand step layered with a low thump to form a landing)
- footsteps/land_sand_dry_04.ogg — "Steps_Fine_Snow_Or_Sand_Strong_10", BlondPanda (freesound.org), CC0 1.0 — https://freesound.org/people/BlondPanda/sounds/778548/ (sand step layered with a low thump to form a landing)
- footsteps/land_sand_dry_05.ogg — "Steps_Fine_Snow_Or_Sand_Strong_07", BlondPanda (freesound.org), CC0 1.0 — https://freesound.org/people/BlondPanda/sounds/778545/ (sand step layered with a low thump to form a landing)
- footsteps/land_sand_dry_06.ogg — "Foot steps on sand FF661.aif", martinimeniscus (freesound.org), CC0 1.0 — https://freesound.org/people/martinimeniscus/sounds/164459/ (sand step layered with a low thump to form a landing)
- footsteps/land_sand_wet_01.ogg, footsteps/land_sand_wet_02.ogg, footsteps/land_sand_wet_03.ogg, footsteps/land_sand_wet_04.ogg, footsteps/land_sand_wet_05.ogg, footsteps/land_sand_wet_06.ogg — "Footsteps_Mountain_Boots_Wet_Sand_Sequence_Mono.wav", Nox_Sound (freesound.org), CC0 1.0 — https://freesound.org/people/Nox_Sound/sounds/564893/ (heaviest run steps, layered with a low thump to form a landing)
- footsteps/land_tile_01.ogg, footsteps/land_tile_03.ogg, footsteps/land_tile_04.ogg, footsteps/land_tile_05.ogg, footsteps/land_tile_06.ogg — "Jump Landing.wav", Shamewap (freesound.org), CC0 1.0 — https://freesound.org/people/Shamewap/sounds/389678/ (landings sliced from sequence)
- footsteps/land_tile_02.ogg — "jump_land.wav", nhill2003 (freesound.org), CC0 1.0 — https://freesound.org/people/nhill2003/sounds/572459/ (trimmed)
- footsteps/land_water_01.ogg, footsteps/land_water_04.ogg, footsteps/land_water_06.ogg — "Foley_Natural_Water_Jump_Mono.wav", Nox_Sound (freesound.org), CC0 1.0 — https://freesound.org/people/Nox_Sound/sounds/585744/ (smaller splashes sliced from water-jump recording)
- footsteps/land_water_02.ogg, footsteps/land_water_05.ogg — "Splashing Footsteps Shallow Water", ChristopherJngs (freesound.org), CC0 1.0 — https://freesound.org/people/ChristopherJngs/sounds/861369/ (heaviest splashing steps used as landing variants)
- footsteps/land_water_03.ogg — "JumpIntoPuddle.wav", wildtofurkey (freesound.org), CC0 1.0 — https://freesound.org/people/wildtofurkey/sounds/506526/ (trimmed)
- footsteps/land_wood_01.ogg, footsteps/land_wood_03.ogg, footsteps/land_wood_04.ogg, footsteps/land_wood_05.ogg, footsteps/land_wood_06.ogg, footsteps/land_wood_07.ogg — "footsteps boots wood planks loose jump.wav", alec_mackay (freesound.org), CC0 1.0 — https://freesound.org/people/alec_mackay/sounds/463670/ (landings sliced from jump recording (boots on loose wood planks))
- footsteps/land_wood_02.ogg — "Jump_Landing_Wood_02.wav", IPaddeh (freesound.org), CC0 1.0 — https://freesound.org/people/IPaddeh/sounds/422869/ (trimmed)
- footsteps/step_asphalt_run_01.ogg, footsteps/step_asphalt_run_03.ogg, footsteps/step_asphalt_run_05.ogg, footsteps/step_asphalt_run_07.ogg, footsteps/step_boots_hard_02.ogg, footsteps/step_boots_hard_05.ogg — "Footsteps boots run on asphalt", YannSauvin (freesound.org), CC0 1.0 — https://freesound.org/people/YannSauvin/sounds/777606/ (sliced into single steps)
- footsteps/step_asphalt_run_02.ogg, footsteps/step_asphalt_run_04.ogg, footsteps/step_asphalt_run_06.ogg — "running on the street", launemax (freesound.org), CC0 1.0 — https://freesound.org/people/launemax/sounds/249923/ (sliced into single steps)
- footsteps/step_asphalt_walk_01.ogg, footsteps/step_asphalt_walk_02.ogg, footsteps/step_asphalt_walk_03.ogg, footsteps/step_asphalt_walk_04.ogg, footsteps/step_asphalt_walk_05.ogg, footsteps/step_asphalt_walk_06.ogg, footsteps/step_asphalt_walk_07.ogg — "footsteps shoes walk road asphalt hard.flac", kyles (freesound.org), CC0 1.0 — https://freesound.org/people/kyles/sounds/637556/ (sliced into single steps)
- footsteps/step_barefoot_hard_01.ogg, footsteps/step_barefoot_hard_02.ogg, footsteps/step_barefoot_hard_03.ogg, footsteps/step_barefoot_hard_04.ogg, footsteps/step_barefoot_hard_05.ogg, footsteps/step_barefoot_hard_06.ogg, footsteps/step_barefoot_hard_07.ogg — "Barefoot walking on tiles", johnnydekk (freesound.org), CC0 1.0 — https://freesound.org/people/johnnydekk/sounds/614628/ (sliced into single steps)
- footsteps/step_boots_hard_01.ogg, footsteps/step_boots_hard_04.ogg, footsteps/step_boots_hard_07.ogg — "Concrete Footsteps", SoftDistortionFX (freesound.org), CC0 1.0 — https://freesound.org/people/SoftDistortionFX/sounds/465299/ (sliced into single steps)
- footsteps/step_boots_hard_03.ogg, footsteps/step_boots_hard_06.ogg, footsteps/step_boots_hard_08.ogg — "Footsteps_Boots_Tile_Mono.wav", Nox_Sound (freesound.org), CC0 1.0 — https://freesound.org/people/Nox_Sound/sounds/530588/ (sliced into single steps)
- footsteps/step_concrete_run_01.ogg, footsteps/step_concrete_run_02.ogg, footsteps/step_concrete_run_03.ogg, footsteps/step_concrete_run_04.ogg, footsteps/step_concrete_run_05.ogg, footsteps/step_concrete_run_06.ogg, footsteps/step_concrete_run_07.ogg — "footstep_concrete_walking_running_scuff_clean_concrete_dry_hard-001.wav", EricsSoundschmiede (freesound.org), CC0 1.0 — https://freesound.org/people/EricsSoundschmiede/sounds/476697/ (sliced into single steps)
- footsteps/step_concrete_walk_01.ogg, footsteps/step_concrete_walk_02.ogg, footsteps/step_concrete_walk_03.ogg, footsteps/step_concrete_walk_04.ogg, footsteps/step_concrete_walk_05.ogg, footsteps/step_concrete_walk_06.ogg, footsteps/step_concrete_walk_07.ogg — "Footsteps on concrete", florianreichelt (freesound.org), CC0 1.0 — https://freesound.org/people/florianreichelt/sounds/459964/ (sliced into single steps)
- footsteps/step_dirt_run_01.ogg, footsteps/step_dirt_run_02.ogg, footsteps/step_dirt_run_03.ogg, footsteps/step_dirt_run_04.ogg, footsteps/step_dirt_run_05.ogg, footsteps/step_dirt_run_06.ogg, footsteps/step_dirt_run_07.ogg — "Running Dirt Tennis Shoes.wav", worthahep88 (freesound.org), CC0 1.0 — https://freesound.org/people/worthahep88/sounds/319225/ (sliced into single steps)
- footsteps/step_dirt_walk_01.ogg, footsteps/step_dirt_walk_04.ogg, footsteps/step_dirt_walk_07.ogg — "Footsteps_On_Dirt.wav", lzmraul (freesound.org), CC0 1.0 — https://freesound.org/people/lzmraul/sounds/389454/ (sliced into single steps)
- footsteps/step_dirt_walk_02.ogg, footsteps/step_dirt_walk_05.ogg — "Footsteps Dirt 02", aglinder (freesound.org), CC0 1.0 — https://freesound.org/people/aglinder/sounds/264474/ (sliced into single steps)
- footsteps/step_dirt_walk_03.ogg, footsteps/step_dirt_walk_06.ogg — "Footsteps_6_Dirt_shoe.wav", monte32 (freesound.org), CC0 1.0 — https://freesound.org/people/monte32/sounds/353799/ (sliced into single steps)
- footsteps/step_flipflop_01.ogg, footsteps/step_flipflop_02.ogg, footsteps/step_flipflop_04.ogg, footsteps/step_flipflop_05.ogg, footsteps/step_flipflop_07.ogg — "Footsteps Sandals - Walk & run", Vrymaa (freesound.org), CC0 1.0 — https://freesound.org/people/Vrymaa/sounds/734632/ (sliced into single steps)
- footsteps/step_flipflop_03.ogg, footsteps/step_flipflop_06.ogg, footsteps/step_flipflop_08.ogg — "Footsteps Sandals on Concrete.aif", ftpalad (freesound.org), CC0 1.0 — https://freesound.org/people/ftpalad/sounds/119912/ (sliced into single steps)
- footsteps/step_grass_long_run_01.ogg, footsteps/step_grass_long_run_02.ogg, footsteps/step_grass_long_run_03.ogg, footsteps/step_grass_long_run_04.ogg, footsteps/step_grass_long_run_05.ogg, footsteps/step_grass_long_run_06.ogg — "FOOTSTEPS OF VARIOUS PACES THROUGH HIGH GRASS.WAV", ohmypro (freesound.org), CC0 1.0 — https://freesound.org/people/ohmypro/sounds/400705/ (sliced into single steps (continuous rustle; slices overlap tail of rustle))
- footsteps/step_grass_long_walk_01.ogg, footsteps/step_grass_long_walk_04.ogg, footsteps/step_grass_long_walk_07.ogg, footsteps/step_grass_long_walk_08.ogg — "Hiking Through Tall Dry Grass & Gravel.wav", EverydayEldritch (freesound.org), CC0 1.0 — https://freesound.org/people/EverydayEldritch/sounds/611146/ (sliced into single steps (tall dry grass))
- footsteps/step_grass_long_walk_02.ogg, footsteps/step_grass_long_walk_05.ogg — "FOOTSTEPS OF VARIOUS PACES THROUGH HIGH GRASS.WAV", ohmypro (freesound.org), CC0 1.0 — https://freesound.org/people/ohmypro/sounds/400705/ (sliced into single steps)
- footsteps/step_grass_long_walk_03.ogg, footsteps/step_grass_long_walk_06.ogg — "Foley_Movement_High_Grass_Mono.wav", Nox_Sound (freesound.org), CC0 1.0 — https://freesound.org/people/Nox_Sound/sounds/559082/ (single tall-grass movements, trimmed)
- footsteps/step_grass_short_run_01.ogg, footsteps/step_grass_short_run_02.ogg, footsteps/step_grass_short_run_03.ogg, footsteps/step_grass_short_run_04.ogg, footsteps/step_grass_short_run_05.ogg, footsteps/step_grass_short_run_06.ogg, footsteps/step_grass_short_run_07.ogg, footsteps/step_grass_short_walk_02.ogg, footsteps/step_grass_short_walk_03.ogg, footsteps/step_grass_short_walk_05.ogg, footsteps/step_grass_short_walk_06.ogg — "Footsteps_Mountain_Boots_Grass_Mono.wav", Nox_Sound (freesound.org), CC0 1.0 — https://freesound.org/people/Nox_Sound/sounds/556042/ (sliced into single steps)
- footsteps/step_grass_short_walk_01.ogg, footsteps/step_grass_short_walk_04.ogg, footsteps/step_grass_short_walk_07.ogg — "Grass_Footsteps.wav", Adielees9 (freesound.org), CC0 1.0 — https://freesound.org/people/Adielees9/sounds/331167/ (sliced into single steps)
- footsteps/step_gravel_run_01.ogg, footsteps/step_gravel_run_02.ogg, footsteps/step_gravel_run_03.ogg, footsteps/step_gravel_run_04.ogg, footsteps/step_gravel_run_05.ogg, footsteps/step_gravel_run_06.ogg, footsteps/step_gravel_run_07.ogg — "Footsteps of a runner on gravel", florianreichelt (freesound.org), CC0 1.0 — https://freesound.org/people/florianreichelt/sounds/456038/ (sliced into single steps)
- footsteps/step_gravel_walk_01.ogg, footsteps/step_gravel_walk_03.ogg, footsteps/step_gravel_walk_05.ogg, footsteps/step_gravel_walk_07.ogg — "footsteps-gravel-02-walking.wav", audioninja001 (freesound.org), CC0 1.0 — https://freesound.org/people/audioninja001/sounds/455054/ (sliced into single steps)
- footsteps/step_gravel_walk_02.ogg, footsteps/step_gravel_walk_04.ogg, footsteps/step_gravel_walk_06.ogg — "footsteps - gravel pavement.wav", soundmary (freesound.org), CC0 1.0 — https://freesound.org/people/soundmary/sounds/117627/ (sliced into single steps)
- footsteps/step_heels_hard_01.ogg, footsteps/step_heels_hard_03.ogg, footsteps/step_heels_hard_05.ogg, footsteps/step_heels_hard_07.ogg, footsteps/step_heels_hard_08.ogg — "Footsteps High Heels - Pavement, walk & run", Vrymaa (freesound.org), CC0 1.0 — https://freesound.org/people/Vrymaa/sounds/753290/ (sliced into single steps)
- footsteps/step_heels_hard_02.ogg, footsteps/step_heels_hard_04.ogg, footsteps/step_heels_hard_06.ogg — "01-19 Footsteps, Tile, Female Heels, Scuffs.wav", SpliceSound (freesound.org), CC0 1.0 — https://freesound.org/people/SpliceSound/sounds/218295/ (sliced into single steps)
- footsteps/step_metal_run_01.ogg, footsteps/step_metal_run_03.ogg, footsteps/step_metal_run_05.ogg, footsteps/step_metal_run_07.ogg, footsteps/step_metal_run_08.ogg — "footsteps-metal-surface-02.wav", audioninja001 (freesound.org), CC0 1.0 — https://freesound.org/people/audioninja001/sounds/455060/ (sliced into single steps)
- footsteps/step_metal_run_02.ogg, footsteps/step_metal_run_04.ogg, footsteps/step_metal_run_06.ogg, footsteps/step_metal_walk_03.ogg, footsteps/step_metal_walk_06.ogg — "Metal Footsteps", SoftDistortionFX (freesound.org), CC0 1.0 — https://freesound.org/people/SoftDistortionFX/sounds/398937/ (sliced into single steps)
- footsteps/step_metal_walk_01.ogg, footsteps/step_metal_walk_04.ogg, footsteps/step_metal_walk_07.ogg — "footsteps-metal-surface-03.wav", audioninja001 (freesound.org), CC0 1.0 — https://freesound.org/people/audioninja001/sounds/455059/ (sliced into single steps)
- footsteps/step_metal_walk_02.ogg, footsteps/step_metal_walk_05.ogg, footsteps/step_metal_walk_08.ogg — "footsteps-metal-surface-01.wav", audioninja001 (freesound.org), CC0 1.0 — https://freesound.org/people/audioninja001/sounds/455053/ (sliced into single steps)
- footsteps/step_pavers_walk_01.ogg, footsteps/step_pavers_walk_03.ogg, footsteps/step_pavers_walk_05.ogg, footsteps/step_pavers_walk_07.ogg — "footsteps pavement street", Yuval (freesound.org), CC0 1.0 — https://freesound.org/people/Yuval/sounds/205817/ (sliced into single steps)
- footsteps/step_pavers_walk_02.ogg, footsteps/step_pavers_walk_04.ogg, footsteps/step_pavers_walk_06.ogg, footsteps/step_pavers_walk_08.ogg — "Footsteps on Stone - Variations", SecureSubset (freesound.org), CC0 1.0 — https://freesound.org/people/SecureSubset/sounds/784301/ (single step variations, trimmed)
- footsteps/step_sand_dry_run_01.ogg, footsteps/step_sand_dry_run_06.ogg — "Running on beach sand.wav", Noted451 (freesound.org), CC0 1.0 — https://freesound.org/people/Noted451/sounds/531014/ (sliced into single steps, noise reduction)
- footsteps/step_sand_dry_run_02.ogg — "Steps_Fine_Snow_Or_Sand_Strong_06", BlondPanda (freesound.org), CC0 1.0 — https://freesound.org/people/BlondPanda/sounds/778544/ (trimmed, light noise reduction)
- footsteps/step_sand_dry_run_03.ogg — "Steps_Fine_Snow_Or_Sand_Strong_07", BlondPanda (freesound.org), CC0 1.0 — https://freesound.org/people/BlondPanda/sounds/778545/ (trimmed, light noise reduction)
- footsteps/step_sand_dry_run_04.ogg — "Steps_Fine_Snow_Or_Sand_Strong_10", BlondPanda (freesound.org), CC0 1.0 — https://freesound.org/people/BlondPanda/sounds/778548/ (trimmed, light noise reduction)
- footsteps/step_sand_dry_run_05.ogg — "Steps_Fine_Snow_Or_Sand_Strong_13", BlondPanda (freesound.org), CC0 1.0 — https://freesound.org/people/BlondPanda/sounds/778551/ (trimmed, light noise reduction)
- footsteps/step_sand_dry_walk_01.ogg, footsteps/step_sand_dry_walk_05.ogg, footsteps/step_sand_dry_walk_06.ogg, footsteps/step_sand_dry_walk_07.ogg, footsteps/step_sand_dry_walk_08.ogg — "Foot steps on sand FF661.aif", martinimeniscus (freesound.org), CC0 1.0 — https://freesound.org/people/martinimeniscus/sounds/164459/ (sliced into single steps, light noise reduction)
- footsteps/step_sand_dry_walk_02.ogg — "Steps_Fine_Snow_Or_Sand_Strong_01", BlondPanda (freesound.org), CC0 1.0 — https://freesound.org/people/BlondPanda/sounds/778539/ (trimmed, light noise reduction)
- footsteps/step_sand_dry_walk_03.ogg — "Steps_Fine_Snow_Or_Sand_Strong_02", BlondPanda (freesound.org), CC0 1.0 — https://freesound.org/people/BlondPanda/sounds/778540/ (trimmed, light noise reduction)
- footsteps/step_sand_dry_walk_04.ogg — "Steps_Fine_Snow_Or_Sand_Strong_03", BlondPanda (freesound.org), CC0 1.0 — https://freesound.org/people/BlondPanda/sounds/778541/ (trimmed, light noise reduction)
- footsteps/step_sand_wet_run_01.ogg, footsteps/step_sand_wet_run_02.ogg, footsteps/step_sand_wet_run_03.ogg, footsteps/step_sand_wet_run_04.ogg, footsteps/step_sand_wet_run_05.ogg, footsteps/step_sand_wet_run_06.ogg, footsteps/step_sand_wet_run_07.ogg, footsteps/step_sand_wet_walk_02.ogg, footsteps/step_sand_wet_walk_03.ogg, footsteps/step_sand_wet_walk_05.ogg, footsteps/step_sand_wet_walk_06.ogg — "Footsteps_Mountain_Boots_Wet_Sand_Sequence_Mono.wav", Nox_Sound (freesound.org), CC0 1.0 — https://freesound.org/people/Nox_Sound/sounds/564893/ (sliced into single steps)
- footsteps/step_sand_wet_walk_01.ogg, footsteps/step_sand_wet_walk_04.ogg, footsteps/step_sand_wet_walk_07.ogg — "footsteps-wet-sand.wav", audioninja001 (freesound.org), CC0 1.0 — https://freesound.org/people/audioninja001/sounds/455062/ (sliced into single steps)
- footsteps/step_tile_run_01.ogg, footsteps/step_tile_run_02.ogg, footsteps/step_tile_run_03.ogg, footsteps/step_tile_run_04.ogg, footsteps/step_tile_run_05.ogg, footsteps/step_tile_run_06.ogg, footsteps/step_tile_run_07.ogg — "Footsteps, Tile, Male Tennis Shoes, Fast Pace.wav", SpliceSound (freesound.org), CC0 1.0 — https://freesound.org/people/SpliceSound/sounds/170501/ (sliced into single steps)
- footsteps/step_tile_walk_01.ogg, footsteps/step_tile_walk_02.ogg, footsteps/step_tile_walk_03.ogg, footsteps/step_tile_walk_04.ogg, footsteps/step_tile_walk_05.ogg, footsteps/step_tile_walk_06.ogg, footsteps/step_tile_walk_07.ogg — "Footsteps, Tile, Male Sneakers, Slow Pace.wav", SpliceSound (freesound.org), CC0 1.0 — https://freesound.org/people/SpliceSound/sounds/170506/ (sliced into single steps)
- footsteps/step_water_run_01.ogg, footsteps/step_water_run_03.ogg, footsteps/step_water_run_05.ogg, footsteps/step_water_run_07.ogg, footsteps/step_water_run_08.ogg — "Splashing Footsteps Shallow Water", ChristopherJngs (freesound.org), CC0 1.0 — https://freesound.org/people/ChristopherJngs/sounds/861369/ (sliced into single steps)
- footsteps/step_water_run_02.ogg, footsteps/step_water_run_04.ogg, footsteps/step_water_run_06.ogg, footsteps/step_water_walk_03.ogg, footsteps/step_water_walk_06.ogg, footsteps/step_water_walk_08.ogg — "Footsteps Water 01", aglinder (freesound.org), CC0 1.0 — https://freesound.org/people/aglinder/sounds/265582/ (sliced into single steps)
- footsteps/step_water_walk_01.ogg, footsteps/step_water_walk_02.ogg, footsteps/step_water_walk_04.ogg, footsteps/step_water_walk_05.ogg, footsteps/step_water_walk_07.ogg — "deep water footsteps.wav", bruno.auzet (freesound.org), CC0 1.0 — https://freesound.org/people/bruno.auzet/sounds/553863/ (sliced into single steps)
- footsteps/step_wood_run_01.ogg, footsteps/step_wood_run_03.ogg, footsteps/step_wood_run_05.ogg, footsteps/step_wood_run_07.ogg — "footsteps-wood-bridge-01-running.wav", audioninja001 (freesound.org), CC0 1.0 — https://freesound.org/people/audioninja001/sounds/455065/ (sliced into single steps)
- footsteps/step_wood_run_02.ogg, footsteps/step_wood_run_04.ogg, footsteps/step_wood_run_06.ogg, footsteps/step_wood_run_08.ogg — "footsteps-wood-bridge-03-running.wav", audioninja001 (freesound.org), CC0 1.0 — https://freesound.org/people/audioninja001/sounds/455067/ (sliced into single steps)
- footsteps/step_wood_walk_01.ogg, footsteps/step_wood_walk_05.ogg — "Footsteps on hollow wood", florianreichelt (freesound.org), CC0 1.0 — https://freesound.org/people/florianreichelt/sounds/459970/ (sliced into single steps)
- footsteps/step_wood_walk_02.ogg, footsteps/step_wood_walk_06.ogg — "footsteps-wood-bridge-02-walking.wav", audioninja001 (freesound.org), CC0 1.0 — https://freesound.org/people/audioninja001/sounds/455066/ (sliced into single steps)
- footsteps/step_wood_walk_03.ogg, footsteps/step_wood_walk_07.ogg — "footsteps-wood-bridge-01-walking.wav", audioninja001 (freesound.org), CC0 1.0 — https://freesound.org/people/audioninja001/sounds/455068/ (sliced into single steps)
- footsteps/step_wood_walk_04.ogg, footsteps/step_wood_walk_08.ogg — "footsteps-wood-bridge-03-walking.wav", audioninja001 (freesound.org), CC0 1.0 — https://freesound.org/people/audioninja001/sounds/455064/ (sliced into single steps)
- footsteps/bodyfall_metal_01.ogg — "Impact Sounds" (impactPlate_heavy_000.ogg), Kenney (kenney.nl), CC0 1.0 — https://kenney.nl/assets/impact-sounds (layered in as a metal-plate impact)
- footsteps/bodyfall_metal_02.ogg — "Impact Sounds" (impactPlate_heavy_001.ogg), Kenney (kenney.nl), CC0 1.0 — https://kenney.nl/assets/impact-sounds (layered in as a metal-plate impact)
- footsteps/bodyfall_metal_03.ogg — "Impact Sounds" (impactPlate_heavy_002.ogg), Kenney (kenney.nl), CC0 1.0 — https://kenney.nl/assets/impact-sounds (layered in as a metal-plate impact)
- footsteps/bodyfall_metal_04.ogg — "Impact Sounds" (impactPlate_heavy_003.ogg), Kenney (kenney.nl), CC0 1.0 — https://kenney.nl/assets/impact-sounds (layered in as a metal-plate impact)
- footsteps/bodyfall_metal_05.ogg — "Impact Sounds" (impactPlate_heavy_004.ogg), Kenney (kenney.nl), CC0 1.0 — https://kenney.nl/assets/impact-sounds (layered in as a metal-plate impact)
- footsteps/bodyfall_metal_06.ogg — "Impact Sounds" (impactPlate_medium_000.ogg), Kenney (kenney.nl), CC0 1.0 — https://kenney.nl/assets/impact-sounds (layered in as a metal-plate impact)
- footsteps/bodyfall_sand_01.ogg — "Steps_Fine_Snow_Or_Sand_Strong_01", BlondPanda (freesound.org), CC0 1.0 — https://freesound.org/people/BlondPanda/sounds/778539/ (layered in quietly as sand texture)
- footsteps/bodyfall_sand_02.ogg — "Steps_Fine_Snow_Or_Sand_Strong_02", BlondPanda (freesound.org), CC0 1.0 — https://freesound.org/people/BlondPanda/sounds/778540/ (layered in quietly as sand texture)
- footsteps/bodyfall_sand_03.ogg — "Steps_Fine_Snow_Or_Sand_Strong_13", BlondPanda (freesound.org), CC0 1.0 — https://freesound.org/people/BlondPanda/sounds/778551/ (layered in quietly as sand texture)
- footsteps/bodyfall_sand_04.ogg — "Steps_Fine_Snow_Or_Sand_Strong_03", BlondPanda (freesound.org), CC0 1.0 — https://freesound.org/people/BlondPanda/sounds/778541/ (layered in quietly as sand texture)
- footsteps/bodyfall_sand_05.ogg — "Steps_Fine_Snow_Or_Sand_Strong_06", BlondPanda (freesound.org), CC0 1.0 — https://freesound.org/people/BlondPanda/sounds/778544/ (layered in quietly as sand texture)
- footsteps/land_dirt_02.ogg, footsteps/land_grass_long_02.ogg, footsteps/land_grass_short_02.ogg, footsteps/land_metal_02.ogg, footsteps/land_sand_dry_02.ogg, footsteps/land_sand_wet_02.ogg — "Impact Sounds" (impactSoft_heavy_001.ogg), Kenney (kenney.nl), CC0 1.0 — https://kenney.nl/assets/impact-sounds (layered underneath as a low impact thump)
- footsteps/land_dirt_03.ogg, footsteps/land_grass_long_03.ogg, footsteps/land_grass_short_03.ogg, footsteps/land_metal_03.ogg, footsteps/land_sand_dry_03.ogg, footsteps/land_sand_wet_03.ogg — "Impact Sounds" (impactSoft_heavy_002.ogg), Kenney (kenney.nl), CC0 1.0 — https://kenney.nl/assets/impact-sounds (layered underneath as a low impact thump)
- footsteps/land_dirt_04.ogg, footsteps/land_grass_long_04.ogg, footsteps/land_grass_short_04.ogg, footsteps/land_metal_04.ogg, footsteps/land_sand_dry_04.ogg, footsteps/land_sand_wet_04.ogg — "Impact Sounds" (impactSoft_heavy_003.ogg), Kenney (kenney.nl), CC0 1.0 — https://kenney.nl/assets/impact-sounds (layered underneath as a low impact thump)
- footsteps/land_dirt_05.ogg, footsteps/land_grass_long_05.ogg, footsteps/land_grass_short_05.ogg, footsteps/land_metal_05.ogg, footsteps/land_sand_dry_05.ogg, footsteps/land_sand_wet_05.ogg — "Impact Sounds" (impactSoft_heavy_004.ogg), Kenney (kenney.nl), CC0 1.0 — https://kenney.nl/assets/impact-sounds (layered underneath as a low impact thump)
- footsteps/land_dirt_06.ogg, footsteps/land_grass_long_01.ogg, footsteps/land_grass_short_01.ogg, footsteps/land_grass_short_06.ogg, footsteps/land_metal_01.ogg, footsteps/land_metal_06.ogg, footsteps/land_sand_dry_01.ogg, footsteps/land_sand_dry_06.ogg, footsteps/land_sand_wet_01.ogg, footsteps/land_sand_wet_06.ogg — "Impact Sounds" (impactSoft_heavy_000.ogg), Kenney (kenney.nl), CC0 1.0 — https://kenney.nl/assets/impact-sounds (layered underneath as a low impact thump)

Keys that reuse another key's files (no separate files): bodyfall_asphalt -> bodyfall_concrete, step_pavers_run -> step_concrete_run, land_pavers -> land_concrete, land_asphalt -> land_concrete

### combat
# Combat audio credits

All files in `public/assets/audio/combat/` are real recordings, edited for game use: mono, trimmed (leading silence removed, onset within ~5 ms), DC removed, high-passed at 30 Hz, multi-hit recordings sliced into single hits, tails shortened with a fade-out, peak-normalised to about -1 dBFS and encoded to Ogg Opus 48 kHz. Freesound sources are CC0 (licence verified on each sound page); OpenGameArt sources are CC0; Kenney packs are CC0; the re-used guns/ sources keep their listed licences.

- combat/punch_body_01.ogg, combat/punch_body_02.ogg, combat/punch_body_03.ogg, combat/punch_body_04.ogg — "Punches/hits", Wigglesworth, CC0 1.0 — https://freesound.org/people/Wigglesworth/sounds/853588/
- combat/punch_body_05.ogg, combat/punch_body_06.ogg — "Punches and hits", DSPena, CC0 1.0 — https://freesound.org/people/DSPena/sounds/241950/
- combat/punch_head_01.ogg — "Face Being Punched 2", elynch0901, CC0 1.0 — https://freesound.org/people/elynch0901/sounds/464491/
- combat/punch_head_02.ogg — "Punch in the face", Huminaatio, CC0 1.0 — https://freesound.org/people/Huminaatio/sounds/390462/
- combat/punch_head_03.ogg — "face punch.aif", makemebad, CC0 1.0 — https://freesound.org/people/makemebad/sounds/95735/
- combat/punch_head_04.ogg, combat/punch_head_05.ogg — "Hitting in a Face", florianreichelt, CC0 1.0 — https://freesound.org/people/florianreichelt/sounds/460509/
- combat/punch_head_06.ogg — "Face Punch, Body Impact, 4x", Kinoton, CC0 1.0 — https://freesound.org/people/Kinoton/sounds/503277/
- combat/punch_heavy_01.ogg (from impactPunch_heavy_000.ogg), combat/punch_heavy_02.ogg (from impactPunch_heavy_001.ogg), combat/punch_heavy_03.ogg (from impactPunch_heavy_002.ogg), combat/punch_heavy_04.ogg (from impactPunch_heavy_003.ogg), combat/punch_heavy_05.ogg (from impactPunch_heavy_004.ogg), combat/bullet_impact_concrete_05.ogg (from impactMining_000.ogg), combat/bullet_impact_concrete_06.ogg (from impactMining_003.ogg) — "Impact Sounds" pack, Kenney (kenney.nl), CC0 1.0 — https://kenney.nl/assets/impact-sounds
- combat/punch_heavy_06.ogg — "Punch 2 - Heavy.ogg", steveuk87, CC0 1.0 — https://freesound.org/people/steveuk87/sounds/490769/
- combat/kick_01.ogg, combat/kick_02.ogg, combat/kick_03.ogg, combat/kick_04.ogg — "Power Kick, Body Impact, 7x", Kinoton, CC0 1.0 — https://freesound.org/people/Kinoton/sounds/586841/
- combat/kick_05.ogg, combat/kick_06.ogg — "Hits & Fight - Punching", Vrymaa, CC0 1.0 — https://freesound.org/people/Vrymaa/sounds/753427/
- combat/slap_01.ogg, combat/slap_02.ogg, combat/slap_03.ogg, combat/slap_04.ogg — "Face slap CsG.wav", csaszi, CC0 1.0 — https://freesound.org/people/csaszi/sounds/341723/
- combat/slap_05.ogg — "Slap hit on the face or shoulder", khenshom, CC0 1.0 — https://freesound.org/people/khenshom/sounds/539163/
- combat/slap_06.ogg — "Face slap sound effect", magicjoshua, CC0 1.0 — https://freesound.org/people/magicjoshua/sounds/704179/
- combat/swing_fist_01.ogg — "whoosh.wav", petenice, CC0 1.0 — https://freesound.org/people/petenice/sounds/9509/
- combat/swing_fist_02.ogg, combat/swing_fist_03.ogg, combat/swing_fist_04.ogg, combat/bat_swing_05.ogg — "Short Whoosh, 13x", Kinoton, CC0 1.0 — https://freesound.org/people/Kinoton/sounds/427979/
- combat/swing_fist_05.ogg, combat/swing_fist_06.ogg, combat/bat_swing_04.ogg — "Whooshes", IENBA, CC0 1.0 — https://freesound.org/people/IENBA/sounds/875462/
- combat/bat_swing_01.ogg — "Swoosh", pasdepoisson, CC0 1.0 — https://freesound.org/people/pasdepoisson/sounds/201216/
- combat/bat_swing_02.ogg — "bat swoosh", MrGungus, CC0 1.0 — https://freesound.org/people/MrGungus/sounds/766542/
- combat/bat_swing_03.ogg — "Swinging staff whoosh (strong) 04.wav", Nightflame, CC0 1.0 — https://freesound.org/people/Nightflame/sounds/422513/
- combat/bat_hit_body_01.ogg, combat/bat_hit_body_02.ogg, combat/bat_hit_body_03.ogg, combat/bat_hit_body_04.ogg, combat/bat_hit_body_05.ogg, combat/bat_hit_body_06.ogg, combat/bat_hit_head_01.ogg, combat/bat_hit_head_02.ogg, combat/bat_hit_head_03.ogg, combat/bat_hit_head_04.ogg, combat/bat_hit_head_05.ogg — "Wooden Stick Whacks Medicine Ball.wav", bmacphail, CC0 1.0 — https://freesound.org/people/bmacphail/sounds/569541/ (see index.json note for this key)
- combat/bat_hit_head_01.ogg, combat/bat_hit_head_02.ogg, combat/bat_hit_head_03.ogg, combat/bat_hit_head_04.ogg, combat/bat_hit_head_05.ogg — "Bathtub hits impacts, cantaloupe melon head.wav", SpliceSound, CC0 1.0 — https://freesound.org/people/SpliceSound/sounds/369881/ (see index.json note for this key)
- combat/bat_hit_world_01.ogg — "Bat Hit Against Wall.wav", Kane53126, CC0 1.0 — https://freesound.org/people/Kane53126/sounds/257929/
- combat/bat_hit_world_02.ogg — "Bat Hit 9 FF095.aif", martinimeniscus, CC0 1.0 — https://freesound.org/people/martinimeniscus/sounds/162886/
- combat/bat_hit_world_03.ogg, combat/bat_hit_world_04.ogg, combat/bat_hit_world_05.ogg, combat/bullet_impact_wood_05.ogg, combat/bullet_impact_wood_06.ogg — "Wood Hitting wood.wav", worthahep88, CC0 1.0 — https://freesound.org/people/worthahep88/sounds/319213/
- combat/bat_hit_world_06.ogg — "wood plastic metal hit maybe broom stick handle roomy.flac", kyles, CC0 1.0 — https://freesound.org/people/kyles/sounds/451942/
- combat/knife_swing_01.ogg — "Small Knife Whoosh.wav", Shamewap, CC0 1.0 — https://freesound.org/people/Shamewap/sounds/389690/
- combat/knife_swing_02.ogg — "FX - Swoosh - Knife (High Pitch)", bolkmar, CC0 1.0 — https://freesound.org/people/bolkmar/sounds/475136/
- combat/knife_swing_03.ogg — "Knife/sword swing", spycrah, CC0 1.0 — https://freesound.org/people/spycrah/sounds/471097/
- combat/knife_swing_04.ogg — "Sword Swing 1", Nomagician, CC0 1.0 — https://freesound.org/people/Nomagician/sounds/840716/
- combat/knife_swing_05.ogg — "Sword Swing 3", Nomagician, CC0 1.0 — https://freesound.org/people/Nomagician/sounds/840717/
- combat/knife_swing_06.ogg — "SW604 Knife Flick", Rolly-SFX, CC0 1.0 — https://freesound.org/people/Rolly-SFX/sounds/528710/
- combat/knife_slash_01.ogg — "slashkut.wav", Abyssmal, CC0 1.0 — https://freesound.org/people/Abyssmal/sounds/35213/
- combat/knife_slash_02.ogg, combat/knife_slash_03.ogg — "throatslashadd.wav", Abyssmal, CC0 1.0 — https://freesound.org/people/Abyssmal/sounds/35214/
- combat/knife_slash_04.ogg — "KNIFE - 1", SamuelGremaud, CC0 1.0 — https://freesound.org/people/SamuelGremaud/sounds/573300/
- combat/knife_slash_05.ogg — "KNIFE - 2", SamuelGremaud, CC0 1.0 — https://freesound.org/people/SamuelGremaud/sounds/573299/
- combat/knife_slash_06.ogg (from knifeSlice.ogg) — "RPG Audio" pack, Kenney (kenney.nl), CC0 1.0 — https://kenney.nl/assets/rpg-audio
- combat/knife_stab_01.ogg — "Knife Stab Melon.wav", jawbutch, CC0 1.0 — https://freesound.org/people/jawbutch/sounds/344404/
- combat/knife_stab_02.ogg — "Knife Stab.wav", Mixedupmoviestuff, CC0 1.0 — https://freesound.org/people/Mixedupmoviestuff/sounds/179222/
- combat/knife_stab_03.ogg — "Knife Stab Pull.wav", neilsher, CC0 1.0 — https://freesound.org/people/neilsher/sounds/411742/
- combat/knife_stab_04.ogg, combat/knife_stab_05.ogg — "Knife/sword stab #3.MP3", SoundsForHim, CC0 1.0 — https://freesound.org/people/SoundsForHim/sounds/399616/
- combat/knife_stab_06.ogg — "STABBING STAB KNIFE.mp3", Podcapocalipsis, CC0 1.0 — https://freesound.org/people/Podcapocalipsis/sounds/521030/
- combat/bullet_impact_concrete_01.ogg — "Stone Impact Rubble Debris 14", Sheyvan, CC0 1.0 — https://freesound.org/people/Sheyvan/sounds/569510/
- combat/bullet_impact_concrete_02.ogg — "Concrete Hit ", dslrguide, CC0 1.0 — https://freesound.org/people/dslrguide/sounds/321477/
- combat/bullet_impact_concrete_03.ogg, combat/bullet_impact_concrete_04.ogg — "Foley_Impact_Stones_Strong_Debris_Stereo_DS.wav", Nox_Sound, CC0 1.0 — https://freesound.org/people/Nox_Sound/sounds/554148/
- combat/bullet_impact_metal_01.ogg, combat/bullet_impact_metal_02.ogg, combat/bullet_impact_metal_03.ogg, combat/bullet_impact_metal_04.ogg, combat/bullet_impact_metal_05.ogg, combat/bullet_impact_metal_06.ogg — "Foley bullet hit metal 02.wav", martian, CC0 1.0 — https://freesound.org/people/martian/sounds/182263/
- combat/bullet_impact_metal_07.ogg — "HeavyBulletPing.mp3", wilhellboy, CC0 1.0 — https://freesound.org/people/wilhellboy/sounds/351371/
- combat/bullet_impact_glass_01.ogg — "Hard Glass Impact", deleted_user_3656686, CC0 1.0 — https://freesound.org/people/deleted_user_3656686/sounds/418194/
- combat/bullet_impact_glass_02.ogg — "Glass_Shards_Impact_05", BlondPanda, CC0 1.0 — https://freesound.org/people/BlondPanda/sounds/778608/
- combat/bullet_impact_glass_03.ogg, combat/bullet_impact_glass_04.ogg, combat/bullet_impact_glass_05.ogg — "IMPACT_GLASS_PANE_HIT_NO_SMASH_METAL_RING_LOUD_NTG3_H4N_20120513.wav", samueljustice00, CC0 1.0 — https://freesound.org/people/samueljustice00/sounds/155619/
- combat/bullet_impact_wood_01.ogg — "Single Rock Hitting wood 3.wav", worthahep88, CC0 1.0 — https://freesound.org/people/worthahep88/sounds/319223/
- combat/bullet_impact_wood_02.ogg — "Single rock hitting wood.wav", worthahep88, CC0 1.0 — https://freesound.org/people/worthahep88/sounds/319226/
- combat/bullet_impact_wood_03.ogg — "Single Rock hitting wood 4.wav", worthahep88, CC0 1.0 — https://freesound.org/people/worthahep88/sounds/319227/
- combat/bullet_impact_wood_04.ogg — "Single Rock hitting wood 2.wav", worthahep88, CC0 1.0 — https://freesound.org/people/worthahep88/sounds/319228/
- combat/bullet_impact_flesh_01.ogg — "Bullet Blood 3", JustInvoke, CC0 1.0 — https://freesound.org/people/JustInvoke/sounds/138480/
- combat/bullet_impact_flesh_02.ogg, combat/bullet_impact_flesh_03.ogg, combat/bullet_impact_flesh_04.ogg — "VisceralBulletImpacts.wav", u1769092, CC0 1.0 — https://freesound.org/people/u1769092/sounds/423301/
- combat/bullet_impact_flesh_05.ogg — "Three Flesh Impacts.wav", jawbutch, CC0 1.0 — https://freesound.org/people/jawbutch/sounds/344409/
- combat/bullet_impact_flesh_06.ogg — "Headshot.wav", Pablobd, CC0 1.0 — https://freesound.org/people/Pablobd/sounds/511194/
- combat/bullet_impact_water_01.ogg, combat/bullet_impact_water_02.ogg, combat/bullet_impact_water_03.ogg, combat/bullet_impact_water_04.ogg, combat/bullet_impact_water_05.ogg — "S31-17 Bullets hitting water.wav", craigsmith, CC0 1.0 — https://freesound.org/people/craigsmith/sounds/675947/
- combat/bullet_impact_water_06.ogg — "Water Bullet 2.wav", Teaganbear, CC0 1.0 — https://freesound.org/people/Teaganbear/sounds/672574/
- combat/bullet_impact_dirt_01.ogg, combat/bullet_impact_dirt_02.ogg, combat/bullet_impact_dirt_03.ogg, combat/bullet_impact_dirt_04.ogg, combat/bullet_impact_dirt_05.ogg — "Sticks in dirt 2.wav", worthahep88, CC0 1.0 — https://freesound.org/people/worthahep88/sounds/319214/
- combat/bullet_impact_dirt_06.ogg — "Single Rock hit dirt 2.wav", worthahep88, CC0 1.0 — https://freesound.org/people/worthahep88/sounds/319229/
- combat/bullet_impact_dirt_07.ogg — "Single Rock hit Dirt.wav", worthahep88, CC0 1.0 — https://freesound.org/people/worthahep88/sounds/319222/
- combat/bullet_impact_car_01.ogg, combat/bullet_impact_car_02.ogg, combat/bullet_impact_car_03.ogg — "bullet hits the car", BorekPL, CC0 1.0 — https://freesound.org/people/BorekPL/sounds/399550/
- combat/bullet_impact_car_04.ogg — "Car_Door_Hit.wav", mickyman5000, CC0 1.0 — https://freesound.org/people/mickyman5000/sounds/340539/
- combat/bullet_impact_car_05.ogg — "Metal Hit", alegemaate, CC0 1.0 — https://freesound.org/people/alegemaate/sounds/364706/
- combat/bullet_impact_car_06.ogg — "MTLimpt_Metal Impact Medium Bang Resonate x17", harrisonlace, CC0 1.0 — https://freesound.org/people/harrisonlace/sounds/798843/
- combat/ricochet_01.ogg, combat/ricochet_02.ogg, combat/ricochet_03.ogg, combat/ricochet_04.ogg — "ricochet.mp3", cedarstudios, CC0 1.0 — https://freesound.org/people/cedarstudios/sounds/148840/
- combat/ricochet_05.ogg, combat/ricochet_06.ogg — "S20-02 Rifle ricochets.wav", craigsmith, CC0 1.0 — https://freesound.org/people/craigsmith/sounds/675955/
- combat/flyby_01.ogg, combat/flyby_02.ogg, combat/flyby_03.ogg — "S20-37 Rifle bullets flying over and hitting objects.wav", craigsmith, CC0 1.0 — https://freesound.org/people/craigsmith/sounds/675663/ (audio-clean re-cut: flyby_01 at 7.05s, flyby_02 at 8.77s, flyby_03 at 11.33s, after the spoken slate that ends near 6.4s)
- combat/flyby_04.ogg — "S20-43 Heavy ammunition bullets flying overhead & hitting things.wav", craigsmith, CC0 1.0 — https://freesound.org/people/craigsmith/sounds/675948/ (audio-clean re-cut at 7.59s, after the spoken slate)
- combat/flyby_05.ogg — "Fly-by whiz SFX (subsonic)", modusmogulus, CC0 1.0 — https://freesound.org/people/modusmogulus/sounds/789222/
- combat/flyby_06.ogg — "Bullet Fly By", GO_s0unds123, CC0 1.0 — https://freesound.org/people/GO_s0unds123/sounds/730351/
- combat/casing_concrete_01.ogg, combat/casing_concrete_02.ogg, combat/casing_concrete_03.ogg, combat/casing_concrete_04.ogg, combat/casing_concrete_05.ogg, combat/casing_grass_03.ogg — "Brass bullet shell casing drop onto concrete, multiple takes", GrayJoy, CC0 1.0 — https://freesound.org/people/GrayJoy/sounds/210102/ (see index.json note for this key)
- combat/casing_concrete_06.ogg — "BLLTShel_30CAL BULLET DROP_MP.wav", MPierluissi, CC0 1.0 — https://freesound.org/people/MPierluissi/sounds/460859/
- combat/casing_wood_01.ogg, combat/casing_wood_02.ogg, combat/casing_wood_03.ogg, combat/casing_wood_04.ogg, combat/casing_grass_01.ogg, combat/casing_grass_02.ogg, combat/casing_grass_04.ogg — ".30 Shell Bouncing", Danwardvs, CC0 1.0 — https://freesound.org/people/Danwardvs/sounds/205126/ (see index.json note for this key)
- combat/casing_wood_05.ogg — "empty shotgun shells/casings hitting ground bouncing", Metrolynn, CC0 1.0 — https://freesound.org/people/Metrolynn/sounds/620929/
- combat/casing_grass_01.ogg, combat/casing_grass_02.ogg, combat/casing_grass_03.ogg, combat/casing_grass_04.ogg — "Stone Drop on Grass 3.wav", dichardson, CC0 1.0 — https://freesound.org/people/dichardson/sounds/570976/ (see index.json note for this key)
- combat/reload_pistol_01.ogg — "Makarov 9mm Handgun being reloaded while empty. Full sequence", serøutōnin--deprivəd, CC0 1.0 — https://freesound.org/people/serøutōnin--deprivəd/sounds/693124/
- combat/reload_pistol_02.ogg — "Browning Hi-Power handgun being reloaded while empty. Full sequence", serøutōnin--deprivəd, CC0 1.0 — https://freesound.org/people/serøutōnin--deprivəd/sounds/674569/
- combat/reload_pistol_03.ogg — "A Glock handgun having its magazine removed and re-inserted // 3 takes", serøutōnin--deprivəd, CC0 1.0 — https://freesound.org/people/serøutōnin--deprivəd/sounds/854460/
- combat/reload_pistol_04.ogg — "Beretta pistol reload.wav", Physon712, CC0 1.0 — https://freesound.org/people/Physon712/sounds/580869/
- combat/reload_smg_01.ogg — "Uzi submachine gun being reloaded while empty. Full sequence", serøutōnin--deprivəd, CC0 1.0 — https://freesound.org/people/serøutōnin--deprivəd/sounds/677160/
- combat/reload_smg_02.ogg — "MP5A3 Reload", oneshotofficial, CC0 1.0 — https://freesound.org/people/oneshotofficial/sounds/616757/
- combat/reload_smg_03.ogg — "MP5_Reload.wav", coolabc, CC0 1.0 — https://freesound.org/people/coolabc/sounds/593888/
- combat/reload_smg_04.ogg — "UZI Reloading", KeshaFilm, CC0 1.0 — https://freesound.org/people/KeshaFilm/sounds/628693/
- combat/reload_rifle_01.ogg — "An M16 Rifle being reloaded while empty; full sequence", serøutōnin--deprivəd, CC0 1.0 — https://freesound.org/people/serøutōnin--deprivəd/sounds/725397/
- combat/reload_rifle_02.ogg — "AK-47 Assault Rifle being unloaded and reloaded", serøutōnin--deprivəd, CC0 1.0 — https://freesound.org/people/serøutōnin--deprivəd/sounds/674742/
- combat/reload_rifle_03.ogg — "Ruger 10/22 rifle being reloaded while empty. Full sequence", serøutōnin--deprivəd, CC0 1.0 — https://freesound.org/people/serøutōnin--deprivəd/sounds/674748/
- combat/reload_rifle_04.ogg — "Assault Rifle Reload", qubodup, CC0 1.0 — https://freesound.org/people/qubodup/sounds/815879/
- combat/reload_rifle_05.ogg — "m4 rifle reload.wav", Freeman213SG, CC0 1.0 — https://freesound.org/people/Freeman213SG/sounds/326042/
- combat/reload_shotgun_01.ogg, combat/reload_shotgun_02.ogg, combat/reload_shotgun_03.ogg, combat/reload_shotgun_04.ogg — "Pump Action Shotgun Reload", AugustSandberg, CC0 1.0 — https://freesound.org/people/AugustSandberg/sounds/508746/
- combat/reload_shotgun_05.ogg — "Shotgun Shell Load", Bratish, CC0 1.0 — https://freesound.org/people/Bratish/sounds/500293/
- combat/shotgun_pump_01.ogg, combat/shotgun_pump_02.ogg, combat/shotgun_pump_03.ogg, combat/shotgun_pump_04.ogg — "Remington 870 12 gauge shotgun pump racking cha chock", TotallyPhilip, CC0 1.0 — https://freesound.org/people/TotallyPhilip/sounds/755495/
- combat/shotgun_pump_05.ogg, combat/shotgun_pump_06.ogg — "Pump Action Shotgun", awrmacd, CC0 1.0 — https://freesound.org/people/awrmacd/sounds/387190/
- combat/reload_revolver_01.ogg — "Clean Revolver Reload", Dredile, CC0 1.0 — https://freesound.org/people/Dredile/sounds/177863/
- combat/reload_revolver_02.ogg — "Revolver Reload Break 2", tkane0512, CC0 1.0 — https://freesound.org/people/tkane0512/sounds/722902/
- combat/reload_revolver_03.ogg — "22lr Revolver ejecting bullets from cylinder", serøutōnin--deprivəd, CC0 1.0 — https://freesound.org/people/serøutōnin--deprivəd/sounds/693125/
- combat/reload_revolver_04.ogg — "Revolver Cocking.wav", ajoyce86, CC0 1.0 — https://freesound.org/people/ajoyce86/sounds/240698/
- combat/reload_revolver_05.ogg — "Revolver Cylinder Turn - Remington 1875", Guy_Personface, CC0 1.0 — https://freesound.org/people/Guy_Personface/sounds/795318/
- combat/dryfire_01.ogg, combat/dryfire_02.ogg, combat/dryfire_03.ogg, combat/dryfire_04.ogg — "Revolver Reload", AugustSandberg, CC0 1.0 — https://freesound.org/people/AugustSandberg/sounds/508744/
- combat/dryfire_05.ogg — "A rifle being dry fired once", serøutōnin--deprivəd, CC0 1.0 — https://freesound.org/people/serøutōnin--deprivəd/sounds/725402/
- combat/dryfire_06.ogg — "Dry Fire", brianhanson2nd, CC0 1.0 — https://freesound.org/people/brianhanson2nd/sounds/171211/
- combat/weapon_switch_01.ogg — "Gun draw holster.wav", huddwink, CC0 1.0 — https://freesound.org/people/huddwink/sounds/239959/
- combat/weapon_switch_02.ogg — "Holster Pistol", nioczkus, CC0 1.0 — https://freesound.org/people/nioczkus/sounds/388819/
- combat/weapon_switch_03.ogg — "Police 357 Pistol Unholster", nioczkus, CC0 1.0 — https://freesound.org/people/nioczkus/sounds/415304/
- combat/weapon_switch_04.ogg, combat/weapon_switch_05.ogg — "A pistol being moved around and handled w/ foley", serøutōnin--deprivəd, CC0 1.0 — https://freesound.org/people/serøutōnin--deprivəd/sounds/725400/
- combat/gun_pistol_01.ogg — "9mm pistol shot", michorvath, CC0 1.0 — https://freesound.org/people/michorvath/sounds/427592/
- combat/gun_pistol_02.ogg — "Pistol Shot", LeMudCrab, CC0 1.0 — https://freesound.org/people/LeMudCrab/sounds/163456/
- combat/gun_pistol_03.ogg — "Glock 19X", areniporgen, CC0 1.0 — https://freesound.org/people/areniporgen/sounds/828786/
- combat/gun_pistol_04.ogg — "22 magnum pistol shot", michorvath, CC0 1.0 — https://freesound.org/people/michorvath/sounds/427594/
- combat/gun_pistol_05.ogg — "Gunshots 8.ogg", aradlaw, Public domain — https://commons.wikimedia.org/wiki/File:Gunshots_8.ogg (re-used from guns/pistol_a.wav)
- combat/gun_pistol_06.ogg — "A Glock handgun being shot 3x // punchy hollywood-esque sounding shots w/ airy forest reverb", serøutōnin--deprivəd, CC0 1.0 — https://freesound.org/people/serøutōnin--deprivəd/sounds/855652/
- combat/gun_revolver_01.ogg — "357 Magnum Revolver Gunshot", Shark_Anthony, CC0 1.0 — https://freesound.org/people/Shark_Anthony/sounds/683186/
- combat/gun_revolver_02.ogg — "357 Magnum Revolver Gunshot with Tail", Shark_Anthony, CC0 1.0 — https://freesound.org/people/Shark_Anthony/sounds/683175/
- combat/gun_revolver_03.ogg, combat/gun_revolver_04.ogg, combat/gun_revolver_05.ogg — "357Mag.wav", Jon285, CC0 1.0 — https://freesound.org/people/Jon285/sounds/49512/
- combat/gun_revolver_06.ogg — "Weapon_Revolver_Shots_Stereo.wav", Nox_Sound, CC0 1.0 — https://freesound.org/people/Nox_Sound/sounds/541818/
- combat/gun_smg_01.ogg — "An automatic rifle being shot once, and then fired in a 4-round burst // very airy forest reverb", serøutōnin--deprivəd, CC0 1.0 — https://freesound.org/people/serøutōnin--deprivəd/sounds/855653/ (see index.json note for this key)
- combat/gun_smg_02.ogg — "An automatic rifle being shot once // punchy sounding", serøutōnin--deprivəd, CC0 1.0 — https://freesound.org/people/serøutōnin--deprivəd/sounds/855654/ (see index.json note for this key)
- combat/gun_smg_03.ogg — "An automatic rifle being shot once // metallic and punchy sounding", serøutōnin--deprivəd, CC0 1.0 — https://freesound.org/people/serøutōnin--deprivəd/sounds/855655/ (see index.json note for this key)
- combat/gun_smg_04.ogg — "Dragout - War sounds (cc0) (freesound).ogg", Dragout (freesound.org), CC0 — https://commons.wikimedia.org/wiki/File:Dragout_-_War_sounds_(cc0)_(freesound).ogg (re-used from guns/auto_a.wav) (see index.json note for this key)
- combat/gun_smg_05.ogg — "Dragout - War sounds (cc0) (freesound).ogg", Dragout (freesound.org), CC0 — https://commons.wikimedia.org/wiki/File:Dragout_-_War_sounds_(cc0)_(freesound).ogg (re-used from guns/auto_b.wav) (see index.json note for this key)
- combat/gun_rifle_01.ogg — "AR15 rifle shot", michorvath, CC0 1.0 — https://freesound.org/people/michorvath/sounds/427596/
- combat/gun_rifle_02.ogg — "Colt M4A1 SOCOM", areniporgen, CC0 1.0 — https://freesound.org/people/areniporgen/sounds/737569/
- combat/gun_rifle_03.ogg — "ak 47 - single shot.mp3", ninebilly, CC0 1.0 — https://freesound.org/people/ninebilly/sounds/520934/
- combat/gun_rifle_04.ogg — "An AK-47 being shot // has distinctive metallic kalashnikov-esque report", serøutōnin--deprivəd, CC0 1.0 — https://freesound.org/people/serøutōnin--deprivəd/sounds/855841/
- combat/gun_rifle_05.ogg — "An AK-47 being shot // has distinctive metallic kalashnikov-esque report // punchy sounding w/ distant trailing reverb", serøutōnin--deprivəd, CC0 1.0 — https://freesound.org/people/serøutōnin--deprivəd/sounds/855843/
- combat/gun_rifle_06.ogg — "Dragout - War sounds (cc0) (freesound).ogg", Dragout (freesound.org), CC0 — https://commons.wikimedia.org/wiki/File:Dragout_-_War_sounds_(cc0)_(freesound).ogg (re-used from guns/rifle_a.wav)
- combat/gun_shotgun_01.ogg — "Mossberg 500A - 1 shot and pump", AnthonyChan0, CC0 1.0 — https://freesound.org/people/AnthonyChan0/sounds/159710/
- combat/gun_shotgun_02.ogg — "Saiga 12k Gunshot(12ga).mp3", Kobrakon47, CC0 1.0 — https://freesound.org/people/Kobrakon47/sounds/569309/
- combat/gun_shotgun_03.ogg, combat/gun_shotgun_04.ogg — "UTS-15 Shotgun with pump action 4takes.wav", klangfabrik, CC0 1.0 — https://freesound.org/people/klangfabrik/sounds/233044/
- combat/gun_shotgun_05.ogg — "Shotgun Shot 01.wav", LilMati, CC0 1.0 — https://freesound.org/people/LilMati/sounds/405504/
- combat/gun_sniper_01.ogg — "Sniper Shot in Field 2 (M2010 Enhanced Sniper Rifle ESR)", qubodup, CC0 1.0 — https://freesound.org/people/qubodup/sounds/855607/
- combat/gun_sniper_02.ogg — "Barrett M82A1 Sniper Shot from Wooden Platform Hanging from Metal Chains 4", qubodup, CC0 1.0 — https://freesound.org/people/qubodup/sounds/855595/
- combat/gun_sniper_03.ogg, combat/gun_sniper_04.ogg — "308. calliber gun shots", Christian.Combrinck, CC0 1.0 — https://freesound.org/people/Christian.Combrinck/sounds/764954/
- combat/gun_sniper_05.ogg — "Izhmash Saiga MK-106.wav", areniporgen, CC0 1.0 — https://freesound.org/people/areniporgen/sounds/696023/
- combat/gun_sniper_06.ogg — "Sniper Rifle M24 SFX.mp3", kennysvoice, CC0 1.0 — https://freesound.org/people/kennysvoice/sounds/351777/
- combat/explosion_01.ogg — "120527 09 Dynamite 4.WAV", Evan Cruder, CC0 1.0 — https://freesound.org/people/Evan Cruder/sounds/160798/
- combat/explosion_02.ogg — "Dynamite explosion in the mountain", felix.blume, CC0 1.0 — https://freesound.org/people/felix.blume/sounds/251401/
- combat/explosion_03.ogg — "Big dynamite explosion in an open mine (Chile)", felix.blume, CC0 1.0 — https://freesound.org/people/felix.blume/sounds/475780/
- combat/explosion_04.ogg — "Heavy explosion in forest debris tree falling.flac", wyskoj, CC0 1.0 — https://freesound.org/people/wyskoj/sounds/530163/
- combat/explosion_05.ogg — "Dragout - War sounds (cc0) (freesound).ogg", Dragout (freesound.org), CC0 — https://commons.wikimedia.org/wiki/File:Dragout_-_War_sounds_(cc0)_(freesound).ogg (re-used from guns/explosion_a.wav)
- combat/explosion_06.ogg — "Dragout - War sounds (cc0) (freesound).ogg", Dragout (freesound.org), CC0 — https://commons.wikimedia.org/wiki/File:Dragout_-_War_sounds_(cc0)_(freesound).ogg (re-used from guns/explosion_b.wav)
- combat/explosion_small_01.ogg — "CTS 7290.wav", areniporgen, CC0 1.0 — https://freesound.org/people/areniporgen/sounds/693421/
- combat/explosion_small_02.ogg — "Firecracker Explosion", unfa, CC0 1.0 — https://freesound.org/people/unfa/sounds/609588/
- combat/explosion_small_03.ogg — "firecracker", grobbd, CC0 1.0 — https://freesound.org/people/grobbd/sounds/263536/
- combat/explosion_small_04.ogg — "Light explosion near in forest.flac", wyskoj, CC0 1.0 — https://freesound.org/people/wyskoj/sounds/530162/
- combat/explosion_small_05.ogg — "Illegal Explosion", qubodup, CC0 1.0 — https://freesound.org/people/qubodup/sounds/840508/
- combat/distant_gunfire_01.ogg, combat/distant_gunfire_02.ogg, combat/distant_gunfire_03.ogg, combat/distant_gunfire_04.ogg — "G35-08-Rifle Shots in Distance.wav", craigsmith, CC0 1.0 — https://freesound.org/people/craigsmith/sounds/438572/
- combat/distant_gunfire_05.ogg — "AR15 rifle shot from 50 yards away", michorvath, CC0 1.0 — https://freesound.org/people/michorvath/sounds/427597/
- combat/grunt_male_01.ogg — "Voice_AdultMale_PainGrunts_09.wav", MrFossy, CC0 1.0 — https://freesound.org/people/MrFossy/sounds/547209/
- combat/grunt_male_02.ogg (from hit1.ogg), combat/grunt_male_03.ogg (from hit2.ogg), combat/grunt_male_04.ogg (from hit3.ogg), combat/grunt_male_05.ogg (from hit4.ogg), combat/grunt_male_06.ogg (from hit5.ogg), combat/death_male_05.ogg (from die1.ogg) — "5 Hit Sounds + Dying", TinyWorlds, CC0 — https://opengameart.org/content/5-hit-sounds-dying
- combat/pain_male_01.ogg (from Painsounds v2 - Track 1 - Arrrch.ogg), combat/pain_male_02.ogg (from Painsounds v2 - Track 3 - Huuurh.ogg), combat/pain_male_03.ogg (from Painsounds v2 - Track 4 - Arrggh .ogg), combat/pain_male_04.ogg (from Painsounds v2 - Track 6 - hyyrdhh.ogg) — "Pain sounds by EmoPreben", EmoPreben, CC0 — https://opengameart.org/content/pain-sounds-by-emopreben
- combat/pain_male_05.ogg — "Male Grunting In Pain", elynch0901, CC0 1.0 — https://freesound.org/people/elynch0901/sounds/464486/
- combat/pain_male_06.ogg — "Medium Male Pain Grunts", unfa, CC0 1.0 — https://freesound.org/people/unfa/sounds/610998/
- combat/death_male_01.ogg (from death_pain_grunts.wav), combat/death_male_02.ogg (from death_pain_grunts.wav), combat/death_male_03.ogg (from death_pain_grunts.wav), combat/death_male_04.ogg (from death_pain_grunts.wav) — "grunts of male death and pain", thebardofblasphemy, CC0 — https://opengameart.org/content/grunts-male-death-and-pain
- combat/death_male_06.ogg — "Death sound (male)", Replix, CC0 1.0 — https://freesound.org/people/Replix/sounds/173126/
- combat/grunt_female_01.ogg, combat/grunt_female_02.ogg, combat/grunt_female_03.ogg — "R21-15-Female Fighting Grunts.wav", craigsmith, CC0 1.0 — https://freesound.org/people/craigsmith/sounds/482814/
- combat/grunt_female_04.ogg — "grunt2.wav", Reitanna, CC0 1.0 — https://freesound.org/people/Reitanna/sounds/242622/
- combat/grunt_female_05.ogg (from Type 3/attack1.wav), combat/grunt_female_06.ogg (from Type 3/attack2.wav), combat/pain_female_01.ogg (from Type 3/damaged1.wav), combat/pain_female_02.ogg (from Type 3/damaged2.wav), combat/pain_female_03.ogg (from Type 3/damaged3.wav), combat/pain_female_04.ogg (from Type 2/damaged1.wav) — "Female RPG Voice Starter Pack", Cici Fyre (cicifyre), CC0 — https://opengameart.org/content/female-rpg-voice-starter-pack
- combat/pain_female_05.ogg — "female-hurt-2.wav", birdOfTheNorth, CC0 1.0 — https://freesound.org/people/birdOfTheNorth/sounds/577969/
- combat/pain_female_06.ogg — "Woman getting pain", Guinamun, CC0 1.0 — https://freesound.org/people/Guinamun/sounds/796094/
- combat/death_female_01.ogg (from female_hurt_grunts_groans_1.ogg), combat/death_female_02.ogg (from female_hurt_grunts_groans_1.ogg), combat/death_female_03.ogg (from female_hurt_grunts_groans_1.ogg), combat/death_female_04.ogg (from female_hurt_grunts_groans_1.ogg) — "Female Hurt Grunts & Groans", AuraVoice (nocturnalvanguard), CC0 — https://opengameart.org/content/female-hurt-grunts-groans
- combat/death_female_05.ogg, combat/death_female_06.ogg — "WomansFinalGasps", Soundjougi, CC0 1.0 — https://freesound.org/people/Soundjougi/sounds/826716/
- combat/scream_male_01.ogg, combat/scream_male_02.ogg, combat/scream_male_03.ogg — "human male scream multi", JohnsonBrandEditing, CC0 1.0 — https://freesound.org/people/JohnsonBrandEditing/sounds/173944/
- combat/scream_male_04.ogg — "human male scream 5", JohnsonBrandEditing, CC0 1.0 — https://freesound.org/people/JohnsonBrandEditing/sounds/243382/
- combat/scream_male_05.ogg — "Wounded man scream", joseppujol, CC0 1.0 — https://freesound.org/people/joseppujol/sounds/221544/
- combat/scream_male_06.ogg — "A single scream of a young male", akridiy, CC0 1.0 — https://freesound.org/people/akridiy/sounds/759458/
- combat/scream_female_01.ogg (from screams_0.ogg), combat/scream_female_02.ogg (from screams_0.ogg) — "Female high-pitched scream SFX", wuxiascrub, CC0 — https://opengameart.org/content/female-high-pitched-scream-sfx
- combat/scream_female_03.ogg — "Scream, female x2", peridactyloptrix, CC0 1.0 — https://freesound.org/people/peridactyloptrix/sounds/208893/
- combat/scream_female_04.ogg — "Female Scream.wav", CalGre, CC0 1.0 — https://freesound.org/people/CalGre/sounds/467126/
- combat/scream_female_05.ogg — "Woman Scream", courtneyeck, CC0 1.0 — https://freesound.org/people/courtneyeck/sounds/673306/
- combat/scream_female_06.ogg — "Female Scream", IENBA, CC0 1.0 — https://freesound.org/people/IENBA/sounds/850699/

### ambience
# Ambience / IR audio credits

All files in `public/assets/audio/ambience/` were processed (trimmed, looped, filtered, level-normalised, re-encoded to Ogg Opus 48 kHz) from the sources below. Freesound sources are CC0 (licence verified on each sound page); Wikimedia Commons licences as listed.

- ambience/ac_hum_01.ogg — "Household Air Conditioner Window Mounted 02.wav", abhisheky948, CC0 1.0 — https://freesound.org/people/abhisheky948/sounds/625419/ (20 s mono seamless loop)
- ambience/ac_hum_02.ogg — "Machines, HVAC, AC, air-condition, close, rumble, hum, vibrate, apartment, on, off", Oldome, CC0 1.0 — https://freesound.org/people/Oldome/sounds/864882/ (20 s mono seamless loop)
- ambience/ac_hum_03.ogg — "SFX-AC,Air Conditioner Hum", soundandmelodies, CC0 1.0 — https://freesound.org/people/soundandmelodies/sounds/776264/ (20 s mono seamless loop)
- ambience/airplane_01.ogg — "Small-Jet-Flyover.wav", rickbuzzin, CC0 1.0 — https://freesound.org/people/rickbuzzin/sounds/131315/ (trimmed, faded, mono)
- ambience/airplane_02.ogg — "Jet landing flyover.wav", tbaucom, CC0 1.0 — https://freesound.org/people/tbaucom/sounds/648468/ (trimmed, faded, mono)
- ambience/airplane_03.ogg — "Airplane Flyby while Landing", Kinoton, CC0 1.0 — https://freesound.org/people/Kinoton/sounds/383068/ (40 s around closest approach, faded, mono)
- ambience/bed_beach_01.ogg — "Morning Surf at Boracay, Philippines.wav", nervousneal, CC0 1.0 — https://freesound.org/people/nervousneal/sounds/341854/ (40 s seamless loop, HP 30 Hz, level-normalised)
- ambience/bed_beach_02.ogg — "Ocean waves white noisy BAHAMAS 180520.wav", TRP, CC0 1.0 — https://freesound.org/people/TRP/sounds/573179/ (36 s seamless loop, HP 30 Hz, level-normalised)
- ambience/bed_crowd_01.ogg — "Large Crowd Ambience 2", deleted_user_7146007, CC0 1.0 — https://freesound.org/people/deleted_user_7146007/sounds/383769/ (30 s seamless loop, pseudo-stereo from two offsets of the mono source, level-normalised)
- ambience/bed_downtown_01.ogg — "traffic city heavy close downtown Montreal, Canada.flac", kyles, CC0 1.0 — https://freesound.org/people/kyles/sounds/637894/ (40 s seamless loop, level-normalised)
- ambience/bed_downtown_02.ogg — "Heavy City Traffic during Rush Hour", christos71, CC0 1.0 — https://freesound.org/people/christos71/sounds/807727/ (36 s seamless loop, level-normalised)
- ambience/bed_frogs_01.ogg — "Frogs at Night - Lots of Them.wav", Traviow, CC0 1.0 — https://freesound.org/people/Traviow/sounds/687212/ (40 s seamless loop, level-normalised)
- ambience/bed_frogs_02.ogg — "Lush night atmosphere frogs Hotel Caribe Colombia", wielkimi, CC0 1.0 — https://freesound.org/people/wielkimi/sounds/456910/ (30 s seamless loop, pseudo-stereo from two offsets, level-normalised)
- ambience/bed_interior_shop_01.ogg — "Room_Tone_Ambience_Medium_Control_Low_Hum.wav", gchase, CC0 1.0 — https://freesound.org/people/gchase/sounds/144046/ (30 s seamless loop, level-normalised)
- ambience/bed_night_crickets_01.ogg — "Crickets At Night - Raw sound", Defelozedd94, CC0 1.0 — https://freesound.org/people/Defelozedd94/sounds/522299/ (40 s seamless loop, level-normalised)
- ambience/bed_night_crickets_02.ogg — "Summer Night on Suburban Street with Crickets (binaural)", hargissssound, CC0 1.0 — https://freesound.org/people/hargissssound/sounds/319370/ (40 s seamless loop, level-normalised)
- ambience/bed_park_day_01.ogg — "Bird Park Ambience ", nick121087, CC0 1.0 — https://freesound.org/people/nick121087/sounds/234315/ (40 s seamless loop, level-normalised)
- ambience/bed_port_01.ogg — "Ship Shipyard Harbour", henner1964, CC0 1.0 — https://freesound.org/people/henner1964/sounds/699976/ (36 s seamless loop, level-normalised)
- ambience/bed_port_02.ogg — "Baltimore Harbor with Distant Industrial Ambience", flood-mix, CC0 1.0 — https://freesound.org/people/flood-mix/sounds/413334/ (36 s seamless loop, level-normalised)
- ambience/bed_port_03.ogg — "harbor-ambiance.WAV", L.Finck, CC0 1.0 — https://freesound.org/people/L.Finck/sounds/636556/ (36 s seamless loop, level-normalised)
- ambience/bed_rain_01.ogg — "AMB_Ext_Rain_Residential_001.wav", conleec, CC0 1.0 — https://freesound.org/people/conleec/sounds/149241/ (30 s seamless loop, pseudo-stereo from two offsets, level-normalised)
- ambience/bed_rain_02.ogg — "Forest cabin summer rain 1", giddster, CC0 1.0 — https://freesound.org/people/giddster/sounds/719062/ (36 s seamless loop, level-normalised)
- ambience/bed_residential_01.ogg — "Spring_Day_Suburb_AMB_EXT.wav", mshahen, CC0 1.0 — https://freesound.org/people/mshahen/sounds/614273/ (40 s seamless loop, level-normalised)
- ambience/bed_residential_02.ogg — "AMB_Ext_Residential_Day_Stereo_001.wav", conleec, CC0 1.0 — https://freesound.org/people/conleec/sounds/149936/ (36 s seamless loop, level-normalised)
- ambience/bed_underwater_01.ogg — "Sea waves underwater, back and forth, close to the rocks with water bubbles", felix.blume, CC0 1.0 — https://freesound.org/people/felix.blume/sounds/705058/ (20 s seamless loop, pseudo-stereo from two offsets, level-normalised)
- ambience/bed_underwater_02.ogg — "Underwater [Loop] AMB.wav", DCSFX, CC0 1.0 — https://freesound.org/people/DCSFX/sounds/366159/ (30 s seamless loop, level-normalised)
- ambience/bed_wind_coast_01.ogg — "Windy clifftop", richwise, CC0 1.0 — https://freesound.org/people/richwise/sounds/640562/ (40 s seamless loop, HP 30 Hz, level-normalised)
- ambience/crane_clank_01.ogg — "Loud Bang Crashing Metal Chunk Dropped in Metal Dumpster", qubodup, CC0 1.0 — https://freesound.org/people/qubodup/sounds/859154/ (trimmed, mono)
- ambience/crane_clank_02.ogg, ambience/crane_clank_03.ogg — "Shipping Container Door", georgesavic, CC0 1.0 — https://freesound.org/people/georgesavic/sounds/593468/ (trimmed, mono)
- ambience/crane_clank_04.ogg, ambience/crane_clank_05.ogg, ambience/crane_clank_06.ogg — "giant crane in port of Saint-Nazaire.wav", radio_kiki, CC0 1.0 — https://freesound.org/people/radio_kiki/sounds/631777/ (single clanks cut from crane manoeuvre, mono)
- ambience/distant_horn_01.ogg, ambience/distant_horn_02.ogg — "Car Horn_Irritated driver stuck in traffic.wav", wanaki, CC0 1.0 — https://freesound.org/people/wanaki/sounds/569613/ (single honks cut, LP 5 kHz, mono)
- ambience/distant_horn_03.ogg, ambience/distant_horn_04.ogg — "Car Horn sound", Legnalegna55, CC0 1.0 — https://freesound.org/people/Legnalegna55/sounds/545015/ (cut, LP 5 kHz, mono)
- ambience/distant_horn_05.ogg — "Car Horn Mercury Marquis.mp3", DigPro120, CC0 1.0 — https://freesound.org/people/DigPro120/sounds/558842/ (cut, LP 5 kHz, mono)
- ambience/distant_horn_06.ogg — "120616 Traffic, horns, engines, reverse beeps, truck, NYC.wav", TRP, CC0 1.0 — https://freesound.org/people/TRP/sounds/616589/ (single honk cut from street traffic, mono)
- ambience/distant_music_01.ogg — "Reggaeton groove (105 bpm - 4 bars).wav", c0mp0s3r, CC0 1.0 — https://freesound.org/people/c0mp0s3r/sounds/177422/ (mono, whole 4-bar loop, level-normalised)
- ambience/distant_music_02.ogg — "House loops 121 simple mix down tempo.wav", josefpres, CC0 1.0 — https://freesound.org/people/josefpres/sounds/631580/ (mono, one exact 8-bar period (17.97 s) cut as seamless loop)
- ambience/distant_siren_01.ogg — "Distant Ambulance Siren", brunoboselli, CC0 1.0 — https://freesound.org/people/brunoboselli/sounds/469363/ (trimmed, faded, mono)
- ambience/distant_siren_02.ogg — "Siren distant comes to a stop city Saint John 191003.flac", TRP, CC0 1.0 — https://freesound.org/people/TRP/sounds/574394/ (trimmed, faded, mono)
- ambience/distant_siren_03.ogg, ambience/distant_siren_04.ogg — "siren police north american distant city echo changes behind buildings natural nice +bassy skyline lowcut to taste.flac", kyles, CC0 1.0 — https://freesound.org/people/kyles/sounds/635741/ (split in two, faded, mono)
- ambience/dog_bark_01.ogg, ambience/dog_bark_02.ogg, ambience/dog_bark_03.ogg, ambience/dog_bark_04.ogg, ambience/dog_bark_05.ogg, ambience/dog_bark_06.ogg — "Dog barking", felix.blume, CC0 1.0 — https://freesound.org/people/felix.blume/sounds/832435/ (trimmed, mono, peak-normalised)
- ambience/fountain_01.ogg — "Fountain", vollkornbrot, CC0 1.0 — https://freesound.org/people/vollkornbrot/sounds/423622/ (24 s mono seamless loop)
- ambience/fountain_02.ogg — "Fountain Atmosphere.wav", totalcult, CC0 1.0 — https://freesound.org/people/totalcult/sounds/388706/ (20 s mono seamless loop)
- ambience/gull_01.ogg, ambience/gull_02.ogg, ambience/gull_03.ogg — "Herring Gull 2.wav", Canardo55, CC0 1.0 — https://freesound.org/people/Canardo55/sounds/538015/ (trimmed, faded, mono, peak-normalised)
- ambience/gull_04.ogg, ambience/gull_05.ogg — "Herring Gull 1.wav", Canardo55, CC0 1.0 — https://freesound.org/people/Canardo55/sounds/538016/ (trimmed, faded, mono, peak-normalised)
- ambience/gull_06.ogg — "Seagulls_short.wav", Lydmakeren, CC0 1.0 — https://freesound.org/people/Lydmakeren/sounds/510917/ (trimmed, faded, mono, peak-normalised)
- ambience/helicopter_01.ogg — "200217 Helicopter slow distant pass outside TORONTO.wav", TRP, CC0 1.0 — https://freesound.org/people/TRP/sounds/567106/ (trimmed, faded, mono)
- ambience/helicopter_02.ogg — "Helicopter Flyby", Filmscore, CC0 1.0 — https://freesound.org/people/Filmscore/sounds/825475/ (trimmed, faded, mono)
- ambience/helicopter_03.ogg — "Powerful helicopter sound Bell 407 OK-ALB", bzamecnik, CC0 1.0 — https://freesound.org/people/bzamecnik/sounds/348991/ (trimmed, faded, mono)
- ambience/ir_large_hall.ogg — "Impulsional Response Tànger Building Hall", Hal9000, CC0 1.0 — https://freesound.org/people/Hal9000/sounds/393915/ (trimmed to natural decay, onset at t=0, faded tail, normalised (extracted from deconvolved file))
- ambience/ir_medium_room.ogg — "Balloon Pop In A Youth Club Space (Koskikeskus Nuorisotila Kolo, IR / Impulse Response, 192kHz 32FP)", modusmogulus, CC0 1.0 — https://freesound.org/people/modusmogulus/sounds/843278/ (trimmed to natural decay, onset at t=0, faded tail, normalised (truncated at 2.5 s))
- ambience/ir_small_room.ogg — "Little Basement (iR - Impulse Response).wav", Uzbazur, CC0 1.0 — https://freesound.org/people/Uzbazur/sounds/382908/ (trimmed to natural decay, onset at t=0, faded tail, normalised)
- ambience/ir_stairwell_01.ogg — "Large Stairwell IR", LewisEmmott5, CC0 1.0 — https://freesound.org/people/LewisEmmott5/sounds/732025/ (trimmed to natural decay, onset at t=0, faded tail, normalised (first of two IRs in file))
- ambience/ir_stairwell_02.ogg — "Stairwell impulse response", thesummerblues1984, CC0 1.0 — https://freesound.org/people/thesummerblues1984/sounds/818246/ (trimmed to natural decay, onset at t=0, faded tail, normalised)
- ambience/ir_street_01.ogg — "IR_Residential Area.5-Storey Residential Buildings 2_EM", newlocknew, CC0 1.0 — https://freesound.org/people/newlocknew/sounds/816877/ (trimmed to natural decay, onset at t=0, faded tail, normalised)
- ambience/ir_street_02.ogg — "0.69s BOCA BUS STOP", djericmark, CC0 1.0 — https://freesound.org/people/djericmark/sounds/727073/ (trimmed to natural decay, onset at t=0, faded tail, normalised)
- ambience/ir_street_03.ogg — "IR balloon under-mic - Art exhibit courtyard chimney - (NT5o)", Sadiquecat, CC0 1.0 — https://freesound.org/people/Sadiquecat/sounds/862006/ (trimmed to natural decay, onset at t=0, faded tail, normalised)
- ambience/ir_underpass_01.ogg — "3.46s UNDERPASS REVERB (IR)", djericmark, CC0 1.0 — https://freesound.org/people/djericmark/sounds/730531/ (trimmed to natural decay, onset at t=0, faded tail, normalised)
- ambience/ir_underpass_02.ogg — "4.1s Long Parking Garage IR Reverb", djericmark, CC0 1.0 — https://freesound.org/people/djericmark/sounds/732457/ (trimmed to natural decay, onset at t=0, faded tail, normalised)
- ambience/parrot_01.ogg, ambience/parrot_02.ogg, ambience/parrot_03.ogg — "Parrots perroquets.ogg", aldor, Public domain — https://commons.wikimedia.org/wiki/File:Parrots_perroquets.ogg (trimmed, mono, HP 300 Hz)
- ambience/parrot_04.ogg, ambience/parrot_05.ogg — "Halsbandsittich.ogg", ChocoBoy (own work), CC0 — https://commons.wikimedia.org/wiki/File:Halsbandsittich.ogg (trimmed, mono, HP 300 Hz)
- ambience/parrot_06.ogg — "Parrots singing in the forest", felix.blume, CC0 1.0 — https://freesound.org/people/felix.blume/sounds/414147/ (trimmed, mono, HP 300 Hz)
- ambience/reverse_beep_01.ogg — "Back Up BEEP Only", Bon_Vivant_Pictures, CC0 1.0 — https://freesound.org/people/Bon_Vivant_Pictures/sounds/449081/ (trimmed, mono)
- ambience/reverse_beep_02.ogg, ambience/reverse_beep_03.ogg, ambience/reverse_beep_04.ogg — "200505 Reversing truck beeps, alley, 6am.wav", TRP, CC0 1.0 — https://freesound.org/people/TRP/sounds/567294/ (5 s beep runs cut, mono)
- ambience/ship_horn_01.ogg — "Ship Horn - Fog Horn - Cruise Ship Grand Princess", coalcon, CC0 1.0 — https://freesound.org/people/coalcon/sounds/636075/ (trimmed, mono)
- ambience/ship_horn_02.ogg, ambience/ship_horn_03.ogg — "P&O Arcadia Ships Horn - Evening Departure from Cozumel. Mexico.wav", T David Pattison, CC0 1.0 — https://freesound.org/people/T%20David%20Pattison/sounds/208891/ (trimmed, mono)
- ambience/ship_horn_04.ogg, ambience/ship_horn_05.ogg — "Ship Horn.mp3", Grotelue, CC0 1.0 — https://freesound.org/people/Grotelue/sounds/64601/ (trimmed, mono)
- ambience/ship_horn_06.ogg — "Cruise ship Albatros ship horn.ogg", Tvabutzku1234, CC0 — https://commons.wikimedia.org/wiki/File:Cruise_ship_Albatros_ship_horn.ogg (trimmed, mono)
- ambience/songbird_01.ogg, ambience/songbird_02.ogg, ambience/songbird_03.ogg, ambience/songbird_04.ogg — "Florida Mockingbird in my backyard", AnthonyChan0, CC0 1.0 — https://freesound.org/people/AnthonyChan0/sounds/177956/ (trimmed, mono, HP 600 Hz)
- ambience/songbird_05.ogg — "Northern Cardinal Closeup", itinerantmonk108, CC0 1.0 — https://freesound.org/people/itinerantmonk108/sounds/737543/ (trimmed, mono, HP 600 Hz)
- ambience/songbird_06.ogg — "Northern Cardinal.wav", itinerantmonk108, CC0 1.0 — https://freesound.org/people/itinerantmonk108/sounds/640674/ (trimmed, mono, HP 600 Hz)
- ambience/thunder_01.ogg — "thunder 5 dry.wav", elmoustachio, CC0 1.0 — https://freesound.org/people/elmoustachio/sounds/476739/ (trimmed, faded, mono)
- ambience/thunder_02.ogg — "Thunder 12", LukaCafuka, CC0 1.0 — https://freesound.org/people/LukaCafuka/sounds/795412/ (trimmed, faded, mono)
- ambience/thunder_03.ogg — "Short_Thunder_Mid.wav", SholeColtis, CC0 1.0 — https://freesound.org/people/SholeColtis/sounds/683421/ (trimmed, faded, mono)

### Audio wave 4b — music & mix (AUDIO agent)
- Radio stations / club / boombox / car-radio / store / distant-party music ("Solana FM 98.1", "Ritmo 104.5", "Neon 88.7", "Biscayne 101.3", "Bay Chill 1270 AM", "Club 124"): ORIGINAL procedural compositions generated at runtime in `src/core/audio.js` (WebAudio OfflineAudioContext, no samples, no existing songs).
- Vehicle sample loudness normalised in-place (`norm` / `levelDb` fields in `public/assets/audio/vehicles/index.json`); no new downloaded assets.

## City prop surface atlas (CITY agent)
`public/assets/city/tex/props_{color,normal,rough}.jpg` are packed (512 px cells) from these CC0 materials by ambientCG (https://ambientcg.com, CC0 1.0):
PaintedMetal004, Metal032, Rust004, Wood066, Concrete034, Plaster001 (1K-JPG).

### Audio — ped voices & venue ambience (AUDIO agent): public/assets/audio/{voices,venues}/ — all freesound.org CC0 (licence checked per sound page)
# Voices & venues audio credits

All files in `public/assets/audio/voices/` and `public/assets/audio/venues/` are real recordings from freesound.org, each licensed **Creative Commons 0 (CC0 1.0)** — licence confirmed on every sound page before download. Edits: mono (one-shots) / stereo (beds), trimmed (leading silence removed, onset within ~5 ms), DC removed, high-passed, tails shortened with fades, multi-take recordings sliced, peak-normalised to about -1.5 dBFS (one-shots), encoded Ogg Opus 48 kHz (64 kb/s one-shots, 96 kb/s stereo beds). Beds are seamless loops (2 s equal-power crossfade, 1.5 s for fridge_hum) mixed from the listed sources and normalised to -23 dBFS RMS; bed_bar_chatter also has a few glass clinks mixed in.

- voices/hey_male_01.ogg — "Oi.wav", rhink, CC0 1.0 — https://freesound.org/people/rhink/sounds/245867/
- voices/hey_male_02.ogg — "Oi.wav", Sami_Kullström, CC0 1.0 — https://freesound.org/people/Sami_Kullstr%C3%B6m/sounds/585037/
- voices/hey_male_03.ogg — "Sadiquecat MKE600 - Greetings - Hey", Sadiquecat, CC0 1.0 — https://freesound.org/people/Sadiquecat/sounds/818146/
- voices/hey_male_04.ogg — "Heyy.mp3", JPBILLINGSLEYJR, CC0 1.0 — https://freesound.org/people/JPBILLINGSLEYJR/sounds/476542/
- voices/hey_male_05.ogg — "Male_Heyyy_01", Artmasterrich, CC0 1.0 — https://freesound.org/people/Artmasterrich/sounds/345431/
- voices/hey_male_06.ogg — "HEY VERY LOW 4.WAV", metrostock99, CC0 1.0 — https://freesound.org/people/metrostock99/sounds/345083/
- voices/hey_male_07.ogg, voices/hey_male_08.ogg — "Voice_Man_hey_calling_far_away_shout.wav", ValentinPetiteau, CC0 1.0 — https://freesound.org/people/ValentinPetiteau/sounds/557375/
- voices/hey_female_01.ogg — "Female Voc txt_ Hey 2.wav", owstu, CC0 1.0 — https://freesound.org/people/owstu/sounds/639864/
- voices/hey_female_02.ogg — "hey.mp3", pinko2021, CC0 1.0 — https://freesound.org/people/pinko2021/sounds/568608/
- voices/hey_female_03.ogg — "japanese - hey.wav", Reitanna, CC0 1.0 — https://freesound.org/people/Reitanna/sounds/235019/
- voices/hey_female_04.ogg — "japanese - hey2.wav", Reitanna, CC0 1.0 — https://freesound.org/people/Reitanna/sounds/235020/
- voices/hey_female_05.ogg — "Hey.mp3", Roses1401, CC0 1.0 — https://freesound.org/people/Roses1401/sounds/432241/
- voices/hey_female_06.ogg — "EarlyFiles-TSR-Yell-Female Yell 2-Single Yell-Oh", CAT-FOX_ALEX, CC0 1.0 — https://freesound.org/people/CAT-FOX_ALEX/sounds/852535/
- voices/hum_male_01.ogg — "Voice Male humming - Doubting", bolkmar, CC0 1.0 — https://freesound.org/people/bolkmar/sounds/469605/
- voices/hum_male_02.ogg — "approving hm.wav", trimono, CC0 1.0 — https://freesound.org/people/trimono/sounds/519112/
- voices/hum_male_03.ogg — "OneHmm-question.wav", esperar, CC0 1.0 — https://freesound.org/people/esperar/sounds/170779/
- voices/hum_male_04.ogg, voices/hum_male_05.ogg, voices/hum_male_06.ogg — "Guy saying mmhmm *5 takes*", NicolasLikesThisWebsite496, CC0 1.0 — https://freesound.org/people/NicolasLikesThisWebsite496/sounds/806888/
- voices/hum_male_07.ogg — "Hmm RTS Select Male NPC", VSE00, CC0 1.0 — https://freesound.org/people/VSE00/sounds/867879/
- voices/hum_male_08.ogg — "Hmm reflexion male voice thinking", daalvinz, CC0 1.0 — https://freesound.org/people/daalvinz/sounds/394231/
- voices/hum_female_01.ogg, voices/hum_female_02.ogg, voices/hum_female_03.ogg, voices/hum_female_04.ogg — "Hmms various 2.wav", esperar, CC0 1.0 — https://freesound.org/people/esperar/sounds/170766/
- voices/hum_female_05.ogg, voices/hum_female_06.ogg — "Hmms various 1.wav", esperar, CC0 1.0 — https://freesound.org/people/esperar/sounds/170767/
- voices/hum_female_07.ogg — "hmms.wav", sterferny, CC0 1.0 — https://freesound.org/people/sterferny/sounds/337082/
- voices/hum_female_08.ogg — "3 feminine hmm", kanyonwyvern, CC0 1.0 — https://freesound.org/people/kanyonwyvern/sounds/727359/
- voices/laugh_male_01.ogg — "deep laugh chuckle.mp3", hsmith1986, CC0 1.0 — https://freesound.org/people/hsmith1986/sounds/458101/
- voices/laugh_male_02.ogg, voices/laugh_male_03.ogg, voices/laugh_male_04.ogg, voices/laugh_male_05.ogg — "Various Chuckles_Male.mp3", SnowFightStudios, CC0 1.0 — https://freesound.org/people/SnowFightStudios/sounds/643665/
- voices/laugh_male_06.ogg — "LaughM.ogg", egomassive, CC0 1.0 — https://freesound.org/people/egomassive/sounds/536811/
- voices/laugh_male_07.ogg — "Laughing (male)", dastudiospr, CC0 1.0 — https://freesound.org/people/dastudiospr/sounds/529818/
- voices/laugh_male_08.ogg — "Discrete, hearty laugh", danielsilveira321, CC0 1.0 — https://freesound.org/people/danielsilveira321/sounds/191898/
- voices/laugh_female_01.ogg — "small chuckle.wav", Reitanna, CC0 1.0 — https://freesound.org/people/Reitanna/sounds/234950/
- voices/laugh_female_02.ogg — "short - female - laugh - chuckle - giggle -  AIFF 24 bits", amoyssiadis, CC0 1.0 — https://freesound.org/people/amoyssiadis/sounds/397673/
- voices/laugh_female_03.ogg — "Girl Chuckle.wav", BlueSiren, CC0 1.0 — https://freesound.org/people/BlueSiren/sounds/377742/
- voices/laugh_female_04.ogg — "laugh chuckle thing.wav", Reitanna, CC0 1.0 — https://freesound.org/people/Reitanna/sounds/242686/
- voices/laugh_female_05.ogg, voices/laugh_female_06.ogg — "Female Lines Laughing", SnowFightStudios, CC0 1.0 — https://freesound.org/people/SnowFightStudios/sounds/669880/
- voices/laugh_female_07.ogg — "Female laugh (short).aif", thedialogueproject, CC0 1.0 — https://freesound.org/people/thedialogueproject/sounds/565973/
- voices/laugh_female_08.ogg — "Female Burst Laugh.mp3", SugarANDRocks, CC0 1.0 — https://freesound.org/people/SugarANDRocks/sounds/695626/
- voices/gasp_male_01.ogg — "male_gasp.wav", slamaxu, CC0 1.0 — https://freesound.org/people/slamaxu/sounds/509880/
- voices/gasp_male_02.ogg — "Male Gasp 1.wav", jawbutch, CC0 1.0 — https://freesound.org/people/jawbutch/sounds/344407/
- voices/gasp_male_03.ogg — "Male Gasp 4.wav", jawbutch, CC0 1.0 — https://freesound.org/people/jawbutch/sounds/344415/
- voices/gasp_male_04.ogg — "Male Gasp 3.wav", jawbutch, CC0 1.0 — https://freesound.org/people/jawbutch/sounds/344416/
- voices/gasp_male_05.ogg — "Male Gasp 2.wav", jawbutch, CC0 1.0 — https://freesound.org/people/jawbutch/sounds/344417/
- voices/gasp_male_06.ogg — "Gasp Male", bertiehs, CC0 1.0 — https://freesound.org/people/bertiehs/sounds/271245/
- voices/gasp_female_01.ogg — "female_gasp.wav", slamaxu, CC0 1.0 — https://freesound.org/people/slamaxu/sounds/509883/
- voices/gasp_female_02.ogg — "Famale- Gasp.wav", akennedybrewer, CC0 1.0 — https://freesound.org/people/akennedybrewer/sounds/389169/
- voices/gasp_female_03.ogg — "close call gasp.wav", Reitanna, CC0 1.0 — https://freesound.org/people/Reitanna/sounds/253773/
- voices/gasp_female_04.ogg — "Exaggerated Surprised Gasp!", CuboRodante, CC0 1.0 — https://freesound.org/people/CuboRodante/sounds/812418/
- voices/gasp_female_05.ogg — "Female Gasp", kanyonwyvern, CC0 1.0 — https://freesound.org/people/kanyonwyvern/sounds/740310/
- voices/gasp_female_06.ogg — "surprised 'oh!'.wav", Reitanna, CC0 1.0 — https://freesound.org/people/Reitanna/sounds/242677/
- voices/gasp_female_07.ogg, voices/gasp_female_08.ogg — "surprised gasps.wav", Reitanna, CC0 1.0 — https://freesound.org/people/Reitanna/sounds/232472/
- voices/mumble_male_01.ogg — "Human_Male_Mumble_Short_1.wav", SilentStrikeZ, CC0 1.0 — https://freesound.org/people/SilentStrikeZ/sounds/389644/
- voices/mumble_male_02.ogg, voices/mumble_male_03.ogg — "Indistinct deep male mumble", dynamique, CC0 1.0 — https://freesound.org/people/dynamique/sounds/536967/
- voices/mumble_male_04.ogg, voices/mumble_male_05.ogg — "Man Grumbling.wav", KALeigh0218, CC0 1.0 — https://freesound.org/people/KALeigh0218/sounds/655877/
- voices/mumble_male_06.ogg, voices/mumble_male_07.ogg — "Comical Grunts And Mumbles.wav", kayasavas87, CC0 1.0 — https://freesound.org/people/kayasavas87/sounds/70758/
- voices/mumble_female_01.ogg — "18.Muttering_woman.wav", miguelab1998, CC0 1.0 — https://freesound.org/people/miguelab1998/sounds/408594/
- voices/mumble_female_02.ogg, voices/mumble_female_03.ogg, voices/mumble_female_04.ogg, voices/mumble_female_05.ogg, voices/mumble_female_06.ogg, voices/mumble_female_07.ogg, voices/mumble_female_08.ogg — "Female Gibberish", cloyen, CC0 1.0 — https://freesound.org/people/cloyen/sounds/800349/
- voices/grunt_annoyed_male_01.ogg — "ugh (male)", brookmorgan, CC0 1.0 — https://freesound.org/people/brookmorgan/sounds/189565/
- voices/grunt_annoyed_male_02.ogg — "Male Disgusted", kanyonwyvern, CC0 1.0 — https://freesound.org/people/kanyonwyvern/sounds/740303/
- voices/grunt_annoyed_male_03.ogg — "Angry Grunt", Rocotilos, CC0 1.0 — https://freesound.org/people/Rocotilos/sounds/341489/
- voices/grunt_annoyed_male_04.ogg — "Tsk 2", hollandm, CC0 1.0 — https://freesound.org/people/hollandm/sounds/691913/
- voices/grunt_annoyed_male_05.ogg, voices/grunt_annoyed_male_06.ogg — "tsk.aif", brunchik, CC0 1.0 — https://freesound.org/people/brunchik/sounds/401599/
- voices/grunt_annoyed_male_07.ogg — "Sigh_5_Male_Deep", Drkvixn91, CC0 1.0 — https://freesound.org/people/Drkvixn91/sounds/318090/
- voices/grunt_annoyed_male_08.ogg, voices/shout_male_03.ogg, voices/shout_male_04.ogg, voices/shout_male_05.ogg — "Angry frustrated and disappointed - Male - Various Sounds.wav", khenshom, CC0 1.0 — https://freesound.org/people/khenshom/sounds/527737/
- voices/grunt_annoyed_female_01.ogg — "Woman Exasperated Sigh, Breathe Out", monsterthing, CC0 1.0 — https://freesound.org/people/monsterthing/sounds/663651/
- voices/grunt_annoyed_female_02.ogg, voices/grunt_annoyed_female_03.ogg — "AS055237 disdain.flac", SuddenDice, CC0 1.0 — https://freesound.org/people/SuddenDice/sounds/622569/
- voices/grunt_annoyed_female_04.ogg — "Disgusted/angry "Ugh No" female", BlueSiren, CC0 1.0 — https://freesound.org/people/BlueSiren/sounds/377738/
- voices/grunt_annoyed_female_05.ogg — "Female *Sigh* Sound Effect [Voiced By DarkNightPrincess]", DarkNightPrincess, CC0 1.0 — https://freesound.org/people/DarkNightPrincess/sounds/621773/
- voices/grunt_annoyed_female_06.ogg — "angry cough of sorts.wav", Reitanna, CC0 1.0 — https://freesound.org/people/Reitanna/sounds/343885/
- voices/grunt_annoyed_female_07.ogg, voices/grunt_annoyed_female_08.ogg — "humpf tsk tsk.mp3", juror2, CC0 1.0 — https://freesound.org/people/juror2/sounds/196402/
- voices/shout_male_01.ogg — "Yelling Eyoh in Empty Parking Garage", qubodup, CC0 1.0 — https://freesound.org/people/qubodup/sounds/859347/
- voices/shout_male_02.ogg — "Yell EEEH", joseppujol, CC0 1.0 — https://freesound.org/people/joseppujol/sounds/221546/
- voices/shout_male_06.ogg, voices/shout_male_07.ogg — "ShoutingPunches_Male", BaggoNotes, CC0 1.0 — https://freesound.org/people/BaggoNotes/sounds/718967/
- voices/shout_male_08.ogg — "yelling 3", riippumattog, CC0 1.0 — https://freesound.org/people/riippumattog/sounds/844206/
- voices/shout_female_01.ogg — "Shout", Beussa, CC0 1.0 — https://freesound.org/people/Beussa/sounds/740788/
- voices/shout_female_02.ogg — "19-yeard-old Girl Shouting", annatabernero, CC0 1.0 — https://freesound.org/people/annatabernero/sounds/219666/
- voices/shout_female_03.ogg — "VA FR - Mom - Pack rapide - Onomatopées - Cris colère - NT5", Sadiquecat, CC0 1.0 — https://freesound.org/people/Sadiquecat/sounds/874434/
- voices/shout_female_04.ogg — "female_shout_01.wav", slamaxu, CC0 1.0 — https://freesound.org/people/slamaxu/sounds/509882/
- voices/shout_female_05.ogg, voices/shout_female_06.ogg — "Sampli_Ha.wav", BrivaMagda, CC0 1.0 — https://freesound.org/people/BrivaMagda/sounds/671353/
- voices/shout_female_07.ogg — "Woman yelling high pitched 2.wav", EricSueiro, CC0 1.0 — https://freesound.org/people/EricSueiro/sounds/220822/
- voices/drunk_male_01.ogg, voices/drunk_male_02.ogg, voices/drunk_male_03.ogg — "male hiccup", lipalearning, CC0 1.0 — https://freesound.org/people/lipalearning/sounds/428635/
- voices/drunk_male_04.ogg, voices/drunk_male_05.ogg — "drunk mumble", riippumattog, CC0 1.0 — https://freesound.org/people/riippumattog/sounds/842496/
- voices/drunk_male_06.ogg — "burp52.wav", doktoraudio, CC0 1.0 — https://freesound.org/people/doktoraudio/sounds/502274/
- voices/drunk_male_07.ogg — "Hiccup", ceoux, CC0 1.0 — https://freesound.org/people/ceoux/sounds/338196/
- voices/drunk_male_08.ogg — "comedy  hiccup.wav", martian, CC0 1.0 — https://freesound.org/people/martian/sounds/202800/
- voices/drunk_female_01.ogg, voices/drunk_female_02.ogg, voices/drunk_female_03.ogg — "famale hiccup.aif", amoyssiadis, CC0 1.0 — https://freesound.org/people/amoyssiadis/sounds/438902/
- voices/drunk_female_04.ogg — "weird hiccup2.wav", Reitanna, CC0 1.0 — https://freesound.org/people/Reitanna/sounds/344040/
- voices/drunk_female_05.ogg — "weird hiccup.wav", Reitanna, CC0 1.0 — https://freesound.org/people/Reitanna/sounds/344052/
- voices/drunk_female_06.ogg — "burp42.wav", Reitanna, CC0 1.0 — https://freesound.org/people/Reitanna/sounds/323712/
- voices/drunk_female_07.ogg — "Loud burp from woman", pinmemo, CC0 1.0 — https://freesound.org/people/pinmemo/sounds/403350/
- voices/oof_male_01.ogg — "Oof (original)", unfa, CC0 1.0 — https://freesound.org/people/unfa/sounds/719053/
- voices/oof_male_02.ogg — "Sadiquecat MKE600 - Pain - Oof 1", Sadiquecat, CC0 1.0 — https://freesound.org/people/Sadiquecat/sounds/818199/
- voices/oof_male_03.ogg, voices/oof_male_04.ogg — "PunchedNoises.mp3", shelbyshark, CC0 1.0 — https://freesound.org/people/shelbyshark/sounds/444703/
- voices/oof_male_05.ogg, voices/oof_male_06.ogg — "male grunt.wav", lipalearning, CC0 1.0 — https://freesound.org/people/lipalearning/sounds/427972/
- voices/oof_female_01.ogg — "VA FR - Mom - Pack rapide - Onomatopées - Expiration hit - NT5", Sadiquecat, CC0 1.0 — https://freesound.org/people/Sadiquecat/sounds/874437/
- voices/oof_female_02.ogg — "FemaleGrunt1.wav", BranndyBottle, CC0 1.0 — https://freesound.org/people/BranndyBottle/sounds/464675/
- voices/oof_female_03.ogg — "FemaleGrunt2.wav", BranndyBottle, CC0 1.0 — https://freesound.org/people/BranndyBottle/sounds/464674/
- voices/oof_female_04.ogg — "FemaleGrunt3.wav", BranndyBottle, CC0 1.0 — https://freesound.org/people/BranndyBottle/sounds/464673/
- voices/oof_female_05.ogg — "grunt.wav", Reitanna, CC0 1.0 — https://freesound.org/people/Reitanna/sounds/242623/
- voices/oof_female_06.ogg — "EffortNoise.wav", Keskaowl, CC0 1.0 — https://freesound.org/people/Keskaowl/sounds/507730/
- voices/oof_female_07.ogg — "HomemadeOof.wav", LucyTheDev, CC0 1.0 — https://freesound.org/people/LucyTheDev/sounds/438912/
- voices/oof_female_08.ogg — "GruntF.ogg", egomassive, CC0 1.0 — https://freesound.org/people/egomassive/sounds/536750/
- venues/espresso_01.ogg — "180722 Espresso machine long pull.flac", TRP, CC0 1.0 — https://freesound.org/people/TRP/sounds/572430/
- venues/espresso_02.ogg, venues/espresso_03.ogg — "Cappucino coffee machine", mycompasstv, CC0 1.0 — https://freesound.org/people/mycompasstv/sounds/474599/
- venues/espresso_04.ogg, venues/espresso_05.ogg — "Espresso machine.wav", Ohrwurm, CC0 1.0 — https://freesound.org/people/Ohrwurm/sounds/96906/
- venues/espresso_06.ogg — "espresso milk foamer low.WAV", Lynnjamin, CC0 1.0 — https://freesound.org/people/Lynnjamin/sounds/671560/
- venues/bed_bar_chatter_01.ogg, venues/glass_clink_01.ogg, venues/glass_clink_02.ogg, venues/glass_clink_03.ogg, venues/glass_clink_04.ogg, venues/glass_clink_05.ogg — "Drinking Glasses contact (Clink)", EpicWizard, CC0 1.0 — https://freesound.org/people/EpicWizard/sounds/325195/
- venues/bed_bar_chatter_01.ogg, venues/glass_clink_06.ogg — "Glass_Clink.aif", kbnevel, CC0 1.0 — https://freesound.org/people/kbnevel/sounds/119839/
- venues/glass_clink_07.ogg, venues/glass_clink_08.ogg — "Wine Glasses on contact (Clink)", EpicWizard, CC0 1.0 — https://freesound.org/people/EpicWizard/sounds/325194/
- venues/cash_register_01.ogg, venues/cash_register_02.ogg — "old cash register open and close with a bing", clubmydia+, CC0 1.0 — https://freesound.org/people/clubmydia+/sounds/584168/
- venues/cash_register_03.ogg, venues/cash_register_04.ogg — "cash register.wav by cognito perceptu", cognito%20perceptu, CC0 1.0 — https://freesound.org/people/cognito%20perceptu/sounds/83915/
- venues/cash_register_05.ogg — "cash register.mp3", SoundCollectah, CC0 1.0 — https://freesound.org/people/SoundCollectah/sounds/108278/
- venues/cash_register_06.ogg — "cash drawer and receipt.wav", kalisemorrison, CC0 1.0 — https://freesound.org/people/kalisemorrison/sounds/202531/
- venues/door_bell_01.ogg — "shop_door_bell.wav", 3bagbrew, CC0 1.0 — https://freesound.org/people/3bagbrew/sounds/57743/
- venues/door_bell_02.ogg, venues/door_bell_03.ogg — "Shop door bell.wav", 775noise, CC0 1.0 — https://freesound.org/people/775noise/sounds/494565/
- venues/door_bell_04.ogg — "Shop Bell", NachtmahrTV, CC0 1.0 — https://freesound.org/people/NachtmahrTV/sounds/556710/
- venues/door_bell_05.ogg, venues/door_bell_06.ogg — "R04-62-Shop Bell.wav", craigsmith, CC0 1.0 — https://freesound.org/people/craigsmith/sounds/479988/
- venues/door_bell_07.ogg — "Shop_Door_Opens_with_Bell_Rings_SFX", bigspamtonfan69, CC0 1.0 — https://freesound.org/people/bigspamtonfan69/sounds/726253/
- venues/door_bell_08.ogg — "Ryuuzan_shop_door_bell00.wav", ryuuzan, CC0 1.0 — https://freesound.org/people/ryuuzan/sounds/192761/
- venues/bed_kitchen_01.ogg — "restaurant kitchen.wav by cognito perceptu", cognito%20perceptu, CC0 1.0 — https://freesound.org/people/cognito%20perceptu/sounds/162662/
- venues/bed_kitchen_01.ogg — "RESTAURANT KITCHEN IS BUSY.wav", cpark12, CC0 1.0 — https://freesound.org/people/cpark12/sounds/347309/
- venues/bed_cafe_01.ogg — "Bustling Cafe Ambience", Talitha5, CC0 1.0 — https://freesound.org/people/Talitha5/sounds/509950/
- venues/bed_cafe_01.ogg — "MS-STEREO Coffee Shop, 6 People, low chatter, refrigerator,  barista making milk shake, customers entering 3.WAV", AwenAudio, CC0 1.0 — https://freesound.org/people/AwenAudio/sounds/403066/
- venues/bed_bar_chatter_01.ogg — "Bar Crowd in Belgrade", EpicWizard, CC0 1.0 — https://freesound.org/people/EpicWizard/sounds/394290/
- venues/bed_store_01.ogg — "Supermarket-01 (stereo)", meisterleise, CC0 1.0 — https://freesound.org/people/meisterleise/sounds/353258/
- venues/bed_store_01.ogg — "Grocery Store Ambience Checkout Line", deleted_user_7146007, CC0 1.0 — https://freesound.org/people/deleted_user_7146007/sounds/383718/
- venues/fridge_hum_01.ogg — "Refridgerator hum.wav", NHumphrey, CC0 1.0 — https://freesound.org/people/NHumphrey/sounds/200979/

## City plant models (trial only, behind `?plants=q`; not the default look)
- Quaternius, "Bush" (https://poly.pizza/m/ooG6CkLyE8) and "Bush with Flowers" (https://poly.pizza/m/U1ymDy8tbY), CC0 1.0. Stored in `public/assets/city/models/quaternius/`.

## Characters — V2 (CHARACTER track): Nico and the wardrobe
- **MPFB2 2.0.18 / MakeHuman** (https://github.com/makehumancommunity/mpfb2, https://static.makehumancommunity.org/): hm08 base mesh, modelling targets, the 34 expression-unit targets, the `mixamo` rig layout and weights: **CC0** (LICENSE.ASSETS.md). MPFB code is GPL and only runs offline in Blender.
- **MakeHuman system asset pack** (`makehuman_system_assets_cc0.zip`, files.makehumancommunity.org): `young_caucasian_male` skin (painting base only), `eyelashes01`, `teeth_base`, `tongue01`, eye proxy (fitting only): **CC0**.
- Everything else in `public/assets/characters/nico/` and `public/assets/characters/wardrobe/` is original work generated by `src/player/pipeline/*.py`: Nico's face and body design, eye geometry, iris/sclera art, brows, stubble, scalp, pores, masks, the camp shirt, shorts and sneakers, and the four tropical prints (our own palms, monstera, banana leaves and hibiscus).
- Animation clips for Nico still come from the v1 sources listed above (`Soldier.glb`, `Xbot.glb`: Mixamo, via three.js examples). Replacing them with CC0 or procedural clips is open work.


## City look V2 (city-look track): PBR texture library
`public/assets/city/pbr/<name>_{col,nrm,arm}.jpg` (1024 px; albedo, OpenGL normal, packed AO/roughness/metalness) are repacked by `src/world/city/tools/fetch_pbr.py` from these CC0 1.0 texture sets by Poly Haven (https://polyhaven.com/license; source page `https://polyhaven.com/a/<name>`, listed per set in `public/assets/city/pbr/manifest.json`):
aerial_grass_rock, asphalt_02, asphalt_04, asphalt_06, bark_brown_02, bark_willow, blue_plaster_weathered, brick_pavement_02, brown_mud, brown_planks_03, brushed_concrete, ceramic_roof_01, clay_roof_tiles_02, clean_asphalt, coast_sand_01, coast_sand_05, concrete_block_wall, concrete_floor_worn_001, concrete_panels, concrete_pavement, concrete_pavers, concrete_tiles_02, concrete_wall_008, container_side, coral_gravel, coral_stone_wall, corrugated_iron, corrugated_iron_02, cracked_concrete, damp_sand, dirt, exterior_wall_cladding, forest_ground_04, forest_leaves_02, granite_tile, grass_path_2, gravel_concrete, gravel_floor, green_metal_rust, grey_roof_tiles, hangar_concrete_floor, herringbone_pavement, leafy_grass, marble_01, metal_plate, painted_brick, painted_concrete, painted_metal_shutter, painted_plaster_wall, palm_bark, palm_tree_bark, peeling_painted_wall, precast_concrete_wall, rectangular_facade_tiles, red_brick_03, road_damaged, rocky_gravel, rusty_corrugated_iron, rusty_metal_02, rusty_painted_metal, sandy_gravel, sparse_grass, square_tiled_wall, tarred_gravel, terrazzo_tiles, weathered_plank_siding, weathered_planks, white_planks_clean, white_rough_plaster, white_stucco, worn_asphalt, worn_plaster_wall, yellow_plaster.
The interior-mapping room atlas (`src/world/city/rooms.js`) and the facade shader (`src/world/city/facade.js`) are original procedural work, no downloaded assets.

## Design system (DESIGN-SYSTEM track, V2): src/design/
No third-party assets. Every brand, logo, mark, label, sign, print layout and material texture is original and generated in code. Typefaces are referenced by name from the operating system (no font files are distributed).

## Track: nico-house (Nico's Keys stilt house)
All from Poly Haven (https://polyhaven.com), license CC0 1.0. Files in public/assets/setpieces/nicoHouse/.
- Textures (1k/2k JPG, https://polyhaven.com/a/<id>): rough_wood, shell_floor_01, sand_01, grass_path_2, leafy_grass, concrete_wall_008, scuffed_cement, palm_tree_bark, bark_brown_02, plywood, wood_table_worn, wood_floor_worn, old_linoleum_flooring_01, long_white_tiles, kitchen_wood, wood_cabinet_worn_long, rusty_metal_02, rusty_metal_04, rusty_painted_metal, green_metal_rust, denim_fabric, cotton_jersey, terry_cloth, waffle_pique_cotton, fabric_leather_01, wool_boucle, tatami_mat, dirty_carpet, white_planks_clean, corrugated_iron, weathered_planks, coral_stone_wall.
- Derived masks (made by tools/make_masks.py): peel_a.png from wood_peeling_paint_weathered, peel_b.png from weathered_peeling_timber (both Poly Haven CC0); grunge.png and tin_wear.png are procedural.
- Models (glTF 1k, textures downscaled):
  Part 45_carport: downloaded assets (all Poly Haven, CC0 1.0, https://polyhaven.com/license)
  Models (gltf 1k, textures downscaled to 512 px, hand tools / shell / vise to 256 px), stored in public/assets/setpieces/nicoHouse/models/<id>/:
  adjustable_wrench            https://polyhaven.com/a/adjustable_wrench            CC0
  bench_vice_01                https://polyhaven.com/a/bench_vice_01                CC0
  boombox                      https://polyhaven.com/a/boombox                      CC0
  cross_pein_hammer            https://polyhaven.com/a/cross_pein_hammer            CC0
  garden_hose_wall_mounted_01  https://polyhaven.com/a/garden_hose_wall_mounted_01  CC0
  handsaw_wood                 https://polyhaven.com/a/handsaw_wood                 CC0
  lambis_shell                 https://polyhaven.com/a/lambis_shell                 CC0
  life_jacket                  https://polyhaven.com/a/life_jacket                  CC0
  lifebuoy                     https://polyhaven.com/a/lifebuoy                     CC0
  metal_jerrycan               https://polyhaven.com/a/metal_jerrycan               CC0
  metal_toolbox                https://polyhaven.com/a/metal_toolbox                CC0
  metal_trash_can              https://polyhaven.com/a/metal_trash_can              CC0
  old_tyre                     https://polyhaven.com/a/old_tyre                     CC0
  plastic_crate_01             https://polyhaven.com/a/plastic_crate_01             CC0
  plastic_jerrycan             https://polyhaven.com/a/plastic_jerrycan             CC0
  plastic_monobloc_chair_01    https://polyhaven.com/a/plastic_monobloc_chair_01    CC0
  pliers                       https://polyhaven.com/a/pliers                       CC0
  rusted_spade_01              https://polyhaven.com/a/rusted_spade_01              CC0
  screwdrivers_02              https://polyhaven.com/a/screwdrivers_02              CC0
  watering_can_metal_01        https://polyhaven.com/a/watering_can_metal_01        CC0
  wooden_crate_02              https://polyhaven.com/a/wooden_crate_02              CC0
  Files were fetched through https://api.polyhaven.com/files/<id> (gltf, 1k).

## Vegetation track (palms, shrubs, wild plants)
- No third-party assets. Every bark, leaf, flower, moss and litter texture (albedo, normal, roughness) is generated procedurally in code (`src/world/vegetation/textures.js`).

## Audio clean-up (audio-clean track)
- No new sources. Re-cuts from sources already credited above: `vehicles/v12_idle.ogg` (cheesepuff, "Lambo idle and rev.mp3", CC0, https://freesound.org/people/cheesepuff/sounds/112075/) and `combat/flyby_01..04.ogg` (craigsmith, CC0, https://freesound.org/people/craigsmith/sounds/675663/ and /675948/).
- Dropped from use (files kept, removed from index.json): `ambience/distant_horn_06.ogg`, `ambience/ship_horn_05.ogg`, `vehicles/ignition_02.ogg` (voice-like detector hits).

## Radio and club music (audio-clean track, v2.1): public/assets/audio/music/
All songs by Kevin MacLeod (incompetech.com), licensed under Creative Commons: By Attribution 4.0 (CC BY 4.0), https://creativecommons.org/licenses/by/4.0/ . Loudness-normalized to -16 LUFS and re-encoded to Ogg Opus 96 kbps; otherwise unchanged. Station names are ours.
- **Brisa 98.4** (Latin and tropical):
  - "Samba Isobel" Kevin MacLeod (incompetech.com), CC BY 4.0 — https://incompetech.com/music/royalty-free/mp3-royaltyfree/Samba%20Isobel.mp3 → music/latin/samba_isobel.ogg
  - "Bossa Antigua" Kevin MacLeod (incompetech.com), CC BY 4.0 — https://incompetech.com/music/royalty-free/mp3-royaltyfree/Bossa%20Antigua.mp3 → music/latin/bossa_antigua.ogg
  - "Pamgaea" Kevin MacLeod (incompetech.com), CC BY 4.0 — https://incompetech.com/music/royalty-free/mp3-royaltyfree/Pamgaea.mp3 → music/latin/pamgaea.ogg
  - "Latin Industries" Kevin MacLeod (incompetech.com), CC BY 4.0 — https://incompetech.com/music/royalty-free/mp3-royaltyfree/Latin%20Industries.mp3 → music/latin/latin_industries.ogg
  - "Tango de Manzana" Kevin MacLeod (incompetech.com), CC BY 4.0 — https://incompetech.com/music/royalty-free/mp3-royaltyfree/Tango%20de%20Manzana.mp3 → music/latin/tango_de_manzana.ogg
  - "Island Meet and Greet" Kevin MacLeod (incompetech.com), CC BY 4.0 — https://incompetech.com/music/royalty-free/mp3-royaltyfree/Island%20Meet%20and%20Greet.mp3 → music/latin/island_meet_and_greet.ogg
  - "Equatorial Complex" Kevin MacLeod (incompetech.com), CC BY 4.0 — https://incompetech.com/music/royalty-free/mp3-royaltyfree/Equatorial%20Complex.mp3 → music/latin/equatorial_complex.ogg
  - "Mariachi Snooze" Kevin MacLeod (incompetech.com), CC BY 4.0 — https://incompetech.com/music/royalty-free/mp3-royaltyfree/Mariachi%20Snooze.mp3 → music/latin/mariachi_snooze.ogg
- **Neon Coast 101.9** (Synthwave and retro electro):
  - "Voxel Revolution" Kevin MacLeod (incompetech.com), CC BY 4.0 — https://incompetech.com/music/royalty-free/mp3-royaltyfree/Voxel%20Revolution.mp3 → music/neon/voxel_revolution.ogg
  - "Cyborg Ninja" Kevin MacLeod (incompetech.com), CC BY 4.0 — https://incompetech.com/music/royalty-free/mp3-royaltyfree/Cyborg%20Ninja.mp3 → music/neon/cyborg_ninja.ogg
  - "Stringed Disco" Kevin MacLeod (incompetech.com), CC BY 4.0 — https://incompetech.com/music/royalty-free/mp3-royaltyfree/Stringed%20Disco.mp3 → music/neon/stringed_disco.ogg
  - "Disco Medusae" Kevin MacLeod (incompetech.com), CC BY 4.0 — https://incompetech.com/music/royalty-free/mp3-royaltyfree/Disco%20Medusae.mp3 → music/neon/disco_medusae.ogg
  - "Raving Energy" Kevin MacLeod (incompetech.com), CC BY 4.0 — https://incompetech.com/music/royalty-free/mp3-royaltyfree/Raving%20Energy.mp3 → music/neon/raving_energy.ogg
  - "Hyperfun" Kevin MacLeod (incompetech.com), CC BY 4.0 — https://incompetech.com/music/royalty-free/mp3-royaltyfree/Hyperfun.mp3 → music/neon/hyperfun.ogg
  - "Ouroboros" Kevin MacLeod (incompetech.com), CC BY 4.0 — https://incompetech.com/music/royalty-free/mp3-royaltyfree/Ouroboros.mp3 → music/neon/ouroboros.ogg
  - "Chase Pulse" Kevin MacLeod (incompetech.com), CC BY 4.0 — https://incompetech.com/music/royalty-free/mp3-royaltyfree/Chase%20Pulse.mp3 → music/neon/chase_pulse.ogg
  - "Electro Sketch" Kevin MacLeod (incompetech.com), CC BY 4.0 — https://incompetech.com/music/royalty-free/mp3-royaltyfree/Electro%20Sketch.mp3 → music/neon/electro_sketch.ogg
- **Low Tide 89.3** (Chill beats and funk):
  - "Werq" Kevin MacLeod (incompetech.com), CC BY 4.0 — https://incompetech.com/music/royalty-free/mp3-royaltyfree/Werq.mp3 → music/lowtide/werq.ogg
  - "Funkorama" Kevin MacLeod (incompetech.com), CC BY 4.0 — https://incompetech.com/music/royalty-free/mp3-royaltyfree/Funkorama.mp3 → music/lowtide/funkorama.ogg
  - "Bass Walker" Kevin MacLeod (incompetech.com), CC BY 4.0 — https://incompetech.com/music/royalty-free/mp3-royaltyfree/Bass%20Walker.mp3 → music/lowtide/bass_walker.ogg
  - "Backed Vibes Clean" Kevin MacLeod (incompetech.com), CC BY 4.0 — https://incompetech.com/music/royalty-free/mp3-royaltyfree/Backed%20Vibes%20Clean.mp3 → music/lowtide/backed_vibes_clean.ogg
  - "Hep Cats" Kevin MacLeod (incompetech.com), CC BY 4.0 — https://incompetech.com/music/royalty-free/mp3-royaltyfree/Hep%20Cats.mp3 → music/lowtide/hep_cats.ogg
  - "Chill Wave" Kevin MacLeod (incompetech.com), CC BY 4.0 — https://incompetech.com/music/royalty-free/mp3-royaltyfree/Chill%20Wave.mp3 → music/lowtide/chill_wave.ogg
  - "Dream Culture" Kevin MacLeod (incompetech.com), CC BY 4.0 — https://incompetech.com/music/royalty-free/mp3-royaltyfree/Dream%20Culture.mp3 → music/lowtide/dream_culture.ogg
  - "Groove Grove" Kevin MacLeod (incompetech.com), CC BY 4.0 — https://incompetech.com/music/royalty-free/mp3-royaltyfree/Groove%20Grove.mp3 → music/lowtide/groove_grove.ogg
  - "Cool Vibes" Kevin MacLeod (incompetech.com), CC BY 4.0 — https://incompetech.com/music/royalty-free/mp3-royaltyfree/Cool%20Vibes.mp3 → music/lowtide/cool_vibes.ogg

## Houses — V2 (houses track): generated residential houses
- `src/world/setpieces/houses/` uses no new asset files. It reuses the Nico house texture sets already credited above (Poly Haven, CC0: rough_wood, concrete_wall_008, coral_stone_wall, scuffed_cement, corrugated_iron, rusty_metal, grunge / peel / tin wear maps) and `assets/env/waternormals.jpg`.
- Shingles, chain-link, insect screen, breeze block and house-number digits are drawn at runtime on canvases (original work).

## Port Solana theme (custom)
- `public/assets/audio/music/theme/port_solana_theme.aac`: original theme written for this game by a friend of the project owner, used with permission.
- `public/assets/audio/stingers/job_passed.ogg`: a 10.5 s cut of that theme starting on its drop (9.90 s), used for the "Job Passed" moment.

## Fonts
- Archivo Black (Omnibus-Type), SIL Open Font License 1.1: `public/assets/fonts/ArchivoBlack-Regular.ttf`, license in `public/assets/fonts/OFL-ArchivoBlack.txt`. Now the UI font everywhere.

## Club DJ music (audio-clean track): public/assets/audio/music/club_licensed/ (git-ignored, local build only)
Epidemic Sound, licensed by the project owner, local build only. These files are never committed or published; a fresh clone falls back to the CC BY radio stations above. Originals kept in club_licensed/originals/; short-named copies and the DJ analysis made by tools/v2/sync-club-songs.mjs.
- "Club Song 1 - Fast:Dark.mp3.mp3" (Fast, Dark; 130 BPM, D minor) — Epidemic Sound, licensed by the project owner, local build only → music/club_licensed/club_song_1_fast_dark.mp3
- "Club Song 2 - Dark:Grimey.mp3" (Dark, Grimey; 130 BPM, A minor) — Epidemic Sound, licensed by the project owner, local build only → music/club_licensed/club_song_2_dark_grimey.mp3
- "Club Song 3 - Deep:Euphoric.mp3.mp3" (Deep, Euphoric; 130 BPM, A minor) — Epidemic Sound, licensed by the project owner, local build only → music/club_licensed/club_song_3_deep_euphoric.mp3
- "Club Song 4 - Groovy:Deep.mp3" (Groovy, Deep; 128 BPM, A# major) — Epidemic Sound, licensed by the project owner, local build only → music/club_licensed/club_song_4_groovy_deep.mp3
- "Club Song 5 - Deep:Modern.mp3" (Deep, Modern; 126 BPM, B minor) — Epidemic Sound, licensed by the project owner, local build only → music/club_licensed/club_song_5_deep_modern.mp3
- "Club Song 6 - Funky:Fun.mp3" (Funky, Fun; 128 BPM, C# minor) — Epidemic Sound, licensed by the project owner, local build only → music/club_licensed/club_song_6_funky_fun.mp3
- "Club Song 7 - Intense:Deep:Electric.mp3" (Intense, Deep, Electric; 138 BPM, B minor) — Epidemic Sound, licensed by the project owner, local build only → music/club_licensed/club_song_7_intense_deep_electric.mp3
- "Club Song 8 - Deep:Simple.mp3" (Deep, Simple; 128 BPM, A minor) — Epidemic Sound, licensed by the project owner, local build only → music/club_licensed/club_song_8_deep_simple.mp3
- "Club Song 9 - Simple:Disco.mp3" (Simple, Disco; 128 BPM, A minor) — Epidemic Sound, licensed by the project owner, local build only → music/club_licensed/club_song_9_simple_disco.mp3
- "Club Song 10 - Dark:EDM.mp3" (Dark, Edm; 128 BPM, F major) — Epidemic Sound, licensed by the project owner, local build only → music/club_licensed/club_song_10_dark_edm.mp3
- "Club Song 11 - Hard:Dubstep.mp3" (Hard, Dubstep; 127 BPM, A minor) — Epidemic Sound, licensed by the project owner, local build only → music/club_licensed/club_song_11_hard_dubstep.mp3


## Radio stations on the owner's songs (world/audio track, Nov 20): public/assets/audio/music/user/
Radio copies of the project owner's own songs, loudness-normalized to -16 LUFS (-1.5 dBTP) and re-encoded to Ogg Opus 96 kbps
by `tools/v2/radio/encode_user_songs.sh`; stations in `music/index.json` built by `tools/v2/radio/build_stations.py`.
The owner's license covers web use. Station names (Pulse 104.7, Deep Water 96.1, Brisa 98.4, Neon Coast 101.9, Low Tide 89.3) are ours.
- Club Songs 1-11 (the club DJ songs above), Epidemic Sound, licensed by the project owner → music/user/club_song_*.ogg (Pulse 104.7, Deep Water 96.1, Neon Coast 101.9)
- "Sleepwalking (Instrumental Version)" Mindme, Epidemic Sound, licensed by the project owner (also the loading-screen music) → music/user/mindme_sleepwalking.ogg (Low Tide 89.3)
- "Do You Really Wanna Be in Love (Instrumental Version)" Frigga, Epidemic Sound, licensed by the project owner (also the arrival cutscene music) → music/user/frigga_do_you_really_wanna_be_in_love.ogg (Brisa 98.4)
- "Port Solana Theme", written for the game by a friend of the project owner, used with permission → music/user/port_solana_theme.ogg (Neon Coast 101.9)
- The two new stations also play some of the Kevin MacLeod tracks credited above (Chase Pulse, Cyborg Ninja, Chill Wave, Dream Culture).

## Story score (music supervisor, Nov 20 night): public/assets/audio/music/cutscene/, public/assets/audio/music/score/
Cut from the project owner's music library, Artlist and Epidemic Sound subscriptions, licensed by the project owner (the
source of each file confirmed by its own tags: "Epidemic Sound" copyright / "Art-list" album artist). Cut, faded and
normalized to -16 LUFS by `tools/v2/music/build_score.py`, played by `src/audio/score.v2.js`; where each plays:
`docs/v2/reports/music_nov20.md`.
- "Nightwaves" Heath Cantu, Epidemic Sound, licensed by the project owner → cutscene/open_street.ogg
- "On a Knife-Edge" Semo, Artlist, licensed by the project owner → cutscene/robbery.ogg
- "MYSTERY" Anomy5, Artlist, licensed by the project owner → cutscene/chase.ogg
- "Dismantle" Peter Sandberg, Epidemic Sound, licensed by the project owner → cutscene/arrest.ogg
- "When the Sunrise" Yehezkel Raz, Artlist, licensed by the project owner → cutscene/counselor2.ogg
- "Vice City" Ben Elson, Epidemic Sound, licensed by the project owner → cutscene/smuggle.ogg
- "Humid" Timothy Infinite, Epidemic Sound, licensed by the project owner → cutscene/bales.ogg
- "Following On" Brendon Moeller, Epidemic Sound, licensed by the project owner → cutscene/glades.ogg
- "Mars Adventure" Brendon Moeller, Epidemic Sound, licensed by the project owner → cutscene/swamp.ogg
- "Wrath" AGST, Epidemic Sound, licensed by the project owner → cutscene/rescue.ogg
- "Epic Sunset in the Rearview Mirror" Oh the City, Epidemic Sound, licensed by the project owner → cutscene/flight.ogg
- "nightblue" Out of Flux, Artlist, licensed by the project owner → cutscene/home.ogg
- "Callisto 8" Ben Elson, Epidemic Sound, licensed by the project owner → score/brief_a.ogg
- "Crossing That Bridge" Brendon Moeller, Epidemic Sound, licensed by the project owner → score/brief_b.ogg
- "Matrix" BLUE STEEL, Epidemic Sound, licensed by the project owner → score/action_a.ogg
- "Hadouken" Lupus Nocte, Epidemic Sound, licensed by the project owner → score/action_b.ogg
- "Thank God You Left" ZISO, Artlist, licensed by the project owner → score/action_c.ogg
- "Weapon of Choice" Fabien Tell, Epidemic Sound, licensed by the project owner (its last 5 s) → score/sting_fail.ogg
- "Venom" Grisly Brill, Artlist, licensed by the project owner (its final hit and tail) → score/sting_busted.ogg
- "Ballerina" Yehezkel Raz, Artlist, licensed by the project owner (its first phrase) → score/sting_hospital.ogg
- The project owner's own picks for scenes (Nov 21), Artlist, licensed by the project owner; cut on the beat near the
  owner's marks (waveform proofs in docs/v2/shots/music_nov21/):
  - "Brown Plains" Johan Glössner (22.01–40.98 s) → cutscene/intro_meeting_brown_plains.ogg
  - "Pulse Pressure" Max Anson (12.03–24.45 s) → cutscene/intro_robbery_pulse_pressure.ogg
  - "Dragonfly" Roots and Recognition (0–26.25 s) → cutscene/intro_boat_dragonfly.ogg
  - "2nd Street Shuffle" Roots and Recognition (8.01–24.45 s) → cutscene/intro_swamp_2nd_street_shuffle.ogg
  - "Ashes of a Melody" Rand Aldo (0–51 s) → score/jail_ashes_of_a_melody.ogg; (69.92–88.40 s) → cutscene/counselor_ashes.ogg
  - "Ride of the Golden Bloom" Dian Shuai (0–41.45 s) → score/epic_golden_bloom.ogg
  - "Flying to the Summit" Siddharth Parashar (17.18–32.15 s) → score/epic_success_flying_to_the_summit.ogg
- "Do You Really Wanna Be in Love (Instrumental Version)" Frigga, Epidemic Sound, licensed by the project owner (the
  arrival-intro song above, its break and drop, 40.30–77.40 s) → score/yacht_arrival_frigga.ogg

## Keys wildlife (Nov 20): public/assets/models/animals/iguana.glb, src/world/wildlife/
- Green iguana: the project owner's download (Models/_Inbox/iguana.zip, rigged model with textures; no license file in the zip),
  pose baked, rescaled and reduced to two LODs by `tools/v2/wildlife/build_iguana.sh`.
- Brown pelicans and laughing gulls: original procedural meshes (`src/world/wildlife/seabirds.js`).

## Seagulls (Nov 25): public/assets/models/animals/seagull.glb, seagull_hover.glb, src/world/wildlife/gulls.v2.js
- Flying seagull (rigged, flap animation) and hovering seagull (static FBX): the project owner's downloads
  (~/Downloads/seagull.zip, ~/Downloads/seagull-v1.zip; no license files in the zips, user-supplied for the game), converted by
  `tools/v2/wildlife/build_seagulls.sh` (perch / sit poses added, LODs, maps at most 2048).

## Front end: title screen, menus, settings, wardrobe, arrival intros (main-menu track)
- Title screen, key-art stills (`public/assets/ui/keyart_*.webp`), loading screen and arrival intros are rendered from the game itself (our own scenes, our own graded frames). No outside images.
- Logo lockup, menu art, icons, wardrobe stage and lens flare / depth of field shaders are original work for this project.
- Menu music and intro music are the in-game radio stations (see the music credits above, CC BY 4.0). The beat map in `src/ui/menu/beats.json` was measured from those files.
- UI sounds are synthesized at runtime (Web Audio), original.

## NPC archetypes (people-look track): public/assets/npc/, src/npc/arch/, src/npc/pipeline/
- 40 original NPC archetypes generated headless with Blender 5.2 + **MPFB2 / MakeHuman** (https://github.com/makehumancommunity/mpfb2): base mesh, modelling targets and the `mixamo`-named rig skeleton definition, **CC0**. (The rig only borrows the bone naming; no Mixamo assets or animations are used.)
- **MakeHuman system asset pack** (CC0, files.makehumancommunity.org): skin photo textures (repainted per archetype: tone, scalp, fades, beards, make-up), eyes, eyebrows, eyelashes, hair card meshes and textures (short01-04, afro01, bob01/02, braid01, long01, ponytail01; the bun is ours, built from ponytail01), shoes01-04 meshes (recolored; sock parts trimmed).
- Garments, hats, heels, sandals, short fade hair shells, the hair strand texture, every atlas (seams, stitching, folds, denim fades, prints, insignia), micro-normal tiles and all shaders: original procedural work (`src/npc/pipeline/*.py`, `src/npc/arch/materials.js`). No real brands; police insignia and work-wear text are invented.
- Animation: NPC poses, dances, bar and kitchen work and the action clips are original and procedural (`src/npc/arch/anim.js`, `src/player/proceduralClips.js`). Since Nov 19b the NPC walk, run and base idle cycles are motion capture again: the Mixamo takes in `Xbot.glb` (walk, run, idle) and `Soldier.glb` (Walk, Run, Idle) from the three.js examples (https://www.mixamo.com, royalty-free for use in projects per Adobe's Mixamo FAQ; listed above), baked by `tools/v2/npcs/bake_mocap.mjs` into `src/npc/arch/mocap.data.js` (women / heels / seniors / brisk / jog / sprint variants are derived from those takes). `?mocap=0` = the old procedural gaits.

## Interior art kit (interiors-art: src/world/interiors/kit, fixtures/venue.js, dining.js, fashion.js, types/nightclub|bar|restaurant|cafe|lobby|boutique.js)
No third-party assets. Every surface (polished stone tile, marble, velvet, tufting, fluting, plaster, walnut, brass), the bottle shapes
and their label atlas (40 invented brands), neon signs (club names and icons), menus, art prints, garments, palm fronds and effects are
generated in code. Neon, menu and logo lettering use typefaces referenced by name from the operating system (no font files are distributed).

## Aircraft (r4-air: public/assets/vehicles/air, src/vehicles/air)
Library models from the user's collection (Models/Planes), converted by tools/v2/air/convert_planes.py. The Caloosa Skimmer 210
prop plane (prop.glb) is Plane 9, a high-wing single-prop model by BARANGER Emmanuel (helijah), made for FlightGear, GPL licensed:
credit required when shipped. The floatplane (Plane 3) and business jet (Plane 13) are user-licensed library models. Brand and
model names are invented. The airport fence, gates, signs and all aircraft effects are generated in code.

## Vehicles: military (W2 vehicles agent) — public/assets/vehicles/cars/humvee1.glb
- `humvee1` (in game: Atlas Sentinel M4, the military base utility truck) — "Humvee" by 8sianDude (Sketchfab user haoliu95), **CC BY 4.0** — https://sketchfab.com/3d-models/humvee-ec74fee2b99546b0a7065d134e84af91 . Changes: turret mount and gun removed, decimated to 80k / 4k / 1.9k triangle LODs, textures downscaled to 1024 px WebP, matte paint.

## Vehicles: utility (user downloads, Nov 19) — public/assets/vehicles/cars/utv1|atv1|utv2|golf1|bagcart1.glb
- Five downloaded models the user provided as free to use (sources kept in Models/Cars/Utility/, original authors not named
  in the downloads): a 2018 crew-cab diesel side-by-side, a 2018 sport ATV, a 2018 single-seat sport side-by-side, a
  four-passenger golf cart and a low-poly covered airport baggage cart. Changes: maker logos, model names, badge and decal
  meshes removed (lettering painted out of the textures), decimated to the car pipeline's LODs, invented names in game
  (Ridgeback Ranchhand Crew / Scrub 1000 / Dart 900, Cayo Fairway 4, Atlas Ramp Cart).

## Nico's house front-door view (Nov 19) — public/assets/models/keys/boat_trailer.glb
- Boat trailer: the user's downloaded model (Models/Boats/Boat Trailer 1 - Boat Trailer, Sketchfab download boat-trailer.zip,
  licensed by the user per Models/catalog.csv). Converted with tools/v2/keys/blender/import_fbx.py: scaled to 6.5 m, decimated
  to 9k triangles, textures at 1024.

## Sound effects, Nov 20 (sfx track): public/assets/audio/{vehicles,combat,ambience}/
29 recordings downloaded by the user from Pixabay (pixabay.com/sound-effects), all under the **Pixabay Content License**
(free for commercial and non-commercial use, no attribution required; credited here anyway). "freesound_community"
uploads are freesound.org recordings re-published on Pixabay by its freesound community account. Uploader and Pixabay
id as in the downloaded file name; the originals are kept in `Models/_Inbox/audio/nov20_user/`. Processing (cuts,
loops, levels): `docs/v2/reports/sfx_nov20.md`.
- dragon-studio: car crash sound effect (376874) -> `vehicles/crash_heavy_06`, `crash_medium_06`; explosion effect (494317)
  -> `combat/explosion_car_02`, `explosion_distant_02`; explosion with debris (494320) -> `combat/explosion_car_01`; frogs
  croaking at night (329855) -> `ambience/bed_swamp_frogs_01`; locking door (454241) -> `ambience/lock_turn_01`
- freesound_community: explosion_01 (6225) -> `combat/explosion_distant_01`; airplane start propeller (94940) ->
  `vehicles/prop_start_01`; prop plane (14513) -> `vehicles/prop_cruise`; plane flying overhead distant (70831) ->
  `ambience/prop_flyby_02`; F-106 fly by (98385) -> `ambience/jet_flyby_02`; F16 fighter jet start-up (14690) ->
  `vehicles/jet_start_01`, `jet_idle`; jet engine powering down (101014) -> `vehicles/jet_stop_01`; jet loop 01 (32474)
  -> `vehicles/jet_mid`; boat on river (26388) -> `vehicles/outboard_low`; Thai motor boat (64851) ->
  `vehicles/outboard_high`; diesel motor on fishing boat (75321) -> `vehicles/boat_diesel`; Los Angeles South Bay police
  and fire scanner (14646) -> `vehicles/police_radio_01..03`; closing metal door (44280) ->
  `ambience/cell_door_unlatch_01`, `cell_door_slam_01`; swamp at night with crickets and cicadas (27687) ->
  `ambience/bed_swamp_night_01`
- spinopel: fighter jet taking off (442343) -> `vehicles/jet_high`, `ambience/jet_takeoff_01`
- u_xg7ssi08yr: fighter jet behind (355465) -> `ambience/jet_flyby_01`
- kalsstockmedia: small propeller plane flyby, close (341994) -> `ambience/prop_flyby_01`
- maxhammarback: fire sound effect (21991) -> `vehicles/fire_car_loop_01`
- 54789481 (uploader id): car start, diesel engine car start (490819) -> `vehicles/diesel_start_04..06`
- alexis_gaming_cam: radio (338296) -> `vehicles/radio_click_01`
- u_ayf470ljcu: incorrect buzzer sound (147336) -> `ambience/prison_buzzer_01`, `prison_buzzer_02`
- voicebosch: keys jingling (199749) -> `ambience/keys_jingle_01..04`, `keys_shake_01..06`
- "weak engine start up" (uploader not in the file name) -> `vehicles/old_start_01..02`, `crank_fail_01..02`
- "lambo rev" (uploader not in the file name) -> `vehicles/v12_start_01` (also a `v10_start` variant), `v12_blip_01`

## Sound effects, Nov 20 night (sfx track, batch 2): public/assets/audio/{combat,footsteps,vehicles,ambience}/
20 recordings downloaded by the user (`Models/_Inbox/audio/nov20_user2/`, originals untouched). The user renamed the
files, so uploader and id are not known; they answer the Pixabay searches in `docs/v2/briefs/WANTED_FROM_USER.md`
(Pixabay Content License: free for commercial use, no attribution required), license per the user. Processing (cuts,
loops, levels): `docs/v2/reports/sfx_nov20b.md`.
- "Bone Crunch" -> `combat/bone_snap_01..06`, `bone_crack_01`, `bone_crack_02`, a layer in `bone_crack_04`
- "Brutal Lethal Hit" -> `combat/hit_fatal_03..05`, `bone_crack_03`, `bone_crack_04`
- "Lethal Impact" -> `combat/hit_fatal_01`; "Hard Instant Kill" -> `combat/hit_fatal_02`
- "HARD Impact" -> `combat/body_car_hit_01`, `punch_hard_01`, `punch_hard_03`; "HARD impact (whoosh before)" ->
  `combat/body_car_hit_03`, `punch_hard_02`, `punch_hard_04`, `swing_heavy_01..02`
- "Hard Punch" -> `combat/punch_heavy_07..08`, `body_car_hit_02`, `body_car_hit_04`; "weak punch" -> `combat/punch_light_01..03`
- "Brutal Blood Squish" -> `combat/gore_squish_01`, `gore_squish_03`, `blood_spatter_01..02`, layers in `bone_crack_02`,
  `gore_rip_02`; "Body Rip Aapart" -> `combat/gore_rip_01..02`, `blood_spatter_03..04`; "Brutal Bloody Squirt with male
  scream" -> `combat/gore_scream_01`, `gore_squish_02` (the squirt before the scream), `blood_spatter_05`
- "Weak Gunshot" -> `combat/gun_suppressed_01..03`; "Huge Gunshot" -> `combat/gun_shotgun_06`
- "Huge Explosion" -> `combat/explosion_car_03` (also `explosion_big`)
- "Large Metal Hit" -> `vehicles/metal_impact_01..02`, `debris_metal_01..03`, layers in `combat/body_car_hit_02`, `_04`
- "body fall" -> `footsteps/bodyfall_hard_01..02`; "body-fall" -> `footsteps/bodyfall_soft_01..02`
- "Metal steps" -> `footsteps/step_metal_stairs_01..14`
- "Ominus Indrustrial Ambience" -> `ambience/bed_industrial_01`; "Lake waves" -> `ambience/water_lap_01`

## Southline metro (Nov 20) — public/assets/metro/lib/
- `ticket_machine.glb`, `ticket_machine_lod1.glb`: "Train ticket machine" (Models/_Inbox/models_nov20/train-ticket-machine.zip, FBX + PBR maps). No license or readme in the zip: Sketchfab download, license per user. Converted headless (Blender, FBX -> GLB, 2K WebP maps), the source screen (a real station name and card-brand logos) painted over with a Southline screen.
- `booth2.glb`: library Booth 2 "Modern Black Security Booth"; `dome_cam.glb`: library Security Camera 2 "Black Dome Ceiling Camera" (user-provided library, licenses per user).

## Metro security guards and turnstiles (Nov 20, metro-assets track)
- People `public/assets/npc/people/p201..p207` (sources `Models/NPCs/NPC 201..207`): seven Tripo AI characters the user
  generated (`Models/_Inbox/models_nov20/guards_tripo/`), license the user's own. Cleaned (stray light-gray earpiece rods
  removed from NPC 204, 205, 207, holes closed) by `tools/v2/metro/clean_guard.py`, rigged by the people pipeline.
- `public/assets/models/metro/turnstile_perey.glb`: "Perey Turnstile New York"
  (`Models/_Inbox/models_nov20/turnstiles/perey-turnstile-new-york.zip`). No license or readme in the zip: Sketchfab
  download, license checked by the user.
- `public/assets/models/metro/turnstile_modern.glb`, `turnstile_modern_end.glb`, `gate_accessible_modern.glb`,
  `rail_modern.glb`: "Low Poly Turnstiles" (`Models/_Inbox/models_nov20/turnstiles/low-poly-turnstiles.zip`, OBJ in a
  .rar). No license or readme in the zip: Sketchfab download, license checked by the user.
- Card readers and status lights on both turnstiles: modeled in code (`tools/v2/metro/turnstiles_build.py`).

## Web-sourced props (Nov 21) — public/assets/models/story/
Free models found online for code-built props nobody had a model for. Sources are in `Models/_Incoming_nov21/web/`
(one folder per download, git-ignored); converted by `tools/v2/library/build_websource.sh`.
- `office_desk_small.glb`: "Metal Office Desk" by Ulan Cabanilla, Poly Haven (https://polyhaven.com/a/metal_office_desk),
  **CC0**. Cut from a 2.0 m double-pedestal desk to a 1.3 m single-pedestal desk (`tools/v2/library/desk_short.py`).
  Shop back offices (`interiors/fixtures/backroom.js officeDesk`).
- `beer_tap.glb`: "CC0 - Beer Tap" by plaggy (https://sketchfab.com/3d-models/cc0-beer-tap-0786303b90ab413e9123481b528655cc),
  **CC-BY 4.0** (the license stamped in the downloaded file; the title says CC0, CC-BY is the stricter of the two and
  is what we follow). Fetched from the Objaverse mirror of Sketchfab downloads (huggingface.co/datasets/allenai/objaverse),
  no account. Bars (`interiors/fixtures/dining.js beerTaps`).
