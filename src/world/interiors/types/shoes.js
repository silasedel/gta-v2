// Store type: shoe store (user requirement, BIG_UPDATE_PLAN §6c / §12: "there must be a shoe store somewhere on the map").
// Claims OSM kind 'shoes' and the downtown lot on Flagler Street (the city data has no shoe lots, so that clothing lot
// becomes one). Inside: the user's rustic wood-and-metal shelving (Models/Shelves/Shelf 3) as shoe racks down both side
// walls, a lit feature wall of sneakers at the back, try-on benches with fitting stools and floor mirrors, hero pairs on
// plinths under spots, a cash wrap with a register (E opens the shoe counter: interiors/counters.js), a camera over the
// counter and a stock room with boxes and the recorder. Shoes are 3D sneakers (items/sneaker.js); no library shoe exists.
import * as THREE from 'three';
import { registerStoreType } from '../registry.js';
import { libModel } from '../kit/models.js';
import { cut } from '../plan.js';
import { clamp } from '../kit/util.js';
import { neonSign } from '../kit/neon.js';
import { FIXTURES } from '../lighting.js';
import {
  venuePalette,
  venueMats,
  hostBar,
  pottedPalm,
} from '../fixtures/venue.js';
import { cctvDome } from '../fixtures/retail.js';
import { stockRack, dvr } from '../fixtures/backroom.js';
import { sneakerGeometries } from '../items/sneaker.js';

// the shoe store downtown: the clothing lot on Flagler Street at (408, -15)
export const SHOE_LOTS = [{ x: 408, z: -15, r: 8 }];

const NAMES = [
  'Sole Theory',
  'Heel & Toe',
  'Kickstand Footwear',
  'Laced Up',
  'Flagler Sole Co.',
];
// upper / sole / accent colors of the shoes on display (hex strings)
const SHOE_COLORS = [
  ['#f2f0ea', '#f4f2ec', '#1b1c20'],
  ['#18181a', '#f2f0ea', '#e8e6df'],
  ['#c22a22', '#f2f0ea', '#18181a'],
  ['#1f5f7a', '#f2f0ea', '#f2c14e'],
  ['#9a6b3c', '#3a2a1e', '#e8dcc0'],
  ['#5d6b3f', '#2a2a26', '#e9e4d6'],
  ['#2a3550', '#f2f0ea', '#d8705a'],
  ['#e9e3d3', '#9a7a52', '#2a2a2a'],
  ['#8a8d93', '#f2f0ea', '#ff7a5a'],
  ['#e07f68', '#f4f2ec', '#2a3550'],
];

const nearShoeLot = (sf) =>
  SHOE_LOTS.some((l) => Math.hypot(sf.x - l.x, sf.z - l.z) < l.r);

// one shoe (right foot, heel -> toe along +x) added to the merged geometry at (x, y, z), turned ry, mirrored when flip
function shoe(ctx, x, y, z, ry, cols, flip = false) {
  const { G, M } = ctx;
  const S = sneakerGeometries();
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry),
    new THREE.Vector3(1, 1, flip ? -1 : 1),
  );
  G.add(M.flat(cols[0], { rough: 0.62 }), S.upper, m);
  G.add(M.flat(cols[1], { rough: 0.55 }), S.sole, m);
  G.add(M.flat(cols[2], { rough: 0.5 }), S.accent, m);
}

// the library shelf as a shoe rack: shoes side-on along the front edge of each board, facing the aisle
const BOARDS = [0.31, 0.68, 1.03, 1.39, 1.75];
function shoeRack(ctx, x, z, ry, R) {
  const { G } = ctx;
  G.at(x, z, ry, () => {
    if (!libModel(ctx, 'shoe_rack', 0, 0, 0)) {
      // fallback while the model loads: plain boards on posts
      const wood = ctx.M.surf('wood', { c: [120, 86, 58], uvw: 0.4 });
      for (const y of BOARDS) G.box(wood, 0, y - 0.02, 0, 2.1, 0.03, 0.6);
    }
    ctx.solid(-1.08, 0, -0.36, 1.08, 1.85, 0.36, { occ: false });
    ctx.shadow(0, 0, 2.2, 0.75);
    // shoppers stand in front of the rack, looking at it
    ctx.poi('browse', -0.5, 0.95, Math.PI, {});
    ctx.poi('browse', 0.5, 0.95, Math.PI, {});
    BOARDS.forEach((y, li) => {
      // QA Nov 22: 5 per board read as half-empty shelves; 7 (5 on the top board)
      const n = li === BOARDS.length - 1 ? 5 : 7;
      for (let i = 0; i < n; i++) {
        const u = -0.84 + (i * 1.68) / (n - 1);
        const cols = R.pick(SHOE_COLORS);
        // alternate: one side-on single, one pair toes out
        if ((i + li) % 3 === 0) {
          shoe(ctx, u - 0.05, y + 0.005, 0.12, -Math.PI / 2, cols);
          shoe(ctx, u + 0.05, y + 0.005, 0.12, -Math.PI / 2, cols, true);
        } else
          shoe(
            ctx,
            u,
            y + 0.005,
            0.16,
            R.chance(0.5) ? 0 : Math.PI,
            cols,
            R.chance(0.5),
          );
      }
    });
  });
}

