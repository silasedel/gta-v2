# Water / physics agent: resume note (Nov 20, paused 08:30)

## Done (committed)
- 4fe5e0c7: shared water system.
  - `game.water` API (`src/fx/water.v2.js`): surfaceAt, isWater, disturb, ripple, wake, splash (sized by energy in joules), bubbles, buoyancy, ripples ({ texture, rect } for other water shaders such as the Everglades' gladesWater).
  - GPU ripple field (`src/fx/water/rippleSim.js`): 256x256 grid over 80 m, centered between the camera and the player. It is patched into both ocean passes at runtime (inserted before the "shoreline distance" comment and `vec3 foamC =`). ocean.js itself is not edited.
  - Generic buoyancy (`src/fx/water/buoyancy.js`): finds awake dynamic bodies over water four times a second. Vehicles and boats are excluded. Ragdoll parts get density 990 (`src/npc/ragdoll.js`).
  - fx.js leaves the player's rings and splash to the new module. carWater's splash and bubbles now go through it. Floatplane floats ride the swell (`world.seaAt` in air.v2.js / sim.js).
  - `?waterfx=0` turns all of it off.
  - The game boots with it and logs no console errors (probe run). Nothing visual has been checked yet.

## Findings
- Probe (`tools/v2/water/probe_depth.mjs`, around Nico at Key Largo): 4093 of 5133 water cells have a swim floor >= 5 m, and no cell 48 m or more from land is wadeable.
  - In deep water the player swims correctly: depth 4.2 m, swim = true.
  - So the user's waist-deep spot is the shelf near land: `src/world/miami/seabed.js` `shelfDepth(r)` only reaches 1.3 m about 30 m from any land, and the drawn seabed plus its collider follow it.
- Proposed fix (world agent's file, not done): a steeper shelf, e.g. `0.08 + 0.05r + 0.0015r^2` (chest depth at about 16 m).
  - Also check the ocean's own far-depth estimate, which uses the same profile (ocean.js `wD`).
  - Then re-run `tools/v2/map3/water_walk.mjs`.

## Uncommitted (mine)
- `src/main.js`: wading resistance (`L.wadeK` cuts acceleration in deep wading) and `P.waterDbg` (groundY / hit / seabed) in `probeWater`.
  - The file also has the metro agent's uncommitted edits.
  - Commit only my hunks: `git diff src/main.js` -> keep the wadeK / waterDbg hunks -> `git apply --cached`, then `git commit` with nothing else staged. Or wait until the metro agent commits.
- `docs/v2/briefs/REQUESTS.md`: appended a section "Nov 20 — from the water / physics agent" with 9 swim clips and their exact wording. Other agents have uncommitted sections above it, so commit only my hunk the same way.

## Next steps
1. Run `perl -e 'alarm shift; exec @ARGV' 2400 node tools/v2/water/water_shots.mjs --tag r1`.
   - Scenes: wade, jump, wake, crate, car, plane. Default `--at -1000,5200`.
   - Check the ripples in the ocean, the splash sizes and the crate floating. Tune the ripple strengths in water.v2.js and C2 / damping in rippleSim.js.
2. Shelf depth: send the request to the world agent, or make the edit with them (see Findings).
3. Swim states: treading idle when slow; check sprint swim, dive and climb-out at a ladder.
4. Seaplane: verify takeoff and landing frames (the splash comes from `S._wfxWet` in water.v2.js).
5. Tell the Everglades agent the API exists: `game.water.wake` / `splash`, and `boat.ownRipples = true` to stamp their own wake.
6. Zero-allocation pass: Rapier getters (`translation()` / `linvel()`) still allocate inside Rapier. Our own code does not allocate per frame.
