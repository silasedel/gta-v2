# Combat and movement feel pass (Nov 20)

User: "Make sure all the hitbox stuff is well thought through and tested, so it feels like a skill-based game ...
rather than feeling like you have to find glitches."

Goal: the same input gives the same result. What the crosshair is on is what gets hit, punches land when they look
like they should, the camera stays out of walls, and crashes resolve the same way each time.

## Tests (all new, in `tools/v2/combat/`)

| Test | What it does | Where it runs |
| --- | --- | --- |
| `range.mjs` (+ `rangePage.js`) | Three people at 5, 15 and 30 m, standing, walking across or crouched (cowering). For each shot the camera is aimed frame by frame, the way a hand would, until the crosshair is on the head or chest. Then one shot. The ground truth is the exact camera ray of the frame that fired: which zone it crosses, and whether it crosses the visible skinned mesh. Also covers a strafing shooter, aim assist (pressed 1.7 / 3.4 / 5.7 deg off the target) and melee (one punch from 0.45 to 1.6 m, facing the target or turned 30 or 60 deg away). | `--range`: the combat range page. It uses the same `weapons.js`, hit zones, characters, camera and controller code without the city, and boots in 5 s. The full game took 450 s to boot under tonight's load. |
| `move.mjs` (+ `movePage.js`) | Curbs: walk, jog, and a 35 deg diagonal across a raised curb. Walls: a 40 deg slide into a building face. Camera: back to a wall while aiming, camera swept a full turn; counts frames with the lens inside solid geometry. Runs in Downtown, Homestead and Key Largo. A vault lane (0.6 / 0.9 m boxes, 1.15 m wall, 4 cm fence, bar railing) runs on the range page (`--range`). | Real game; vault lane on the range page |
| `ram.mjs` | Nico drives a sedan straight into a parked sedan or a solid test wall at 30, 60 and 90 km/h, twice each. Records damage, crash events, upward speed (launch), spin and flips. | Real game, airport apron |
| `probe.mjs` | What collider stops Nico at a spot (shape, size, creator file:line), what is drawn there, plus a screenshot. | Real game |

Reports: `docs/v2/reports/combat-{range,move,ram}-{before,after}.json`, `combat-move-vault.json`,
`combat-probe-*.json`. Shots: `docs/v2/shots/combat_nov20/`.

## Shooting (pistol, single aimed shots, 108 per run)

The hit rate counts only shots where the crosshair was on that zone at the instant of the shot.

| | Before | After |
| --- | --- | --- |
| **Overall: bullet hit the zone the crosshair was on** | **66 %** | **97.5 %** |
| Head | 70 % | 98 % |
| Torso | 58 % | 96 % |
| Standing target, Nico still | 69 % | **100 %** |
| Head at 30 m (standing / walking / crouched) | 17 % / 0 % / 0 % | 100 % / 80 % / 100 % |
| Torso at 30 m, standing | **0 / 6** (crosshair on the chest, every shot missed) | 6 / 6 |
| Strafing shooter, 15 m torso | 0 / 6 in the zone | 6 / 6 |
| Aimed spread, still (rad) | 0.0070 (21 cm at 30 m) | 0.00106 (3 cm at 30 m), after a 0.3 s settle |
| Crosshair on the visible body but no hit zone | 0 | 0 |

The two remaining misses (walking targets) were bullets taken by the 5 m walker crossing the line of fire. That is
intended: someone who steps in front takes the bullet.

**Why it was luck before:**
1. **The bullet left from the shoulder toward a point the camera picked.** That point was on the front of the
   person's movement capsule, which bullets ignore, not on the limb. From the shoulder's angle the line then passed
   beside the limb. At 30 m this made a chest-centered shot miss every time.
2. **The aimed spread was a 21 cm disc at 30 m**, with no reward for standing still. A careful aimed head shot was a
   coin toss, and the crosshair did not show it.
3. **The yaw recoil had a random term**, so follow-up shots landed differently each time.
4. **Bullets skipped every kinematic collider** (doors, boats, aircraft). They now skip only people's movement
   capsules, because limbs are tested exactly. In sealed spaces (the metro), bullets ignore the street ground that is
   hidden from the player.

**Fixes (`src/gameplay/weapons.js`):**
- **What the crosshair is on decides the hit.** Each pellet casts its own ray from the camera through the spread cone
  (the same cone the reticle draws), and the bullet flies from the gun to that point.
  - If nothing solid stands between the gun and that point, the limb under the crosshair is hit.
  - Someone stepping into the line still takes the bullet.
  - A wall in the gun's way (a corner the camera sees past) still stops it.
- **Spread rules, the same every time:**
  - Aimed and standing still for 0.3 s tightens the cone: handguns and rifles to 15 %, snipers to 10 %, SMGs to 40 %.
    Shotguns keep their pattern.
  - Moving and jumping widen it.
  - Bloom per shot is gone within a second.
