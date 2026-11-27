// Bloom & Tide Flowers (story3.flowers): a sidewalk flower stand on the Overseas Highway in Key Largo, a mission set
// (setKit.js) standing in the world while the errand runs. A wooden stall with a striped awning, galvanized buckets
// of cut flowers (the library's geraniums, white garden blossoms and hibiscus), potted plants on a tiered rack, a
// chalkboard with the prices, the florist's bouquets wrapped in kraft paper. Looks only (no colliders: the stand is
// turned to face the street and the set kit's colliders are axis-aligned); the player stands in front of the counter.
//
//   const F = await openFlorist(ctx, at)     at = { x, z, heading } of the counter front (heading faces the street)
//   F.spot('buyer' | 'florist'), F.bouquetAt()
//   makeBouquet(S?, kind) / buildBouquet(kind) -> THREE.Group (loads its flowers; .ready promise)
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createSet } from './setKit.js';

// libswap (Nov 21): a library model, or null when ?libswap=0 (review: the code-built prop) or the file fails to load
const SWAP_OFF =
  typeof location !== 'undefined' && /[?&]libswap=0\b/.test(location.search);
const libSwapModel = (S, ...a) =>
  SWAP_OFF || globalThis.__libswapOff ? Promise.resolve(null) : S.model(...a);

const BASE = (import.meta.env && import.meta.env.BASE_URL) || '/';

export const BOUQUETS = {
  purple: {
    label: 'Wild purple geraniums',
    hint: 'Small and sweet. Doesn’t try too hard.',
    price: 25,
    model: 'story3/geranium',
    scale: 0.75,
    n: 9,
  },
  white: {
    label: 'White garden blossoms',
    hint: 'Smells like a vacation.',
    price: 60,
    model: 'story3/white_shrub',
    scale: 0.42,
    n: 4,
  },
  hibiscus: {
    label: 'An armful of red hibiscus',
    hint: 'Go big or go home.',
    price: 120,
    model: 'story3/hibiscus',
    scale: 0.42,
    n: 7,
  },
};

// one cached template per flower model; clones share geometry and materials
const templates = new Map();
function template(name) {
  if (!templates.has(name)) {
    templates.set(
      name,
      new GLTFLoader()
        .loadAsync(BASE + 'assets/models/' + name + '.glb')
        .then((g) => g.scene),
    );
  }
  return templates.get(name);
}

// A wrapped bouquet (about 0.5 m long, the stems' end at y 0): kraft paper cone, a twine bow, the flowers fanned out
export function buildBouquet(kind) {
  const def = BOUQUETS[kind] || BOUQUETS.purple;
  const g = new THREE.Group();
  g.name = 'story3:bouquet:' + kind;
  const kraft = new THREE.MeshStandardMaterial({
    color: 0xb48a5a,
    roughness: 0.95,
    side: THREE.DoubleSide,
  });
  const cone = new THREE.Mesh(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.012, 0),
        new THREE.Vector2(0.03, 0.08),
        new THREE.Vector2(0.075, 0.26),
        new THREE.Vector2(0.11, 0.36),
      ],
      18,
      0,
      Math.PI * 1.7,
    ),
    kraft,
  );
  g.add(cone);
  const twine = new THREE.Mesh(
    new THREE.TorusGeometry(0.03, 0.004, 6, 18),
    new THREE.MeshStandardMaterial({ color: 0xe9dcc0, roughness: 0.9 }),
  );
  twine.rotation.x = Math.PI / 2;
  twine.position.y = 0.08;
  g.add(twine);
  g.ready = template(def.model)
    .then((src) => {
      for (let i = 0; i < def.n; i++) {
        const a = (i / def.n) * Math.PI * 2;
        const r = i === 0 ? 0 : 0.035 + (i % 3) * 0.012;
        const f = src.clone(true);
        f.scale.setScalar(def.scale * (0.85 + ((i * 37) % 10) / 40));
        f.position.set(Math.cos(a) * r, 0.1 + (i % 2) * 0.03, Math.sin(a) * r);
        f.rotation.set(Math.cos(a) * 0.25, a * 1.7, Math.sin(a) * 0.25);
        g.add(f);
      }
      return g;
    })
    .catch((e) => {
      console.warn('[florist] bouquet', e);
      return g;
    });
  return g;
}

