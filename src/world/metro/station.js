// Southline metro: one underground station, built in its station frame (see line.js for the layout).
// Island platform between two tracks behind platform screen doors (glass walls whose doors line up with the train's
// doors), glazed wall tiles with a coral band, terrazzo floor, slat ceiling with continuous light lines, steel-clad
// columns, the user's Subway 1 benches / bins / cameras / speakers, station name signs, route maps, ad lightboxes, a stair
// up to the fare-gate passage and the street stair kiosk. Everything is a metro material lit by the station rig.
// build() is a generator: the metro module runs it a few milliseconds per frame.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  PLAT_Y,
  ISLAND,
  TRACK_Z,
  HALL,
  STOP_X,
  CAR_GAP,
  DOORS_Z,
  KX,
  KZ,
  DEPTH,
} from './line.js';
import { metroMaterial, hdSet, tex } from './mat.js';
import {
  canvas,
  canvasTex,
  drawNameSign,
  drawRouteMap,
  drawWayfinding,
  drawExit,
  drawEdgeText,
  drawAd,
  roundel,
  AD_COUNT,
} from './art.js';

export const CORR_Y = PLAT_Y + DEPTH - 3.19; // passage floor = the kiosk stair's bottom landing
export const STAIR = { x0: 69.5, x1: 77.3, z0: 7.2, z1: 10.8 };
export const CORR = {
  x0: 77.3,
  x1: KX - 3.75,
  z0: 7.2,
  z1: 10.8,
  top: PLAT_Y + DEPTH - 0.45,
};
export const SHAFT_TOP = PLAT_Y + DEPTH - 0.45; // stairwell / passage ceiling (the street slab is above)
// the ticket concourse between the street stair and the platform stair (fare.js: ticket machines, turnstiles, guards).
// Unpaid side x > TURN_X (toward the street), paid side x < TURN_X (toward the platform stair).
export const CONC = { x0: STAIR.x1, x1: CORR.x1, z0: 3.4, z1: 14.6 };
export const TURN_X = 80.6;
const PSD_Z = [2.2, 15.8];
// half-height platform edge gates (user: jump down onto the tracks, climb back up): the colliders stay 2.6 m tall,
// crossing them is the scripted vault / climb in tracks.js
const PSD_H = 1.3;
// doorway centers along the platform when a train stands at STOP_X (same for both directions: the pair is symmetric)
export const PSD_DOORS = [];
for (const c of [-CAR_GAP / 2, CAR_GAP / 2])
  for (const d of DOORS_Z) PSD_DOORS.push(STOP_X + c + d);
PSD_DOORS.sort((a, b) => a - b);
const PSD_OPEN = 0.85; // half width of a screen door opening

// light rows in the station frame: [y, z, x0, x1], color, intensity (mat.js RIG.uStRow)
export const LIGHT_ROWS = [
  { y: PLAT_Y + 4.35, z: 4.4, x0: -72, x1: 68, c: 0xfff1de, i: 16 },
  { y: PLAT_Y + 4.35, z: 13.6, x0: -72, x1: 68, c: 0xfff1de, i: 16 },
  { y: PLAT_Y + 4.3, z: -2.6, x0: -72, x1: 72, c: 0xffe9cf, i: 7 },
  { y: PLAT_Y + 4.3, z: 20.6, x0: -72, x1: 72, c: 0xffe9cf, i: 7 },
  { y: SHAFT_TOP - 0.4, z: 9, x0: 70, x1: 77, c: 0xfff4e6, i: 6 },
  { y: SHAFT_TOP - 0.35, z: 5.4, x0: 78.2, x1: 84.2, c: 0xfff4e6, i: 5.5 }, // concourse
  { y: SHAFT_TOP - 0.35, z: 12.6, x0: 78.2, x1: 84.2, c: 0xfff4e6, i: 5.5 },
  { y: PLAT_Y + DEPTH + 1.2, z: 9, x0: 87, x1: 91, c: 0xeaf2ff, i: 14 }, // daylight down the street stair
];

// a walkable ramp under visual steps: a thin box whose top surface runs from (x0, y0) to (x1, y1)
function rampCol(x0, y0, x1, y1, z0, z1) {
  const len = Math.hypot(x1 - x0, y1 - y0),
    ang = Math.atan2(y1 - y0, x1 - x0),
    t = 0.15;
  return {
    c: [
      (x0 + x1) / 2 + t * Math.sin(ang),
      (y0 + y1) / 2 - t * Math.cos(ang),
      (z0 + z1) / 2,
    ],
    h: [len / 2 + 0.05, t, (z1 - z0) / 2],
    rotZ: ang,
  };
}

// ---------------------------------------------------------------- geometry collector
const FACES = ['px', 'nx', 'py', 'ny', 'pz', 'nz'];
function boxGeo(
  x0,
  y0,
  z0,
  x1,
  y1,
  z1,
  uv = 1,
  faces = null,
  uvOff = [0, 0],
  swap = false,
) {
  const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).toNonIndexed();
  g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  const P = g.attributes.position,
    N = g.attributes.normal,
    U = g.attributes.uv;
  for (let i = 0; i < P.count; i++) {
    const nx = Math.abs(N.getX(i)),
      ny = Math.abs(N.getY(i));
    let u, v;
    if (ny > 0.5) {
      // (swap: the texture turned 90 degrees on floors / ceilings, e.g. slats running across a passage)
      u = swap ? P.getZ(i) : P.getX(i);
      v = swap ? P.getX(i) : P.getZ(i);
    } else if (nx > 0.5) {
      u = P.getZ(i);
      v = P.getY(i);
    } else {
      u = P.getX(i);
      v = P.getY(i);
    }
    U.setXY(i, u / uv + uvOff[0], v / uv + uvOff[1]);
  }
  if (!faces) return g;
  // drop faces not asked for (6 vertices per face, in BoxGeometry order px nx py ny pz nz)
  const keep = [];
  FACES.forEach((f, k) => {
    if (faces.includes(f)) keep.push(k);
  });
  const out = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'uv']) {
    const src = g.attributes[name],
      sz = src.itemSize;
    const arr = new Float32Array(keep.length * 6 * sz);
    keep.forEach((k, j) =>
      arr.set(src.array.subarray(k * 6 * sz, (k + 1) * 6 * sz), j * 6 * sz),
    );
    out.setAttribute(name, new THREE.BufferAttribute(arr, sz));
  }
  return out;
}

