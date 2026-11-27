# QA sweep Nov 22: air (Miami International, Key West / Southline Air Station, flying)

How it was played: fixed cameras at play distance and up close around both airfields after the game built them
(`tools/v2/qa_nov21/n22look.steps.mjs` with spot files; `"until": "game.base && game.base.state === 'live'"` waits for
the air station), and a stolen-jet run: board the F-22 at the air station the way the player does, taxi out, line up
on runway 17/35 and take off (`tools/v2/airport/w7.mjs --only jet`; the test had stopped finding the jets because
`game.base.built.jets` now also holds the parking spots, fixed). Shots: `docs/v2/shots/qa_nov21/n22l_mia_*.jpg`,
`n22l_eyw_*.jpg`, before / after pairs in `docs/v2/shots/qa_nov22/air_*`. Console errors in every run: 0.

## Findings

| # | What | Where | Severity | Shot | Status |
|---|------|-------|----------|------|--------|
| A1 | Air station gate: the sandbag walls flanking the checkpoint were code-built tan boxes (a stack of plain bricks) although the library sandbag-wall model is used everywhere else on the base. | gate (-4523, 6047) | ugly (first thing you see driving up) | `qa_nov22/air_eyw_gate_before.jpg` | FIXED: the library `airport/base_sb_wall` model, 3.2 m segments along the same lines, same colliders (`src/world/airport/base.js`, `?gatebags=0` = old boxes). After: `qa_nov22/air_eyw_gate_after.jpg` |
| A2 | Flying HUD: the throttle bar sat on the left at mid-height and ran through the radio / dispatch boxes and behind the vehicle-name card ("THR" hidden under "BISCAYNE AEROSPACE"). | any plane | ugly (always on screen while flying) | `qa_nov22/air_jet_taxi_before.jpg` | FIXED: on the right under the money column, shorter track (`src/vehicles/air/air.v2.js`). After: `qa_nov22/air_jet_taxi_after.jpg`, `air_jet_air_after.jpg` |
| A3 | Flying HUD: the area card ("FLORIDA BAY / Coconut Row") overlapped the ALT / THR / STALL line above the speedometer. | any plane, entering a new area | ugly | `qa_nov22/air_jet_air_before.jpg` | FIXED: the HUD gets `ps-flying` while in an aircraft and the area card sits higher (262 px). Not yet seen on a shot with the card showing (CSS only) |
| A4 | Sea and lake water seen from the air show hard straight-edged patches (the under-water terrain follows the 11 m map raster; beyond it the shader's stand-in floor looks different). | west of the air station, Lake Okeechobee | ugly from every plane | `n22l_eyw_aerial.jpg`, `n22l_okee_air.jpg` | not fixed: see roads R1 (the steps are in the shoreline data itself) |
| A5 | Ground around the air station is a blotchy grass / sand pattern with blocky edges from the air. | base infield | minor | `n22l_eyw_aerial.jpg` | not fixed (ground cover map resolution) |
| A6 | The air station builds over about 25 s after you arrive: before that the gate is a bare white booth block with no barriers, sandbags or towers (pop-in when driving up fast). | gate | minor | `n22l_eyw_gate.jpg` from the first run | FIXED (round 2): the gate checkpoint (booth, sandbags, guard post, watchtower, jersey chicane, barbed barriers, arm) is built first in `buildBase`, before the hangars and aircraft; 3 s after arrival the gate is complete (`qa_nov22/air_eyw_gate_early_after.jpg`) |
| A7 | Miami International from the air: apron concrete and the flat terminal roof read almost pure white next to the dark grass; the long terminal roof is one flat slab with a glowing skylight strip. | MIA (-1194, 1056) | minor | `n22l_mia_aerial.jpg` | not fixed (look) |
| A8 | MIA hangars (library `hangar_arch`) read as saturated dark navy boxes at mid distance. It is the model's own texture. | (-1480, 850) | minor | `n22l_mia_hangars.jpg` | not fixed (model look) |
| A9 | Black Hawk on the helipad: a figure stands upright in the open cabin door (crew or a guard clipping into the cabin; could not tell from the shot). | pad (-4566, 6128) | minor | `n22l_eyw_pad.jpg` | NOT A BUG: the figure is the player, whom the look harness teleports to the pad center (a nearby-skinned-mesh probe found only `character-player`) |

Checked and fine: MIA runway threshold (blast-pad chevrons, piano keys, threshold lights, numbers), the gates (jet
bridges, baggage carts, stand markings), the terminal glass hall from the apron and landside, GA hangars with small
planes; air station fence with concertina wire, watchtower, control tower, booth, jersey barrier chicane, barbed
barriers, quonset huts, helipad, F-22 taxi and takeoff (on the runway at 84 km/h, airborne at about 280 km/h, climbing
to 361 m with no trouble), wanted response on detection (5 stars, base alert, Skywatch, dispatch lines).
