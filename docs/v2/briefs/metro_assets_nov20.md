# Metro assets, Nov 20: security guards, turnstiles, station style kit

For the subway agent (ae3d9ee679bb0f0b5). Nothing in `src/world/metro/*` was changed; everything below is ready to wire in.

## 1. Security guards (people p201-p207)

Seven new people from the user's Tripo set, on the same 52-bone Mixamo skeleton as every library person, so they play
the shared walk / idle / talk / pose clips (`src/npc/arch/anim.js`). Load and stage them exactly like `p63s` today:

```js
await loadPerson('p204');                                  // src/npc/people/lib.js
const h = game.npc.spawnPosed({ person: 'p204', place: 'security', pos, rot, pose: 'cross_arms' });
```

| id | name | g | height | role / tags | notes |
|---|---|---|---|---|---|
| p201 | Transit Security Guard In Cap | m | 1.85 (1.80 + cap) | security / `security` | cap, "transit security" polo, duty belt, radio cord |
| p202 | Muscular Bouncer In Black Tee | m | 1.88 | bouncer / `security`, `bouncer` | plain-clothes, no belt kit |
| p203 | Security Guard In Black Polo | m | 1.83 | security / `security` | "SECURITY" polo, belt radio with antenna |
| p204 | Transit Security Officer With Back Radio | m | 1.84 | security / `security` | radio pack on the back (rod removed, see below) |
| p205 | Plain-Clothes Security In Black Tee | m | 1.85 | bouncer / `security`, `bouncer` | ear hook removed |
| p206 | Female Transit Security Officer With Braids | f | 1.68 | security / `security` | long braids, dark coiled radio cord kept |
| p207 | Transit Security Guard With Earpiece | m | 1.79 | security / `security` | dark in-ear bud kept, hook removed |

- Index rows (`public/assets/npc/people/index.json`): `places` = `["security", "metro_security"]` (+ `nightlife` for
  the two bouncers), `look: "uniform"`, new field `tags`. `metro_security` is the place `p63s` already uses, so a pick
  by place gets all eight.
- Tris: LOD0 25,000, LOD1 8,000, LOD2 1,200 (people.json `"lods": "25000,8000,1200"`; the older people are ~48k).
  Textures: `_a` 1K albedo, `_a2` 2K albedo, `_n` 512 / `_n2` 2K normal, `_o` 512 ORM. No 4K albedo (2K max), so
  `?people4k=1` falls back to 2K for these seven.
- Files: `public/assets/npc/people/p201.glb ... p207.glb` (+ webp maps); sources `Models/NPCs/NPC 201..207 - */`;
  rebuild `tools/v2/npcs/build.sh p201 ... p207` (then re-append the rows, see 4).
- Shots: preview page `docs/v2/shots/guards_nov20/v2_0..5.png` (front / back, standing / walking, faces, belts);
  in game `game_stand_front.png`, `game_stand_back.png`, `game_walk_front.png`, `game_walk_back.png`,
  `game_close_*.png` (`node tools/v2/npcs/guards-nov20.mjs`).