function awning(S) {
  return S.painted(
    256,
    (g, N) => {
      for (let i = 0; i < 8; i++) {
        g.fillStyle = i % 2 ? '#f4efe2' : '#1f7a6e';
        g.fillRect((i * N) / 8, 0, N / 8, N);
      }
      g.fillStyle = 'rgba(0,0,0,0.08)';
      for (let i = 0; i < 600; i++)
        g.fillRect(Math.random() * N, Math.random() * N, 2, 2);
    },
    { meters: 1.6, roughness: 0.9, ambient: 0x0a0a0a },
  );
}

function chalkboard(S) {
  return S.picture(
    512,
    640,
    (g, w, h) => {
      g.fillStyle = '#1f2622';
      g.fillRect(0, 0, w, h);
      g.strokeStyle = '#8a6a3a';
      g.lineWidth = 22;
      g.strokeRect(0, 0, w, h);
      g.fillStyle = '#f4f1e6';
      g.textAlign = 'center';
      g.font = 'bold 64px Georgia, serif';
      g.fillText('Bloom & Tide', w / 2, 96);
      g.font = 'italic 34px Georgia, serif';
      g.fillText('fresh flowers daily', w / 2, 146);
      g.textAlign = 'left';
      g.font = '36px Georgia, serif';
      const rows = [
        ['Geraniums', '$25'],
        ['Garden blossoms', '$60'],
        ['Hibiscus armful', '$120'],
        ['Potted orchids', '$45'],
      ];
      rows.forEach(([a, b], i) => {
        g.fillStyle = '#f4f1e6';
        g.fillText(a, 50, 250 + i * 86);
        g.fillStyle = '#ffd36e';
        g.textAlign = 'right';
        g.fillText(b, w - 50, 250 + i * 86);
        g.textAlign = 'left';
      });
      g.fillStyle = '#ff9bd0';
      g.font = 'italic 30px Georgia, serif';
      g.textAlign = 'center';
      g.fillText('say it with flowers ♥', w / 2, h - 50);
    },
    { ambient: 0x505050 },
  );
}

