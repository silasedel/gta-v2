# Seating fit (Nov 20) — resume notes

Task: every seatable thing (cars, trucks, ATV/UTV, boats, airboat, aircraft, helicopters, subway API, benches) seats
people realistically: hips on the cushion, level in the seat frame, head under the roof and in front of the headrest,
hands on the controls. User report: head through roof / headrest in some cars, crooked in boats.

## Done (committed)
- `src/npc/seatAudit.js` (tools only, the game never imports it): per seated person crown clearance, head / upper back
  vs. backrest, pelvis roll, spine lean, recline, hip above cushion, palm distance to wheel rim / grips.
- `tools/v2/player/seatfit.mjs`: audit + cutaway contact sheet (camera near plane slices the car at the seat's outer
  edge / in front of the dash). Cars: Nico driver + NPC passenger, then NPC driver. Boats: calm, then hull forced to
  7 deg pitch / 9 deg roll. Aircraft: `--air prop,jet_f16,heli...`. Output `docs/v2/shots/seating_nov20/<set>/`.
- Baseline set `t0` (old code, coupe4 / sedan1 / suv1, skiff / console) in `docs/v2/shots/seating_nov20/t0/`.

## Baseline findings (t0 + debug)
- sedan1 (and probably others) has NO modeled interior: probe finds no cushion and no backrest; seats.py's "wheel"
  is the dash 0.71 m ahead of the hip -> arms straight out, hands ~30 cm off. suv9 is the same (wheel dz 0.72).
- suv1: head measured ~23 cm into the headrest (old audit ray start; re-measure with the fixed audit).
- Boats (skiff, console): Nico stands at the leaning post, hands hang at hip height ~20 cm from the wheel: the wheel
  part's origin is its mount on the helm pod, not the rim.
- NPCs often fail to seat in low cars: `seatMaxHeight` lets nobody fit (sedan1 max 1.52 m) -> empty seats.

## In progress (UNCOMMITTED, unverified — `git diff src/npc/seat.js src/player/seat.js`,
## copy in `docs/v2/briefs/resume_nov20/seating_wip.patch`)
- `src/npc/seat.js`
  - probe v2, versioned cache key `carSeat.v2` (drops all v1 localStorage probes); roof PROFILE [dz, y] and backrest /
    headrest profile [dy above cushion, d along seat axis]; works for yawed seats.
  - `fitHead` = `fitBack` (head / shoulders in the seat back -> hips slide forward up to 10 cm, then less recline) +
    `fitRoof` (roof profile at the crown's actual z; sink 8 cm -> recline +10 if the back allows -> chin -> sink 13 cm ->
    shrink to 92 % (root scale, reset in unseatCharacter) -> recline). Settle solves 6 -> 10.
  - `SEAT_FIX` per-model override table, keys typeKey / 'boat:x' / 'air:x', seat id or '*': hipDY, dz, recline,
    maxExtra, wheel [dy, dz], heelDY, open. `fitAnchor` copies the anchor and replaces an implausible steering wheel
    (dz outside 0.18..0.66 or dy outside 0.12..0.6 of the hip) with hip + (0, 0.36, 0.5); handlebars (atv1, tilt 1.3)
    must be EXCLUDED from that rule (todo: skip when wheel.tilt > 1).
  - `createSeatedPerson` passes `opts.maxHeight`; new `seatOn(ch, parent, seat, opts)` generic API for the subway agent.
- `src/player/seat.js`
  - boat helm grips from the wheel part's bounds center (rim), not its origin.
  - aircraft + helicopter pilot seating (`aircraftAnchor`: seatPosition -> model frame, cushion / floor probed, stick +
    throttle grips for fighters / helis, yoke for planes); hidden only in the cockpit camera (camMode 2); exit resets.
  - exitTo clears backSlide / reclineCut / probe.

## Next steps
1. Run `node tools/v2/player/seatfit.mjs --set t1 --cars coupe4,sedan1,suv1,super3,truck2,golf1,atv1,van1`
   (then boats default list, `--air prop,bizjet,jet_f16`). The browser slot was busy for 40+ min this morning: run
   when the queue is quiet, with `perl -e 'alarm shift; exec @ARGV' 1800`.
2. Fix the atv1 handlebar exclusion; check boats seated vs standing (cruiser / racer / airboat: the "crooked" report —
   not reproduced yet; skiff / console showed roll 0 and lean -2 at rest).
3. Boot smoke (no console errors), commit seat.js + player/seat.js with pathspecs.
4. Full run over all 63 car models + boats + aircraft -> set `final`, montage sheet, iterate SEAT_FIX for failures.
5. Consider relaxing `seatMaxHeight` now that the ladder can absorb ~8 cm (fewer empty traffic seats).
6. Colliders: no Rapier seat / roof sensors added (nothing interacts with them; the probed profiles are the seat
   "hitboxes" for the solver). Revisit only if a gameplay system needs them.

No shared files edited (vehicles.js, boats.js, air untouched).
