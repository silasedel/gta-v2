# What would help (from the user), Nov 20

Each item works today with a stand-in, so none of them block anything. Exact wording for each is in `REQUESTS.md`. Drop the files in the folder given; the agents file, convert and level them.

## Animations: sourced by the agents (Nov 21 pm), nothing needed from you
Found and downloaded by the animation agent (free for commercial use, credits in `CREDITS.md`): the CMU Graphics Lab
Motion Capture Database (BVH) and more of the Quaternius Universal Animation Library 1 / 2 (CC0), retargeted to the
people rig and the player (`tools/v2/npcs/bake_cmu.mjs`, `bake_ual.mjs`; frames in `docs/v2/shots/anims_nov21/`).
- Swimming: treading water, front crawl, breaststroke under water (the player while diving), wading walk, ladder
  climb, climb out onto a ledge (UAL climb-up). **Sourced.**
- Lying on the back with a hand behind the head: the inmates on the prison bunks. **Sourced.**
- Grabbing and tackling: grab and pull, struggling in a hold (held people play it now), breaking free, shoved
  (stumble back), tackle (diving fall), tackled (fall onto the back), plus punches, kicks, boxing stance, duck.
  **Sourced.**
- Idle and social: waiting, smoking, laughing, arguing, waving, shrug, answering a phone, sitting with a leg crossed,
  sitting on the ground; walks: limp, drunk, sneak / crouch (the player's C), carrying. **Sourced.**
- Not found free (stand-ins stay, not asked of you): a surface dive, jumping into water, getting in / out of a car, a
  two-person wrestling clinch.

## Sounds (royalty free, Ogg or WAV, no music) → `Models/_Inbox/audio/`
Already in the game from the user's Nov 20 batches (commit 4b1b2ecd, and the Nov 20 night batch: `docs/v2/reports/sfx_nov20b.md`): police radio, cell door slam, keys and lock, prison buzzer, outboard and diesel boats, prop planes and jets, swamp night insects and frogs, car fire loop, car explosions (close, distant and a big one), car crash, engine starts; bone snaps and crunches, body hit by a car, blood splats and wet hits, heavy fatal hits, punches (light, heavy, knockout) and a heavy whoosh, body falls (hard and soft ground), metal debris and metal impacts, footsteps on metal stairs (the fire escape), water lapping (docks and the hull), an industrial drone (tunnels, the prison block), a suppressed shot and a heavy shotgun.

Still missing:
- **Intro:**
  - cell-block murmur: a crowd of men talking and echoing in a prison block, a loop ([Pixabay: prison ambience](https://pixabay.com/sound-effects/search/prison%20ambience/))
  - floatplane cockpit interior loop ([Pixabay: cockpit propeller](https://pixabay.com/sound-effects/search/cockpit%20propeller/))
- **Gore and bodies (nice to have; one recording each today, cut into variants):**
  - more bone breaks from a different source (the six snaps today all come from one recording) ([Pixabay: bone break](https://pixabay.com/sound-effects/search/bone%20break/))
  - body fall on asphalt, several takes (two thumps today, from one take) ([Pixabay: body fall](https://pixabay.com/sound-effects/search/body%20fall/))
- **Ambience:**
  - subway tunnel: a train passing in a tunnel and the platform hum, a loop ([Pixabay: subway tunnel](https://pixabay.com/sound-effects/search/subway%20tunnel/))

## Models (free game assets, PBR, under ~20-25k triangles) → `Models/_Inbox/`
- **Everglades:**
  - great egret (flying with flap animation, plus a standing pose); web search Nov 21 (Poly Haven, Sketchfab CC0/CC-BY): only low-poly unrigged birds, still wanted
  - ~~wooden 3-level observation tower~~ RECEIVED
  - ~~live oak with Spanish moss~~ RECEIVED
  - saw palmetto clump; web search Nov 21: nothing free, still wanted
- **Subway (user, Nov 20: "the subway thingys look bad"), most wanted first:**
  - **security guard character** (rigged humanoid, Mixamo-compatible): navy or black security uniform with "SECURITY" on the back, duty belt with radio, cap optional; male and female if possible. Search Sketchfab "security guard rigged" (CC-BY or CC0) or Mixamo's characters. Stand-in now: the library police officer (NPC 63) retextured as security.
  - tripod turnstile bank (metro gates): brushed stainless cabinets with three rotating arms, 3-5 lanes, the arms as a separate rigged or split mesh so they can turn, a card reader with a status light; search Sketchfab "tripod turnstile" / "metro turnstile" (CC-BY or CC0, under ~20k tris). Code-built stand-in now: src/world/metro/fare.js
  - ticket vending machine (metro / train ticket kiosk): free-standing, touch screen, card reader, coin and note slots, ticket tray; search Sketchfab "ticket vending machine" / "metro ticket machine" (under ~15k tris). Code-built stand-in now: src/world/metro/fare.js
  - ~~security guard baton and taser~~ RECEIVED
  - platform screen door module
  - linear LED pendant light
  - hanging wayfinding sign frame
  - route-map totem
  - (web search Nov 21 for the four above: no free model; still wanted)

## Guns and weapons (Nov 21): only your downloaded models from now on → `Models/_Inbox/` (or just ~/Downloads)
Textured PBR, under ~20-30k triangles, separate magazine if possible. 20 of the 29 weapons already use your library models; these still need one:

**Missing entirely (code-built today):**
1. ~~**Pump-action shotgun**~~ RECEIVED (Nov 21, remington-870-shotgun.zip -> `shotgun1`, wood stock; in the game)
2. ~~**Sawed-off double-barrel shotgun**~~ RECEIVED (Nov 21, sawed-off-double-barrel-shotgun.zip -> `sawnoff1`; in the game)
3. ~~**Revolver**~~ RECEIVED (Nov 21, 38-special-revolver.zip -> `revolver1`, blued 6-inch; in the game)
4. ~~**Switchblade / folding knife**~~ RECEIVED (Nov 21, switchblade.zip -> `switchblade1`, the knife; in the game)
5. ~~**Glass bottle**~~ RECEIVED (Nov 21, glass-bottle.zip in `Models/_Inbox/nov21_guns/throwable/`; untextured, needs a glass material, not wired yet)
6. ~~**Molotov cocktail**~~ RECEIVED (Nov 21, three versions in `Models/_Inbox/nov21_guns/throwable/`; best one has a brand label to repaint, not wired yet)

**Also:** a **duffel bag** (black sports duffel, for the robbery cash bag).

**Replace (your current ones are untextured gray):**
7. ~~**A textured service pistol**~~ RECEIVED (Nov 21, Beretta APX / SIG P210 / Type 64 in `Models/_Inbox/nov21_guns/pistol/`, not swapped yet) to replace "Handgun 5, Untextured Grey Pistol" (the Saltworks Tactical .45)
8. ~~**A textured modern assault rifle**~~ RECEIVED (Nov 21, AK-74M / AK-47 / QBZ-56C in `Models/_Inbox/nov21_guns/rifle/`, not swapped yet) to replace "Rifle 4, Plain Grey Modern Assault Rifle" (the default Biscayne GR-27, the one you see most)
9. **A textured battle rifle** to replace "Rifle 6, Plain Grey Scoped Battle Rifle" (still wanted; QBZ-56C is a stopgap)

Sorted list of every Nov 21 gun zip with the next steps: `Models/_Inbox/nov21_guns/INDEX.md` (local, Models/ is gitignored).

Already wired from your library: the frag grenade model (Grenade 1) goes onto the thrown grenade next.

## Received Nov 21 (in `Models/_Inbox/nov21_user/`, being wired in now)
- Ceiling fans x6 (classic, tropical, old, plain x2, "conion"): bars, cafes, restaurants, Nico's house, porches, payday, prison
- Electric wall fan, industrial damaged fan
- Lockers: single locker, metal school lockers, worn school lockers
- Safes x2 (old safe, safe model): RECEIVED and IN THE GAME (Nov 21). The rectangular keypad safe (safe-model.zip) is the floor safe under the boards in Nico's bedroom: lift the boards, open it, keep cash safe from death and arrest (story/floor_safe.glb, tools/v2/library/build_safe.sh; shots docs/v2/shots/safe_nov21/). The round-cornered dial safe (old-safe.zip, one mesh, no separate door) is unpacked in Models/_Incoming_nov21/safes/old-safe/ and unused
- Exit signs x2, exit door
- Police baton x2, taser, yellow taser, taser holster: cop and metro guard belts
- Everglades observation tower, live oak tree
- Train station, abandoned metro station (to judge as metro dressing)

## Small props with no model yet (code-built today, Nov 21) → `Models/_Inbox/`
Free game assets, PBR, low poly (under ~5–10k triangles each). Most visible first:
1. ~~**Small office safe**~~ RECEIVED (Nov 21) (shop back rooms, payday counter)
2. **Espresso machine** (cafe)
3. ~~**Beer taps / tap tower**~~ SOURCED (web, CC-BY 4.0): "CC0 - Beer Tap" by plaggy, three stainless towers per bar (`fixtures/dining.js beerTaps`)
4. **Fast-food kitchen line**: shake machine (the fry station is in)
5. **Gas station coffee station**
6. **Chandelier** (casino)
7. **Bolted steel stool and wall shelf** (prison cell)
8. **Banker's desk lamp** (green shade) and a **ceramic coffee mug** (prison office)
9. **Hotel lobby sofa**, modern (the deco lobby; the luxury lobby has the chesterfield, the motel the worn leather sofa)
10. **Gun / jewelry glass display counter** (gun shop, pawn, jeweler)
11. ~~**Small office desk**~~ SOURCED (web, CC0): Poly Haven Metal Office Desk cut to 1.3 m, in every shop back office (`fixtures/backroom.js officeDesk`); the prison counselor's desk stays code-built (cutscene framing)
12. **Hotel bellhop luggage cart** (brass, with a hanging rail; hotel lobby)
13. **Single checkout lane** (one counter with a belt; grocery); web search Nov 21: only a seated European double island (CC-BY, 51k tris, poor materials), not used, still wanted

Already handled from the library (Nov 21): dumpster, CCTV dome, wall clock, caged TV, stock shelving, lifeguard tower, pallets, buckets, grill, window AC, propane, office desk, toilet/sink, reception desk, luggage cart, checkout lane, pastry case, mop bucket, booths, satellite dish, utility poles, porch chairs and pots.

## Received and in the game
- **Ceiling fans** (Nov 21): classic-ceiling-fan.zip in the cafes, restaurants and Nico's living room and bedroom;
  tropical-ceiling-fan.zip (palm-leaf blades) in the dive / tiki bars, Low Tide Lola's and on the house porches;
  old-ceiling-fan.zip over the payday loans lobby (`src/world/props/ceilingFan.js`). Spares: ceiling-fan, ceiling-fan (1),
  conion ceiling fan.
- **Lockers** (Nov 21): locker.zip (a three-door bank and a single) in every shop back room that had code lockers
  (barber, fast food, grocery, liquor, pawn, gun shop, gas station; `fixtures/backroom.js lockers`).
- **Filing cabinet** (Nov 21): filing-cabinet-16mb.zip's four-drawer cabinet, the pair in the prison counselor's office
  (`story/sets/prisonOffice.js`). Shop offices never had one; filing-cabinet.zip and filing-cabinet-6mb.zip are spares.
- **Wall fan** (Nov 21): electric-wall-fan.zip on the walls of the classic / barberia barber shops and the gas stations,
  blades turning (`fixtures/retail.js wallFan`). Payday loans has a ceiling fan instead.
- **Barber chair** (Nov 21): the second barber-chair.zip (black leather hydraulic chair, 9k tris) at every barber station
  (`fixtures/specialty.js barberChair`).
- **Police baton** (Nov 21): police-baton (1).zip (side-handle PR-24, 0.61 m) hung on the left hip of every police officer
  and metro guard (`src/npc/dutyBelt.js`). The police people already carry a modeled taser holster, so the taser downloads
  are spares (hand props later).
- **EXIT sign** (Nov 21): exit-sign (1).zip (US housing, red lit letters) over every shop and bar door that had the code
  sign (`fixtures/retail.js exitSign`). exit-sign.zip is a European pictogram (not used); exit-door.zip not used yet.
- **Barber pole** (Nov 21): barbers-pole.zip on the barber shop facades and inside by the door, its stripes turning
  (`fixtures/specialty.js barberPole`).
- **Pool table** (Nov 21): pool-table-traditional.zip (8 ft table, racked balls, a cue on the felt) in the bars with a
  pool table (`fixtures/dining.js poolTable`).
- **EV charger** (Nov 21): ev-charging-model.zip (DC post, two plugs) at every gas station's charger spots and Nico's
  garage (`src/vehicles/ownership/stations.js`). bmw-korea-i-home-charger.zip not used (a car brand's product).
- **Desk phone** (Nov 21): office-phone.zip (keypad phone, handset on the cradle; charcoal, its map never wired) on the
  prison counselor's desk (`story/sets/prisonOffice.js`). desk-phone.zip (a big-screen VoIP phone) is a spare.
- **Hand truck** (Nov 21): simple-dolly.zip in the shop back rooms (`fixtures/backroom.js handTruck`).
- **Chesterfield sofa** (Nov 21): chesterfield-sofa.zip (brown tufted leather, 12k tris) in the luxury hotel lobby
  (`fixtures/venue.js sofa` model option); old-sofa.zip (worn black leather) in the motel lobby. sofa-web.zip (black
  chesterfield, 156k tris) is a spare.
- **Hot dog roller grill** (Nov 21): hot-dog-roller-game-ready-asset.zip on the gas stations' food counter, the hot
  dogs and taquitos on its rollers (`types/gas_convenience.js`).
- **Fry station** (Nov 21): deep-fryer.zip (dump station, three-well fryer, holding cabinet, cart) at the left end of every
  fast-food kitchen line in place of the code fryers and flat grill (`types/fastfood.js`).
- **Observation tower** (Nov 21): observation-tower.zip at the Everglades bend on the airboat route, 18 m so the lookout
  clears the hammock, decimated to 20k tris with the repo's Poly Haven wood / steel / tin sets (`tools/v2/library/tower.py`,
  `src/world/everglades/tower.js`). Climbable: seven timber flights up its axis to the lookout floor (11.6 m), with
  floor and rail colliders; `?libswap=0` brings back the code tower.
- **Flat-top griddle** (Nov 21): old-flat-top-grill-commercial-burger-griddle.zip beside the fry station when the line has
  room, the maker's nameplate and badge painted out of its maps (`tools/v2/library/griddle_tex.py`).
- **Flagpole and flag** (Nov 21): world-war-2-usa-flag-animation.zip (11 m pole, skinned flag with its waving clip) at
  every police station; its 48-star WWII flag map is swapped for a 50-star flag drawn by `tools/v2/library/us_flag.py`
  (`gameplay/police/civic.js`).

## Keys
- **Fish Audio:** the API key, or a sign-in in the browser pane, for the real voices.