function build(game, at) {
  const S = createSet(game, {
    x: at.x,
    y: at.y ?? 0,
    z: at.z,
    name: 'florist',
  });
  S.root.rotation.y = at.heading || 0;
  const NC = { collide: false };
  const M = {
    wood: S.surf(
      'wood',
      { c: [146, 104, 66], wear: 0.45 },
      { rough: 0.8, ambient: 0x080604 },
    ),
    dark: S.surf(
      'wood',
      { c: [70, 48, 32], wear: 0.5 },
      { rough: 0.85, ambient: 0x050302 },
    ),
    awning: awning(S),
    galv: S.flat(0x9aa3a6, { rough: 0.4, metal: 0.85, ambient: 0x050505 }),
    water: S.flat(0x22343a, { rough: 0.05 }),
    board: chalkboard(S),
    pot: S.flat(0xb5643c, { rough: 0.9, ambient: 0x060302 }),
  };
  // local frame: +z toward the street (the buyer stands at z 0.9), the florist behind the counter at z -1
  // the counter
  S.round(M.wood, -1.3, 0, -0.55, 1.3, 0.92, -0.05, 0.02, NC);
  S.box(M.dark, -1.36, 0.92, -0.6, 1.36, 0.96, 0, NC);
  // posts and the striped awning
  for (const x of [-1.45, 1.45]) {
    S.box(M.dark, x - 0.05, 0, -1.65, x + 0.05, 2.35, -1.55, NC);
    S.box(M.dark, x - 0.05, 0, -0.2, x + 0.05, 2.25, -0.1, NC);
  }
  S.rbox(M.awning, 0, 2.45, -0.75, 3.2, 0.04, 2.1, 0, { pitch: -0.18 });
  // scalloped valance along the front edge
  for (let i = 0; i < 10; i++) {
    S.cyl(M.awning, -1.44 + i * 0.32, 2.2, 0.3, 0.16, 0.02, {
      axis: 'z',
      seg: 12,
    });
  }
  // the back rack: two tiers of potted plants
  S.box(M.dark, -1.4, 0.0, -1.6, 1.4, 0.5, -1.2, NC);
  S.box(M.dark, -1.4, 0.5, -1.6, 1.4, 1.0, -1.42, NC);
  // galvanized buckets of cut flowers in front of the counter and along the side
  // libswap (Nov 21): the user's galvanized bucket (Bucket 2, story/bucket_galv.glb: 0.3 m, here 1.15 = 0.35 m tall, 0.35 across);
  // the code-built lathe bucket only if the file does not load
  const bucket = (x, z, flower, scale, n) => {
    libSwapModel(S, 'bucket_galv', x, 0, z, x * 2.3, {
      clone: true,
      scale: 1.15,
    }).then((g) => {
      if (g) return;
      const b = new THREE.Mesh(
        new THREE.LatheGeometry(
          [
            [0.0, 0],
            [0.13, 0],
            [0.16, 0.34],
            [0.15, 0.35],
            [0.0, 0.35],
          ].map(([r, y]) => new THREE.Vector2(r, y)),
          24,
        ),
        M.galv,
      );
      b.position.set(x, 0, z);
      S.add(b);
    });
    S.cyl(M.water, x, 0.3, z, 0.15, 0.01, { seg: 16 });
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const r = i === 0 ? 0 : 0.07;
      S.model(flower, x + Math.cos(a) * r, 0.2, z + Math.sin(a) * r, a * 2.1, {
        clone: true,
        scale: scale * (0.9 + (i % 3) * 0.08),
      });
    }
  };
  bucket(-1.0, 0.35, 'story3/geranium', 1.4, 5);
  bucket(-0.55, 0.45, 'story3/hibiscus', 0.75, 3);
  bucket(0.6, 0.45, 'story3/white_shrub', 0.65, 2);
  bucket(1.05, 0.3, 'story3/geranium', 1.25, 4);
  bucket(1.75, -0.4, 'story3/hibiscus', 0.8, 3);
  bucket(-1.75, -0.4, 'story3/white_shrub', 0.7, 2);
  // potted plants on the rack
  for (let i = 0; i < 6; i++) {
    const x = -1.15 + i * 0.46;
    const y = i % 2 ? 1.0 : 0.5;
    const z = i % 2 ? -1.51 : -1.38;
    S.lathe(M.pot, x, y, z, [
      [0.0, 0],
      [0.08, 0],
      [0.11, 0.17],
      [0.12, 0.18],
      [0.0, 0.18],
    ]);
    S.model(
      i % 3 === 0 ? 'story3/hibiscus' : 'story3/geranium',
      x,
      y + 0.14,
      z,
      i,
      {
        clone: true,
        scale: i % 3 === 0 ? 0.55 : 1.0,
      },
    );
  }
  // a couple of wrapped bouquets lying on the counter
  for (const [x, kind, yaw] of [
    [-0.6, 'white', 0.3],
    [0.5, 'purple', -0.4],
  ]) {
    const b = buildBouquet(kind);
    b.rotation.set(0, yaw, -Math.PI / 2);
    b.position.set(x, 1.0, -0.3);
    S.add(b);
  }
  // the chalkboard on an easel by the sidewalk
  S.rbox(M.dark, 1.95, 0.7, 0.55, 0.06, 1.4, 0.04, -0.4, { pitch: 0.12 });
  S.quad(M.board, 1.93, 0.95, 0.6, 0.6, 0.75, -0.4, -0.12);
  S.light(0, 2.1, -0.4, 0xfff0d0, 3, 5);
  S.build();
  return S;
}

export async function openFlorist(ctx, at) {
  const game = ctx.game;
  const y = game.city?.groundHeightAt?.(at.x, at.z) ?? 0;
  const S = build(game, { ...at, y });
  ctx.track(S, () => S.dispose());
  await S.ready(8000);
  const h = at.heading || 0;
  // local (x right, z toward the street) -> world
  const toWorld = (lx, lz, heading = 0) => ({
    x: at.x + lx * Math.cos(h) + lz * Math.sin(h),
    z: at.z - lx * Math.sin(h) + lz * Math.cos(h),
    y,
    heading: h + heading,
  });
  return {
    root: S.root,
    y,
    toWorld,
    spot: (name) =>
      ({
        buyer: toWorld(0, 0.95, Math.PI),
        florist: toWorld(0, -0.95, 0),
      })[name],
    counterTop: () => {
      const p = toWorld(0, -0.3);
      return [p.x, y + 1.0, p.z];
    },
  };
}