// back feature wall: white glossy floating shelves with LED strips, one shoe per slot, a neon name above
function featureWall(ctx, x, z, L, R, name, pal) {
  const { G, M } = ctx;
  G.at(x, z, 0, () => {
    G.plane(M.flat('#141418', { rough: 0.7 }), 0, 1.45, 0.01, L, 2.5);
    const shelf = M.flat('#f2f2ee', { rough: 0.25 });
    for (let r = 0; r < 5; r++) {
      const y = 0.5 + r * 0.36;
      G.box(shelf, 0, y, 0.13, L - 0.1, 0.022, 0.24);
      FIXTURES.led(
        ctx,
        [-L / 2 + 0.06, y - 0.014, 0.245],
        [L / 2 - 0.06, y - 0.014, 0.245],
        {
          color: '#eafff2',
          k: 0.45,
          glow: 2.2,
          w: 0.008,
          d: [0, -1, 0.1],
          every: 1.2,
        },
      );
      for (let u = -L / 2 + 0.24; u < L / 2 - 0.2; u += 0.36)
        shoe(ctx, u, y + 0.011, 0.13, 0, R.pick(SHOE_COLORS), R.chance(0.5));
    }
    ctx.solid(-L / 2, 0, 0, L / 2, 2.6, 0.28, { occ: false });
    // the name on a matte black board: white tubes at a low intensity so the bloom does not swallow the letters
    G.box(
      M.flat('#0b0b0d', { rough: 0.85 }),
      0,
      2.38,
      0.02,
      Math.min(L - 0.2, 2.9),
      0.62,
      0.03,
    );
    neonSign(ctx, 0, 2.38, 0.06, 0, {
      lines: [name],
      font: 'block',
      color: '#fff3e8',
      h: 0.46,
      k: 1.15,
      light: 0.6,
    });
    G.box(
      M.glow(pal.accent, 1.4, 1),
      0,
      2.11,
      0.04,
      Math.min(L - 0.4, 2.4),
      0.025,
      0.01,
    );
  });
}

