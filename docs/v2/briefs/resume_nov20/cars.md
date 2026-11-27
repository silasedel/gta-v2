# Cars: layered / flickering / "triangle stuff" (resume brief, Nov 20 08:35)

User: "there's still some weird glitching and triangle stuff from some of the cars ... weird layered looking stuff".
Lead extra: Nico's gray pickup (truck9) grille looks jagged / pixelated (docs/v2/plan/feedback_nov20/truck_grille_pixelated.png).

## Done (committed)
- Tools (this commit): `tools/v2/cars/zsweep.mjs` + `zsweep.page.js` (parks every library car, geometry audit of the
  processed LOD0/LOD1 meshes for coplanar overlapping triangles per slot pair, in-game z-fight scan, shots),
  `tools/v2/cars/zprobe.mjs` (per-pixel ray probe through every layer, `js` per shot for A/B, `rep`/`nears` options,
  saves `globalThis.__carLayerStats`), `tools/v2/cars/zsheet.py` (before/after pair sheet).
- Data: `docs/v2/reports/cars-zsweep-before.json` (all 66 models, coplanar area per slot pair),
  sheets `docs/v2/shots/cars_nov20/sheets/before_close_*.jpg`, `ab_trim_lamp_isolation.jpg`.

## Findings
- Static z-fight scan (game.zfight) finds ~0 car pixels at 5/14/38 m: the scanner cannot see same-mesh ties, and the
  far LOD (40 m+) is ONE mesh, so its intra-mesh fights only show up as "self" pixels.
- Every model has same-slot coplanar layers (gap < 2.5 mm, parallel, overlapping) in the DOUBLE-SIDED slots:
  trim|trim 0.2-32 m2 (suv7 and suv13: whole shells duplicated in trim), lamp|lamp up to 0.8 m2, glass|glass (truck9
  2.6 m2 back-to-back). One material = one polygon offset, so nothing decides the order: saw-tooth where decimated layers
  cross (grilles / headlight surrounds: suv4, suv6, suv7, suv9, suv10, sedan8, sedan9, truck2, van7) and flicker at range.
- truck5: its BLEND texture (T_0) was drawn opaque with alpha ignored -> white jagged triangles over the orange fender.
- Truck grille "pixelated": truck9 has no textures; its grille is the procedural trim pattern (hex 1.7 cm / square 1.4 cm)
  whose fade only started at 1.2-5 cm per pixel -> aliasing black noise from ~4 m to ~20 m, crawling with TAA jitter.
- suv10 black diamonds on the body: HOLES in the paint shell (ray hits interior trim first); not a layer issue. Check
  with `?cabsplit=0` whether cabinPaintToTrim causes it, else converter decimation.
- sedan1 windshield top saw-tooth: decimated dark frit trim 1 cm behind the glass (jagged edge), not z-fighting.
- suv7 chrome zigzag under the headlight: lamp-slot housing poking through the paint (goes away with lamps hidden).
- Other scene pair seen by the scanner: `facades<tile-near` vs `chunk-mid [facade-far]` (world track, not cars).

## Committed later on Nov 20 (afternoon)
- 5c2b3607 layer removal (`glb/layers.js`, `glbCar.js layerCleanup`, split per slot: 44 ms mean / 88 ms max per model,
  max slice 65 ms, 2.7 s over 63 models), plus BLEND textures drawn as cutouts. Test 6/6, 0 console errors.
- b171a68e grille fade by cell size (`mats.js GRILLE_NYQUIST`): truck9 at 8 m, the grille's frame-to-frame change
  went 2.82 -> 0.35 (no more crawling noise); at 14 m 0.44 -> 0.34.
- b6747d08 decal lift 1.5 mm (`impacts.js liftDecal`); 0 errors, NOT checked on screen (the probe's damageAt call
  made no decal: find out why, e.g. a visibility / speed gate, and shoot one).
- All behind `?carlayers=0`. Sheets: `docs/v2/shots/cars_nov20/sheets/ab_nov20_cars.jpg`, `ab_truck9_grille.jpg`.

## Converter fix (2038e39f)
- Inner paint shell removal now needs the outer layer to cover the face at its corners too: suv10 / truck2 holes gone.
- lampBoxes 'facing' option; truck5's chrome fenders no longer white lamp slabs (a small sliver near the front wheel left).
- suv10, truck2, truck5 re-exported; 0 console errors. Sheet `sheets/ab_reexport_suv10_truck5_truck2.jpg`.
- Other models still carry the old inner-paint removal: re-export the fleet with `convert_all.sh` when there is time
  (check each for holes first with zprobe; suv10 had 2004 removals, the most).