class Collect {
  constructor() {
    this.parts = new Map();
  }
  add(key, g) {
    if (!this.parts.has(key)) this.parts.set(key, []);
    this.parts.get(key).push(g);
  }
  box(key, a, b, uv = 1, faces = null, uvOff, swap = false) {
    this.add(
      key,
      boxGeo(a[0], a[1], a[2], b[0], b[1], b[2], uv, faces, uvOff, swap),
    );
  }
  meshes(mats) {
    const out = [];
    for (const [key, list] of this.parts) {
      const g = mergeGeometries(list, false);
      g.computeBoundingSphere();
      const m = new THREE.Mesh(g, mats[key]);
      m.name = 'metro-' + key;
      out.push(m);
    }
    return out;
  }
}

// ---------------------------------------------------------------- shared materials (one set for every station)
let MATS = null;
// a station's own surfaces (station_styles.json via stationPlans.js): wall tile tint, the accent band, the floor; the
// rest stays shared. Cached per style.
const STYLED = new Map();
export function stationMats(style) {
  const base = sharedMats();
  if (!style) return base;
  const key = style.label || JSON.stringify(style.wallTile);
  if (STYLED.has(key)) return STYLED.get(key);
  const wall = hdSet('wall'),
    floor = hdSet('floor');
  const wt = style.wallTile || {},
    fl = style.floor || {};
  const grime = style.grime?.overall || 0;
  // grime greys the tile a little; gloss -> lower roughness
  const tint = (hex, k) =>
    new THREE.Color(hex || '#ffffff').lerp(new THREE.Color(0x6b6252), k);
  const m = {
    ...base,
    wall: metroMaterial({
      ...wall,
      color: tint(wt.tint, grime * 0.25),
      roughness: 1 - (wt.gloss ?? 0.5) * 0.4,
      metalness: 0,
      envMapIntensity: 0.6,
    }),
    coral: metroMaterial({
      ...wall,
      color: tint(wt.accentBand || '#ff6b5a', grime * 0.2),
      roughness: 0.85,
      envMapIntensity: 0.6,
    }),
    dado: metroMaterial({
      ...wall,
      color: tint(wt.grout || '#2a2a30', 0.35).multiplyScalar(0.45),
      roughness: 1,
      envMapIntensity: 0.6,
    }),
    floor: metroMaterial({
      ...floor,
      color: tint(fl.tint, grime * 0.2).multiplyScalar(1.25),
      roughness: 1 - (fl.gloss ?? 0.3) * 0.35,
      envMapIntensity: 0.55,
    }),
  };
  for (const k of ['wall', 'coral', 'dado', 'floor'])
    m[k].userData.shared = true;
  STYLED.set(key, m);
  return m;
}
function sharedMats() {
  if (MATS) return MATS;
  const wall = hdSet('wall'),
    coral = hdSet('wall_coral'),
    floor = hdSet('floor'),
    tact = hdSet('tactile'),
    nos = hdSet('nosing'),
    steel = hdSet('steel'),
    slats = hdSet('slats'),
    conc = hdSet('concrete');
  const bed = {
    map: tex('tex/track_bed.jpg', true),
  };
  MATS = {
    wall: metroMaterial({
      ...wall,
      roughness: 1,
      metalness: 0,
      envMapIntensity: 0.6,
    }),
    coral: metroMaterial({ ...coral, roughness: 1, envMapIntensity: 0.6 }),
    dado: metroMaterial({
      ...wall,
      color: 0x2a2a30,
      roughness: 1,
      envMapIntensity: 0.6,
    }),
    floor: metroMaterial({ ...floor, roughness: 1, envMapIntensity: 0.55 }),
    tactile: metroMaterial({ ...tact, roughness: 1 }),
    nosing: metroMaterial({ ...nos, roughness: 1 }),
    steel: metroMaterial({
      ...steel,
      roughness: 1,
      metalness: 0.85,
      envMapIntensity: 0.9,
    }),
    dark: metroMaterial({
      ...steel,
      color: 0x2c2d31,
      roughness: 1,
      metalness: 0.6,
    }),
    slats: metroMaterial({
      ...slats,
      roughness: 1,
      metalness: 0.3,
      envMapIntensity: 0.5,
    }),
    concrete: metroMaterial({ ...conc, roughness: 1 }),
    soffit: metroMaterial({ ...conc, color: 0x3a3a3c, roughness: 1 }),
    bed: metroMaterial({ ...bed, color: 0x7a7570, roughness: 0.95 }),
    rail: metroMaterial({ color: 0x8b8781, roughness: 0.35, metalness: 0.9 }),
    sleeper: metroMaterial({ ...conc, color: 0x8d8a84, roughness: 1 }),
    glass: metroMaterial({
      color: 0xbfd6d8,
      roughness: 0.05,
      metalness: 0,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      envMapIntensity: 1.2,
    }),
    lamp: new THREE.MeshBasicMaterial({
      color: new THREE.Color(2.4, 2.25, 2.0),
      fog: false,
    }),
    lampWarm: new THREE.MeshBasicMaterial({
      color: new THREE.Color(2.2, 1.9, 1.5),
      fog: false,
    }),
    led: new THREE.MeshBasicMaterial({
      color: new THREE.Color(2.2, 0.9, 0.7),
      fog: false,
    }),
    black: metroMaterial({ color: 0x0b0b0d, roughness: 0.9 }),
  };
  for (const m of Object.values(MATS)) m.userData.shared = true;
  return MATS;
}

