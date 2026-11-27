# Seating in cars and boats, Nov 21

The user said: "some stuff sits in cars and boats, rn hes sometimes weirdly warped or just turned weird".

## How it was checked

`tools/v2/player/seats_nov21.mjs` drives the real game headless (`tools/v2/browser.mjs`). Nico walks up to each
vehicle's driver door and presses F, the way a player does. For boats he stands beside the hull and presses F.

For each vehicle it shoots:
- an idle side cutaway and an idle front cutaway;
- a front cutaway while driving with the wheel turned (W + A held);
- for cars, an NPC passenger beside Nico, then an NPC driver alone.

Every seated person is measured with `src/npc/seatAudit.js`: crown to headliner, head and back against the seat,
pelvis roll, side lean, and each palm's distance to the wheel or grip. The tool adds three more measures:
- **facing**: the pelvis yaw against the seat's forward axis;
- **skew**: how far any bone's world frame is from square;
- **shear**: how far the character root's world frame is from square and uniform.

Coverage:
- **Cars (23):** sedan1, sedan2, sedan3, sedan8, sedan10, coupe2, conv1, super4, super5, suv2, suv4, suv7, suv9,
  suv13, suv15, truck5, truck10, truck13, van1, van6, van7, police1, hatch1. Fourteen of these were re-exported
  tonight.
