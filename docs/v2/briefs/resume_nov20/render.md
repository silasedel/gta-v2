# Render track: resume brief (Nov 20, paused 08:25)

## Done
- Committed the repro sheets in `docs/v2/shots/render_nov20/` (`repro_*.jpg`).
- **HERO_TEX (08:40, committed):** in `src/player/nicoTripo/index.js` (`keepHeroTexture`, `loadHeroAlbedo`, both used by `makeMaterial`) and in `src/player/mari/index.js` (albedo through `loadHeroAlbedo`).
  - Nico's and Mari's textures (albedo, normal, ORM, region mask) get `userData.keepGpu` and `userData.keepCpu`, so neither texJanitor nor texCpuDrop / texdropimg touches them.
  - The 4K albedo falls back to `albedo_1k.webp` if it fails to load.
  - `?herotex=0` = old.
  - Tested in dev with `?texunused=15`: played Mari for 40 s, switched back to Nico.
    - Nico has full color, his map is still an `HTMLImageElement` and still on the GPU.
    - The janitor freed 849 other textures.
    - 0 console errors.
    - Shot: `herotex_after_mari_switch.jpg`.
  - Still unproven: that this is the cause the user saw. Confirm in the Mac app after the next `desktop:build`.
  - Not done: a fallback for a failed GPU upload (out of memory). Only a failed file load falls back.

## Silhouette: what we know so far (root cause not confirmed yet)
- **Pixels in the user's shots.** The median on Nico is about RGB (1, 2, 8) at night and (7, 9, 13) on the boat and in the sea. Specular glints stay visible (boat).
  - So his **diffuse output is close to zero**: the albedo samples near black. Lighting alone can't explain it, because the camera-side fill (`uCamFill`, 0.07-0.16 x albedo) would still show if the albedo were normal.
  - The NPC group shot (Keys, front-lit by day) shows Nico rendered correctly in the same app.
- **No repro on this machine.** With HEAD, both the dev server (5200) and the production build (desktop/dist/web served on :5299) look correct:
  - Keys day and night, front and back.
  - Backlit at 17:30.
  - Camera at 1.6 m behind him, with AO on and off.
  - Downtown at 22:00 (407, -110).
  - Sheets: `repro_sheet0.jpg`, `repro_close.jpg`, `repro_prod.jpg`, `repro_dt.jpg`.
  - The material is right: map 4096 sRGB, metalness 0, `envMapIntensity` 0.95, tints off, `uFill` / `uCamFill` live.
