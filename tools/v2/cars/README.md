# Library cars (the user's Models/Cars) -> game

- `cars.json`: one entry per car: source file (under `Models/Cars/`), real length `L` (m) and per-car fixes:
  `fwd` (source forward axis, when the auto guess is wrong), `slots` ({material regex: 'paint' | 'trim' | 'trim:chrome' |
  'trim:rubber' | 'glass' | 'lens' | 'lamp:tail' | 'drop' | 'trim#rrggbb'}), `dropMat` / `dropObj` (regex), `textured` (keep
  the source textures: low-poly trucks/vans), `texSlots` + `texOverride` (keep / replace a texture, e.g. the Southline police
  livery in `liveries/`), `cropToPaint` (cut roof racks and pipes), `keepEngine`, `police` (roof lamps -> red/blue strobes),
  `static` (a prop without wheels, e.g. the covered car).  The four "personal use only" rows of Models/catalog.csv are not here.
- Badge boxes (hand-placed, nose / tail frame): `killBoxes` (loose islands; an island repeated 3+ times on the car is a
  grille cell and is kept), `cutBoxes` (delete everything inside: leaves a hole, avoid on grilles), `darkBoxes` (paint ->
  dark trim; `recess` (m) darkens only faces set back behind the fitted front surface, e.g. a grille insert behind
  body-color bars), `cloneBoxes` (grille copied over the badge from `dy` above / below or `dx` beside, `dd` depth shift),
  `flattenBoxes`, `patchBoxes`, `emblemBoxes` (faces of given slots in the box join the emblem inpaint: recolored from
  the surface around them, `drop`ped when a real surface sits behind, or `set` [r, g, b, rough, metal] for a blank badge or a
  dark plate bracket), `plateAnchors` ({rear: [x, y, z, w]} where the auto plate search finds none); `plateFlipV: false` = the
  old plate UV (every source plate read turned 180 degrees in game). Nov 20: no black plates over grilles; the badge keeps its plain inpainted shape or the
  real grille shows. Check: `node tools/v2/cars/grille_shots.mjs --out <dir> --keys a,b [--rear c]` (day + night).
- In-game checks: `grille_shots.mjs --views f,r,fl,rr,top` (day + night, any key), `outline_ab.mjs [--moving]`; the page flag
  `?carsdir=<name>` loads the fleet from `assets/vehicles/<name>/` for before / after shots against an older export.
- `convert_all.sh [key-regex] [jobs]` -> `public/assets/vehicles/cars/<key>.glb` + `<key>.json` + `index.json`; logs in `logs/`.
- `convert.py` (Blender 5.2, scripts off): join, orient (+Z forward, +X left, y up), scale, wheels by geometry (hub pivots,
  calipers static), material slots (albedo / roughness / metal sampled into vertex data), badges removed, LOD 80k / 10k / 2.2k
  (paint shell decimated gently, source normals transferred), Draco GLB, manifest (dims, wheel positions and radius, arch gap,
  body width, glass-derived proportions, hull points).
- Checks: `node tools/v2/cars/sheet.mjs <dir> key,key` (studio front / rear views, `src/vehicles/glb/preview.html`),
  `node tools/v2/cars/game.mjs --set X --spots tools/v2/cars/spots/basic.json` (in game: fleet stats, wheel-to-ground error,
  frame time, shots in `docs/v2/shots/cars/`).
- Runtime: `src/vehicles/glb/` (glbCar.js builder, fleet.js names/classes/physics/colors, index.js registration + streaming,
  placements.js rare cars).
- Utility vehicles (user downloads, Nov 19): `utility/build.sh [keys]` (sources in `Models/Cars/Utility/`): `prep.py` paints the
  maker lettering out of the textures (speedometer faces, seat print, golf cart decal sheets), then `convert.py` (cfg `minTire`
  lowers the tire-size floor for the baggage cart's casters), `seats.py`, `seats_fix.py` (single-seat ATV / UTV, the golf cart's
  rear-facing bench, the cart's driver over the tow bar). Keys `utv1` crew UTV, `atv1` ATV, `utv2` single-seat UTV, `golf1`
  golf cart, `bagcart1` baggage cart; placed by `src/vehicles/glb/spots.js` (`placements.js` `UTILITY_SPOTS`, within 400 m).
  In-game check: `node tools/v2/cars/utility/ingame.mjs [outdir]`.