- **Boats (7):** console (the intro's boat), skiff, racer, cruiser, police, airboat, jetski.

Shots are in `docs/v2/shots/seats_nov21/before/` and `docs/v2/shots/seats_nov21/after/`, with numbers in each
folder's `report.json`. Sheets are in `docs/v2/shots/seats_nov21/sheets/`. Before = the code at a7c35ab7. The
before cars were parked downtown at a 0.6 rad heading, and some of them landed against buildings. After was run on
an airport runway, so the before shots of super4/5, suv13, suv15, truck5, truck13 and hatch1 are not usable for
comparison.

## What was wrong, and the fixes

### 1. Boats: turned about 23 degrees at every helm (the "turned weird")

Every boat showed the same 22.9 degrees, which was the boat's own spawn heading of 0.4 rad. The order of events:
1. Pressing F seated Nico at once.
2. `boats.js` only starts the boarding move on its next physics step, when it sees `playerDriven` flip, so the
   seat's "wait for the boarding" check saw nothing yet.
3. Once the boarding started, `main.js`'s boarding pose wrote the boat's **world** heading and world position into
   his root, which by then was already parented to the hull.
4. The seat solver places the hips but never turns the root, so the wrong yaw stayed for the whole ride.

The result: he stood twisted beside the console with his hands 17-18 cm off the wheel. With the hips, feet and
hands pulled back toward the hull's frame, his body read as warped.

Fixes:
- `src/player/seat.js`: boats always wait. The seat stays pending until the boarding move has run and ended, or
  for 0.5 s if it never starts.
- `src/player/seat.js`: once the slide-in is over, every update puts the root's yaw back to the seat's yaw. This
  guards against any other writer.
- `src/main.js`: the boarding pose is applied only while Nico's root is still in the world (`parent === game.scene`).

After: facing is 0 on all 7 boats and every car.

### 2. Low standing helm on the console boats (intro boat cc26 and skiff cc21)

Measured in game: the deck under the helm is at 0.12 m and the wheel hub at 0.75 m (boat frame), so the wheel really
is 0.63 m above the deck. There is no raised standing step: the rays behind the wheel hit only the non-skid deck and
the leaning post (bolster at 1.02-1.06 m). Standing straight, his palms hung 15-18 cm short of the rim.

The first fix (knees bent 18 cm, a 20 degree lean, plus the reach fit's 25 cm step and 28 degree lean) read wrong in
the lead's review: he leaned backward with bent knees on the console and hunched over the skiff's wheel. Second fix
(lead review, Nov 21):
- grips at eleven and one o'clock on the rim;
- torso upright, at most 8 degrees forward (anchor recline 3 - up to 11), never backward;
- soft knees, up to 12 cm (the `crouch` anchor field, honored by the standing branch in `src/npc/seat.js`);
- the reach fit no longer leans a standing driver at all and steps him at most 6 cm (`reachGrip`): the arms reach
  down to the rim.

Console and skiff: palms 8 / 11 cm off the rim (were 17 / 18), torso 4 degrees forward, side lean 0.

### 3. The police boat (Patrol 29): standing on its T-top

Lead review: "he stands on a flat dark slab with a blue box". The hull was not missing: the boat draws in full when
seen from 9 m (`docs/v2/shots/seats_nov21/after/boat_police_far.jpg`). The dark slab with legs was the T-top seen
from beside it and the blue box was its light bar. `benchHelmAnchor` (the v1 hull with no modeled wheel) probed the
deck and the helm bench with rays starting 3 m up, and they stopped on the T-top's roof, so Nico stood on the roof.
The rays now start just above the gunwale (sheer + 0.9 m), under the top. He sits on the helm bench (deck 0.81 m,
hip 1.48 m) with his hands on the console.

### 4. Hands leaving the wheel while steering

On a hard turn, one hand followed the rim up toward the top of the wheel, which leans away from him. It went out of
reach, palm 11-15 cm off the rim with the arm locked straight. This showed in sedan1, sedan10, coupe2, suv2, suv7,
suv9 and police1.

Drivers whose idle grip was already dropped to quarter-to-four had it worst: the turn pulled that hand up to 43
degrees from the top.

Fix in `src/npc/seat.js` (the shared solver, so NPC drivers get it too): each hand can rise at most 20 degrees from
where it rests on the wheel, and can go down by up to 40 degrees. Past that, the rim slides through the grip.

Worst palm-to-rim distance while turning, before and after:

| Car | Before | After |
| --- | --- | --- |
| sedan1 | 14.5 cm | 6.6 cm |
| coupe2 | 13.0 cm | 6.2 cm |
| suv2 | 11.6 cm | 4.5 cm |
| suv7 | 12.4 cm | 7.2 cm |
| suv9 | 15.4 cm | 8.5 cm |
| police1 | 11.5 cm | 5.0 cm |
| sedan10 | 15.3 cm | 10.2 cm |

sedan10's idle grip is already 8.7 cm out: the reach fit had given up there.

### 5. super5 head through the roof, suv15 head in the headrest

In both cabins the seat-back probe takes the low roof header or pillar in front of the head for the headrest. The
back fit then sat him bolt upright (super5 recline 7 degrees, crown 14 cm through the roof), or (suv15) treated the
head as 29 cm into the headrest and sank and tucked him until his crown still poked 12 cm through. Hand fits in
`SEAT_FIX` (`src/npc/seat.js`, both front seats), with a new `noBack` flag that skips the misreading back fit:
- super5: hip 9 cm lower, 28 degree recline: crown 13 cm under the headliner, back on the seat back;
- suv15: hip 6 cm lower, 18 degree recline: crown 7 cm under the headliner.
The audit still prints "hips in cushion" for both: the same misread probe gives the cushion height. The side shots
show him on the cushion.

## Checked and ruled out

- **Tonight's car re-exports (174e6227, e4584a55):**
  - For all 20 cars, the seat and steering anchors in the sidecars are identical to 174e6227^.
  - The GLB scene roots have no rotation, scale or mirroring, and no node has a negative scale.
  - In game, every car seats Nico at facing 0, with shear 0 on his root.
- **Gun hold / IK (gunHold.js, d5777f08, 7dafe2a1, 569aebd6):**
  - `weapons.js` gives no held model and runs no `holdWeapon` while `inCar`, so the blade stance (torso turn) and
    the collarbone swing never run in a vehicle.
  - The drive-by arm aim is the only arm code in a car, and only while aiming.
- **Sit clips and the train's seat:**
  - `sit_down` / `stand_up` are bench-sitter styles in `npc/arch/character.js` and `npc/peds.js`.
  - `rideSeat.js` (0832b517) is imported only by `world/metro/metro.v2.js`.
  - Vehicle seats use the drive pose plus the seat solver, so none of these reach them.
- **NPC drivers and passengers:** facing within 1.6 degrees, skew 0, shear 0 in every car.

## What's left

- **truck5 / truck13:** they fail the crown audit (-39 / -32 cm) for Nico and NPCs alike. The cutaways show him
  upright under a high cab roof, so the roof probe likely hits an overhead console. These were not changed.
- **super4:** the back is 27-31 cm "in the seat back" by the probe, though the shots look normal. Probably the
  probe again.
- **Skew of 2-6 degrees in Nico's bones (hands, feet):**
  - It comes from `characterModel.js`'s holder scale `(1, 1, 0.96)` above the armature (there since the first
    commit) plus his build bone scales, which the needs system changes.
  - It was not visible in the shots, and it is not from tonight. Removing it means moving the 0.96 depth scale and
    the build scales out of the bone hierarchy, which would change every character.
- **NPC drivers with a low grip:** some sit with their hands 9-20 cm off the rim at idle (sedan1, sedan10, suv7).
  This is the existing reach fit, not tonight's work.
- **The seat probe cache key** (`npc/seat.js probeModelKey`) uses the model's dimensions, not its mesh. A player
  whose browser measured a car before a re-export keeps the old probe. Interiors did not change tonight, so it is
  harmless now.
- **Test harness:** spawning a boat from a CDP eval can hit Rapier's "recursive use" guard and halt physics. The
  tool retries between frames, but one run still lost its airboat and jet ski shots that way.
