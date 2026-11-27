// POLICE track: the hospitals and police stations you respawn at (GTA V rules, lead review Nov 20: "cement was actually
// poured"). The map has no hospitals or stations, so each respawn site gets a building of its own on a lot picked from the
// map (tools/v2/police/civic_sites.py -> civicSites.js: a standalone building or an empty lot facing a road), checked again
// here against the world reservations (towns, set pieces) and the water, and found at run time where the table has none.
// The lot is reserved (game.reserve), so the city's library models stay off it.
//   hospital: a three-story block, the hospital's name in big lettering on the facade and a red cross on the roof (lit at
//             night), the main entrance with planters and a bench, a separate EMERGENCY entrance under a canopy with an
//             ambulance bay (drive lane, red-white curb, AMBULANCE ONLY), parking stalls, a blue H sign at the curb
//   station:  a two-story civic block, POLICE lettering and the department seal over a glass entrance up three steps, a
//             flagpole, a fenced lot beside it with cruisers
// Built when the player comes within BUILD_R (and always at a respawn), freed beyond FREE_R.
//   const civic = createCivic(game, G);  civic.site(kind, name, near) -> { spot (Vector3, heading), built } | null
import * as THREE from 'three';
import { createSet } from '../../story/sets/setKit.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { tryCall, hasLOS } from '../util.js';
import { CIVIC_LOTS } from './civicSites.js';
import { lotGround } from './civicReserve.v2.js';
import { lots as houseLots } from '../../world/setpieces/houses/lots.js';

const BUILD_R = 520;
const FREE_R = 800;
const SIZE = { hospital: [17, 11.5], police: [20, 10] }; // half front, half depth (the station includes its lot)