// upholstered try-on bench (QA Nov 22: the old one was a black slab on two plates): a walnut frame on four turned legs,
// a deep tufted leather cushion with rolled edges; in front a round fitting stool with a foot measure beside it; a
// leaning floor mirror at the bench end
function tryOnBench(ctx, x, z, ry, pal) {
  const { G, M } = ctx;
  const pad = M.surf('leather', { c: [92, 58, 40] });
  const wood = M.surf('wood', { c: [70, 48, 32], uvw: 0.4 });
  const chrome = M.flat('#cfd2d6', { metal: 0.9, rough: 0.25 });
  const L = 1.6;
  const D = 0.48;
  G.at(x, z, ry, () => {
    for (const sx of [-1, 1])
      for (const sz of [-1, 1])
        G.cylB(wood, sx * (L / 2 - 0.08), 0, sz * (D / 2 - 0.07), 0.022, 0.3, {
          r2: 0.03,
          seg: 10,
        });
    G.boxB(wood, 0, 0.26, 0, L, 0.07, D);
    G.boxB(pad, 0, 0.33, 0, L - 0.04, 0.09, D - 0.06);
    for (const sz of [-1, 1])
      G.cyl(pad, 0, 0.375, sz * (D / 2 - 0.035), 0.045, L - 0.04, {
        rz: Math.PI / 2,
        seg: 10,
      });
    for (const sx of [-1, 1])
      G.cyl(pad, sx * (L / 2 - 0.035), 0.375, 0, 0.045, D - 0.08, {
        rx: Math.PI / 2,
        seg: 10,
      });
    const btn = M.surf('leather', { c: [70, 42, 28] });
    for (let u = -0.6; u <= 0.61; u += 0.3)
      for (const w of [-0.09, 0.09])
        G.sphere(btn, u, 0.422, w, 0.012, { seg: 6 });
    ctx.solid(-L / 2, 0, -D / 2, L / 2, 0.45, D / 2, { occ: false });
    ctx.shadow(0, 0, L, D + 0.05);
    ctx.poi('sit', -0.4, 0.05, Math.PI, {});
    ctx.poi('sit', 0.4, 0.05, Math.PI, {});
    // round fitting stool on a chrome post, the steel foot measure on the floor beside it
    G.cylB(chrome, 0.1, 0, 0.78, 0.16, 0.02, { seg: 18 });
    G.cylB(chrome, 0.1, 0.02, 0.78, 0.025, 0.24, { seg: 8 });
    G.cylB(pad, 0.1, 0.26, 0.78, 0.17, 0.08, { seg: 18 });
    ctx.solid(-0.07, 0, 0.61, 0.27, 0.34, 0.95, { occ: false });
    G.boxB(
      M.flat('#2a2c30', { metal: 0.6, rough: 0.35 }),
      0.5,
      0,
      0.8,
      0.13,
      0.015,
      0.33,
    );
    G.boxB(
      M.flat('#c9ccd0', { metal: 0.8, rough: 0.3 }),
      0.5,
      0.015,
      0.8,
      0.11,
      0.004,
      0.3,
    );
    G.boxB(
      M.flat('#2a2c30', { metal: 0.6, rough: 0.35 }),
      0.5,
      0.015,
      0.66,
      0.13,
      0.04,
      0.02,
    );
    // floor mirror, leaning, at the bench end
    G.box(
      M.flat(pal.dark || '#16161a', { rough: 0.4 }),
      1.05,
      0.02,
      0,
      0.04,
      0.5,
      0.42,
      {
        rz: 0.12,
      },
    );
    G.plane(
      M.glass({ tint: '#dfe8ee', opacity: 0.85, rough: 0.02, env: 2 }),
      1.03,
      0.27,
      0,
      0.38,
      0.46,
      { ry: -Math.PI / 2, rz: -0.12 },
    );
    ctx.solid(0.98, 0, -0.22, 1.1, 0.55, 0.22, { occ: false });
  });
}

// center display table: a low walnut table on a black base with three pairs out
function displayTable(ctx, x, z, R) {
  const { G, M } = ctx;
  const wood = M.surf('wood', { c: [120, 86, 58], uvw: 0.5 });
  const base = M.flat('#16161a', { rough: 0.5 });
  G.boxB(base, x, 0, z, 1.1, 0.5, 0.5);
  G.boxB(wood, x, 0.5, z, 1.4, 0.05, 0.72);
  G.at(x, z, 0, () => {
    ctx.solid(-0.7, 0, -0.36, 0.7, 0.55, 0.36, { occ: false });
    ctx.shadow(0, 0, 1.4, 0.72);
  });
  for (const u of [-0.42, 0, 0.42]) {
    const cols = R.pick(SHOE_COLORS);
    shoe(ctx, x + u - 0.08, 0.55, z - 0.05, 0.3 + R.jit(0.3), cols);
    shoe(ctx, x + u + 0.05, 0.55, z + 0.12, 0.15 + R.jit(0.3), cols, true);
  }
}

// plinth with one hero pair under its own spot
function plinth(ctx, x, z, h, R) {
  const { G, M } = ctx;
  G.boxB(M.flat('#ece9e2', { rough: 0.3 }), x, 0, z, 0.5, h, 0.5);
  G.at(x, z, 0, () =>
    ctx.solid(-0.25, 0, -0.25, 0.25, h, 0.25, { occ: false }),
  );
  const cols = R.pick(SHOE_COLORS);
  shoe(ctx, x - 0.02, h, z - 0.06, 0.4, cols);
  shoe(ctx, x + 0.02, h, z + 0.08, 0.2, cols, true);
}

