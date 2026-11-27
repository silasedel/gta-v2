# Strip mall: the downtown move (status Nov 21, end of session)

## What the game does now (default)

- The MONEYSHIFT strip mall stays on 21st St, Miami Beach (storefront 882), as committed in f4f69413, with the robbery
  mission there.
- Shared kit code that is new in this commit and inert for the 21st St site:
  - `src/world/stripmall/overpass.js`: the scenery viaduct.
  - `src/world/stripmall/cafe.js`: the one-story CAFE CUBANO.
  - In `kit.js`: the roof stair, the side fire escape and a roof parapet (the parapet is added on every site). The
    upper body collider now reaches the roof deck.
- `?downtown=1` builds the downtown site instead (`sites.js` id `moneyshift-downtown`, storefront 1418 on NE 2nd Ave):
  - the strip mall, with a deeper back (-17.8), a roof stair and a west fire escape;
  - the overpass along NE 5th St just past the west end (a straight deck from v -58 to 50, about 11 m up, bents at
    v -54, -24, 6 and 47 with the columns on the sidewalks);
  - CAFE CUBANO on storefront 1408 across the street.
- With `?downtown=1` only the buildings move: the robbery mission still plays at 21st St.

## Verified downtown (with ?downtown=1 and the mission patch applied)

- The buildings, overpass and cafe build with no console errors.
- At the concept angle the overpass reads upper left (shot `d1_lot_sun` in the session scratchpad).
- The interior door link works: `tools/v2/strip/walkin.mjs` reports ENTERED STORE true.
- intro2.robbery passed in 5 of 5 headless runs.

## Not done: the escape (intro2.escape) never passed downtown

- With the route patch applied, the patrols catch her at the foot of the west stair and on the walkway.
- In one run she was tased lying on the walkway, and stayed there until a fix that clears the stun script.
- In one run she ended up at ground level after reaching the roof. The cause is unknown; the parapet was added after that
  run. A police-free route check (`tools/v2/strip/route.mjs`) was written but never finished.

## Next steps

1. Apply `docs/v2/briefs/resume_nov20/stripmall_downtown_mission.patch` (`git apply`). It moves the mission downtown:
   - `robberyBlock.js`: SHOP_LOT 1418, CAFE_LOT 1408, the new FRAME, SPOTS, ROOF_Y, WALKWAY_Y, and rooftop-clutter-only
     `buildEscapeRoute`;
   - `intro2.escape.js`: new steps and texts, shrugging off taser stuns;
   - `payday.js` and `robberyCafe.js`: the new lots, Café Cubano;
   - `intro2Robbery.js`: no mission awning;
   - `intro2.robbery.js`: cop1 at (-3, 14.2);
   - `intro2-robbery-test.mjs`: the new route walk, mashing G when grabbed, waiting out cutscenes.

   Then make downtown the default:
   - remove `enabled` from the downtown site and delete the 21st St entry, or flip `DOWNTOWN`;
   - make robberyBlock read the same flag, or just keep the patch values.
2. Run `node tools/v2/strip/route.mjs` (police-free) until every point is `ok`, especially the roof stair top landing and
   catwalk (v -3.1 .. -1.8), the roof crossing, and the west fire escape (v -17.3 .. -7.9).
3. Make the chase fair downtown. The walkway and stairs face the street, unlike the old alley fire escape. Options:
   - in intro2.escape, keep officers off the strip mall's stairs (no grabs above y 1, or while `ctx.step` is
     fireEscape/roofs);
   - or delay the patrol cars (cop1 / cop2 spawn) until she is on the walkway.
4. Run `node tools/v2/story/intro2-robbery-test.mjs --missions robbery,escape` twice; both runs must pass.
5. Re-shoot the concept angle: `node tools/v2/strip/shots.mjs --tag after --q '&downtown=1' --views lot_sun,night,front,aerial`.
   `lot_sun` is 13:30 with clear weather forced. Also run `--tag before --q '&downtown=1&strip=0'`.
6. Voice line to regenerate after the move: Police "She’s running! West side!" (it was "East side!").
   `robbery_01sxhhj` (MoneyShift) is already listed.
7. Commit with pathspecs.
