# Combat first-use stalls (Nov 25 swamp floatplane crash)

Probe: `node tools/v2/perf/combat_warm_probe.mjs --port 5220 --mode plane|foot --fire 120 --prod --tag x`
(intro2.swamp fight checkpoint, Nico kept alive, the camp shoots back, microSMG fired at the nearest crew member;
`--prod` turns off `checkShaderErrors` as in the packaged app). Each run served from a frozen copy of the sources
(no HMR), HEAD vs HEAD + these changes. Headless, so absolute times are exaggerated; the in-frame program count is
the key number.

| run | longest frame | frames > 100 ms | programs built in a frame (fight) |
| --- | --- | --- | --- |
| floatplane, before (`combat-warm-before.json`) | 217 ms | 28 | 6 |
| floatplane, after (`combat-warm-after.json`, 120 s) | 200 ms | 8 | 3 (post / shadow passes) |
| floatplane, after, 2nd run (`combat-warm-after-b.json`, 60 s) | 100 ms | 0 | 0 |
| on foot, before (`combat-warm-before-foot.json`) | 1667 ms | 22 | 152 |
| on foot, after (`combat-warm-after-foot.json`) | 67 ms | 0 | 0 |

Programs created during the fight (all paths): on foot 257 before, 59 after; floatplane 72 before, 59 after.
The ones left are streamed world props compiled in the background (never in a frame).

## Causes and fixes

1. **Light count flip (the big one)**: the muzzle-flash rig's PointLight was built with the gameplay before
   `perfGuards` patched `Object3D.add`, and only the rig group was attached later, so the light was never tracked.
   The first shot made it the 7th point light of the 6-light budget, which is part of every lit program's key, so
   every material on screen recompiled inside that frame (a 9.8 s frame in one run), and again when it left view.
   `src/render/perfGuards.v2.js`: the first attach of an object registers its whole subtree, plus a scene sweep for
   untracked lights every 3 s.
2. **Gore wound patch**: the first wound on a character switched its materials to a new program, compiled in the
   frame (Nico's 4K materials, crew bodies). `src/fx/gore.js`: the wound variant is compiled in the background on a
   clone with the same program key, and the real materials switch once it has linked (`?gorewarm=0` = old).
3. **Transparent double-sided materials**: `renderer.compile` built them as two one-sided programs, but they draw
   in one pass, so every precompile missed (floatplane hull and decals, glass, tracers, flash cards).
   `src/perf/shaderGate.v2.js`: `forceSinglePass` is set before every compile too.
4. **Muzzle flash never warmed**: the boot shot had no held gun model. `src/render/warmup.v2.js` flashes the rig with
   every flash texture on a holder that stays in the scene.
5. **Canvas readbacks mid-fight**: `texCpuDrop` read big canvases back with `createImageBitmap` during the fight
   (65 calls, 5.9 s of main thread in one run). `src/render/texCpuDrop.v2.js`: no drops from the first shot or hit
   until 20 s after the last one (`?texcombat=0` = old).

## Left for others

- KTX2 uploads: `shaderGate`'s texture gate uploads up to 8 MB per tick. A large compressed mip chain took up to
  230 ms in one task. That code belongs to the texture work: split the mip levels across ticks, or size the budget by
  the compressed bytes.
- Runtime re-keys (`metroCut`, `ibk4` keys added to materials while playing) and the PMREM blur still compile in a
  frame. They don't come from combat.
- Shadow-depth variants (`psShadowDepth`, map or alphaTest per caster) compile inside the shadow pass the first
  time a caster class is seen. The janitor's 150 s variant sweep can drop them again.
