# Resume: shops track (robbery, masks / hats, death sound, shoe store, gun store), Nov 20

## Status
All five features are written. **None of them is verified in the game yet**: the test browser slot never came free
(other agents held it the whole session). So nothing is committed except this brief. Everything below is uncommitted
work in progress. Every file passes `node --check`, is formatted with Prettier, and Vite serves it (HTTP 200).

## Uncommitted files (mine)
New:
- `src/world/interiors/robbery.js`: V2 store robbery (aim at the clerk, fear, the clerk fills a bag with IK + a cash stack, faster on E shout / gunshot, bag on the counter, `wallet.earn` hot cash, crime with the clerk as witness and a silent alarm, a synthesized alarm bell, an armed clerk with a shotgun when you look away, empty the register yourself if the clerk is dead, closed until the next morning via `state.robbedUntil`). It also syncs the police camera and recorder onto the store's real CCTV domes and DVR (`syncSecurity`). It skips the payday and robberyCafe types.
- `src/world/interiors/shopMenu.js`: GTA-style menu (banner, categories, items, stat bars, a turning 3D preview in its own small renderer, keyboard only, Backspace = back).
- `src/world/interiors/counters.js`: register menus: `guns` (weapons, ammo, armor, trade-in at the carry limit), `clothes` (hats, masks, shirts, shorts), `shoes` (wardrobe shoes).
- `src/world/interiors/types/shoes.js`: the shoe store type. It claims kind `shoes` plus the Flagler St lot at (408, -15). It has library shoe racks, a feature wall, try-on benches, plinths, a register, CCTV and a stock room with the DVR.
- `src/world/interiors/items/sneaker.js`: a lofted 3D sneaker (there is no shoe model in `Models/`).
- `src/world/interiors/models/shoe_rack.glb`: `Models/Shelves/Shelf 3`, converted with `tools/v2/street-models/convert.py` (1.85 m high, boards at 0.31 / 0.68 / 1.03 / 1.39 / 1.75).
- `src/world/interiors/homeShoes.v2.js`: the shoe shelf at Nico's house, placed from `game.nicoHouse.anchors.wardrobe` (the placement offset is unverified). E opens the shoe menu.
- `src/gameplay/headwear/fit.js` and `headwear.v2.js`: masks and hats fitted to the head bone (a radial hull over the skinned head and hair, with eye and mouth landmarks). Ski masks, bandanas and beanies are built on the hull; caps are the library `street/cap.glb`, pushed outside the hull. The inventory opens with I. There are 3 pieces to find in the world. The police hook is `sense.setGarment('mask'|'head')`. Saved through save/load and localStorage.
- `src/audio/death.v2.js`: plays `southline_death.mp3` on `playerDied` (sfx bus, ducks radio and music).