- **Ruled out by test:**
  - AO (`look3Parts.ao`).
  - The wet look (`uWet` = 1).
  - Disposing `map` / `normalMap` by hand: it re-uploads fine, including through the texCpuDrop reload path.
  - The DQ skinning (it came in after the user's build).
- **The user's app session** ran 06:18-07:06 (`~/Library/Application Support/Port Solana/logs/app.log`).
  - That build predates texCpuDrop (07:22) but includes texJanitor (23:52 / 01:13).
  - The log shows no context-loss lines.
  - Settings: high preset, SMAA, motion blur, DOF and film grain on.
- **Leading suspects, in order:**
  1. The 4K albedo GL texture is empty or incomplete after some event. Candidates: a janitor free plus re-upload after Nico went undrawn for 120 s (character switch to Mari, a cutscene, an interior), an upload that failed under GPU memory pressure (a 4K texture with mips is about 85 MB), or a context restore.
  2. Something in the boat, sea or story state swaps or alters his textures.

  Common factor in all 3 shots: long play far from spawn.
- **Next test:**
  - Run the production build with `?texunused=15`.
  - Play as Mari for 30 s, switch back, and check Nico.
  - Also try the boat (enter a boat), real wading (the teleport into the sea at 2779, -660 sank him to y = -8, so find a gentle shore), and the story intro then free roam.
  - Log `renderer.properties.get(mat.map).__webglTexture` and `gl.getError()` after re-upload.

## Fix plan (silhouette)
- Make the hero immune to the black-albedo cases:
  - Mark the hero textures `userData.keepGpu = true` / `keepCpu` so the janitor and texdrop skip them (only ~150 MB).
  - Optionally use the 2K albedo, like the NPCs.
- Also add an `albedo_1k` fallback if the upload fails, behind a flag `?herotex=0`.
- Then verify day, shade, night street and in water, plus Mari, front and back, and build the before/after sheet.

## Other items (not started; findings so far)
- **Night is crushed.** The downtown 22:00 ground reads near black (`repro_dt.jpg`).
  - Lamp cone in `src/world/env/lamps.js`: `psSpot` is `mix(0.025, 1, smoothstep(0.55, 0.93, Ld.y))`, which barely lights vertical surfaces such as people.
  - The night `HEMI_SKY` is in `src/world/environment.js` (`NIGHT_LIFT`). Lift both behind a flag.
- **Roads.** Road surfaces already load photoscan sets (`src/world/miami/materials.js` ~1140, `public/assets/textures/roads`).
  - Check whether they read flat at night only.
  - Add aggregate / oil / wet detail and a far detail texture.
- **Pixelation.**
  - High renders about 1924x1082 internally, then FSR EASU + RCAS (sharpness about 0.68 stops, `post.js:2334/2410`), then a further ~1.2x upscale by the compositor (canvas capped at 5.8 MP, `quality.v2.js:174`).
  - Under renderR2, alpha-to-coverage is forced binary (`frameNoise.js` `A2C_R2_GLSL`): a dot source.
  - Lawn blades are 7-13 mm wide, so sub-pixel (`vegetation/lawn.js:354`).
  - Wild grass per-instance color is commented out (`ground/grass.v2.js:370`).

## Uncommitted files
- None from this track.


## Round 3 (afternoon)
- **14885409 Night readability.**
  - Night grade: no toe crush at night, small lift, auto exposure up to +0.8 stop, sky fill 55 % (`?nightgrade=0` or `game.nightGrade = false`).
  - Lamps: side spill 0.1 (`?nightlight=0`).
  - Shop-front "wide" spill lamps from tile storefronts (`tilebuild.js` `shopSpillLamps`, about 75-330 in view).
  - RCAS about half strength (`?rcassoft=0`).
  - Palm heights clamped per model (`PALM_H` in `tilebuild.js`, `?palmh=0`).
  - Sheet: `night_lotto_before_after.jpg`.
- **868a7923 Crowd capsule shadows** (`src/render/blobShadow.js`, `?sunblob=0`).
  - Compiles with no errors in a run.
  - Not checked visually yet: get a frame with crowd-tier people in sun.
- **dc337570 Grass per-clump color** (`?grassvar=0`).
  - The old tint line had been swallowed into a comment.
  - Not checked visually yet.

## Open
- **Palms, "weird parts out of the tree".**
  - Suspect the near / mid LOD crossfade drawing both crowns, or the sabal model's stray fronds.
  - Close-ups: `tools` script idea in the scratchpad: pick palms from `tile.props.palm`, camera 9 m off at y + 3.5.
- **Streets / sidewalks.** `src/world/surfaces/surfaceShaders.js` already has aggregate, cracks, patches, tire wear, oil, gum, slab joints, curb grime and wet response. The flat look in the user's shot was the night crush. Re-check by day.
- **Sharpness.**
  - Alpha-to-coverage is forced binary under renderR2 (`frameNoise.js` `A2C_R2_GLSL`).
  - Internal resolution on High is about 1924x1082.
- **Shadows.**
  - Near-tier people, cars and props cast into the dynamic map (+-42 m, 2048) with PCSS contact hardening.
  - Far-tier people beyond it have the capsule only.

## Day proof (late afternoon)
- **Crowd capsule shadows: verified** at the beach at 16:30 (`crowd_sun_shadow_before_after.jpg`).
  - The seated crowd-tier person's shadow now stretches away from the sun.
  - The dark trail behind walkers on sand is the footprint system, not shadows.
  - Known limit: the capsule ignores cast shade. Under a building it still stretches; it is faint, about 0.4 alpha.
- **Palms.** Keys and beach close-ups at near and mid distance (`palms_keys_near_mid.jpg`, about 13 palms over 3 runs) show no detached parts or doubled crowns.
  - The stray-part report is not reproduced.
  - Next: ask the user for a location or screenshot. Also check the procedural `palmGeometry` variants in `city/geo.js`, used where no library model loads, and the countryside palms.
- **Grass / sidewalk by day:** `day_grass_sidewalk.jpg`.
  - The pavers read with joints and stains.
  - The grass shot is mostly beach dune: get a mown lawn for the color-variation proof.