// ---------------------------------------------------------------- canvas art
function letters(text, o = {}) {
  const c = document.createElement('canvas');
  c.width = o.w || 2048;
  c.height = o.h || 256;
  const g = c.getContext('2d');
  g.clearRect(0, 0, c.width, c.height);
  if (o.bg) {
    g.fillStyle = o.bg;
    g.fillRect(0, 0, c.width, c.height);
  }
  g.fillStyle = o.color || '#ffffff';
  g.font = `bold ${o.size || 150}px Arial, Helvetica, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, c.width / 2, c.height / 2 + 6);
  return c;
}
function crossCanvas() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#f6f6f4';
  g.fillRect(0, 0, 256, 256);
  g.fillStyle = '#d3202e';
  g.fillRect(96, 32, 64, 192);
  g.fillRect(32, 96, 192, 64);
  return c;
}
function hSignCanvas() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 320;
  const g = c.getContext('2d');
  g.fillStyle = '#1d4fa8';
  g.fillRect(0, 0, 256, 320);
  g.strokeStyle = '#ffffff';
  g.lineWidth = 10;
  g.strokeRect(10, 10, 236, 300);
  g.fillStyle = '#ffffff';
  g.font = 'bold 170px Arial, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('H', 128, 132);
  g.beginPath();
  g.moveTo(60, 262);
  g.lineTo(170, 262);
  g.lineTo(170, 240);
  g.lineTo(205, 272);
  g.lineTo(170, 304);
  g.lineTo(170, 282);
  g.lineTo(60, 282);
  g.fill();
  return c;
}
function sealCanvas() {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#d8b45a';
  g.beginPath();
  g.arc(256, 256, 250, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#1c2c4c';
  g.beginPath();
  g.arc(256, 256, 214, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#d8b45a';
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5 - Math.PI / 2,
      r = i % 2 ? 62 : 140;
    g.lineTo(256 + Math.cos(a) * r, 256 + Math.sin(a) * r);
  }
  g.fill();
  g.font = 'bold 40px Arial, sans-serif';
  g.textAlign = 'center';
  g.fillText('SOUTHLINE', 256, 96);
  g.fillText('POLICE', 256, 444);
  return c;
}
function flagCanvas() {
  const c = document.createElement('canvas');
  c.width = 300;
  c.height = 180;
  const g = c.getContext('2d');
  g.fillStyle = '#1c2c4c';
  g.fillRect(0, 0, 300, 180);
  g.fillStyle = '#ffffff';
  g.fillRect(0, 70, 300, 40);
  g.fillStyle = '#d3202e';
  g.fillRect(0, 80, 300, 20);
  g.fillStyle = '#d8b45a';
  g.beginPath();
  g.arc(70, 90, 34, 0, Math.PI * 2);
  g.fill();
  return c;
}
function stripesCanvas() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 32;
  const g = c.getContext('2d');
  for (let i = 0; i < 8; i++) {
    g.fillStyle = i % 2 ? '#f2f2f2' : '#c8202c';
    g.fillRect(i * 32, 0, 32, 32);
  }
  return c;
}
function meshCanvas() {
  // chain-link: a diamond grid with transparent holes
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  g.strokeStyle = 'rgba(190,196,200,1)';
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(0, 32);
  g.lineTo(32, 0);
  g.lineTo(64, 32);
  g.lineTo(32, 64);
  g.closePath();
  g.stroke();
  return c;
}

export function createCivic(game, G) {
  const C = () => G.city;
  const sites = new Map(); // key -> { kind, name, lot, built, spot }
  const lit = []; // { mat, day, night } materials that glow at night

  function tex(canvas, repeat) {
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    if (repeat) {
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(repeat[0], repeat[1]);
    }
    return t;
  }
  // a material whose glow follows the clock (lettering, windows); day / night emissive intensity
  function glowing(S, map, o = {}) {
    const mat = new THREE.MeshStandardMaterial({
      map,
      transparent: !!o.transparent,
      alphaTest: o.transparent ? 0.3 : 0,
      color: o.color ?? 0xffffff,
      emissive: new THREE.Color(o.emissive ?? 0xffffff),
      emissiveMap: o.emissiveMap === false ? null : map,
      roughness: o.rough ?? 0.5,
      metalness: o.metal ?? 0,
      side: o.side ?? THREE.FrontSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -2,
    });
    lit.push({ mat, S, day: o.day ?? 0, night: o.night ?? 1 });
    return mat;
  }
  const isNight = () => {
    const h = game.timeOfDay ?? 12;
    return h < 6.6 || h > 18.9;
  };

  // ---------------------------------------------------------------- lots
  const water = (x, z) =>
    !!tryCall('isWater', () => C()?.isWater?.(x, z), false);
  const ground = (x, z) => {
    const y = tryCall('ground', () => C()?.groundHeight?.(x, z), 0);
    return Number.isFinite(y) ? y : 0; // never a NaN into a Rapier body (a panic there poisons the world)
  };
  function rectOf(lot) {
    return {
      x: lot.x,
      z: lot.z,
      hw: lot.halfFront,
      hd: lot.halfDepth,
      ry: lot.heading,
    };
  }
  // points across the lot (and its front yard) in world space
  function lotPoints(lot, yard = 0) {
    const h = lot.heading,
      ox = Math.sin(h),
      oz = Math.cos(h),
      sx = Math.cos(h),
      sz = -Math.sin(h);
    const out = [];
    for (const a of [-1, -0.5, 0, 0.5, 1])
      for (const b of yard < 0
        ? [-1, 0, 1]
        : [-1, 0, 1, 1 + yard / lot.halfDepth]) {
        const u = a * lot.halfFront,
          v = b * lot.halfDepth;
        out.push([lot.x + sx * u + ox * v, lot.z + sz * u + oz * v]);
      }
    return out;
  }
  // a lot is good when it is on land, off the roads, and no town / set piece / other site / shop / building has its
  // ground; the reason it failed stays on the lot (lot.why) for the tests
  function lotOk(lot, own) {
    lot.why = lotProblem(lot, own);
    return !lot.why;
  }
  function lotProblem(lot, own) {
    const other = otherReservation(lot, own);
    if (other) return 'reserved:' + other;
    for (const [x, z] of lotPoints(lot)) {
      if (water(x, z)) return 'water';
      const ne = tryCall('edge', () => C()?.nearestEdge?.(x, z), null);
      if (ne && ne.dist < (ne.edge?.width || 10) / 2 + 1.5) return 'road';
    }
    for (const s of sites.values())
      if (
        s.lot &&
        s.lot !== lot &&
        Math.hypot(s.lot.x - lot.x, s.lot.z - lot.z) < 40
      )
        return 'site';
    // a lot claimed at startup (civicReserve.v2.js) is clear of library models, trees and scatter: the shop and
    // collider checks are for the lots found here at run time
    if (lot.preReserved) return null;
    if (shopOnLot(lot)) return 'shop';
    if (lot.id == null && buildingOnLot(lot)) return 'map building';
    // a streamed building (its collider) standing on the lot: rays down from above stop high at several points of the
    // footprint (one or two are a palm or a lamp on the sidewalk, which the building covers)
    const gy = ground(lot.x, lot.z);
    let blocked = 0;
    for (const [x, z] of lotPoints(lot, -1)) {
      const a = new THREE.Vector3(x, gy + 30, z),
        b = new THREE.Vector3(x, gy + 4, z);
      if (!hasLOS(game, a, b)) blocked++;
    }
    return blocked >= 3 ? 'building' : null;
  }
  // the map's own surface grid marks every building footprint (2 m cells, the whole map, nothing to stream): sample the
  // lot and its front yard every ~4 m
  function buildingOnLot(lot) {
    const surf = C()?.city?.surfaceAt;
    if (!surf) return false;
    const h = lot.heading,
      ox = Math.sin(h),
      oz = Math.cos(h),
      sx = Math.cos(h),
      sz = -Math.sin(h);
    let n = 0;
    for (let u = -lot.halfFront + 1; u <= lot.halfFront - 1; u += 4)
      for (
        let v = -lot.halfDepth + 1;
        v <= lot.halfDepth + (lot.yard || 9) - 3;
        v += 4
      ) {
        const x = lot.x + sx * u + ox * v,
          z = lot.z + sz * u + oz * v;
        if (
          tryCall('surfaceAt', () => surf.call(C().city, x, z), null) ===
            'building' &&
          ++n >= 2
        )
          return true;
      }
    return false;
  }
  // another system's reservation on the lot (a town plan, a set piece, a metro entrance; our own startup claim is
  // skipped): sample points of the lot inside its rectangle / circle
  function otherReservation(lot, own) {
    const list = (
      tryCall('reserve.list', () => game.reserve?.list?.(), null) || []
    ).slice();
    // the generated houses' lots (the house generator and the world dressing's street houses) count too
    for (const l of houseLots.list?.values?.() || [])
      if (Number.isFinite(l.x) && l.w && l.d)
        list.push({
          x: l.x,
          z: l.z,
          hw: l.w / 2,
          hd: l.d / 2,
          ry: l.heading || 0,
          tag: 'house:' + l.id,
        });
    // the towns' shop and plaza footprints (src/world/setpieces/towns: reserved for the house generator)
    for (const q of houseLots.reserved || [])
      if (Number.isFinite(q.x) && String(q.id || '') !== own)
        list.push({
          x: q.x,
          z: q.z,
          hw: q.hw,
          hd: q.hd,
          ry: q.ry || 0,
          tag: 'lot:' + (q.id || 'town'),
        });
    const R0 = Math.hypot(lot.halfFront, lot.halfDepth + (lot.yard || 9));
    const pts = lotPoints(lot, lot.yard || 9);
    for (const it of list) {
      if (it.tag === own) continue;
      const r = it.r !== undefined ? it.r : Math.hypot(it.hw, it.hd);
      if (Math.hypot(it.x - lot.x, it.z - lot.z) > R0 + r + 2) continue;
      for (const [x, z] of pts) {
        const dx = x - it.x,
          dz = z - it.z;
        if (it.r !== undefined) {
          if (dx * dx + dz * dz < (it.r + 1) ** 2) return it.tag;
          continue;
        }
        const c = Math.cos(it.ry || 0),
          sn = Math.sin(it.ry || 0);
        const u = dx * c - dz * sn,
          v = dx * sn + dz * c;
        if (Math.abs(u) < it.hw + 1 && Math.abs(v) < it.hd + 1) return it.tag;
      }
    }
    return null;
  }
  // the street's shop buildings (map storefronts and the synthetic ones that fill commercial streets) are not in the
  // map's building list the lot table was made from: none of them may stand on the lot or its front yard
  function shopOnLot(lot) {
    const fronts =
      tryCall(
        'fronts',
        () => C()?.storefrontsNear?.(lot, lot.halfFront + lot.halfDepth + 30),
        [],
      ) || [];
    // shop interiors (their host buildings come and go with the library models) count as shops too
    for (const it of game.interiors?.list || []) {
      const c = it?.center || it?.pos || it?.position;
      if (c && Number.isFinite(c.x))
        fronts.push({ x: c.x, z: c.z, d: 0, facing: 0 });
    }
    const h = lot.heading,
      c = Math.cos(h),
      sn = Math.sin(h);
    for (const f of fronts) {
      const back = (f.d || 10) / 2;
      for (const k of [0, 1]) {
        const fx = (f.x ?? f.pos?.x) - Math.sin(f.facing ?? 0) * back * k,
          fz = (f.z ?? f.pos?.z) - Math.cos(f.facing ?? 0) * back * k;
        const u = (fx - lot.x) * c - (fz - lot.z) * sn,
          v = (fx - lot.x) * sn + (fz - lot.z) * c;
        if (
          Math.abs(u) < lot.halfFront - 0.5 &&
          v > -lot.halfDepth + 0.5 &&
          v < lot.halfDepth + (lot.yard || 9) - 2
        )
          return true;
      }
    }
    return false;
  }
  // run-time search around a site: square to the nearest road, the front 6-16 m from its edge
  function searchLot(kind, site) {
    const [hw, hd] = SIZE[kind];
    for (let r = 0; r <= 420; r += 14) {
      const n = Math.max(1, Math.round((2 * Math.PI * r) / 14));
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        const px = site.x + Math.sin(a) * r,
          pz = site.z + Math.cos(a) * r;
        const ne = tryCall('edge', () => C()?.nearestEdge?.(px, pz), null);
        if (!ne) continue;
        let ox = ne.point.x - px,
          oz = ne.point.z - pz;
        const l = Math.hypot(ox, oz);
        if (l < 1) continue;
        ox /= l;
        oz /= l;
        const w = (ne.edge?.width || 10) / 2;
        // the building's center so its front is 9 m from the road edge
        const back = w + 9 + hd;
        const lot = {
          x: ne.point.x - ox * back,
          z: ne.point.z - oz * back,
          heading: Math.atan2(ox, oz),
          halfFront: hw,
          halfDepth: hd,
          yard: 9,
          id: null,
        };
        if (lotOk(lot)) return lot;
      }
    }
    return null;
  }
  // the lot of a site: the table's, if it still holds, else a run-time search
  function lotFor(kind, name, near) {
    const key = kind + ':' + name;
    let s = sites.get(key);
    if (s) return s;
    // the table's lots were checked against the map's buildings; the first one that still holds wins. The run-time
    // search (it cannot see far map buildings, only streamed ones) where none holds (the Keys' towns, water lots)
    const table = [].concat(CIVIC_LOTS[kind]?.[name] || []);
    let lot = table.find((l) => lotOk(l, 'civic:' + key)) || null;
    if (!lot && near) lot = searchLot(kind, near);
    s = { kind, name, lot, built: null, spot: null, tag: 'civic:' + key };
    if (!lot) return s; // not kept: asked again later (from outside a physics step, with more of the map streamed)
    sites.set(key, s);
    if (lot) {
      if (!lot.preReserved) {
        const g = lotGround(lot);
        tryCall('reserve', () => game.reserve?.add?.(g, s.tag, 'clear'));
        tryCall('house lots', () => houseLots.reserve({ ...g, id: s.tag }));
      }
      s.spot = spotOf(s);
    }
    return s;
  }
  // where he stands at a respawn: on the front walk before the main doors, facing out to the street
  function spotOf(s) {
    const L = s.lot,
      h = L.heading;
    const ox = Math.sin(h),
      oz = Math.cos(h),
      sx = Math.cos(h),
      sz = -Math.sin(h);
    const u = s.kind === 'hospital' ? 5 : -7; // the main doors (the station's lot is on its right)
    const v = L.halfDepth + (s.kind === 'hospital' ? 3 : 3.6);
    const x = L.x + sx * u + ox * v,
      z = L.z + sz * u + oz * v;
    const p = new THREE.Vector3(x, lotBase(L) + 0.16, z);
    p.heading = h;
    p.name = s.name;
    p.kind = s.kind;
    p.civic = true;
    return p;
  }

  // ---------------------------------------------------------------- building
  // the lot is poured flat: slabs, plinths and steps reach 4 m down, so on a slope they meet the ground everywhere
  // the lot's ground materials draw over a coplanar town sidewalk or map slab (no z-fighting where they meet)
  function groundMat(m) {
    m.polygonOffset = true;
    m.polygonOffsetFactor = -2;
    m.polygonOffsetUnits = -4;
    return m;
  }
  // painted lines on the lot (streets pass, Nov 22, user: "in front of this hospital, it's glitching through the ground"):
  // the stall / lane stripes were plain white boxes 1 cm over the asphalt, which groundMat() pulls 2 depth slopes forward,
  // so beyond a few meters the asphalt drew over the paint and the stripes flickered in and out. Paint gets the markings
  // rung of the ground depth ladder (ground/depthLadder.js)
  function paintMat(S) {
    const m = S.flat(0xf2f2ee, { rough: 0.6 });
    m.polygonOffset = true;
    m.polygonOffsetFactor = -2.25;
    m.polygonOffsetUnits = -21;
    return m;
  }
  // a walkable / drivable slab over the lot's asphalt (top at y, local box x0..x1, z0..z1): the asphalt had no collider, so
  // feet and tires stood on the map ground under it, up to 6-10 cm below the drawn surface
  function slabCollider(s, x0, z0, x1, z1, y) {
    s.colliders.push([
      (x0 + x1) / 2,
      y - 0.25,
      (z0 + z1) / 2,
      Math.abs(x1 - x0) / 2,
      0.25,
      Math.abs(z1 - z0) / 2,
    ]);
  }
  function lotBase(L) {
    if (L.base !== undefined) return L.base;
    const hs = lotPoints(L, L.yard || 9)
      .map(([x, z]) => ground(x, z))
      .sort((a, b) => a - b);
    // at the high ground (nothing pokes through the asphalt), at most 0.9 m over the median (a steep lot gets a curbed
    // step down on its low side instead of a tall wall)
    const med = hs[Math.floor(hs.length / 2)] ?? ground(L.x, L.z);
    const gy = Math.min(hs[hs.length - 1] ?? med, med + 0.9);
    L.base = gy;
    return gy;
  }
  function build(s) {
    const L = s.lot;
    const gy = lotBase(L);
    const S = createSet(game, {
      x: L.x,
      y: gy,
      z: L.z,
      name: 'civic-' + s.kind,
    });
    S.root.rotation.y = L.heading;
    const parts = { S, lit: [] };
    if (s.kind === 'hospital') buildHospital(S, s, L);
    else buildStation(S, s, L);
    S.build();
    // one collider for the block (the set kit's colliders are axis aligned; this one turns with the lot)
    tryCall('civic collider', () => {
      const R = game.RAPIER,
        W = game.world;
      const q = new THREE.Quaternion().setFromAxisAngle(
        new THREE.Vector3(0, 1, 0),
        L.heading,
      );
      // only finite numbers reach Rapier: a panic inside it poisons the physics world for the rest of the session
      if (![L.x, gy, L.z, q.x, q.y, q.z, q.w].every(Number.isFinite)) return;
      const body = W.createRigidBody(
        R.RigidBodyDesc.fixed()
          .setTranslation(L.x, gy, L.z)
          .setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }),
      );
      for (const c of s.colliders) {
        if (!c.every(Number.isFinite) || c[3] <= 0 || c[4] <= 0 || c[5] <= 0)
          continue;
        const [cx, cy, cz, hx, hy, hz] = c;
        W.createCollider(
          R.ColliderDesc.cuboid(hx, hy, hz).setTranslation(cx, cy, cz),
          body,
        );
      }
      parts.body = body;
    });
    return parts;
  }
  function free(s) {
    const b = s.built;
    if (!b) return;
    tryCall('civic dispose', () => b.S.dispose());
    for (let i = lit.length - 1; i >= 0; i--)
      if (lit[i].S === b.S) lit.splice(i, 1);
    if (b.body) tryCall('civic body', () => game.world.removeRigidBody(b.body));
    s.built = null;
  }

  // ---------------------------------------------------------------- facades (both buildings)
  // the shared materials of a civic facade: clean stucco / precast walls, a darker granite plinth, window surrounds,
  // dark glass and lit glass (a share of the windows glow at night; the rest stay dark)
  function facadeMats(S, wallRGB) {
    return {
      wall: S.surf(
        'paint',
        { c: wallRGB, wear: 0.06 },
        { rough: 0.9, ambient: 0x010101 },
      ),
      trim: S.surf(
        'paint',
        { c: wallRGB.map((v) => Math.round(v * 0.86)), wear: 0.05 },
        { rough: 0.85, ambient: 0x010101 },
      ),
      plinth: S.flat(0x4c4f53, { rough: 0.55 }),
      cap: S.flat(0xd8d6d0, { rough: 0.7 }),
      glassDark: S.flat(0x1f2a33, { rough: 0.12, metal: 0.5 }),
      glassLit: glowing(S, null, {
        color: 0x2a3640,
        emissive: 0xffd9a0,
        rough: 0.12,
        metal: 0.4,
        day: 0,
        night: 0.55,
      }),
      mullion: S.flat(0x3b4046, { rough: 0.4, metal: 0.6 }),
      groove: S.flat(0x8f8d88, { rough: 0.9 }),
    };
  }
  // a face of the block in its own frame: u along the face, v out of it (0 = the wall), y up. Faces: front (+z),
  // back (-z), right (+x), left (-x) of a block x0..x1, z0..z1
  function faceBox(S, mat, f, u0, y0, v0, u1, y1, v1) {
    const P = (u, v) => {
      if (f.side === 'front') return [u, f.z1 + v];
      if (f.side === 'back') return [u, f.z0 - v];
      if (f.side === 'right') return [f.x1 + v, u];
      return [f.x0 - v, u];
    };
    const [ax, az] = P(u0, v0),
      [bx, bz] = P(u1, v1);
    S.box(
      mat,
      Math.min(ax, bx),
      y0,
      Math.min(az, bz),
      Math.max(ax, bx),
      y1,
      Math.max(az, bz),
      {
        collide: false,
      },
    );
  }
  // windows along a face: a surround and sill standing out of the wall, the glass set back inside it, a mullion and a
  // transom; floors at the given sill heights; spans (u ranges) left out for doors
  let litSeed = 1;
  function windowRow(S, M, f, u0, u1, sills, h, bay, skip = []) {
    const n = Math.max(1, Math.round((u1 - u0) / bay));
    const step = (u1 - u0) / n;
    const w = step * 0.62;
    for (const y of sills)
      for (let i = 0; i < n; i++) {
        const c = u0 + step * (i + 0.5);
        if (skip.some(([a, b]) => c > a - w / 2 && c < b + w / 2)) continue;
        const a = c - w / 2,
          b = c + w / 2;
        litSeed = (litSeed * 16807) % 2147483647;
        const lit = litSeed % 100 < 28;
        faceBox(S, lit ? M.glassLit : M.glassDark, f, a, y, 0, b, y + h, 0.03);
        faceBox(S, M.trim, f, a - 0.16, y + h, 0, b + 0.16, y + h + 0.16, 0.18); // head
        faceBox(S, M.trim, f, a - 0.2, y - 0.12, 0, b + 0.2, y, 0.26); // sill
        faceBox(S, M.trim, f, a - 0.16, y, 0, a, y + h, 0.18); // jambs
        faceBox(S, M.trim, f, b, y, 0, b + 0.16, y + h, 0.18);
        faceBox(S, M.mullion, f, c - 0.035, y, 0.03, c + 0.035, y + h, 0.08);
        faceBox(
          S,
          M.mullion,
          f,
          a,
          y + h * 0.68,
          0.03,
          b,
          y + h * 0.68 + 0.06,
          0.08,
        );
      }
  }
  // the block itself: walls, precast joints at the floor lines, pilasters between bays, a granite plinth and a parapet
  // with a projecting cap
  function block(S, M, x0, x1, z0, z1, H, plinthH, floors, bay) {
    S.box(M.wall, x0, plinthH, z0, x1, H + 1.0, z1, { collide: false });
    S.box(M.plinth, x0 - 0.12, -4, z0 - 0.12, x1 + 0.12, plinthH, z1 + 0.12, {
      collide: false,
    });
    S.box(M.cap, x0 - 0.3, H + 1.0, z0 - 0.3, x1 + 0.3, H + 1.35, z1 + 0.3, {
      collide: false,
    });
    const faces = [
      { side: 'front', x0, x1, z0, z1, u0: x0, u1: x1 },
      { side: 'back', x0, x1, z0, z1, u0: x0, u1: x1 },
      { side: 'right', x0, x1, z0, z1, u0: z0, u1: z1 },
      { side: 'left', x0, x1, z0, z1, u0: z0, u1: z1 },
    ];
    for (const f of faces) {
      for (const y of floors)
        faceBox(S, M.groove, f, f.u0, y - 0.04, 0, f.u1, y, 0.015);
      faceBox(S, M.trim, f, f.u0, H - 0.2, 0, f.u1, H, 0.12); // a band under the parapet
      const n = Math.max(1, Math.round((f.u1 - f.u0) / bay));
      for (let i = 0; i <= n; i++) {
        const u = f.u0 + ((f.u1 - f.u0) * i) / n;
        faceBox(S, M.trim, f, u - 0.22, plinthH, 0, u + 0.22, H - 0.2, 0.1); // pilasters
      }
    }
    return faces;
  }

  // the three-story hospital: local x across the front, +z out of it, front face at z = hd
  function buildHospital(S, s, L) {
    const hw = L.halfFront,
      hd = L.halfDepth,
      H = 13.6;
    s.colliders = [[0, H / 2, 0, hw, H / 2, hd]];
    const M = facadeMats(S, [222, 219, 210]);
    const walk = groundMat(
      S.surf('concrete', { c: [176, 174, 168], wear: 0.5 }, { rough: 0.95 }),
    );
    const asphalt = groundMat(S.flat(0x2d2f31, { rough: 0.95 }));
    const curbMat = groundMat(S.flat(0xc9c6bf, { rough: 0.85 }));
    const white = S.flat(0xf2f2ee, { rough: 0.6 });
    const steel = S.flat(0x8b9297, { rough: 0.45, metal: 0.6 });
    const red = S.flat(0xc8202c, { rough: 0.6 });
    const glass = M.glassLit;
    const doorGlass = S.flat(0x26323c, { rough: 0.1, metal: 0.4 });
    const soffit = glowing(S, null, {
      color: 0xeeeeea,
      emissive: 0xfff1d6,
      day: 0.05,
      night: 0.9,
    });
    // the block: stucco over a granite plinth, precast joints at the floors, pilasters, a parapet with a cap
    const faces = block(S, M, -hw, hw, -hd, hd, H, 0.6, [4.4, 8.8], 3.4);
    // windows on the two upper floors all round, the ground floor at the back and the sides
    for (const f of faces) {
      windowRow(S, M, f, f.u0, f.u1, [5.0, 9.4], 2.0, 3.4);
      if (f.side !== 'front') windowRow(S, M, f, f.u0, f.u1, [1.2], 2.0, 3.4);
    }
    // the main entrance canopy: a deep slab on two columns over the doors, lit underneath
    S.box(M.cap, 1.2, 3.55, hd, 8.8, 3.95, hd + 3.4, { collide: false });
    S.box(soffit, 1.5, 3.53, hd + 0.3, 8.5, 3.55, hd + 3.1, { collide: false });
    for (const x of [1.6, 8.4])
      S.cyl(M.trim, x, 1.78, hd + 3.0, 0.2, 3.55, { seg: 16 });
    s.colliders.push(
      [1.6, 1.78, hd + 3.0, 0.2, 1.78, 0.2],
      [8.4, 1.78, hd + 3.0, 0.2, 1.78, 0.2],
    );
    // ground floor: the lobby glass and the main doors (right of center), the ER doors (left)
    S.box(glass, 0.5, 0.6, hd, hw - 1.2, 3.4, hd + 0.06, { collide: false });
    S.box(doorGlass, 3.2, 0.6, hd + 0.02, 6.8, 3.0, hd + 0.1, {
      collide: false,
    });
    S.quad(doorsLit(S), 5.0, 1.8, hd + 0.12, 3.5, 2.35);
    S.box(steel, 3.0, 3.0, hd, 7.0, 3.25, hd + 0.14, { collide: false });
    S.box(doorGlass, -hw + 3.0, 0.6, hd + 0.02, -hw + 7.0, 3.0, hd + 0.1, {
      collide: false,
    });
    S.quad(doorsLit(S), -hw + 5.0, 1.8, hd + 0.12, 3.9, 2.35);
    // the name on the facade (lit at night) and the red cross on the roof
    const nameMat = glowing(
      S,
      tex(letters(s.name.toUpperCase(), { size: 120 })),
      {
        transparent: true,
        color: 0x1d2a44,
        emissive: 0xffffff,
        day: 0,
        night: 1.4,
      },
    );
    S.quad(nameMat, 0, 12.55, hd + 0.14, Math.min(2 * hw - 2, 30), 1.8); // between the top windows and the band, over the pilasters
    const crossMat = glowing(S, tex(crossCanvas()), { day: 0.15, night: 1.2 });
    S.box(steel, -0.15, H + 0.8, -0.3, 0.15, H + 2.0, 0.3, { collide: false });
    S.quad(crossMat, 0, H + 3.4, 0.35, 3.6, 3.6);
    S.quad(crossMat, 0, H + 3.4, 0.33, 3.6, 3.6, Math.PI);
    // ---- the emergency entrance: canopy out over the ambulance bay, EMERGENCY fascia
    const cx0 = -hw + 0.5,
      cx1 = -hw + 10.5,
      cz1 = hd + 7.5,
      ch = 4.2;
    S.box(white, cx0, ch, hd, cx1, ch + 0.6, cz1, { collide: false });
    S.box(soffit, cx0 + 0.4, ch - 0.02, hd + 0.4, cx1 - 0.4, ch, cz1 - 0.4, {
      collide: false,
    });
    const erMat = glowing(
      S,
      tex(letters('EMERGENCY', { bg: '#c8202c', size: 150, w: 2048, h: 256 })),
      {
        day: 0.25,
        night: 1.3,
      },
    );
    S.quad(erMat, (cx0 + cx1) / 2, ch - 0.15, cz1 + 0.02, cx1 - cx0, 1.2);
    S.box(red, cx0, ch - 0.75, cz1 - 0.05, cx1, ch + 0.45, cz1, {
      collide: false,
    });
    for (const x of [cx0 + 0.3, cx1 - 0.3])
      for (const z of [cz1 - 0.3, (hd + cz1) / 2])
        S.cyl(M.trim, x, ch / 2, z, 0.18, ch, { seg: 14 });
    s.colliders.push([cx0 + 0.3, ch / 2, cz1 - 0.3, 0.15, ch / 2, 0.15]);
    s.colliders.push([cx1 - 0.3, ch / 2, cz1 - 0.3, 0.15, ch / 2, 0.15]);
    // ambulance bay: asphalt drive lane from the road, white lane lines, red-white curb, AMBULANCE ONLY
    const yard = L.yard || 9;
    const yEnd = hd + yard - 0.6; // the lot ends at a curb short of the road edge
    S.box(asphalt, cx0, -4, hd, cx1, 0.06, yEnd, { collide: false });
    slabCollider(s, cx0, hd, cx1, yEnd, 0.06);
    const paint = paintMat(S);
    for (const x of [cx0 + 0.15, cx1 - 0.15])
      S.box(paint, x - 0.07, 0.06, hd + 0.5, x + 0.07, 0.07, yEnd - 0.3, {
        collide: false,
      });
    const curb = S.flat(0xffffff, { rough: 0.7 });
    curb.map = tex(stripesCanvas(), [6, 1]);
    S.box(curb, cx1, -4, hd, cx1 + 0.3, 0.2, yEnd, { collide: false });
    const ambOnly = S.picture(
      512,
      128,
      (g, w, h) => {
        g.clearRect(0, 0, w, h);
        g.fillStyle = '#f2f2ee';
        g.font = 'bold 64px Arial, sans-serif';
        g.textAlign = 'center';
        g.fillText('AMBULANCE ONLY', w / 2, 84);
      },
      { transparent: true },
    );
    S.quad(
      ambOnly,
      (cx0 + cx1) / 2,
      0.075,
      hd + yard * 0.55,
      6,
      1.5,
      0,
      -Math.PI / 2,
    );
    // the front walk and the parking stalls before the lobby
    S.box(walk, cx1 + 0.3, -4, hd, hw, 0.16, hd + 3.6, { collide: false });
    s.colliders.push([
      (cx1 + 0.3 + hw + 1) / 2,
      -1.92,
      hd + 1.8,
      (hw + 0.7 - cx1) / 2,
      2.08,
      1.8,
    ]);
    S.box(asphalt, cx1 + 0.3, -4, hd + 3.6, hw, 0.06, yEnd, { collide: false });
    slabCollider(s, cx1 + 0.3, hd + 3.6, hw, yEnd, 0.06);
    // straight curbs round the lot: the outer side, the front edge (an opening for the ER lane), poured to the ground
    S.box(curbMat, hw, -4, hd, hw + 0.3, 0.2, yEnd + 0.3, { collide: false });
    S.box(curbMat, cx1 + 0.3, -4, yEnd, hw + 0.3, 0.2, yEnd + 0.3, {
      collide: false,
    });
    S.box(curbMat, cx0 - 0.3, -4, hd, cx0, 0.2, yEnd + 0.3, { collide: false });
    for (let x = cx1 + 2.8; x < hw; x += 2.7)
      S.box(
        paint,
        x - 0.06,
        0.06,
        hd + 4.2,
        x + 0.06,
        0.07,
        Math.min(hd + 9.2, yEnd - 0.4),
        {
          collide: false,
        },
      );
    // planters and a bench by the main doors (the user's street props)
    S.model('street/planter_box', 1.6, 0.12, hd + 1.8, 0);
    S.model('street/planter_box', 8.6, 0.12, hd + 1.8, 0);
    S.model('street/bench_wood', 11.6, 0.12, hd + 1.6, Math.PI);
    // the blue H sign at the curb on the approach
    const hMat = glowing(S, tex(hSignCanvas()), { day: 0.1, night: 0.6 });
    const sx = hw - 1,
      sz = hd + yard - 0.6;
    S.cyl(steel, sx, 1.5, sz, 0.05, 3.0, { seg: 8 });
    S.quad(hMat, sx, 2.6, sz + 0.06, 0.8, 1.0);
    S.quad(hMat, sx, 2.6, sz - 0.06, 0.8, 1.0, Math.PI);
    s.bay = { u: (cx0 + cx1) / 2, v: hd + 4.2 }; // the ambulance under the canopy
  }

  // the station: a two-story block on the left 26 m of the lot, the fenced lot on the right 13 m
  // ---- the flagpole model (one load, a skinned clone per station, the waving clip on a mixer while the station stands)
  let flagTpl = null;
  const flagMixers = new Set();
  if (!(
    typeof location !== 'undefined' && /[?&]libswap=0\b/.test(location.search)
  ))
    new GLTFLoader()
      .loadAsync(
        (import.meta.env?.BASE_URL ?? '/') +
          'assets/models/street/flagpole.glb',
      )
      .then((g) => {
        flagTpl = g;
      })
      .catch((e) => console.warn('[civic] flagpole model missing', e?.message));
  function placeFlagpole(S, s, x, z) {
    if (!flagTpl) return false;
    const o = SkeletonUtils.clone(flagTpl.scene);
    o.name = 'flagpole';
    o.position.set(x, 0, z);
    o.traverse((m) => {
      if (m.isMesh) {
        m.castShadow = true;
        m.frustumCulled = false; // skinned: the bind-pose bounds do not follow the waving flag
      }
    });
    S.add(o);
    const mixer = new THREE.AnimationMixer(o);
    const clip =
      flagTpl.animations.find((c) => /armature/i.test(c.name)) ||
      flagTpl.animations[0];
    if (clip) mixer.clipAction(clip).play();
    mixer.setTime(Math.random() * 3);
    flagMixers.add({ mixer, o });
    return true;
  }
  game.updaters?.push(function civicFlags(dt) {
    for (const f of flagMixers) {
      if (!f.o.parent)
        flagMixers.delete(f); // the station was freed
      else f.mixer.update(dt);
    }
  });
  function buildStation(S, s, L) {
    const hw = L.halfFront,
      hd = L.halfDepth,
      H = 8.8;
    const bx0 = -hw,
      bx1 = hw - 14; // building x range; the lot is bx1+1 .. hw
    const mid = (bx0 + bx1) / 2;
    s.colliders = [[mid, H / 2, 0, (bx1 - bx0) / 2, H / 2, hd]];
    const M = facadeMats(S, [206, 199, 184]); // precast, a warm sand
    const stone = M.trim;
    const base = M.plinth;
    const walk = groundMat(
      S.surf('concrete', { c: [176, 174, 168], wear: 0.5 }, { rough: 0.95 }),
    );
    const curbMat = groundMat(S.flat(0xc9c6bf, { rough: 0.85 }));
    const navy = S.flat(0x1c2c4c, { rough: 0.6 });
    const steel = S.flat(0x8b9297, { rough: 0.45, metal: 0.6 });
    const asphalt = groundMat(S.flat(0x2d2f31, { rough: 0.95 }));
    const white = S.flat(0xf2f2ee, { rough: 0.6 });
    const doorGlass = S.flat(0x26323c, { rough: 0.1, metal: 0.4 });
    const soffit = glowing(S, null, {
      color: 0xeeeeea,
      emissive: 0xfff1d6,
      day: 0.05,
      night: 0.9,
    });
    const faces = block(S, M, bx0, bx1, -hd, hd, H, 0.9, [4.6], 3.2);
    for (const f of faces)
      windowRow(
        S,
        M,
        f,
        f.u0,
        f.u1,
        [1.6, 5.4],
        1.9,
        3.2,
        f.side === 'front' ? [[mid - 4.6, mid + 4.6]] : [],
      );
    // the glass entrance, up three steps, a navy portico over it
    S.box(doorGlass, mid - 2.6, 0.9, hd + 0.02, mid + 2.6, 3.6, hd + 0.1, {
      collide: false,
    });
    S.quad(doorsLit(S), mid, 2.25, hd + 0.12, 5.1, 2.65);
    S.box(steel, mid - 2.8, 3.6, hd, mid + 2.8, 3.8, hd + 0.14, {
      collide: false,
    });
    S.box(navy, mid - 4.3, 4.0, hd, mid + 4.3, 4.55, hd + 3.4, {
      collide: false,
    });
    S.box(soffit, mid - 3.9, 3.98, hd + 0.3, mid + 3.9, 4.0, hd + 3.1, {
      collide: false,
    });
    for (const x of [mid - 3.9, mid + 3.9])
      S.cyl(stone, x, 2.0, hd + 3.0, 0.3, 4.0, { seg: 16 });
    // three steps up to the plinth: the lowest is the outermost
    for (let k = 0; k < 3; k++)
      S.box(
        base,
        mid - 4.2,
        -4,
        hd + (2 - k),
        mid + 4.2,
        0.3 * (k + 1),
        hd + (3 - k),
        {
          collide: false,
        },
      );
    s.colliders.push([mid, 0.45, hd + 1.5, 4.2, 0.45, 1.5]);
    S.box(walk, bx0, -4, hd, bx1, 0.16, hd + 6, { collide: false });
    S.box(curbMat, bx0 - 0.3, -4, hd, bx0, 0.2, hd + 6.3, { collide: false });
    S.box(curbMat, bx0, -4, hd + 6, bx1 + 1, 0.2, hd + 6.3, { collide: false });
    s.colliders.push([
      (bx0 + bx1) / 2,
      -1.92,
      hd + 4.5,
      (bx1 - bx0) / 2,
      2.08,
      1.5,
    ]);
    // POLICE and the department name, the seal beside them
    const pol = glowing(
      S,
      tex(letters('POLICE', { size: 200, color: '#ffffff' })),
      {
        transparent: true,
        color: 0x1c2c4c,
        emissive: 0xffffff,
        night: 1.4,
      },
    );
    S.quad(pol, mid, 7.9, hd + 0.16, 8.0, 1.0); // over the pilasters, clear of the band under the parapet (8.6-8.8 m)
    const dept = glowing(
      S,
      tex(letters('SOUTHLINE POLICE DEPARTMENT', { size: 110 })),
      {
        transparent: true,
        color: 0x1c2c4c,
        emissive: 0xffffff,
        night: 1.0,
      },
    );
    S.quad(dept, mid, 4.7, hd + 3.02, 7.6, 0.5);
    const seal = glowing(S, tex(sealCanvas()), {
      transparent: false,
      day: 0.1,
      night: 0.8,
    });
    S.quad(seal, mid - 6.2, H + 0.5, hd + 0.03, 1.25, 1.25);
    S.quad(seal, mid + 6.2, H + 0.5, hd + 0.03, 1.25, 1.25);
    // flagpole: the user's 11 m pole with the US flag waving (Nov 21 inbox, street/flagpole.glb, flag map made by
    // tools/v2/library/us_flag.py); the code pole with the city flag while it loads or with ?libswap=0
    const fx = bx0 + 2.2,
      fz = hd + 4.5;
    if (!placeFlagpole(S, s, fx, fz)) {
      S.cyl(steel, fx, 5.5, fz, 0.07, 11, { seg: 10 });
      S.cyl(steel, fx, 0.15, fz, 0.35, 0.3, { seg: 14 });
      const flag = S.picture(300, 180, (g) => g.drawImage(flagCanvas(), 0, 0), {
        ambient: 0x101010,
      });
      flag.side = THREE.DoubleSide;
      S.quad(flag, fx + 1.15, 10.0, fz, 2.2, 1.3);
    }
    // the fenced lot: asphalt, stall lines, a chain-link fence on posts, an open gate on the street side
    const lx0 = bx1 + 1,
      lx1 = hw;
    S.box(asphalt, lx0, -4, -hd, lx1, 0.06, hd + 2, { collide: false });
    // the cruisers parked here stood on the map ground under the asphalt (tires sunk into it): the lot is a slab now
    slabCollider(s, lx0, -hd, lx1, hd + 2, 0.06);
    const paint = paintMat(S);
    for (let z = -hd + 3; z < hd; z += 3)
      S.box(paint, lx0 + 0.5, 0.06, z - 0.06, lx0 + 5.5, 0.07, z + 0.06, {
        collide: false,
      });
    const fence = new THREE.MeshStandardMaterial({
      map: tex(meshCanvas(), [24, 3]),
      transparent: true,
      alphaTest: 0.4,
      side: THREE.DoubleSide,
      roughness: 0.6,
      metalness: 0.5,
    });
    S.add(fenceRun(fence, lx0, -hd, lx1, -hd));
    S.add(fenceRun(fence, lx1, -hd, lx1, hd + 2));
    S.add(fenceRun(fence, lx0, -hd, lx0, hd + 2));
    S.add(fenceRun(fence, lx1 - 3, hd + 2, lx1, hd + 2));
    for (const [x, z] of [
      [lx0, -hd],
      [lx1, -hd],
      [lx0, hd + 2],
      [lx1, hd + 2],
      [lx1 - 3, hd + 2],
    ])
      S.cyl(steel, x, 1.1, z, 0.05, 2.2, { seg: 8 });
    s.colliders.push([lx1, 1.1, 1, 0.05, 1.1, hd + 1]);
    s.colliders.push([(lx0 + lx1) / 2, 1.1, -hd, (lx1 - lx0) / 2, 1.1, 0.05]);
    s.colliders.push([lx0, 1.1, 1, 0.05, 1.1, hd + 1]);
    s.lotStalls = [];
    for (let z = -hd + 4.5; z < hd - 1; z += 3)
      s.lotStalls.push({ u: lx0 + 3, v: z });
  }
  function fenceRun(mat, x0, z0, x1, z1) {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(len, 2.1), mat.clone());
    m.material.map = mat.map.clone();
    m.material.map.needsUpdate = true;
    m.material.map.repeat.set(len / 0.6, 2.1 / 0.6);
    m.position.set((x0 + x1) / 2, 1.1, (z0 + z1) / 2);
    m.rotation.y = Math.atan2(z1 - z0, x1 - x0) * -1;
    return m;
  }
  // glass doors into a lit lobby: steel frames, the warm interior behind (glows at night like the windows)
  function doorsLit(S) {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 320;
    const g = c.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 0, 320);
    gr.addColorStop(0, '#e9dcc2');
    gr.addColorStop(0.65, '#cbb796');
    gr.addColorStop(1, '#8d7d66');
    g.fillStyle = gr;
    g.fillRect(0, 0, 512, 320);
    // the lobby: a counter and ceiling lights
    g.fillStyle = 'rgba(90,70,52,0.85)';
    g.fillRect(150, 200, 220, 70);
    g.fillStyle = 'rgba(255,250,235,0.95)';
    for (let x = 60; x < 512; x += 110) g.fillRect(x, 18, 60, 8);
    // glass sheen and the frames: four panes, the middle two the sliding doors
    g.fillStyle = 'rgba(160,190,210,0.18)';
    g.fillRect(0, 0, 512, 320);
    g.fillStyle = '#3a4248';
    for (const x of [0, 126, 254, 382, 506]) g.fillRect(x, 0, 8, 320);
    g.fillRect(0, 0, 512, 10);
    g.fillRect(0, 300, 512, 20);
    g.fillRect(250, 150, 12, 40);
    return glowing(S, tex(c), {
      color: 0xc9d2da,
      emissive: 0xffe2b8,
      rough: 0.12,
      metal: 0.2,
      day: 0.12,
      night: 0.75,
    });
  }
  function windowCanvas() {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 64;
    const g = c.getContext('2d');
    g.fillStyle = '#5a6874';
    g.fillRect(0, 0, 256, 64);
    for (let i = 0; i < 8; i++) {
      g.fillStyle = i % 3 === 1 ? '#c8cfd6' : '#7d8a96';
      g.fillRect(i * 32 + 3, 4, 26, 56);
    }
    g.fillStyle = '#2a3036';
    for (let i = 0; i <= 8; i++) g.fillRect(i * 32 - 2, 0, 4, 64);
    return c;
  }

  // ---------------------------------------------------------------- cars at the site (once per site)
  function cars(s) {
    if (s.carsPlaced || !game.vehicles?.spawnParked) return;
    s.carsPlaced = true;
    const L = s.lot,
      h = L.heading;
    const at = (u, v) => ({
      x: L.x + Math.cos(h) * u + Math.sin(h) * v,
      z: L.z - Math.sin(h) * u + Math.cos(h) * v,
    });
    const put = (key, u, v, heading) =>
      game.vehicles
        .spawnParked(key, {
          ...at(u, v),
          heading,
          keepSpot: true,
          locked: true,
        })
        .then((veh) => {
          if (!veh) return;
          veh.respawnProp = true;
          // parked: the light bar dark (its red lamp read as a dot on the facade behind it)
          tryCall('siren off', () => veh.siren?.(false));
          veh.sirenOn = false;
        })
        .catch(() => null);
    if (s.kind === 'hospital' && s.bay)
      put('ambulance', s.bay.u, s.bay.v, h + Math.PI);
    if (s.kind === 'police')
      for (const st of (s.lotStalls || []).slice(0, 3))
        put('police', st.u, st.v, h - Math.PI / 2);
  }

  // ---------------------------------------------------------------- per frame: build near, free far, glow at night
  let t = 0;
  let lastNight = null;
  function update(dt) {
    t -= dt;
    if (t > 0) return;
    t = 1;
    const p = game.player?.position;
    if (!p) return;
    for (const s of sites.values()) {
      if (!s.lot) continue;
      const d = Math.hypot(s.lot.x - p.x, s.lot.z - p.z);
      if (!s.built && d < BUILD_R)
        s.built = tryCall('civic build', () => build(s), null);
      else if (s.built && d > FREE_R) free(s);
      if (s.built && d < 200) cars(s);
    }
    const n = isNight();
    if (n !== lastNight) {
      lastNight = n;
      for (const L of lit) L.mat.emissiveIntensity = n ? L.night : L.day;
    }
  }
  game.updaters?.push(update);

  // the site a respawn uses: its lot (table or search), built now so the establishing shot shows it
  function site(kind, name, near) {
    const s = lotFor(kind, name, near);
    if (!s?.lot) return null;
    return s;
  }
  function ensure(s) {
    if (s && s.lot && !s.built)
      s.built = tryCall('civic build', () => build(s), null);
    if (s?.built) cars(s);
    lastNight = null;
    t = 0;
  }
  // why each of a site's table lots was turned down (tests)
  function why(kind, name) {
    return [].concat(CIVIC_LOTS[kind]?.[name] || []).map((l) => l.why || 'ok');
  }
  return { site, ensure, sites, why };
}