## Correction to 5c2b3607's message (layer removal)
The commit message says it "fixes the saw-tooth / flicker on grilles and lamp surrounds (suv4/6/7/9/10, sedan8/9, truck2,
van7)". That is NOT shown: at sheet scale before/after look the same, and the first 100 % crops (suv4, sedan8) missed the
grille. What is measured: 2-3k hidden duplicate triangles per model removed, no holes seen, 0 errors.
Targeted 100 % crops (`sheets/ab_layers_100pct_suv4_sedan8.jpg`, ?carlayers=0 vs on): suv4's jagged headlight and
sedan8's black saw-tooth under the hood edge look THE SAME before and after. Those are static decimation edges in the
converted meshes (lamp lens / housing boundary, grille trim teeth), not coplanar layers, so 5c2b3607 does not fix them.
The layer removal only removes hidden duplicates (less depth-precision flicker at range, not measured on screen).
Next for the saw-teeth: in the converter, decimate lamp and grille trim more gently (or protect slot / color boundaries
in the collapse) and re-export.

## Still open
- suv7 chrome headlight housing pokes through the paint (lamp slot); sedan1 windshield-top saw-tooth (decimated
  frit band). Converter-side.
- Decal lift not seen on screen (the probe's damageAt made no decal).
- Raw shot folders under docs/v2/shots/cars_nov20/ (before/, ab/, probe/, after*/, before*/) stay uncommitted.

## Fleet re-export (evening): a016987c converter, f10f4d8f layers grid, 406d47bf 55 models
- Converter decides lamp / lens / badge per connected piece, keeps lamp and trim detail, cabin >= 12 %.
- Sheet `sheets/ab_fleet_reexport_8cars_100pct.jpg`; tris table `docs/v2/reports/cars-reexport-nov20-tris.txt`.
- Open: sedan8's small hood-edge teeth (also in the undecimated source: texture detail baked to vertex colors);
  van7 grille teeth not checked close; runtime layer pass 7 s total / 195 ms max slice: move the dedupe into the
  converter (offline) and skip it at load for models flagged in the manifest.
- Utility / service / ute1 / humvee1 not re-exported (own pipelines).

## Baked fleet committed (Nov 20, 17:30): ff5e14a8, ab6af1c6, 8195db27, c3e60054
- All 54 converted library cars carry `layersBaked: 1` (van2 static; own-pipeline models untouched). The GLBs match the
  post-8916d396 fleet run; seat / wheel / stripe anchors kept from the previous manifests.
- In game: suv4, sedan8, truck9, suv10, truck2, super3 load, 0 console errors, no holes, suv4 headlight lit at night
  (`sheets/baked_fleet_verify.jpg`). Load 450-1006 ms per model baked vs 862-1162 ms with the runtime pass forced;
  longest task 0-103 ms in both, no 195 ms pause seen (`docs/v2/reports/cars-baked-load-nov20.json`).

## Nov 21 evening (cars agent) - left to do
- Headlights fixed on sedan4, super3, van6, truck10, van3, truck3 (cars.json lampBoxes; 'all' = paint faces too). Verified at
  night (tools/v2/cars/lamp_check.mjs, 0 console errors) and by day (front three-quarter: normal; van3's lamps are
  flat white patches on its white front, barely visible by day).
- Beams: only the player's car has a headlight spotlight (vehicles.js, spec-based); AI cars have none by design.
- truck4: grille-side chrome bars look lit at night = reflection of its own headlights, not lamp faces.
- suv2 (Jeep): fixed with paintTex.blackIsPaint; suv13 LOD1 is ~75k tris (decimation not reducing), pre-existing.
- Still showing real maker marks: van6 rear H, suv7 rear monogram, suv6 H inside rear glass, super5 horseshoe base.
- humvee1: any re-export needs `node tools/v2/cars/glb_fixtex.mjs public/assets/vehicles/cars/humvee1.glb` after.
- Tools: lamp_check.mjs (night), wheel_check.mjs, dent_crash.mjs, grille_shots.mjs (--views, --dayOnly), outline_ab.mjs;
  page flag ?carsdir=<name> loads the fleet from another folder for before / after shots.
