# Unfinished work, Nov 22 (stopped when the user closed the session)

- `boats_wip_untested.patch` + `hullmask.js.wip`: boat agent's first pass (hull water mask for every boat, wake changes).
  Never run in game. To resume: copy hullmask.js.wip to src/vehicles/boats/hullmask.js, `git apply` the patch, test.
- Not started (user's play-test list, Nov 22 morning), in order:
  1. Free Roam starts as Nico; Mari not standing oddly under Nico's house (send her to her dive shop, natural pose).
  2. ATV and mule (atv1, utv1/2) at the house drivable.
  3. Mule glitching between a palm and the fence: move it to a clear spot.
  4. Canal by the house shows sand, no water: fill it.
  5. Dock: the straight section has a bend; make it one straight run at one angle.
  6. White fence too close to the house and at the wrong angle: realign to the lot line.
  7. Boats: real buoyancy on the rendered waves, no water through hulls when turning, much better spray and wakes.
- 60 fps: see docs/v2/reports/perf_60fps_plan.md "Overnight Nov 22" (R, U, S sections). Still to do: a quiet-machine
  bench of the current build, `?preup=1` / `?vergate=1` screenshot comparison, texture atlases for draw calls.
