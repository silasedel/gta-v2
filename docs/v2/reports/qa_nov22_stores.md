# QA sweep Nov 22: stores (enterable interiors)

Tools written for this pass:
- `tools/v2/interiors/qa_sweep.mjs`: every V2 store type in the interiors preview, a door view and a back-of-room view,
  console errors per type (`--types gas-convenience:pharmacy,lobby:bank` picks a lot kind).
- `tools/v2/interiors/qa_walkin.mjs`: the real game around the robbery block; walks into the nearest store of each type
  through its street door, shoots the entry framing and the look back out, counts staff, walks out.

Shots: `docs/v2/shots/qa_nov22/stores/` (`before_*`, `before2_*`, `b_*` = before; `after_*` = after the fixes;
`*_game_*` = in-game). Contact sheets: `sheet_a.jpg` (8 retail types), `sheet_b.jpg` (8 venue types), `sheet_c.jpg`
(barber, boutique, pharmacy, bank, hotel, payday, police, both cameras).

## Coverage
16 V2 types built with 0 console errors: gas-convenience (pharmacy is its `pharmacy` / `chemist` variant), grocery,
liquor, gunshop, boutique (clothes), shoes, barber, pawn, payday, bar, nightclub, restaurant, fastfood, cafe, lobby
(hotel, office and bank are lobby variants by lot kind), police.

Not present as interiors: **casino** (exterior only) and **garage** (the ownership garage has no walk-in interior). Not
built in this pass (no time for a new type before filming).

## Findings

| # | What | Where | Severity | Shot | Status |
|---|------|-------|----------|------|--------|
| 1 | Missing drop-ceiling tile: a flat black square with a hanging wire, read as a render hole from the door | barber, pawn, any drop ceiling with wear > 0.3 (`clutter.js`) | ugly | `before_barber_door.jpg`, `before_pawn_door.jpg` | **fixed**: only stores with wear > 0.85 keep one (at most one). Re-shot: `after_barber_door.jpg` |
| 2 | Graffiti tag floating inside a shop window (huge "RAZ..." letters behind the glass): the tile builder tags a building's longest wall, which can be the wall that became a walk-in storefront | Coral Rx (lot 881, robbery block, ~2400, -760) and any tagged storefront wall (`tilebuild.js`) | ugly | `before_game_gas-convenience_entry.jpg` | **fixed**: tags within a storefront front's width are skipped. Re-shot in game: `after_game_gas-convenience_entry.jpg` |
| 3 | Two seated guests' legs through each other on the lobby sofa (seats 0.6 m apart) | Sunrise Motor Inn lobby (lot 1016) and every code / library sofa (`fixtures/venue.js`) | ugly | `before_game_lobby_entry.jpg` | **fixed**: 0.78 m per seat. Re-shot: `after_game_lobby_entry.jpg` |
| 4 | Lobby name wall: neon script + icon is an unreadable pink smear (in game it blooms over the lit panel); the lit panel ran over the wainscot like a pasted-on sheet | every lobby (hotel, motel, bank, office) (`types/lobby.js`) | ugly | `b_lobby_neon_close.png`, `before_game_lobby_entry.jpg` | **fixed**: lettered serif name for every lobby, panel from 1.25 m up and less white. Re-shot: `after_lobby_hotel_name.jpg` |
| 5 | Long lobby names ran off their sign ("ST TIDEWATER BA") | bank / office lobbies with long names | ugly | `after_lobby_bank_name.png` (first attempt) | **fixed**: text fits the sign width. Re-shot: `after_lobby_hotel_name.jpg` |
| 6 | Pharmacy hangs the gas station's "COLD BEER 12 PK $14.99" promo over its aisles | pharmacy variant of gas-convenience (`types/gas_convenience.js`) | minor | `b_gas-convenience-pharmacy_door.jpg` | **fixed**: "FLU SHOTS / WALK-INS" in pharmacies. Re-shot: `after_gas-convenience-pharmacy_door.jpg` |
| 7 | Window posters fell back to the boutique's clothing promos in every other type ("TODAY ONLY 2 FOR 1 TEES + TANKS" in a liquor store) | The Vine Room (lot 884) and every liquor, grocery, pawn, gun, barber, shoes, payday, fast food, police front (`frontDress.js`) | minor | `before_game_liquor_entry.jpg` | **fixed**: a poster set per type (none for police). Data change; street re-shot `after_liquor_street.jpg` shows no clothing poster, not re-shot up close in game |
| 8 | The dark "fade" barber variant looks unlit in the game (near-black walls, strip lights at k 6) | Sharp Lines Studio (lot 1029), Blendz, Fade Factory, The Cut Lab (`types/barber.js`) | ugly | `before_game_barber_entry.jpg` | **fixed**: walls a step lighter, strips k 10. Re-shot: `after_v1_barber_door.jpg`, `after_v1_barber_back.jpg` |
| 9 | Boutique clothes are flat code-built color panels (paper-thin garments on the round racks and wall bays) | every boutique (`types/boutique.js`) | ugly | `before_boutique_door.jpg`, `b_boutique_back.jpg` | **fixed** (round 2): every floor rack is now the user's rolling rail (`clothing_rack.glb`, its own three shirts left off: their print read like a web address) hung full of draped shirts, jackets and pants in the store colors, 30 % striped or plaid cloth (`kit/surfaces.js` fabric `c2` / `plaid`, `kit/models.js libModelWithout`). Re-shot: `r4_boutique_door.jpg`, `r4_boutique_back.jpg`, `r4_boutique_close.jpg` |
| 10 | Shoe store very dark and sparse: open black ceiling, a few racks, wide empty floor | Kickstand Footwear and other shoes variants (`types/shoes.js`) | ugly | `before_shoes_door.jpg` | **fixed** (round 2): hanging LED strips over the floor (k 9) and 7 pairs per board instead of 5. Re-shot: `r2_shoes_door.jpg`, `r2_shoes_back.jpg`. The middle of the floor still holds only benches and plinths |
| 11 | Barber shampoo stations: the two back-wall chairs stand 0.95 m off the wall and the dark sink cabinets disappear against the wall, so they read as chairs facing a blank wall; the middle of the floor is empty | every barber | minor | `after_barber_door.jpg`, `after_v1_barber_door.jpg` | **fixed** (round 2): white basins under a mirror band on the back wall, wash chairs pushed to 0.72 m (backwash: the client faces the room with the head over the basin), and a back-to-back styling island with two chairs in the middle of the floor. Re-shot: `r2_barber_door.jpg`, `r2_v1_barber_door.jpg` |
| 12 | Bank lobbies use the hotel lobby kit: lounge sofas and a round reception desk, no teller line | `lobby` with kind bank | minor | `b_lobby-bank_door.jpg` | **fixed** (round 2): banks (`kind` bank / credit_union) get their own layout: a teller counter with a glass screen to the ceiling in brass-framed bays, deal trays, window cards and teller desks with monitors; blue queue ropes in front; two ATMs on the side wall; a banker's desk with three office chairs (library models) instead of the hotel sofas and round desk. Re-shot: `r3_lobby-bank_door.jpg`, `r3_lobby-bank_back.jpg` |
| 13 | Walking in from the parking strip, the player twice stopped about 2 m short of the payday door (local z 6.84); a traced walk from the same spot went in | MoneyShift Payday Loans (lot 882) | minor (not reproducible) | `before_game_payday_entry.jpg`, `after_game_payday_entry.jpg` | not fixed: no collider found in front of the player (rays at 0.2-1.65 m); the trace (`qa_doorprobe.mjs --from 4.5`) walked through. The first key press after `startGame` is also dropped in tests (test artifact) |
| 14 | Payday store has no clerk in free roam (staff 0 at 9 AM; other stores 2-6) | lot 882 | minor | `after_game_payday_entry.jpg` | **fixed** (round 2): a clerk behind the glass in free roam (`store.venue` with `freeRoamOnly`: none while a mission is active, so the intro's own cashier is not doubled). In game: staff 1, `r3_game_payday_entry.jpg` |
| 15 | Entry camera sits inside the awning valance on the liquor store (a red blur across the top of the frame) | The Vine Room (lot 884) | minor | `after_game_liquor_entry.jpg` | **fixed** (round 2): every V2 awning adds an invisible box to `game.cameraOccluders` (`facade.js awningCameraBlock`), so the follow camera drops under it or pulls in front of it. In game: `r3_game_liquor_entry.jpg`. Café Colada's awning (robbery-block set, not facade.js) still crops the top of the frame at the door: `r3_game_cafe_robbery_entry.jpg` |
| 16 | No casino or garage interior exists | the brief's list | missing | - | not built (no time for a new type before filming) |

Console errors: 0 in every preview build (16 types + pharmacy / bank / hotel kinds) and 0 in all in-game runs.

## Counts
Round 1: found 16, fixed 8. Round 2 (coordinator follow-up): fixed #9, #10, #11, #12, #14, #15.
Total: found 16, fixed 14, left 2: #13 (payday approach stop, not reproducible; walked in fine in round 2) and #16 (no
casino / garage interior). Also open: Café Colada's set awning still crops the entry camera; the shoe store floor
center is plain.

