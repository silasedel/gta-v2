// Keys strip-town dressing (Nov 20, Marathon pass; towns with town.strip): what turns a main street into an Overseas
// Highway strip. Built from the town plan (towns.js planTown: out.lots, out.poles, out.models) with the dressing kit's
// parts and its shared triplanar prop material, merged into one mesh per town:
//   - parking lots in front of the strip plazas: asphalt pad, painted stalls (two rows facing an aisle), wheel stops,
//     concrete walk along the storefronts, raised curbs, a planted strip on the street side with the curb cut and a
//     driveway apron over the sidewalk, lot lights
//   - a wooden power line along one side of the main street (poles with cross arms, three sagging conductors)
//   - a boat ramp and the user's clean pier at the nearest shore (findShore)
// Returns { geo, colliders, trees, lamps, pier } in world space; the town module draws, collides and plants them.
import * as THREE from 'three';
import * as K from '../../dressing/kit.js';

const STALL_W = 2.7;
const STALL_D = 5.5;
const WALK = 2.6;
const PLANT = 3.6;
const ASPHALT = 0x9a968e; // over the rubber layer's dark base
const PAINT_W = 0xe9e6dc;
const CURB = 0xc4beb2;

// the nearest land -> water edge to (x, z) within r: { x, z, dx, dz } (unit direction out over the water) or null
export function findShore(isWater, x, z, r = 420) {
  let best = null;
  for (let a = 0; a < 36; a++) {
    const an = (a / 36) * Math.PI * 2,
      dx = Math.sin(an),
      dz = Math.cos(an);
    for (let d = 30; d < r; d += 4) {
      if (!isWater(x + dx * d, z + dz * d)) continue;
      // three more meters of water ahead: a real shore, not a puddle
      if (!isWater(x + dx * (d + 12), z + dz * (d + 12))) break;
      if (!best || d < best.d)
        best = { d, x: x + dx * (d - 3), z: z + dz * (d - 3), dx, dz };
      break;
    }
  }
  return best;
}

