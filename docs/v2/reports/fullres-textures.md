# Full-resolution textures (Nov 25)

User: "make sure anything you're decently close to is full 100% resolution ... some of the textures look bad and
weird, and I purposely downloaded really good models." Approved: KTX-Software install, 2048 compressed everywhere,
4096 for Mari, Nico, the mission cast, the weapon in hand and the player's car, up to ~5 GB more in the repo.

## What shrank the textures
Nothing at runtime. The offline converters did:
- Blender converters with a `maxtex` cap: `tools/v2/keys/blender/{convert_dock,import_fbx}.py` (keys, Everglades,
  story / school / prison / story3 / story5 builds), `everglades/blender/{import_any,convert_alpha}.py`,
  `story/blender/import_prop.py`, `library/libswap_prop.py`, `street-models/convert.py` (1024),
  `veg-models/convert.py` (2048 + pixel budget), `buildings/convert_models.py`, `interiors/split_products.py` (512),
  `roads/covers.sh`, `streets/build_lamps.sh`, `wildlife/iguana_convert.py`, `metro/convert.py`, `animals/build_dogs.py`.
- `weapons/convert.py` (every map 1K), `cars/convert.py` (1K; most cars carry no textures at all).
- Image bakers: `npcs/textures.py`, `player/textures.py` (hero 4K kept), `water/airboat_tex.py`, strip / ground / road bakers.

## What was rebuilt
GPU-compressed KTX2 (KHR_texture_basisu) with mips; loader: `src/web/gltfDecoders.js` (shared KTX2Loader for every
GLTFLoader, transcoder in `public/assets/basis/`), CPU copies dropped after upload (`src/render/ktx2CpuDrop.js`).
- Heroes (Mari, Nico): albedo + normal 4096, ORM 2048, UASTC (`tools/v2/textures/hero_ktx2.py`); WebP fallback.
- People (209): 1K crowd albedo ETC1S, 2K close albedo UASTC, 4K albedo UASTC for the 67 people the story casts
  (`tools/v2/textures/people_ktx2.py`, `meta.ktx2` in `public/assets/npc/people/index.json`).
- Weapons (33): rebuilt from the user's originals at 2048 (`WEAPON_RES=2048 tools/v2/weapons/build.sh`, same geometry
  and grip / muzzle points as before), UASTC.
- 236 model GLBs (of 308 scanned; story, story3, story5, mission, school, keys, docks, everglades, animals, pickups, vehicles):
  `tools/v2/textures/upgrade_glb.py` traces each shipped texture back to the original file in `Models/` (thumbnail
  index `tools/v2/textures/src_index.py`, whole-image or per-channel match, verified at the shipped size) and rebuilds
  it at up to 2048; 354 of 965 textures came back from originals, the rest (hand-painted, baked, recolored, or
  already at source size) are compressed as they were. Far LOD files (`_lod1` ...) are never upscaled.
  Codecs: normal maps UASTC, color UASTC (light RDO), roughness / metal / occlusion ETC1S.

## Memory and frame time (tools/v2/textures/texmem.mjs; docs/v2/reports/texmem-{before,after}.json)
Interleaved A/B on the same machine state (old assets restored from HEAD + `?heroktx2=0&peoplektx2=0`, then the new
ones; `texmem-ab_{before,after}.json`). Texture MB = textures on the GPU now (compressed: real transcoded bytes);
footprint = Chrome GPU process (vmmap). Frame times with other agents' browsers running: noisy.

| place | GPU textures MB | GPU process MB | fps (avg / p95 ms) |
|---|---|---|---|
| downtown | 5215 -> 4452 | 14438 -> 13414 | 28.1 (100) -> 32.9 (100) |
| interior (check-cashing shop) | 6797 -> 5049 | 14950 -> 13107 | 32.3 (33.5) -> 31.9 (50) |
| Everglades | 6537 -> 4997 | 14643 -> 12595 | 31.0 (50) -> 49.4 (33) |
| Key Largo dock (separate runs) | 7184 -> 5331 | 15155 -> 13210 | 50.5 -> 33.9 (loaded machine) |

Dock, interleaved too (`texmem-ab_{before,after}_dock.json`): GPU textures 6218 -> 4494 MB, GPU process
14131 -> 12493 MB, 56.9 -> 54.6 fps.

## Renderer heap (QA follow-up, Nov 25 late)
QA saw the JS heap at boot at ~4.9 GB after the first KTX2 commits (was ~2.9) and ~891 MB of texture data held on
the CPU. Causes and fixes:
- every kept gltf result held its GLB's binary chunk and a copy of each buffer view in `gltf.parser` (KTX2 images
  are ~10x the bytes of the WebP they replace): `src/web/gltfDecoders.js` releases the parser's buffers after the load;
- transcoded mips waited for a first draw that never came (cached / hidden models), and textures rebuilt after a
  janitor free kept their mips when they left the view: `src/render/ktx2CpuDrop.js` drops both after 20 s, heroes too.

`texmem-after.json` (final code), heap = V8 used + ArrayBuffer backing, MB; compressed mips still on the CPU, MB:

| stop | heap after | heap before (pre-KTX2 baseline) | compressed mips on CPU |
|---|---|---|---|
| boot (+25 s) | 3192 | ~2900 (QA) | 347 (models loaded < 20 s ago) |
| downtown | 2827 | 3043 | 230 |
| Key Largo dock | 2775 | 3150 | 66 |
| Everglades | 2929 | 3193 | 129 |
| interior | 2869 | 3301 | 0 |

KTX2 rebuilds (transcode again after a janitor free): at most 2 per texture over the tour. The image-texture path
(texCpuDrop.v2.js, unchanged) still re-decodes dropped bitmaps when the janitor's freed textures come back: 162 by
the interior stop of this tour.

## Second pass (Nov 26): buildings, vegetation, street kit, airport, metro, road covers
269 more GLBs (commit "Models: buildings, vegetation, ..."): buildings 76 (106 of 482 textures from originals),
vegetation 77 (88 / 462), street 58 (91 / 229), airport 42 (60 / 322), metro 9 + 4, road covers 5. Files 317 MB ->
994 MB. Code that reads model pixels now reads compressed maps on the GPU (`src/render/gpuTexRead.js`: art calibration,
far proxies); vegetation parts with a compressed map stay out of the canvas atlas.

`texmem-b2_{before,after}.json`, same machine state, final code (heap = V8 + ArrayBuffers):

| stop | GPU textures MB | GPU process MB | heap MB | fps |
|---|---|---|---|---|
| boot (+25 s) | 3706 -> 1887 | 11366 -> 7782 | 2881 -> 2494 | 56.6 -> 54.6 |
| downtown | 4415 -> 2506 | 13926 -> 9318 | 2851 -> 2987 | 38.6 -> 49.0 |
| Everglades | 4819 -> 2555 | 13107 -> 9318 | 2744 -> 2660 | 58.7 -> 59.3 |
| interior | 4572 -> 2983 | 11571 -> 9626 | 3328 -> 2765 | 39.3 -> 41.7 |

Left as they were: airliner / turboprop / Cessna models (air-traffic liveries repaint their maps on a canvas), street
sign sets 1 and 5 (the speed-limit atlas draws the no-parking plate), the three.js sample characters, the quaternius
bushes, and the new seagull GLBs (another agent's work in progress).

## Not done
- NPC archetypes (`npc/arch`, procedural, alpha holds material bytes: not compressible) and the old Nico (`characters/nico`).
- Car textures: most game cars have none; the textured ones are 2048, no separate 4K "current car" swap.