- What was removed (before / after, 4 angles each): `p204_before_after.jpg` (light-gray rod rising from the back radio
  past the head: cut at the radio top, capped, stub painted radio black), `p205_before_after.jpg` (gray ear hook:
  removed, ear closed, gray texels remapped to skin), `p207_before_after.jpg` (gray hook curling out of the back of the
  head to the neck: removed, hair patched following the head's curve). Tool: `tools/v2/metro/clean_guard.py`, specs
  `tools/v2/metro/guards_clean.json`. p201, p202, p203, p206 had nothing stray (p206's coiled cord is dark and reads
  as a real radio cord, kept).

## 2. Turnstiles (`public/assets/models/metro/`)

Built by `tools/v2/metro/turnstiles_build.py` (Blender, headless). All GLBs: meters, Y up, origin = cabinet footprint
center on the floor, **walking direction = X, entry / unpaid side = +X, paid side = -X, the lane is on the cabinet's
+Z side**. That matches `fare.js` (unpaid +x, lane on the cabinet's +z side), so a cabinet at `(TURN_X, CORR_Y, zc)`
with rotation 0 serves the lane at `z > zc`.

| file | tris | size | what |
|---|---|---|---|
| `turnstile_perey.glb` | 2,545 | 377 KB | green NYC-style cabinet with tripod (the user's favorite), 1K PBR (webp) |
| `turnstile_modern.glb` | 546 | 54 KB | brushed-steel cabinet with tripod |
| `turnstile_modern_end.glb` | 70 | 24 KB | the same cabinet without a tripod: closes the last lane of a bank |
| `gate_accessible_modern.glb` | 282 | 30 KB | swing gate with the access sign, on its post |
| `rail_modern.glb` | 68 | 6 KB | 1.15 m steel barrier rail section (posts at both ends) |

Nodes (names are stable; look them up with `gltf.scene.getObjectByName`):
- `rotor`: hub + three arms. Its origin is the hub center, its local **+Y is the spin axis** (tilted ~45 degrees, cone
  arms at ~54 degrees to it, a real tripod). `rotor.rotateY(a)`; **a > 0 swings the arm that blocks the lane toward the
  paid side (-X)**. One passage = 120 degrees (the arms look identical every 120). Rest pose = one arm horizontal across
  the lane.
  - perey: hub at (0, 0.88, 0.06) from the cabinet origin; the lane arm tip reaches z = +0.50 (0.39 m past the cabinet
    face), at height 0.95.
  - modern: hub at (0, 0.72, 0.07); lane arm tip z = +0.63 (0.51 m past the face), height 0.80.
- `reader` (cabinet top at the +X end, tilted 20 degrees toward the walker), its children `reader_face` (glossy black
  scan face) and `reader_scan` (empty at the spot where the card is held: use its world position for the scan check).
- `status_light`: a small lens beside the reader with its own material `status_light` (emissive white). Set
  `mesh.material.emissive.set(0x18ff5a)` for green, `0xff2a1a` for red, `0x000000` for off (clone the material per
  lane first: the GLB shares it). For a point light, parent it to `status_light`.
- `cabinet`: the static body (perey: shell, floor plate, top cap, bolts; modern: the C-shaped steel cabinet).
- perey only: `side_frame` = the hoop + panel the source had on the far side of the lane, at z = +0.50..+0.55 from
  the cabinet center (right where the arm tips end), plus the floor plate under the lane in `cabinet`. Hide the hoop
  (`side_frame.visible = false`) whenever the next cabinet stands there (the style kit lists it in `hideNodes`); keep
  it on the last lane of a bank instead of an end cabinet.
- gate: `gate` (the leaf, origin on the post axis on the floor, closed = reaching along +Z, 0.98 m long, 0.50-0.68 m
  high; swing with `gate.rotation.y`), `post` (static).
- Root node extras (`gltf.scene.children[0].userData.southline`, a JSON string): `{ kind, model, armReach, hubHeight,
  laneSide, entrySide, cabinet: [lengthX, height, depthZ] }`.

Sizes: perey cabinet 0.81 x 1.09 x 0.22 m (L x H x D), modern 0.69 x 1.01 x 0.24 m, end cabinet the same.
Lane pitch (cabinet center to center): perey 0.70 m (0.48 m clear lane, arm tip 8 cm from the next cabinet), modern
0.84 m (0.60 m clear). Current `LANES` are 1.0 m apart: either use these pitches or keep 1.0 and accept a ~0.3 m gap
past the arm tip (still blocks a person, looks wider than a real bank).

Colliders: none are baked in. Boxes from `extras.cabinet` match the bodies; the arm stop can stay the existing bar.

## 3. Station style kit (`public/assets/models/metro/station_styles.json`)

```json
{ "version": 1, "weights": { "modern_clean": 3, "rustic_old": 3, "mixed": 2 },
  "styles": { "<id>": {
    "label": "...",
    "turnstile": { "model": "turnstile_*.glb", "end": "...glb or null", "gate": "...", "rail": "...",
                   "lanePitch": 0.84, "metal": { "color", "metalness", "roughness" } (null = keep the GLB's),
                   "hideNodes": ["side_frame"] },
    "wallTile": { "tint", "grout", "size": [w, h], "gloss", "accentBand", "bandHeight" },
    "floor": { "tint", "pattern": "large_terrazzo | small_hex", "gloss" },
    "signage": { "panel", "text", "accent", "font", "lit" },
    "lighting": { "kelvin", "strength" },
    "grime": { "overall", "floor", "wallStreaks", "rust", "litter" } } } }
```

- `modern_clean`: steel turnstiles, white tile with a blue band, lit blue signs, little grime.
- `rustic_old`: Perey green turnstiles, cream subway tile with dark grout and a green band, black enamel signs, heavy
  grime (0.6), rust 0.35, warm 3600 K light.
- `mixed`: steel turnstiles in an old tiled station (one old green cabinet left at the end of the bank, rotor and
  `side_frame` hidden), mid grime.
- Pick: `weights` over `hash(station.name)`, or a fixed `station.style`. Colors are sRGB hex; `grime.*` are 0..1
  multipliers for whatever dirt the station shader / decals already do (`litter` = items per 10 m2).

## 4. Notes for whoever rebuilds people

`tools/v2/npcs/build.sh` now takes an optional per-person `"lods"` (people.json) and `build_index.py` keeps rows it did
not generate (like `p63s`). But `build_index.py` rewrites every row from `tools/v2/npcs/out/meta`, which is older than
the hand-edited index (arm rolls and so on), so for p201-p207 the rows were appended to the committed index instead of
regenerating it. Do the same after a rebuild.