export function buildStrip(plan, env) {
  const { groundAt, isWater, seed = 1 } = env;
  const R = K.rng(seed);
  const geos = [];
  const colliders = [];
  const trees = [];
  const lamps = [];
  const M = new THREE.Matrix4();
  const Q = new THREE.Quaternion();
  const Y = new THREE.Vector3(0, 1, 0);
  // a part list built in a local frame (x across, z toward the street), placed at (x, y, z) turned by ry
  function place(parts, x, y, z, ry) {
    const g = parts.build();
    Q.setFromAxisAngle(Y, ry);
    M.compose(new THREE.Vector3(x, y, z), Q, new THREE.Vector3(1, 1, 1));
    g.applyMatrix4(M);
    geos.push(g);
  }
  function placeGeo(g0, x, y, z, ry) {
    const g = g0.clone();
    Q.setFromAxisAngle(Y, ry);
    M.compose(new THREE.Vector3(x, y, z), Q, new THREE.Vector3(1, 1, 1));
    g.applyMatrix4(M);
    geos.push(g);
  }
  const toWorld = (L, u, v) => {
    const c = Math.cos(L.ry),
      s = Math.sin(L.ry);
    return { x: L.x + u * c + v * s, z: L.z - u * s + v * c };
  };

  // ---------------------------------------------------------------- parking lots
  const stopGeo = K.wheelStop();
  const lightGeo = K.lightPole(true);
  for (const L of plan.lots || []) {
    const W = L.hw * 2,
      D = L.hd * 2,
      p = new K.Parts();
    // the pad sits on the highest ground under it (a lot on uneven fill must not be poked through by the terrain);
    // its skirt reaches 0.4 m down to the lowest
    let y = -Infinity;
    for (const u of [-1, 0, 1])
      for (const v of [-1, 0, 1]) {
        const w = toWorld(L, u * (L.hw - 0.5), v * (L.hd - 0.5));
        y = Math.max(y, groundAt(w.x, w.z));
      }
    y += 0.17; // over the city's raised paving (plaza cover is drawn at curb height)
    L.padY = y;
    const z0 = -L.hd; // storefront side
    // asphalt pad (patched: a few darker repairs), concrete walk along the shops, planted strip with curbs
    // asphalt: the matte rubber layer (the concrete layer's sheen read as a pale band across the lot at low sun)
    p.box(0, -0.15, 0, W, 0.5, D, K.SURF.rubber, ASPHALT, { tint: 1 });
    for (let i = 0; i < 4; i++)
      p.box(
        (R() - 0.5) * (W - 6),
        0.101,
        z0 + WALK + 4 + R() * (D - WALK - PLANT - 8),
        1.5 + R() * 3,
        0.004,
        1 + R() * 2,
        K.SURF.rubber,
        0x6f6c66,
        { tint: 1, ry: R() * 0.4 },
      );
    p.box(0, 0.09, z0 + WALK / 2, W, 0.18, WALK, K.SURF.concrete, 0xcfc9bc, {
      tint: 1,
    });
    const zp = L.hd - PLANT / 2;
    const cut = 8; // curb cut: the driveway through the planted strip
    for (const sx of [-1, 1]) {
      const segW = (W - cut) / 2;
      const cx = sx * (cut / 2 + segW / 2);
      p.box(cx, 0.08, zp, segW, 0.16, PLANT, K.SURF.concrete, 0x6f7a4e, {
        tint: 1,
      }); // mulch and grass bed
      p.box(cx, 0.1, zp - PLANT / 2, segW, 0.2, 0.18, K.SURF.concrete, CURB, {
        tint: 1,
      });
      p.box(sx * (W / 2 - 0.09), 0.1, 0, 0.18, 0.2, D, K.SURF.concrete, CURB, {
        tint: 1,
      });
      // two palms per bed, a third on wide lots
      for (let k = 0; k < (W > 36 ? 2 : 1); k++) {
        const u = cx + (k ? -1 : 1) * segW * 0.25;
        const w = toWorld(L, u, zp);
        trees.push({
          kind: R() < 0.5 ? 'sabal' : 'queen',
          x: w.x,
          z: w.z,
          y: y + 0.16,
          s: 0.85,
        });
      }
    }
    // stall lines: a row facing the shops and a row facing the street, an aisle between
    const n = Math.floor((W - 1) / STALL_W);
    const rows = [z0 + WALK, L.hd - PLANT - STALL_D];
    for (const rz of rows)
      for (let i = 0; i <= n; i++) {
        const u = (i - n / 2) * STALL_W;
        p.box(
          u,
          0.104,
          rz + STALL_D / 2,
          0.1,
          0.004,
          STALL_D,
          K.SURF.paint,
          PAINT_W,
        );
      }
    // aisle arrows and the back line of the street-side row
    p.box(0, 0.104, rows[1], n * STALL_W, 0.004, 0.1, K.SURF.paint, PAINT_W);
    // a handicap stall by the walk, painted blue
    p.box(
      (-n / 2) * STALL_W + STALL_W / 2,
      0.103,
      z0 + WALK + STALL_D / 2,
      STALL_W - 0.2,
      0.004,
      STALL_D - 0.3,
      K.SURF.paint,
      0x2f5f9a,
    );
    place(p, L.x, y, L.z, L.ry);
    // wheel stops in every stall (0.7 m short of the walk / the planted strip)
    for (let i = 0; i < n; i++) {
      const u = (i - n / 2 + 0.5) * STALL_W;
      for (const [vz, flip] of [
        [z0 + WALK + 0.7, 0],
        [L.hd - PLANT - 0.7, 1],
      ]) {
        const w = toWorld(L, u, vz);
        placeGeo(stopGeo, w.x, y + 0.1, w.z, L.ry + (flip ? Math.PI : 0));
      }
    }
    // lot lights on the aisle
    const aisleZ = (rows[0] + STALL_D + rows[1]) / 2;
    for (const u of W > 36 ? [-W / 4, W / 4] : [0]) {
      const w = toWorld(L, u, aisleZ);
      placeGeo(lightGeo, w.x, y + 0.1, w.z, L.ry + Math.PI / 2);
      colliders.push({
        shape: 'cyl',
        x: w.x,
        y: y + 0.4,
        z: w.z,
        hh: 0.4,
        r: 0.34,
      });
      for (const s of [-1, 1]) {
        const l = toWorld(L, u, aisleZ + s * 1.25);
        lamps.push({
          x: l.x,
          y: y + 9.4,
          z: l.z,
          color: 0xffe2b8,
          intensity: 26,
          range: 16,
        });
      }
    }
    // driveway apron over the sidewalk to the road edge (the cut in the curb)
    const ap = new K.Parts().box(
      0,
      0.08,
      0,
      cut,
      0.16,
      3.4,
      K.SURF.concrete,
      0xd2ccbf,
      {
        tint: 1,
      },
    );
    place(ap, L.curb.x, groundAt(L.curb.x, L.curb.z), L.curb.z, L.ry);
  }

  // ---------------------------------------------------------------- power line
  const wire = new K.Parts();
  const poles = (plan.poles || []).slice().sort((a, b) => a.s - b.s);
  let prev = null;
  for (const [i, q] of poles.entries()) {
    const pr = q.ry; // the kit pole's cross arm runs along its local x: square to the street
    placeGeo(K.utilityPole(R, i % 4 === 2), q.x, q.y, q.z, pr);
    colliders.push({
      shape: 'cyl',
      x: q.x,
      y: q.y + 5.5,
      z: q.z,
      hh: 5.5,
      r: 0.16,
    });
    const top = q.y + 10.36;
    if (prev && Math.hypot(prev.x - q.x, prev.z - q.z) < 70) {
      for (const off of [-1.05, 0, 1.05]) {
        const a = new THREE.Vector3(
          prev.x + Math.cos(prev.pr) * off,
          prev.top,
          prev.z - Math.sin(prev.pr) * off,
        );
        const b = new THREE.Vector3(
          q.x + Math.cos(pr) * off,
          top,
          q.z - Math.sin(pr) * off,
        );
        const sag = 0.4 + a.distanceTo(b) * 0.014;
        let pp = null;
        for (let k = 0; k <= 8; k++) {
          const t = k / 8;
          const P = new THREE.Vector3().lerpVectors(a, b, t);
          P.y -= sag * 4 * t * (1 - t);
          if (pp) wire.beam(pp, P, 0.022, K.SURF.rubber, 0x1a1a1a);
          pp = P;
        }
      }
    }
    prev = { x: q.x, z: q.z, pr, top };
  }
  if (wire.list.length) geos.push(wire.build());

  // ---------------------------------------------------------------- boat ramp and pier at the nearest shore
  let pier = null;
  const shore = env.center && findShore(isWater, env.center.x, env.center.z);
  if (shore) {
    const ry = Math.atan2(shore.dx, shore.dz);
    const gy = groundAt(shore.x, shore.z);
    // the ramp: a 5 m concrete slab running 16 m down into the water, grooved, with a gravel turnaround behind it
    const side = { x: Math.cos(ry) * 9, z: -Math.sin(ry) * 9 };
    const rx = shore.x + side.x,
      rz = shore.z + side.z;
    const ramp = new K.Parts()
      .box(0, -0.9, 7, 5, 0.3, 17, K.SURF.concrete, 0xb9b2a4, {
        tint: 1,
        rx: 0.12,
      })
      .box(0, 0.02, -8, 14, 0.08, 14, K.SURF.concrete, 0x9d9480, { tint: 1 });
    for (let g = 0; g < 12; g++)
      ramp.box(
        0,
        -0.75 - g * 0.17,
        0.5 + g * 1.4,
        4.6,
        0.04,
        0.12,
        K.SURF.concrete,
        0x8f897c,
        {
          rx: 0.12,
        },
      );
    place(ramp, rx, gy, rz, ry);
    colliders.push({
      shape: 'box',
      x: rx + Math.sin(ry) * 7,
      y: gy - 0.9,
      z: rz + Math.cos(ry) * 7,
      h: [2.5, 0.15, 8.5],
      ry,
      rx: 0.12,
    });
    pier = {
      x: shore.x - side.x,
      z: shore.z - side.z,
      y: gy,
      ry,
      dx: shore.dx,
      dz: shore.dz,
    };
    trees.push({
      kind: 'sabal',
      x: rx - side.x * 0.9 - shore.dx * 6,
      z: rz - side.z * 0.9 - shore.dz * 6,
      y: gy,
      s: 0.9,
    });
  }
  return { geos, colliders, trees, lamps, pier };
}