- **Recoil:** the random yaw kick is removed; the per-class pattern stays.
- **Damage:** unchanged and per zone. Example, pistol: head 120 (one-shot kill), chest 37.5, arm 21, leg 22.5.

**HUD (`src/ui/hud.js`, `hud.css`):**
- The reticle gap is computed from `weapons.spread()` and the field of view (it used to be a fixed speed guess).
- The reticle turns red on a person.
- It turns hollow and dims when the gun's line is blocked.
- A confirmed headshot shows a gold hit marker; a kill shows red.

## Aim assist and lock-on (new: `src/gameplay/combat/aimAssist.js`)

This was a setting with no code behind it (Settings > Assists > Aim assist: off / light / strong).

| Rule | Light | Strong |
| --- | --- | --- |
| Pressing aim picks the person closest to the crosshair, in range and in plain view; threats (cops, fighters) win near ties | 4 deg cone | 9 deg cone |
| The crosshair eases onto the chest, never the head (headshots stay the player's skill) | 0.14 s | 0.10 s |
| Soft lock: the crosshair carries along with the target's motion, and the mouse still moves freely on top | 60 % of the motion | 100 % |

- Pulling the crosshair to 3x the cone off the target drops the lock.
- `X` while aiming is a hard lock within 30 deg; `X` again cycles to the next person.
- A diamond marker shows the locked target.

Measured on the 15 m target, aim pressed off the chest by:

| Offset | Light | Strong |
| --- | --- | --- |
| 1.7 deg | locked, 0.05 deg off (standing) / 0.4 deg (walking) | locked, 0.04 deg / 0.06 deg |
| 3.4 deg | locked, 0.05 deg / 0.2 deg | locked, 0.04 deg / 0.06 deg |
| 5.7 deg | no lock (outside the cone, as designed) | locked, 0.04 deg / 0.05 deg |

Before, none of these locked.

The precision runs above use aim assist off.

## Melee (fists, one punch per try)

| | Before | After |
| --- | --- | --- |
| Connected, 0.45 - 1.3 m, facing or turned up to 60 deg | 4 / 12 | **12 / 12** |
| Point blank (0.45 m, facing) | miss | hit |
| 1.6 m (out of reach) | miss | miss (a clean, predictable miss) |

**Why it whiffed before:** the fist was a thin 9 cm segment swept 0.74 - 0.9 m ahead of the shoulder at a fixed
height. At point blank it passed beyond the body, and at 1.3 m it fell short.

**Now:**
- A swing picks the closest person within the weapon's reach plus 0.6 m for the two bodies, inside a 75 deg
  half-cone of where Nico faces or the camera looks.
- He turns to face that person, and the blow connects if they are still in reach and in front when it lands.
- The swept arc still hits anyone who walks into it.
- Melee hits fire `hitConfirm`, so the hit marker shows.

**Hit reactions (`src/npc/peds.js`):** heavy blows (third punch of a combo, a sprinting punch, more than 85 damage)
now always knock people down; other blows always stagger them. Before, it was a 60 % dice roll. This hunk was
committed along with the ragdoll agent's 6ddb315c.

## Movement collision

| | Before | After |
| --- | --- | --- |
| Camera inside a wall, back to the wall while aiming (Key Largo, 2 walls) | 14 / 76 frames (9 / 37 and 4 / 28 on the repeat) | **0 / 89** |
| Camera inside a wall, Downtown second wall | 5 / 48 | 0 / 30 |
| Curb runs reached (walk, jog, 35 deg diagonal) | all except the cases below | all except the cutscene spot |
| Fell through ground (frames) | 0 | 0 |
| Wall slide snag frames | 0 | 0 |

**Camera clipping (`src/main.js`).** On foot, the camera was never allowed closer than 0.6 m to the shoulder pivot.
With Nico's back to a wall or a fence, that parked the lens inside the wall. On foot the floor is now 0.12 m; the car
camera keeps 0.6 m.

**Stuck cases (`probe.mjs`):**
- **Homestead (-1468, 2714), stuck 8 - 15 s:** a real, visible 1.2 m breeze-block yard wall
  (`probe_homestead.png`). It is vaultable. My curb finder now checks clearance at knee height too.
- **Downtown (497, -600), stuck 13 - 21 s, and the "camera inside" frames there:** a story cutscene starts at that
  spot (Nico is scripted and the camera is the cinematic one; `probe_downtown.png`). It is not collision.
- **Key Largo jog, stuck once for 6.8 s in the air on a curb:** not reproduced in the later two runs on the same
  curbs (0 s). No change made.

**Phantom audit** (`tools/v2/physics/phantoms.mjs --areas downtown,keys,homestead --stops 3`):
- 0 road phantoms per km.
- 2 static trimesh clusters Downtown, both out of view (buildings drawn only by the far LOD). Nothing in view to fix.
- Keys and Homestead did not stream within the audit's stop time (0 m of road sampled).
- Report: `physics-phantoms-combat-before.json`.

**Vault (`src/player/vault.v2.js`).** Measured on the range page:
- 5 obstacles x 2 run-up angles (0 and 34 deg) x 2 jump distances (face 0.75 m and 1.15 m) = 20 run-ups.
- The old probe is replayed at the same instant on the same approach.

| Obstacle | Old probe | New |
| --- | --- | --- |
| Box 0.6 m | 4 / 4 | 4 / 4 |
| Box 0.9 m | 4 / 4 | 4 / 4 |
| Wall 1.15 m | 4 / 4 | 4 / 4 |
| Fence 4 cm | **0 / 4** (the single top ray 12 cm past the face landed behind the board) | 4 / 4 |
| Bar railing (2.5 cm bars, 11.5 cm gaps) | **0 / 4** (the knee ray passed between the bars) | 4 / 4 |
| **Run-up test** | **12 / 20** | **20 / 20** |
| Jump pressed early, 1.9 - 2.5 m from the face | 0 / 20 | **18 / 20** (the 2 misses: pressed 2.4 m out at walking pace, still short of reach when the 0.35 s buffer ended) |
| False vaults: jump while running on flat ground | - | 0 / 4 |
| False vaults: running at a parked car's side, jump at 0.6 / 1.2 / 2.0 m | - | 0 vaults, 0 onto the roof |

What changed in the probe:
- **The face is found by a grid of 12 rays:** 4 heights (knee, hip, waist, rail) x 3 columns 6 cm apart.
- **The top is found from 3 depths past the face.**
- **Reach is 1.5 m (was 1.0 m).**

**Run-up buffer.**
- Jump pressed while running, with a vaultable obstacle up to 2.5 m ahead, is remembered for 0.35 s.
- Each physics step in that window, the probe runs again from where Nico is now, measured from the ground under him.
- The vault starts as soon as the obstacle is in reach. A jump that already began turns into the vault mid-air.
- Never onto a car from the air.
- With nothing ahead, it stays a plain jump and nothing is buffered.

**Test-harness bug found on the way.** Right after a vault, the run-up test's teleport back to the start sometimes did
not take. Nico then "pressed jump" past the obstacle, which is what made the earlier counts 10 / 20. `place()` now
checks that the teleport took. Reports: `combat-move-vault2.json` (run-up), `combat-move-vault-early.json` (early
press).

**Crosshair in the real game** (`tools/v2/combat/xhair.mjs`):
- `xhair_on_target.png`: the reticle is red on a person 8 m away; `aimInfo` reports zone `head`.
- `xhair_blocked.png`: a post just in front of Nico, on the side away from the camera, blocks the gun's line but not
  the camera's view. The reticle goes hollow (`blocked: true`).
- `xhair_headshot.png`: after the shot, the gold headshot marker (`ps-hitm on head`).

## Vehicle hits (`src/vehicles/vehicles.js`)

The car-vs-pedestrian hits belong to the police agent and were not touched.

The same crash, twice (damage to the driven sedan):

| | Before | After |
| --- | --- | --- |
| Car 30 km/h | 14 / 12 | 11 / 0 (2nd run: the car stopped at 10 km/h before the hit) |
| Car 60 km/h | 106 / 176 | 131 / 164 |
| Car 90 km/h | **361 / 182** | 315 / 335 |
| Wall 30 km/h | 13 / 17 | 78 / 118 |
| Wall 60 km/h | **4 / 115** | 280 / 331 |
| Wall 90 km/h | 94 / 229 | 206 / (session ended) |
| Launches (upward speed), flips | 0, 0 | 0, 0 |

**Cause:** an impact spreads over 1 - 3 drawn frames depending on the frame rate. Only the first frame's share of the
velocity change counted, and a 0.25 s cooldown dropped the rest. So the same 60 km/h wall hit cost 4 or 115 health.

**Fix:** the velocity change is summed over a 0.12 s window from the first frame over the threshold, then applied
once.

**Results:** repeats now agree within about 20 % (60 / 90 km/h), and damage rises with speed. Wall hits cost more
than before, because the whole impact now counts.

**Caveat:** the test lane on the airport apron has something low that the car meets just before the target (the
contact gap is never reached). The comparison is still the same crash repeated, but the absolute numbers include it.

## Not done / open

- Crouched targets' torso: the cower pose puts the arms in front of the chest, so the test's chest aim point lands on
  an arm zone (0 shots counted in either run). Crouched heads: 18 / 18 after.
- The full-game shooting run (`range.mjs` without `--range`) works but needs about 8 minutes of boot under load.
