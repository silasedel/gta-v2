// Strip-mall kit: a scenery elevated highway (viaduct) for a site, the concept's "huge overpass" behind the strip mall.
// Downtown Southline's own elevated roads are low (2-4 m clearance), so a site can add its own: a straight box-girder
// deck about 11 m up along a cross street, jersey barriers on both edges, straddle bents (two chunky columns on the
// sidewalks either side of the street and a cap beam across) so no column stands in a traffic lane, footings poured
// flush with the sidewalk, closed abutment ends. The deck is scenery (no traffic); the columns and footings collide.
// Material: the city's own elevated cast concrete (src/world/ground/concreteMaterial.js), so it matches every other
// bridge in the game.
//   buildOverpass(game, frame, spec, R) -> { group, colliders }
//   spec: { a: [u, v], b: [u, v] (centerline ends in the site frame), deckY (deck top), hw (half deck width),
//           bents: [t...] (meters along a->b), colU: [-x, +x] (column offsets across the deck), ground (sidewalk top),
//           col: 2.0 (column size), foot: 3.4 (footing size) }
import * as THREE from 'three';
import { createGeo } from './geo.js';
import { makeElevatedConcrete } from '../ground/concreteMaterial.js';

let MATS = null;
function mats() {
  if (MATS) return MATS;
  const conc = makeElevatedConcrete(THREE);
  conc.userData.tex = [4, 4];
  conc.userData.vcol = [0.86, 0.85, 0.82];
  conc.name = 'overpassConcrete';
  const under = makeElevatedConcrete(THREE);
  under.userData.tex = [4, 4];
  under.userData.vcol = [0.58, 0.57, 0.55]; // the soffit and girder webs sit in shade and grime
  under.name = 'overpassSoffit';
  const foot = makeElevatedConcrete(THREE);
  foot.userData.tex = [4, 4];
  foot.userData.vcol = [0.74, 0.73, 0.7];
  foot.polygonOffset = true;
  foot.polygonOffsetFactor = -1;
  foot.polygonOffsetUnits = -2;
  foot.name = 'overpassFooting';
  const stain = new THREE.MeshStandardMaterial({
    color: '#2c2822',
    transparent: true,
    opacity: 0.5,
    depthWrite: false,
    roughness: 1,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -4,
  });
  stain.userData.tex = [1, 1];
  stain.userData.shadow = false;
  stain.name = 'overpassStain';
  MATS = { conc, under, foot, stain };
  return MATS;
}