if (!/[?&]noart\b/.test(globalThis.location?.search || ''))
  registerStoreType({
    type: 'shoes',
    label: 'Shoe store',
    kinds: ['shoes'],
    // the Flagler Street lot always; any 'shoes' lot (beats the clothing type's 0.5)
    match(sf, { kind }) {
      if (nearShoeLot(sf)) return 1;
      return kind === 'shoes' ? 0.8 : 0;
    },
    minSize: { w: 5, d: 6.5 },
    variants: 1,
    depth(sf, { room, seed }) {
      return Math.min(room, 11 + (seed % 3));
    },
    profile(base, { R }) {
      const pal = venuePalette({
        accent: '#ff5a3c',
        under: '#ff5a3c',
        wood: [120, 86, 58],
        velvet: [40, 40, 44],
        dark: '#141418',
        marble: [
          [236, 234, 228],
          [190, 186, 178],
        ],
      });
      return {
        venueWear: true,
        pal,
        name: R.pick(NAMES),
        tier: 'mid',
        wear: 0.12,
        hours: [10, 21],
        flip: R.chance(0.5),
        bounce: 0.5,
        lamp: 'neutral',
        floor: ['wood', { c: [150, 112, 80] }],
        wall: { surf: ['paint', { c: [236, 232, 224] }], base: '#141418' },
        ceil: { type: 'open', c: [30, 30, 32] },
        daylight: 1,
        facade: { style: 'black' },
        spillC: [1, 0.95, 0.85],
        lore: { story: `Sneakers and work shoes since ${base.since}.` },
      };
    },
    plan(P, ctx) {
      const p = ctx.profile;
      const deep = P.D >= 7.5;
      const [back, front] = deep
        ? cut(P.lot, 'back', clamp(P.D * 0.17, 1.8, 2.3))
        : [null, P.lot];
      P.room('shop', 'sales', front, {
        h: Math.min(P.H - 0.25, 3.4),
        floor: p.floor,
        wall: p.wall,
        ceil: p.ceil,
      });
      if (back) {
        P.room('stock', 'stock', back, {
          h: 2.7,
          floor: ['concrete', { c: [120, 118, 112] }],
          wall: { surf: ['paint', { c: [200, 198, 190] }], base: '#3a3d42' },
          ceil: { type: 'drop' },
        });
        P.door('shop', 'stock', {
          kind: 'hinged',
          w: 0.95,
          at: p.flip ? 0.12 : 0.88,
          staff: true,
        });
        P.door('stock', 'outside:back', {
          kind: 'hinged',
          w: 0.95,
          locked: true,
          sign: false,
        });
      }
      P.storefront({
        style: p.facade.style,
        door: { kind: 'hinged', w: Math.min(P.doorW, 1.6), x: P.doorX },
        bulkhead: 0.35,
        awning: { c: '#16161a', c2: '#ff5a3c' },
      });
    },
    *fixtures(ctx) {
      const { G, M, plan: P, R, profile: p } = ctx;
      const pal = p.pal;
      const S = P.get('shop');
      const W = S.w;
      const ch = S.ceilY;
      const bs = p.flip ? 1 : -1; // counter side
      venueMats(ctx, pal);
      S.lit = true;
      // ---- side walls: library shoe racks, 2.2 m each, facing the aisle
      const z0 = S.z0 + 0.5;
      const z1 = S.z1 - 1.4;
      const n = Math.max(1, Math.floor((z1 - z0) / 2.25));
      for (const s of [-1, 1]) {
        for (let i = 0; i < n; i++) {
          const rz = z0 + ((i + 0.5) * (z1 - z0)) / n;
          shoeRack(
            ctx,
            (s * W) / 2 - s * 0.42,
            rz,
            s < 0 ? Math.PI / 2 : -Math.PI / 2,
            R,
          );
          yield;
        }
        const nh = Math.max(2, Math.round((z1 - z0) / 1.2));
        FIXTURES.track(ctx, s * (W / 2 - 1.2), ch, (z0 + z1) / 2, {
          ry: 0,
          l: z1 - z0,
          heads: Array.from({ length: nh }, (_, k) => ({
            u: -(z1 - z0) / 2 + ((k + 0.5) * (z1 - z0)) / nh,
            aim: [
              s * 1.1,
              -ch + 1.2,
              -(z1 - z0) / 2 + ((k + 0.5) * (z1 - z0)) / nh,
            ],
          })),
          k: 3.4,
          lamp: 'neutral',
          c: '#16171a',
        });
      }
      yield;
      // ---- back: feature wall (the side away from the counter) and the cash wrap
      const fwL = Math.max(1.6, W / 2 - 0.6);
      featureWall(ctx, -bs * (W / 4), S.z0 + 0.02, fwL, R, p.name, pal);
      yield;
      const cx = bs * (W / 2 - 1.5);
      hostBar(ctx, cx, S.z0 + 1.0, 0, {
        l: 1.7,
        h: 1.0,
        pal,
        dj: false,
        glowC: '#ffe8e0',
        k: 0.35,
      });
      const reg = ctx.use(cx + 0.35, 1.05, S.z0 + 1.0, {
        kind: 'register',
        r: 1.7,
        drawer: { cash: Math.round(R.range(120, 380)), open: 0 },
      });
      G.box(
        M.flat('#1a1b1e', { rough: 0.4 }),
        cx + 0.35,
        1.04,
        S.z0 + 0.95,
        0.32,
        0.08,
        0.26,
      );
      G.box(
        M.glow('#bfe8ff', 1.1, 1),
        cx + 0.35,
        1.2,
        S.z0 + 0.86,
        0.26,
        0.17,
        0.01,
        {
          rx: -0.25,
        },
      );
      ctx.poi('counter', cx, S.z0 + 0.4, 0, { register: reg });
      cctvDome(ctx, cx, ch - 0.05, S.z0 + 1.9);
      cctvDome(ctx, -cx * 0.5, ch - 0.05, S.z1 - 1.2);
      ctx.store.counter = 'shoes';
      // ---- floor: try-on benches, plinths with hero pairs, a palm by the door
      const mid = (S.z0 + S.z1) / 2;
      // a rug under the try-on area, the benches facing each other on it, a display table behind (QA Nov 22)
      G.boxB(
        M.surf('carpet', { c: [70, 66, 62], c2: [150, 70, 54] }),
        0,
        (ctx.FLOOR_Y ?? 0) + 0.002,
        mid + 0.4,
        Math.min(3.4, W - 3),
        0.008,
        3.6,
      );
      tryOnBench(ctx, 0, mid - 0.9, 0, pal);
      tryOnBench(ctx, 0, mid + 1.7, Math.PI, pal);
      if (mid - 2.5 > S.z0 + 1.9) displayTable(ctx, 0, mid - 2.5, R);
      yield;
      plinth(ctx, -0.95, S.z1 - 2.1, 0.55, R);
      plinth(ctx, 0.95, S.z1 - 2.4, 0.8, R);
      FIXTURES.can(ctx, -0.95, ch, S.z1 - 2.1, {
        lamp: 'warm',
        k: 5,
        cone: 0.35,
      });
      FIXTURES.can(ctx, 0.95, ch, S.z1 - 2.4, {
        lamp: 'warm',
        k: 5,
        cone: 0.35,
      });
      for (let zz = S.z0 + 1.4; zz < S.z1 - 0.6; zz += 1.8)
        FIXTURES.can(ctx, 0, ch, zz, { lamp: 'neutral', k: 4.2, cone: 0.6 });
      // QA Nov 22: the store was dark under the black open ceiling (track heads and cans only); hanging LED strips
      ctx.gridRig(S, {
        type: 'strip',
        lamp: 'neutral',
        k: 9,
        hang: 0.5,
        sx: 2.2,
        sz: 2.4,
        l: 2.2,
      });
      pottedPalm(ctx, S.x1 - 0.45, S.z1 - 0.5, {
        pal,
        h: 1.7,
        light: null,
        pot: 'stone',
        potR: 0.2,
      });
      yield;
      // ---- stock room: racks of shoe boxes, the recorder on a shelf
      const B = P.get('stock');
      if (B) {
        for (const sx of [-1, 1])
          stockRack(
            ctx,
            sx * (B.w / 2 - 0.35),
            (B.z0 + B.z1) / 2,
            sx < 0 ? Math.PI / 2 : -Math.PI / 2,
            {
              l: Math.min(2.4, B.d - 0.3),
              d: 0.45,
            },
          );
        dvr(ctx, 0, 0.9, B.z0 + 0.25, 0);
      }
      ctx.store.venue = { kind: 'shop', pal, busy: [11, 20], guests: 2 };
    },
    staff() {
      return [{ role: 'clerk', post: 'counter' }];
    },
  });