## Tools
- `PORT=<vite port> node tools/v2/interiors/qa_sweep.mjs [--types lobby:bank,barber] [--set after] [--v 1]`
- `PORT=<vite port> node tools/v2/interiors/qa_walkin.mjs [--set after] [--max 6]`
- `PORT=<vite port> node tools/v2/interiors/qa_doorprobe.mjs --id 882 [--from 4.5]`

## Round 3 (coordinator review)
| # | What | Status |
|---|------|--------|
| 9b | Clothes rails still read as flat paper cutouts | **fixed**: each hanging garment has a body with volume (2.2 cm shell plus a 2.2 cm belly: about 6 cm at the chest, deeper folds), sleeves hanging from the shoulders (short on shirts, long on jackets), hangers only at the top, slight random turn; folded stacks are thicker (3.6 cm pieces with a rolled edge). `fixtures/fashion.js`. Re-shot: `r5_boutique_door.jpg`, `r5_boutique_close.jpg`, `r5_boutique_back.jpg`. Head-on from the door the shirts still face the camera flat, which is how a rail looks |
| 10b | Shoe store floor: black slab benches, empty middle | **fixed**: upholstered tufted leather benches on a walnut frame with turned legs, round fitting stools on chrome posts with a steel foot measure, the leaning mirrors, a rug under the try-on area and a walnut display table with three pairs behind it. No library bench / ottoman fits (Bench 1-3 are park benches). Re-shot: `r6_shoes_door.jpg`. The feature wall's neon name still glows as a blank bar |
| 12b | Bank sign read "FIRS TIDEWATER BANK" | **fixed**: banks have no lobby columns, and the teller glass stops at 2.0 m so no post crosses the name. Re-shot: `r5_lobby-bank_door.jpg` |