// ---- grime (style kit grime.*): floor stains and gum, water streaks down the concourse walls, loose litter
let GRIME = null;
function grimeTex() {
  if (GRIME) return GRIME;
  const blot = canvas(256, 256);
  {
    const g = blot.getContext('2d');
    for (let k = 0; k < 7; k++) {
      const x = 128 + (Math.random() - 0.5) * 90,
        y = 128 + (Math.random() - 0.5) * 90,
        r = 30 + Math.random() * 70;
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, 'rgba(38,32,24,0.55)');
      gr.addColorStop(1, 'rgba(38,32,24,0)');
      g.fillStyle = gr;
      g.fillRect(0, 0, 256, 256);
    }
  }
  const streak = canvas(64, 256);
  {
    const g = streak.getContext('2d');
    for (let k = 0; k < 9; k++) {
      const x = 6 + Math.random() * 52,
        w = 2 + Math.random() * 6,
        len = 80 + Math.random() * 170;
      const gr = g.createLinearGradient(0, 0, 0, len);
      gr.addColorStop(0, 'rgba(60,50,36,0.6)');
      gr.addColorStop(1, 'rgba(60,50,36,0)');
      g.fillStyle = gr;
      g.fillRect(x, 0, w, len);
    }
  }
  const paper = canvas(64, 64);
  {
    const g = paper.getContext('2d');
    g.fillStyle = '#e8e2d2';
    g.fillRect(8, 12, 44, 36);
    g.fillStyle = '#c84a3a';
    g.fillRect(8, 12, 44, 8);
  }
  const mat = (c) =>
    metroMaterial({
      map: canvasTex(c),
      transparent: true,
      depthWrite: false,
      roughness: 0.95,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    });
  GRIME = { blot: mat(blot), streak: mat(streak), paper: mat(paper) };
  return GRIME;
}
function addGrime(group, gr, seed) {
  const G = grimeTex();
  let r = (seed + 1) * 9301;
  const rnd = () => (r = (r * 9301 + 49297) % 233280) / 233280;
  const floorN = Math.round((gr.floor || 0) * 22);
  for (let k = 0; k < floorN; k++) {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
      G.blot,
    );
    const sz = 0.5 + rnd() * 1.4;
    m.scale.set(sz, 1, sz * (0.6 + rnd() * 0.8));
    m.rotation.y = rnd() * 6.28;
    m.position.set(
      CONC.x0 + 0.4 + rnd() * (CONC.x1 - CONC.x0 - 0.8),
      CORR_Y + 0.004,
      CONC.z0 + 0.4 + rnd() * (CONC.z1 - CONC.z0 - 0.8),
    );
    m.renderOrder = 12;
    group.add(m);
  }
  const wallN = Math.round((gr.wallStreaks || 0) * 26);
  for (let k = 0; k < wallN; k++) {
    const north = rnd() < 0.5;
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(0.5 + rnd() * 0.6, 1.2 + rnd() * 1.0),
      G.streak,
    );
    const h = m.geometry.parameters.height;
    m.position.set(
      CONC.x0 + 0.5 + rnd() * (CONC.x1 - CONC.x0 - 1),
      SHAFT_TOP - 0.05 - h / 2,
      north ? CONC.z1 - 0.012 : CONC.z0 + 0.012,
    );
    m.rotation.y = north ? Math.PI : 0;
    m.renderOrder = 12;
    group.add(m);
  }
  const litN = Math.round((gr.litter || 0) * 6);
  for (let k = 0; k < litN; k++) {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(0.14, 0.14).rotateX(-Math.PI / 2),
      G.paper,
    );
    m.rotation.y = rnd() * 6.28;
    // along the walls, where litter collects
    const north = rnd() < 0.5;
    m.position.set(
      CONC.x0 + 0.3 + rnd() * (CONC.x1 - CONC.x0 - 0.6),
      CORR_Y + 0.006,
      north ? CONC.z1 - 0.15 - rnd() * 0.4 : CONC.z0 + 0.15 + rnd() * 0.4,
    );
    m.renderOrder = 12;
    group.add(m);
  }
}

// a sign plane (canvas texture) lit like the rest of the station; o.glow = backlit (lightbox)
function signPlane(w, h, px, draw, o = {}) {
  const c = canvas(px, Math.round((px * h) / w));
  draw(c.getContext('2d'), c.width, c.height);
  const t = canvasTex(c);
  const m = o.glow
    ? new THREE.MeshBasicMaterial({
        map: t,
        color: new THREE.Color(o.glow, o.glow, o.glow),
        fog: false,
        transparent: !!o.transparent,
      })
    : metroMaterial({
        map: t,
        roughness: o.rough ?? 0.35,
        metalness: 0,
        transparent: !!o.transparent,
        envMapIntensity: 0.5,
      });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
  mesh.userData.redraw = (fn) => {
    fn(c.getContext('2d'), c.width, c.height);
    t.needsUpdate = true;
  };
  mesh.userData.disposeAll = true;
  return mesh;
}