Edited:
- `src/world/interiors/interact.js`: creates the robbery (`engine.robbery`), which owns the help prompt while it runs. The register opens the counter menu when nothing is unpaid. The DVR smash now kills the police recorder. The shoplift `'evidence'` emits are renamed to `'shop-evidence'`, because they set `S.extCameras` and turned off the store cameras for good.
- `src/world/interiors/venuePeople.js`: keeps `p.robHold` peds.
- `src/world/interiors/kit/models.js`: `shoe_rack` LOCAL entry.
- `src/world/interiors/types/boutique.js`: register use, CCTV dome, `counter = 'clothes'`.
- `src/world/interiors/types/gunshop.js`: `counter = 'guns'`.
- **Shared:** `src/gameplay/weapons.js`: carry limit (1 melee, 2 handguns, 2 long guns, 2 throwables). `give()` drops the displaced weapon as a pickup, or takes it with `opts.tradeIn`; `noLimit` and `?carry=0` turn the limit off; it is off when `game.gameplay` is missing (range page).
- **Shared:** `src/gameplay/pickups.js`: `p.holdOff` (a dropped weapon isn't picked up again until you step 2.2 m away).
- **Shared:** `src/player/wardrobe/outfit.js`: 5 new shoe pieces (teal court, navy canvas, coral runners, gray suede, olive trail).

## Next steps (in order)
1. Boot the game (`?mute=1`). Check the console for errors from the new modules: `game.v2.failed`, then `game.headwear`, `game.deathSound` and `game.homeShoes` should all exist.
2. Test helpers are in the session scratchpad (they may be gone): a driver with `t_types.js`, `t_go.js` (teleports into a store of type `window.__T`), `t_cam.js` and `t_rob.js` (pistol, `combatInput.aim`, a camera aimed at the clerk). Recreate them as `tools/v2/interiors/shops_nov20.mjs`.
3. Robbery: test in gas-convenience, liquor, grocery, pawn, gunshop, fastfood, barber, boutique and shoes. Check the fear, fill and bag phases, the payout, the stars after the clerk's call, `robbedUntil`, and the armed clerk (`_force({armed:true, tough:true})`). Check the hands-up pose and the IK visually.
4. Headwear: wear each piece on Nico and on Mari and take close-ups. Tune the eye and mouth holes (`fit.marks` angles in `fit.js` `findLandmarks`) and the cap fit. Check `game.police.law.sense.reality().masked`.
5. Death sound: kill the player and check that the `'deathSound'` event fires.
6. Shoe store: check that the Flagler lot is type `shoes`, then take interior screenshots (racks, the shoe orientation on the boards, the benches). Check that the home shelf is placed beside the clothes rack. Buying shoes changes the shoe tint on Nico.
7. Gun counter: the menu, the preview, buying, ammo, armor, and the trade-in at the limit.
8. Save the screenshots to `docs/v2/shots/shops_nov20/`. Commit each feature with pathspecs, and mention the shared-file edits.

## Build check (08:4x)
`npx vite build` (outDir in the scratchpad) passes with the working tree as it is: `✓ built in 9.5s`, no import errors.
`interact.js` imports `./robbery.js` and `./counters.js`. Both are **untracked new files**, so a checkout or stash
that drops untracked files (or commits `interact.js` without them) breaks the build. Keep or commit them together:
`interact.js`, `robbery.js`, `counters.js`, `shopMenu.js`, `items/sneaker.js`.

## Update (Nov 20, day): verified in game and committed
- 896f203b: store robbery (gas station and liquor store tested: hands up, the clerk fills the bag, bag, +$ hot cash,
  2 stars from the clerk call and the hold-up alarm, store closed until the next morning; an armed clerk draws the
  shotgun when you look away and hits you), staff hold their post, the counter menus, the gun counter (buy, ammo,
  trade-in at the limit) and the carry limit (a weapon past the limit drops as a pickup). Shots: `rob_*`, `gun_*`.
- 20d79a3d: masks and hats on Nico and Mari, with `reality().masked` true while masked. Shots: `mask_*`, `cap_*`,
  `beanie_back`, `bandana_front`, `mari_*`.
- 3251dc53: death sound. The play path fired `deathSound` (7.76 s) with the sfx bus at 0, so nothing played aloud.
  Shot: `wasted.png`.
- 75cafc19: the Sole Theory shoe store on Flagler, its menu (bought shoes are worn), and the home shoe shelf. Shots:
  `shoe_*`, `home_shoe_shelf`.
- `vite build` passes.

## Still open
- `src/world/interiors/types/boutique.js` is **uncommitted**: the clothing-store register (hats, masks, shirts) is
  untested. The test ran after a Rapier panic ("recursive use of an object"), which came right after my test emitted a
  second fake `playerDied` while the player was already dead. That points to the test, not the feature code. Next:
  one short scripted run (under 10 minutes) that goes into a boutique, opens the counter, buys a mask and checks
  `masked`, then commit `boutique.js`. Also check that a normal death and respawn has no panic.
- Polish: the shoe store's neon sign text is unreadable; caps and beanies on Mari sit big over her bun; the robbery
  bag is a code-built kraft bag.
- Browser rule: scripted sessions under 10 minutes. Never keep a driver session open.