export function buildOverpass(game, frame, spec, R = Math.random) {
  const M = mats();
  const g = createGeo();
  const [au, av] = spec.a,
    [bu, bv] = spec.b;
  const len = Math.hypot(bu - au, bv - av);
  const yaw = Math.atan2(bu - au, bv - av); // local +z (t) runs a -> b
  const G = spec.ground ?? 0.15;
  const Y = spec.deckY ?? 11.2;
  const hw = spec.hw ?? 6.4;
  const cs = spec.col ?? 2.0;
  const fs = spec.foot ?? 3.4;
  const colU = spec.colU || [-hw + 0.4, hw - 0.4];
  // in the overpass frame: x across (-hw..hw), y up, z along (0..len)
  // deck slab with an overhanging edge, the box girder under it (trapezoid), barriers on both edges
  g.box(M.conc, -hw, hw, Y - 0.32, Y, 0, len, { skip: 'bottom' });
  g.box(M.under, -hw, hw, Y - 0.34, Y - 0.32, 0, len, { skip: 'top' });
  g.prism(
    M.under,
    [
      [-3.6, Y - 2.2],
      [3.6, Y - 2.2],
      [4.6, Y - 0.33],
      [-4.6, Y - 0.33],
    ],
    'v',
    0,
    len,
  );
  for (const sgn of [-1, 1]) {
    const e = sgn * hw;
    // a jersey barrier (F-shape) along the edge, outside face flush with the deck edge
    const pts = [
      [0, Y],
      [0, Y + 1.07],
      [-0.15, Y + 1.07],
      [-0.2, Y + 0.33],
      [-0.4, Y + 0.08],
      [-0.4, Y],
    ].map(([x, y]) => [e + (sgn > 0 ? x : -x), y]);
    g.prism(M.conc, sgn > 0 ? pts : pts.slice().reverse(), 'v', 0, len);
    // drip / grime band under the edge
    g.quad(
      M.stain,
      [
        [e + sgn * 0.002, Y - 1.2, 0],
        [e + sgn * 0.002, Y - 1.2, len],
        [e + sgn * 0.002, Y - 0.32, len],
        [e + sgn * 0.002, Y - 0.32, 0],
      ].map((p) => p),
      [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
      ],
    );
  }
  // abutment ends: closed end diaphragms (the deck stops at a cast end wall, read as a broken-off ramp from afar)
  for (const t of [0, len])
    g.box(M.conc, -hw, hw, Y - 2.3, Y + 1.07, t - 0.25, t + 0.25);
  // straddle bents: footing (flush), column, cap beam
  const cols = [];
  // bents: t (meters along a -> b) or { t, colU: [across, across] } where a skewed street needs its own column spots
  const bents = (spec.bents || []).map((b) =>
    typeof b === 'number' ? { t: b, colU } : { colU, ...b },
  );
  for (const { t, colU: cU } of bents) {
    g.box(
      M.conc,
      Math.min(cU[0], -hw + 0.6) - cs / 2,
      Math.max(cU[1], hw - 0.6) + cs / 2,
      Y - 3.6,
      Y - 2.2,
      t - 1.1,
      t + 1.1,
    ); // cap beam
    for (const cu of cU) {
      g.box(
        M.foot,
        cu - fs / 2,
        cu + fs / 2,
        G - 0.3,
        G + 0.012,
        t - fs / 2,
        t + fs / 2,
        { skip: 'bottom' },
      );
      g.box(
        M.conc,
        cu - cs / 2,
        cu + cs / 2,
        G,
        Y - 3.6,
        t - cs / 2,
        t + cs / 2,
        { skip: 'top,bottom' },
      );
      // chamfer strips on the column corners (reads as cast, not a box)
      for (const [dx, dz] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ])
        g.box(
          M.under,
          cu + (dx * cs) / 2 - 0.04,
          cu + (dx * cs) / 2 + 0.04,
          G,
          Y - 3.6,
          t + (dz * cs) / 2 - 0.04,
          t + (dz * cs) / 2 + 0.04,
        );
      // rain and road-salt runs down the column faces
      for (let k = 0; k < 3; k++) {
        const x = cu + (R() - 0.5) * cs * 0.7,
          h = 2 + R() * 4;
        g.quad(
          M.stain,
          [
            [x - 0.1 - R() * 0.15, Y - 3.6 - h, t + cs / 2 + 0.003],
            [x + 0.1 + R() * 0.15, Y - 3.6 - h, t + cs / 2 + 0.003],
            [x + 0.12, Y - 3.6, t + cs / 2 + 0.003],
            [x - 0.12, Y - 3.6, t + cs / 2 + 0.003],
          ],
          [
            [0, 0],
            [1, 0],
            [1, 1],
            [0, 1],
          ],
        );
      }
      cols.push([cu, t]);
    }
  }
  const group = new THREE.Group();
  group.name = 'stripMall:overpass';
  group.position.set(au, 0, av);
  group.rotation.y = yaw;
  g.build(group);
  for (const m of group.children) m.receiveShadow = m.castShadow = true;
  // colliders (site frame): columns and footing tops; the cap beams and deck too (camera / thrown objects)
  const out = [];
  const c = Math.cos(yaw),
    s = Math.sin(yaw);
  const toSite = (x, z) => [au + x * c + z * s, av - x * s + z * c];
  for (const [cu, t] of cols)
    out.push({ at: toSite(cu, t), yaw, w: cs, d: cs, y0: G, y1: Y - 3.6 });
  for (const { t, colU: cU } of bents) {
    const lo = Math.min(cU[0], -hw + 0.6) - cs / 2,
      hi = Math.max(cU[1], hw - 0.6) + cs / 2;
    out.push({
      at: toSite((lo + hi) / 2, t),
      yaw,
      w: hi - lo,
      d: 2.2,
      y0: Y - 3.6,
      y1: Y - 2.2,
    });
  }
  out.push({
    at: toSite(0, len / 2),
    yaw,
    w: 2 * hw,
    d: len,
    y0: Y - 2.2,
    y1: Y,
  });
  return { group, colliders: out };
}