// ---------------------------------------------------------------- the build (generator)
// ctx: { st (station data), i, stations, frame, props (prop meshes by name), upTrack, destUp, destDown }
export function* buildStation(ctx) {
  const M = stationMats(ctx.style);
  const G = new Collect();
  const cols = []; // collider boxes: [cx, cy, cz, hx, hy, hz, rotZ?, key?]
  const group = new THREE.Group();
  group.name = 'metro-station-' + ctx.st.id;
  const X0 = HALL.x0,
    X1 = HALL.x1,
    TOP = HALL.top;
  const colBox = (a, b, o = {}) => {
    cols.push({
      c: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2],
      h: [(b[0] - a[0]) / 2, (b[1] - a[1]) / 2, (b[2] - a[2]) / 2],
      ...o,
    });
  };

  // ---- island platform: terrazzo top, concrete body, tactile strips + lettering in front of the screen doors
  const IX0 = ISLAND.x0,
    IX1 = ISLAND.x1;
  G.box('floor', [IX0, PLAT_Y - 0.06, 1.8], [IX1, PLAT_Y, 16.2], 2.4, ['py']);
  G.box('concrete', [IX0, -0.6, 1.8], [IX1, PLAT_Y - 0.06, 16.2], 3, [
    'pz',
    'nz',
    'px',
    'nx',
  ]);
  colBox([IX0, PLAT_Y - 1.2, 1.75], [IX1, PLAT_Y, 16.25]);
  for (const [z0, z1] of [
    [2.32, 2.92],
    [15.08, 15.68],
  ]) {
    G.box('tactile', [IX0, PLAT_Y, z0], [IX1, PLAT_Y + 0.006, z1], 0.6, ['py']);
  }
  yield;
  // ---- screen doors: posts, glass panels, header with an LED strip; doors at PSD_DOORS (leaves added below)
  const psd = { doors: [], cols: [] };
  for (const [side, z] of PSD_Z.map((z, k) => [k, z])) {
    const gaps = PSD_DOORS.map((x) => [x - PSD_OPEN, x + PSD_OPEN]);
    let x = IX0 + 0.3;
    const segs = [];
    for (const [g0, g1] of gaps) {
      segs.push([x, g0]);
      x = g1;
    }
    segs.push([x, IX1 - 0.3]);
    for (const [a, b] of segs) {
      if (b - a < 0.05) continue;
      // posts every ~2 m along a fixed segment, glass between
      const n = Math.max(1, Math.round((b - a) / 2));
      for (let k = 0; k <= n; k++) {
        const px = a + ((b - a) * k) / n;
        G.box(
          'steel',
          [px - 0.05, PLAT_Y, z - 0.06],
          [px + 0.05, PLAT_Y + PSD_H, z + 0.06],
          1,
        );
      }
      G.box(
        'glass',
        [a, PLAT_Y + 0.12, z - 0.012],
        [b, PLAT_Y + PSD_H - 0.05, z + 0.012],
        1,
        ['pz', 'nz'],
      );
      G.box('dark', [a, PLAT_Y, z - 0.05], [b, PLAT_Y + 0.12, z + 0.05], 1);
      colBox([a, PLAT_Y, z - 0.08], [b, PLAT_Y + 2.6, z + 0.08]);
    }
    // top rail (full length) with an LED line facing the platform
    G.box(
      'steel',
      [IX0, PLAT_Y + PSD_H, z - 0.07],
      [IX1, PLAT_Y + PSD_H + 0.07, z + 0.07],
      1.5,
    );
    const fz = side === 0 ? z + 0.072 : z - 0.072;
    G.box(
      'led',
      [IX0, PLAT_Y + PSD_H + 0.02, fz - 0.004],
      [IX1, PLAT_Y + PSD_H + 0.04, fz + 0.004],
      1,
    );
    // door leaves (two per opening, sliding apart along x)
    for (const dx of PSD_DOORS) {
      for (const half of [-1, 1]) {
        const leaf = new THREE.Group();
        const w = PSD_OPEN;
        const fr = new THREE.Mesh(
          boxGeo(-w / 2, 0, -0.03, w / 2, PSD_H - 0.05, 0.03, 1),
          M.steel,
        );
        const gl = new THREE.Mesh(
          boxGeo(
            -w / 2 + 0.06,
            0.25,
            -0.012,
            w / 2 - 0.06,
            PSD_H - 0.15,
            0.012,
            1,
            ['pz', 'nz'],
          ),
          M.glass,
        );
        // the frame is a hollow border: hide the steel box behind the glass by shrinking it to edges
        fr.geometry = mergeGeometries([
          boxGeo(-w / 2, 0, -0.03, w / 2, 0.25, 0.03, 1),
          boxGeo(-w / 2, PSD_H - 0.15, -0.03, w / 2, PSD_H - 0.05, 0.03, 1),
          boxGeo(-w / 2, 0.25, -0.03, -w / 2 + 0.06, PSD_H - 0.15, 0.03, 1),
          boxGeo(w / 2 - 0.06, 0.25, -0.03, w / 2, PSD_H - 0.15, 0.03, 1),
        ]);
        leaf.add(fr, gl);
        // a coral sticker band at eye height (made-up brand)
        const band = signPlane(w - 0.14, 0.09, 256, (g, W, H) => {
          g.fillStyle = '#ff6b5a';
          g.fillRect(0, 0, W, H);
          g.fillStyle = '#fff4e3';
          g.font = `800 ${Math.round(H * 0.7)}px Arial`;
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          g.fillText('SOUTHLINE', W / 2, H * 0.55);
        });
        for (const sz of [1, -1]) {
          const b = band.clone();
          b.position.set(0, 0.95, sz * 0.014);
          if (sz < 0) b.rotation.y = Math.PI;
          leaf.add(b);
        }
        const x0 = dx + (half * w) / 2;
        leaf.position.set(x0, PLAT_Y, z);
        group.add(leaf);
        psd.doors.push({ leaf, x0, half, side, w });
      }
      // one collider per opening per side, disabled while the doors are open
      psd.cols.push({ side, x: dx, z });
    }
  }
  yield;
  // ---- track bays: bed, rails, sleepers, the outer track walls (tiles + coral band + dark dado)
  for (const tz of TRACK_Z) {
    // the bed is walkable (tracks.js); the tunnel mouths are closed to people by an invisible stop
    colBox([X0, -1.2, tz - 2.3], [X1, -0.55, tz + 2.3]);
    for (const x of [X0 + 0.3, X1 - 0.3])
      colBox([x - 0.2, -0.55, tz - 2.3], [x + 0.2, TOP, tz + 2.3]);
    G.box('bed', [X0, -0.62, tz - 2.3], [X1, -0.55, tz + 2.3], 2.2, ['py']);
    for (const rz of [-0.7175, 0.7175]) {
      G.box(
        'rail',
        [X0, -0.5, tz + rz - 0.036],
        [X1, -0.343, tz + rz + 0.036],
        1,
      );
    }
    for (let x = X0 + 0.4; x < X1; x += 0.65) {
      G.box(
        'sleeper',
        [x - 0.12, -0.55, tz - 1.25],
        [x + 0.12, -0.47, tz + 1.25],
        1,
      );
    }
  }
  for (const [z, face] of [
    [HALL.z0, 'pz'],
    [HALL.z1, 'nz'],
  ]) {
    const zi = face === 'pz' ? z : z - 0.3,
      zo = face === 'pz' ? z + 0.3 : z;
    G.box(
      'dado',
      [X0, -0.6, Math.min(zi, zo)],
      [X1, 1.4, Math.max(zi, zo)],
      1.2,
      [face],
    );
    G.box(
      'coral',
      [X0, 1.4, Math.min(zi, zo)],
      [X1, 1.7, Math.max(zi, zo)],
      1.2,
      [face],
      [0, 0.17],
    );
    G.box(
      'wall',
      [X0, 1.7, Math.min(zi, zo)],
      [X1, TOP, Math.max(zi, zo)],
      1.2,
      [face],
    );
    colBox(
      [X0, -0.6, Math.min(zi, zo) - 0.2],
      [X1, TOP, Math.max(zi, zo) + 0.2],
    );
  }
  yield;
  // ---- ceiling: slats over the island (with the stair opening cut out), soffit over the tracks, light lines
  const holeX = STAIR.x0 + 0.5;
  G.box('slats', [X0, TOP, 1.8], [holeX, TOP + 0.05, 16.2], 1, ['ny']);
  G.box('slats', [holeX, TOP, 1.8], [X1, TOP + 0.05, STAIR.z0 - 0.2], 1, [
    'ny',
  ]);
  G.box('slats', [holeX, TOP, STAIR.z1 + 0.2], [X1, TOP + 0.05, 16.2], 1, [
    'ny',
  ]);
  G.box('soffit', [X0, TOP + 0.1, HALL.z0], [X1, TOP + 0.2, 1.8], 3, ['ny']);
  G.box('soffit', [X0, TOP + 0.1, 16.2], [X1, TOP + 0.2, HALL.z1], 3, ['ny']);
  G.box('steel', [X0, TOP - 0.3, 1.7], [X1, TOP + 0.1, 1.9], 1); // bulkheads where the ceiling steps
  G.box('steel', [X0, TOP - 0.3, 16.1], [X1, TOP + 0.1, 16.3], 1);
  colBox([X0, TOP, HALL.z0], [holeX, TOP + 0.6, HALL.z1]);
  colBox([holeX, TOP, HALL.z0], [X1, TOP + 0.6, STAIR.z0 - 0.2]);
  colBox([holeX, TOP, STAIR.z1 + 0.2], [X1, TOP + 0.6, HALL.z1]);
  for (const r of LIGHT_ROWS.slice(0, 4)) {
    const x1 = Math.min(r.x1 + 1.5, r.z > 2 && r.z < 16 ? holeX - 0.3 : X1);
    G.box(
      'dark',
      [r.x0 - 1.5, r.y + 0.04, r.z - 0.14],
      [x1, TOP, r.z + 0.14],
      1,
    );
    G.box(
      r.i > 10 ? 'lamp' : 'lampWarm',
      [r.x0 - 1.4, r.y, r.z - 0.08],
      [x1 - 0.1, r.y + 0.04, r.z + 0.08],
      1,
      ['ny'],
    );
  }
  yield;
  // ---- end walls with the tunnel mouths; the +x wall has the stair opening over the island center
  for (const [x, face] of [
    [X0, 'px'],
    [X1, 'nx'],
  ]) {
    const xa = face === 'px' ? x - 0.4 : x,
      xb = face === 'px' ? x : x + 0.4;
    const mouth = TRACK_Z.map((tz) => [tz - 2.5, tz + 2.5]);
    const spans = [
      [HALL.z0, mouth[0][0]],
      [mouth[0][1], face === 'nx' ? STAIR.z0 - 0.2 : mouth[1][0]],
      ...(face === 'nx' ? [[STAIR.z1 + 0.2, mouth[1][0]]] : []),
      [mouth[1][1], HALL.z1],
    ];
    for (const [z0, z1] of spans) {
      G.box('wall', [xa, -0.6, z0], [xb, TOP, z1], 1.2, [face]);
      colBox([xa - 0.3, -0.6, z0], [xb + 0.3, TOP, z1]);
    }
    for (const [z0, z1] of mouth) {
      G.box('concrete', [xa, PLAT_Y + 3.6, z0], [xb, TOP, z1], 2, [face]);
    }
  }
  yield;
  // ---- columns (steel clad) in two rows, benches between them, bins, cameras, speakers
  const colZ = [5.4, 12.6];
  const colX = [];
  for (let x = -63; x <= 58; x += 11) colX.push(x);
  for (const x of colX)
    for (const z of colZ) {
      G.box('steel', [x - 0.3, PLAT_Y, z - 0.3], [x + 0.3, TOP, z + 0.3], 1);
      G.box(
        'dark',
        [x - 0.34, PLAT_Y, z - 0.34],
        [x + 0.34, PLAT_Y + 0.15, z + 0.34],
        1,
      );
      colBox([x - 0.32, PLAT_Y, z - 0.32], [x + 0.32, TOP, z + 0.32]);
    }
  const props = ctx.props || {};
  const place = (src, x, y, z, ry = 0) => {
    if (!src) return null;
    const o = src.clone(true);
    o.position.set(x, y, z);
    o.rotation.y = ry;
    group.add(o);
    return o;
  };
  const benchX = [];
  for (let k = 0; k < colX.length - 1; k++)
    benchX.push((colX[k] + colX[k + 1]) / 2);
  for (const x of benchX) {
    if (x > 52) continue;
    for (const [z, ry] of [
      [8.55, Math.PI / 2],
      [9.45, -Math.PI / 2],
    ]) {
      place(props.bench, x, PLAT_Y, z, ry);
    }
    colBox([x - 1.2, PLAT_Y, 8.25], [x + 1.2, PLAT_Y + 0.5, 9.75]);
    place(props.bin, x + 2.4, PLAT_Y, 9);
    colBox([x + 2.05, PLAT_Y, 8.65], [x + 2.75, PLAT_Y + 1.1, 9.35]);
  }
  for (const x of colX.filter((_, k) => k % 2 === 0)) {
    place(props.camera, x, TOP - 0.45, colZ[0] - 0.32, Math.PI);
    place(props.speaker, x + 0.32, TOP - 0.6, colZ[1], Math.PI / 2);
  }
  yield;
  // ---- signage: station names + ad lightboxes on the track walls, route maps on columns, hanging wayfinding
  const st = ctx.st;
  for (const [z, ry] of [
    [HALL.z0 + 0.02, 0],
    [HALL.z1 - 0.02, Math.PI],
  ]) {
    for (let x = -64; x <= 64; x += 32) {
      const n = signPlane(5.6, 1.15, 1536, (g, w, h) =>
        drawNameSign(g, w, h, st.name, st.sub),
      );
      n.position.set(x, 2.75, z);
      n.rotation.y = ry;
      group.add(n);
    }
    let k = ctx.i * 3 + (ry ? 4 : 0);
    for (let x = -48; x <= 48; x += 32) {
      for (const dx of [-3.6, 3.6]) {
        const ad = signPlane(
          1.5,
          2.25,
          1024,
          (g, w, h) => drawAd(g, w, h, k++ % AD_COUNT),
          {
            glow: 1.05,
          },
        );
        ad.position.set(x + dx, 2.35, z + (ry ? -0.03 : 0.03));
        ad.rotation.y = ry;
        group.add(ad);
        G.box(
          'steel',
          [x + dx - 0.82, 1.18, z - 0.06],
          [x + dx + 0.82, 3.52, z + 0.06],
          1,
        );
      }
    }
  }
  for (const x of colX.filter((_, k) => k % 2 === 1)) {
    for (const [z, ry] of [
      [colZ[0] - 0.305, Math.PI],
      [colZ[1] + 0.305, 0],
    ]) {
      const m = signPlane(0.58, 0.82, 768, (g, w, h) => {
        g.fillStyle = '#16131f';
        g.fillRect(0, 0, w, h);
        g.drawImage(roundel(), w * 0.1, h * 0.06, w * 0.8, w * 0.8);
        g.fillStyle = '#fff4e3';
        g.font = `800 ${Math.round(w * 0.11)}px Arial`;
        g.textAlign = 'center';
        g.fillText(st.name.toUpperCase(), w / 2, h * 0.8);
        g.font = `500 ${Math.round(w * 0.065)}px Arial`;
        g.fillStyle = 'rgba(255,244,227,0.7)';
        g.fillText('SOUTHLINE', w / 2, h * 0.9);
      });
      m.position.set(x, 2.1, z);
      m.rotation.y = ry;
      group.add(m);
    }
  }
  // route map panels on the stair-side columns and in the passage
  {
    const rm = signPlane(2.2, 1.1, 1536, (g, w, h) =>
      drawRouteMap(g, w, h, ctx.stations, ctx.i),
    );
    const wallMap = rm.clone();
    // on the concourse's north wall, paid side (the machines are further along it on the unpaid side)
    wallMap.position.set(78.9, CORR_Y + 1.6, CONC.z1 - 0.02);
    wallMap.rotation.y = Math.PI;
    group.add(wallMap);
    // a freestanding two-sided map totem mid-platform
    for (const [z, ry] of [
      [8.94, Math.PI],
      [9.06, 0],
    ]) {
      const t = rm.clone();
      t.scale.setScalar(0.8);
      t.position.set(-20, 1.75, z);
      t.rotation.y = ry;
      group.add(t);
    }
    G.box('dark', [-21.0, PLAT_Y, 8.95], [-19.0, PLAT_Y + 2.3, 9.05], 1);
  }
  // hanging signs: exit toward the stairs, platforms and destinations
  const destOf = (track) => (track === ctx.upTrack ? ctx.destUp : ctx.destDown);
  for (const x of [-46, -14, 18, 50]) {
    // seen walking toward the stairs (+x): the way out
    const toExit = signPlane(3.2, 0.42, 1024, (g, w, h) =>
      drawWayfinding(
        g,
        w,
        h,
        { txt: 'Exit  ·  Street  ·  Fare gates', arrow: '⇡' },
        null,
      ),
    );
    toExit.position.set(x - 0.01, TOP - 0.85, 9);
    toExit.rotation.y = -Math.PI / 2;
    // seen walking away from the stairs (-x): left is platform 2 (+z), right is platform 1 (-z)
    const plats = signPlane(3.2, 0.42, 1024, (g, w, h) =>
      drawWayfinding(
        g,
        w,
        h,
        { txt: `2  ${destOf(1)}`, arrow: '⇠' },
        { txt: `${destOf(0)}  1`, arrow: '⇢' },
      ),
    );
    plats.position.set(x + 0.01, TOP - 0.85, 9);
    plats.rotation.y = Math.PI / 2;
    group.add(toExit, plats);
    G.box('dark', [x - 0.02, TOP - 0.62, 7.4], [x + 0.03, TOP, 7.45], 1);
    G.box('dark', [x - 0.02, TOP - 0.62, 10.55], [x + 0.03, TOP, 10.6], 1);
  }
  // destination signs over each screen-door header
  for (const [k, z] of PSD_Z.map((z, k) => [k, z])) {
    const txt = destOf(k);
    for (const x of [-50, -5, 35]) {
      const s = signPlane(2.8, 0.36, 1024, (g, w, h) =>
        drawWayfinding(
          g,
          w,
          h,
          { txt: `Platform ${k + 1}  ·  to ${txt}`, arrow: '◉' },
          null,
        ),
      );
      s.position.set(x, PLAT_Y + PSD_H + 0.21, k === 0 ? z + 0.17 : z - 0.17);
      s.rotation.y = k === 0 ? 0 : Math.PI;
      group.add(s);
    }
  }
  {
    const ex = signPlane(1.6, 0.42, 768, drawExit, { glow: 1.3 });
    ex.position.set(STAIR.x0 - 0.4, TOP - 0.7, 9);
    ex.rotation.y = -Math.PI / 2;
    group.add(ex);
  }
  // platform edge lettering in front of the screen doors (brand strip)
  for (const [z, ry] of [
    [2.98, 0],
    [15.02, Math.PI],
  ]) {
    for (let x = IX0 + 6; x < IX1 - 6; x += 9) {
      const e = signPlane(6.0, 0.36, 2048, drawEdgeText, {
        transparent: true,
        rough: 0.6,
      });
      e.rotation.x = -Math.PI / 2;
      e.rotation.z = ry;
      e.position.set(x, PLAT_Y + 0.008, z + (ry ? -0.18 : 0.18));
      group.add(e);
    }
  }
  yield;
  // ---- the stair up to the passage, its shaft, the passage with fare gates, the walls up to the kiosk
  const S = STAIR;
  const nSteps = 26;
  const rise = (CORR_Y - PLAT_Y) / nSteps,
    run = (S.x1 - S.x0) / nSteps;
  for (let k = 0; k < nSteps; k++) {
    const xa = S.x0 + k * run,
      ya = PLAT_Y + k * rise;
    G.box('floor', [xa, ya, S.z0], [xa + run, ya + rise, S.z1], 1.2, [
      'py',
      'nx',
    ]);
    G.box(
      'nosing',
      [xa, ya + rise - 0.012, S.z0 + 0.05],
      [xa + 0.06, ya + rise + 0.004, S.z1 - 0.05],
      1,
    );
  }
  // the ramp collider under the treads (smooth walking, the steps are visual)
  cols.push(
    rampCol(S.x0, PLAT_Y + rise * 0.5, S.x1, CORR_Y + rise * 0.5, S.z0, S.z1),
  );
  // stair side walls + handrails, the shaft walls and roof above the stair
  for (const [z, face] of [
    [S.z0, 'pz'],
    [S.z1, 'nz'],
  ]) {
    const za = face === 'pz' ? z - 0.25 : z,
      zb = face === 'pz' ? z : z + 0.25;
    G.box('dado', [S.x0 - 0.5, PLAT_Y, za], [S.x1, CORR_Y + 1.0, zb], 1.2, [
      face,
    ]);
    G.box(
      'coral',
      [S.x0 - 0.5, CORR_Y + 1.0, za],
      [S.x1, CORR_Y + 1.3, zb],
      1.2,
      [face],
    );
    G.box('wall', [S.x0 - 0.5, CORR_Y + 1.3, za], [S.x1, SHAFT_TOP, zb], 1.2, [
      face,
    ]);
    G.box(
      'wall',
      [S.x0 - 0.5, PLAT_Y + 1.0, za],
      [S.x1, CORR_Y + 1.0, zb],
      1.2,
      [face],
    );
    G.box('dado', [S.x0 - 0.5, PLAT_Y, za], [S.x1, SHAFT_TOP, zb], 1.2, [
      face === 'pz' ? 'nz' : 'pz',
    ]);
    colBox([S.x0 - 0.5, PLAT_Y, za - 0.1], [S.x1, SHAFT_TOP, zb + 0.1]);
    // handrail along the pitch
    const hz = face === 'pz' ? z + 0.08 : z - 0.08;
    const len = Math.hypot(S.x1 - S.x0, CORR_Y - PLAT_Y),
      ang = Math.atan2(CORR_Y - PLAT_Y, S.x1 - S.x0);
    const rail = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.025, len, 10),
      M.steel,
    );
    rail.rotation.z = ang - Math.PI / 2;
    rail.position.set((S.x0 + S.x1) / 2, (PLAT_Y + CORR_Y) / 2 + 0.9, hz);
    group.add(rail);
  }
  G.box(
    'slats',
    [holeX, SHAFT_TOP - 0.05, S.z0],
    [S.x1, SHAFT_TOP, S.z1],
    1,
    ['ny'],
    undefined,
    true,
  );
  colBox([holeX, SHAFT_TOP, S.z0 - 0.3], [S.x1, SHAFT_TOP + 0.4, S.z1 + 0.3]);
  // hall end wall above the hall ceiling around the opening is the shaft's own wall (x = X1 .. CORR.x1 enclosed)
  // the wall at the foot of the stair, above the hall ceiling: seen head-on all the way down the stair from the
  // concourse, it read as a bright blank panel; tile below a dark fascia carrying the route map
  G.box('dado', [holeX - 0.3, TOP, S.z0], [holeX, TOP + 1.0, S.z1], 1.2, [
    'px',
  ]);
  G.box('dark', [holeX - 0.3, TOP + 1.0, S.z0], [holeX, SHAFT_TOP, S.z1], 1.2, [
    'px',
  ]);
  {
    const rm = signPlane(2.4, 1.2, 1536, (g, w, h) =>
      drawRouteMap(g, w, h, ctx.stations, ctx.i),
    );
    rm.position.set(
      holeX + 0.02,
      TOP + 1.0 + (SHAFT_TOP - TOP - 1.0) / 2,
      (S.z0 + S.z1) / 2,
    );
    rm.rotation.y = Math.PI / 2;
    group.add(rm);
  }
  // light line along the shaft ceiling
  {
    const r = LIGHT_ROWS[4];
    G.box(
      'lamp',
      [r.x0, r.y, r.z - 0.08],
      [r.x1 + 0.5, r.y + 0.04, r.z + 0.08],
      1,
      ['ny'],
    );
    G.box(
      'dark',
      [r.x0, r.y + 0.04, r.z - 0.14],
      [r.x1 + 0.5, SHAFT_TOP, r.z + 0.14],
      1,
    );
  }
  // ---- the ticket concourse: floor, walls (tile dado, coral band, glazed tile), slat ceiling with two light lines.
  // Machines, turnstiles and guards are fare.js; the stair to the platform opens in its paid-side end wall.
  const C = CONC;
  G.box('floor', [C.x0, CORR_Y - 0.3, C.z0], [C.x1, CORR_Y, C.z1], 2.4, ['py']);
  colBox([C.x0 - 0.2, CORR_Y - 0.6, C.z0], [C.x1 + 0.4, CORR_Y, C.z1]);
  for (const [z, face] of [
    [C.z0, 'pz'],
    [C.z1, 'nz'],
  ]) {
    const za = face === 'pz' ? z - 0.25 : z,
      zb = face === 'pz' ? z : z + 0.25;
    G.box('dado', [C.x0, CORR_Y, za], [C.x1, CORR_Y + 1.0, zb], 1.2, [face]);
    G.box('coral', [C.x0, CORR_Y + 1.0, za], [C.x1, CORR_Y + 1.3, zb], 1.2, [
      face,
    ]);
    G.box('wall', [C.x0, CORR_Y + 1.3, za], [C.x1, SHAFT_TOP, zb], 1.2, [face]);
    colBox([C.x0, CORR_Y, za - 0.1], [C.x1, SHAFT_TOP, zb + 0.1]);
  }
  // paid-side end wall around the stair opening (the stair shaft is z S.z0 .. S.z1)
  for (const [za, zb] of [
    [C.z0, S.z0 - 0.25],
    [S.z1 + 0.25, C.z1],
  ]) {
    G.box('dado', [C.x0, CORR_Y, za], [C.x0 + 0.25, CORR_Y + 1.0, zb], 1.2, [
      'px',
    ]);
    G.box(
      'coral',
      [C.x0, CORR_Y + 1.0, za],
      [C.x0 + 0.25, CORR_Y + 1.3, zb],
      1.2,
      ['px'],
    );
    G.box('wall', [C.x0, CORR_Y + 1.3, za], [C.x0 + 0.25, SHAFT_TOP, zb], 1.2, [
      'px',
    ]);
    colBox([C.x0 - 0.1, CORR_Y, za], [C.x0 + 0.25, SHAFT_TOP, zb]);
  }
  // the lintel over the stair down to the trains: a dark steel fascia with the wayfinding sign (it read as a blank
  // bright panel in plain tile under the light lines)
  G.box(
    'dark',
    [C.x0, CORR_Y + 2.45, S.z0 - 0.25],
    [C.x0 + 0.25, SHAFT_TOP, S.z1 + 0.25],
    1.2,
    ['px'],
  );
  {
    const sign = signPlane(2.6, 0.26, 1024, (g, w, h) =>
      drawWayfinding(
        g,
        w,
        h,
        { txt: 'Trains', arrow: '\u2193' },
        { txt: 'All platforms', arrow: '\u2193' },
      ),
    );
    sign.position.set(
      C.x0 + 0.26,
      CORR_Y + 2.45 + (SHAFT_TOP - CORR_Y - 2.45) / 2,
      9,
    );
    sign.rotation.y = Math.PI / 2;
    group.add(sign);
  }
  // ceiling: slats with the two light lines in dark reveals
  // slats across the concourse (seen along them they fanned out into a sunburst around the light)
  G.box(
    'slats',
    [C.x0, SHAFT_TOP - 0.05, C.z0],
    [C.x1, SHAFT_TOP, C.z1],
    1,
    ['ny'],
    undefined,
    true,
  );
  colBox([C.x0, SHAFT_TOP, C.z0], [C.x1, SHAFT_TOP + 0.4, C.z1]);
  for (const r of [LIGHT_ROWS[5], LIGHT_ROWS[6]]) {
    G.box(
      'lamp',
      [r.x0 - 0.4, r.y, r.z - 0.08],
      [r.x1 + 0.4, r.y + 0.04, r.z + 0.08],
      1,
      ['ny'],
    );
    G.box(
      'dark',
      [r.x0 - 0.4, r.y + 0.04, r.z - 0.14],
      [r.x1 + 0.4, SHAFT_TOP, r.z + 0.14],
      1,
    );
  }
  // passage wall graphics: a big Southline mural panel and an ad
  {
    const sg = ctx.style?.signage;
    const mural = signPlane(4.6, 1.6, 2048, (g, w, h) => {
      // the station's signage colours (style kit): lit blue enamel, black enamel, slate; Southline coral by default
      if (sg) {
        g.fillStyle = sg.panel;
        g.fillRect(0, 0, w, h);
        g.fillStyle = sg.accent;
        g.fillRect(0, h * 0.86, w, h * 0.07);
      } else {
        const gr = g.createLinearGradient(0, 0, w, 0);
        gr.addColorStop(0, '#ffd27a');
        gr.addColorStop(0.5, '#ff6b5a');
        gr.addColorStop(1, '#ff5fa8');
        g.fillStyle = gr;
        g.fillRect(0, 0, w, h);
      }
      g.drawImage(roundel(), h * 0.1, h * 0.1, h * 0.8, h * 0.8);
      g.fillStyle = sg ? sg.text : '#18122a';
      g.font = `900 ${Math.round(h * 0.34)}px "Archivo Black", Arial`;
      g.textBaseline = 'middle';
      g.fillText('SOUTHLINE', h * 1.05, h * 0.42);
      g.font = `600 ${Math.round(h * 0.12)}px Arial`;
      g.fillText(
        `${st.name}  ·  Airport · Little Havana · Downtown · South Beach`,
        h * 1.08,
        h * 0.72,
      );
    });
    // on the concourse's south wall, facing the turnstiles
    mural.position.set(81.4, CORR_Y + 1.75, CONC.z0 + 0.02);
    mural.rotation.y = 0;
    group.add(mural);
  }
  if (ctx.style?.grime) addGrime(group, ctx.style.grime, ctx.i);
  yield;
  // ---- kiosk stair (street -> passage): ramp + walls (the kiosk model draws the stair, its walls and the roof)
  {
    const kx = (lz) => lz + KX,
      kz = (lx) => KZ - lx;
    const top = PLAT_Y + DEPTH; // street level at the kiosk in the frame
    const xa = kx(-3.2),
      xb = kx(3.0);
    cols.push(rampCol(xa, CORR_Y + 0.09, xb, top + 0.02, KZ - 1.7, KZ + 1.7));
    colBox([kx(-3.8), CORR_Y - 0.4, KZ - 1.7], [xa + 0.05, CORR_Y, KZ + 1.7]); // bottom landing
    colBox([xb - 0.05, top - 0.4, KZ - 1.9], [kx(5.6), top + 0.02, KZ + 1.9]); // top landing
    for (const lx of [-1.68, 1.68]) {
      const z = kz(lx);
      colBox(
        [kx(-3.9), CORR_Y, z - (lx > 0 ? 0.3 : 0)],
        [kx(3.9), top + 2.6, z + (lx > 0 ? 0 : 0.3)],
      );
    }
    colBox([kx(-3.9) - 0.3, top, KZ - 2.2], [kx(-3.6), top + 2.6, KZ + 2.2]); // kiosk back (closed end) above ground
    // the passage connects to the kiosk's bottom landing: tiled jambs around the cut-out
    // jambs and lintel where the passage meets the kiosk's cut-open bottom wall (kiosk stair width 3.36 m)
    for (const [za, zb] of [
      [CONC.z0, KZ - 1.68],
      [KZ + 1.68, CONC.z1],
    ]) {
      G.box(
        'dado',
        [CORR.x1 - 0.25, CORR_Y, za],
        [CORR.x1, CORR_Y + 1.0, zb],
        1.2,
        ['nx'],
      );
      G.box(
        'coral',
        [CORR.x1 - 0.25, CORR_Y + 1.0, za],
        [CORR.x1, CORR_Y + 1.3, zb],
        1.2,
        ['nx'],
      );
      G.box(
        'wall',
        [CORR.x1 - 0.25, CORR_Y + 1.3, za],
        [CORR.x1, top, zb],
        1.2,
        ['nx'],
      );
      colBox([CORR.x1 - 0.25, CORR_Y, za], [CORR.x1 + 0.1, SHAFT_TOP, zb]);
    }
    G.box(
      'wall',
      [CORR.x1 - 0.25, CORR.top, KZ - 1.68],
      [CORR.x1 + 0.05, top, KZ + 1.68],
      1.2,
      ['nx', 'px'],
    );
  }
  yield;

  const mats = stationMats(ctx.style);
  for (const m of G.meshes(mats)) group.add(m);
  group.traverse((o) => {
    if (o.isMesh) {
      o.renderOrder = 12; // after the kiosk's depth hole (seen from the street down the stairs)
      o.castShadow = false;
      o.receiveShadow = false;
    }
  });
  return { group, cols, psd };
}
