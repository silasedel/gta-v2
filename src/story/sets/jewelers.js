// Coral Coast Jewelers (story3.necklace): a small, bright jewelry shop as a closed mission set (setKit.js) floating
// over the Gulf like the other mission rooms, entered from its storefront on the Overseas Highway in Key Largo (a
// fade). Cream walls with a gold line, a polished stone-tile floor, three glass counter cases with the necklaces on velvet,
// two glass towers along the walls, the library's marble wrapping desk, flowering shrubs and a tree planter, warm
// recessed spots.
//
//   const J = await openJewelers(ctx)        J.spot('entry' | 'counter' | 'clerk'), J.necklaceAt(kind)
// Set frame: x east, z south, floor y = 0; the room is x -4.5..4.5, z -3.5..3.5, 3.2 m to the ceiling, the door in
// the south wall.
import * as THREE from 'three';
import { createSet } from './setKit.js';
import { floatRoom } from './floatRoom.js';
import { makeNecklace } from './jewelry.js';

const SITE = { x: -7120, y: 380, z: 1980 };
const H = 3.2;
export const JEWELERS_NAME = 'Coral Coast Jewelers';

export const SPOTS = {
  entry: { x: 0, z: 2.6, heading: Math.PI },
  counter: { x: 0, z: -0.35, heading: Math.PI },
  clerk: { x: 0, z: -2.55, heading: 0 },
};

// where each necklace lies in the counter cases (set meters, on the velvet)
const SHOW = {
  pearl: { x: -1.25, z: -1.55 },
  emerald: { x: 0, z: -1.55 },
  shell: { x: 1.25, z: -1.55 },
};
const CASE_TOP = 0.98;

function walls(S) {
  return S.painted(
    512,
    (g, N) => {
      g.fillStyle = '#efe6d8';
      g.fillRect(0, 0, N, N);
      for (let i = 0; i < 4000; i++) {
        const k = (Math.random() - 0.5) * 0.05;
        g.fillStyle = k > 0 ? `rgba(255,255,255,${k})` : `rgba(80,60,40,${-k})`;
        g.fillRect(Math.random() * N, Math.random() * N, 2, 2);
      }
    },
    { meters: 2, roughness: 0.9, ambient: 0x0a0907 },
  );
}

function sign(S, text, sub) {
  return S.picture(
    1024,
    256,
    (g, w, h) => {
      g.fillStyle = '#0f4a4f';
      g.fillRect(0, 0, w, h);
      g.strokeStyle = '#d7b061';
      g.lineWidth = 8;
      g.strokeRect(14, 14, w - 28, h - 28);
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillStyle = '#f4dc9a';
      g.font = 'italic bold 104px Georgia, serif';
      g.fillText(text, w / 2, h * 0.44);
      g.font = '600 32px Georgia, serif';
      g.fillText(sub, w / 2, h * 0.8);
    },
    { ambient: 0x8a8a8a },
  );
}

function priceTag(S, text) {
  return S.picture(
    256,
    96,
    (g, w, h) => {
      g.fillStyle = '#fbf6ea';
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#5a4520';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = 'bold 44px Georgia, serif';
      g.fillText(text, w / 2, h / 2 + 2);
    },
    { ambient: 0x606060 },
  );
}

function build(game) {
  const S = createSet(game, { ...SITE, name: 'jewelers' });
  const M = {
    wall: walls(S),
    // large cream stone tiles, polished (a calm floor under the glass, not a busy speckle)
    floor: S.surf(
      'ceramic',
      { c: [228, 220, 204], c2: [196, 186, 168], wear: 0.02 },
      { rough: 0.18, ambient: 0x0b0a09, scale: 1.6 },
    ),
    ceil: S.flat(0xf3eee6, { rough: 0.9, ambient: 0x0c0b0a }),
    gold: S.flat(0xc9a14a, { rough: 0.28, metal: 0.95, ambient: 0x1a1206 }),
    wood: S.surf(
      'wood',
      { c: [92, 58, 38], wear: 0.1 },
      { rough: 0.45, ambient: 0x060403 },
    ),
    velvet: S.surf(
      'fabric',
      { c: [24, 58, 62], wear: 0.05 },
      { rough: 1, ambient: 0x020404 },
    ),
    glass: new THREE.MeshPhysicalMaterial({
      color: 0xeef6f6,
      roughness: 0.03,
      metalness: 0,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
    }),
    spot: S.glow(0xfff1d8, 3),
    door: S.flat(0x9fb6b8, { rough: 0.05, metal: 0.3, ambient: 0x050606 }),
  };
  const T = 0.25;
  // shell
  S.box(M.floor, -4.5, -0.1, -3.5, 4.5, 0, 3.5);
  S.box(M.ceil, -4.5, H, -3.5, 4.5, H + 0.15, 3.5);
  S.box(M.wall, -4.5 - T, 0, -3.5, -4.5, H, 3.5);
  S.box(M.wall, 4.5, 0, -3.5, 4.5 + T, H, 3.5);
  S.box(M.wall, -4.5, 0, -3.5 - T, 4.5, H, -3.5);
  S.box(M.wall, -4.5, 0, 3.5, -0.9, H, 3.5 + T);
  S.box(M.wall, 0.9, 0, 3.5, 4.5, H, 3.5 + T);
  S.box(M.wall, -0.9, 2.4, 3.5, 0.9, H, 3.5 + T);
  S.box(M.door, -0.9, 0, 3.56, 0.9, 2.4, 3.62);
  S.box(M.gold, -0.04, 0.9, 3.5, 0.04, 1.3, 3.56, { collide: false });
  // gold line round the room and a wood base
  for (const [x0, z0, x1, z1] of [
    [-4.5, -3.5, 4.5, -3.42],
    [-4.5, -3.5, -4.42, 3.5],
    [4.42, -3.5, 4.5, 3.5],
  ]) {
    S.box(M.wood, x0, 0, z0, x1, 0.14, z1, { collide: false });
    S.box(M.gold, x0, 2.3, z0, x1, 2.34, z1, { collide: false });
  }
  // recessed spots and their light
  for (const [x, z] of [
    [-2.5, -1.5],
    [0, -1.5],
    [2.5, -1.5],
    [-2.5, 1.5],
    [0, 1.2],
    [2.5, 1.5],
  ]) {
    S.cyl(M.spot, x, H - 0.005, z, 0.09, 0.01, { seg: 16 });
  }
  S.light(0, 2.6, -1.4, 0xfff0d8, 9, 7);
  S.light(-3, 2.6, 0.5, 0xfff0d8, 6, 7);
  S.light(3, 2.6, 0.5, 0xfff0d8, 6, 7);
  S.light(0, 2.4, 2.2, 0xffe8cc, 4, 6);

  // the counter: three glass-topped cases on a wood plinth, velvet inside
  S.round(M.wood, -1.95, 0, -1.95, 1.95, 0.78, -1.15, 0.02, { collide: true });
  S.box(M.gold, -1.96, 0.78, -1.96, 1.96, 0.8, -1.14, { collide: false });
  S.box(M.velvet, -1.9, 0.8, -1.9, 1.9, 0.83, -1.2, { collide: false });
  for (const x of [-1.25, 0, 1.25]) {
    S.box(M.glass, x - 0.6, 0.83, -1.9, x + 0.6, CASE_TOP, -1.2, {
      collide: false,
    });
    S.box(M.gold, x - 0.61, CASE_TOP, -1.91, x + 0.61, CASE_TOP + 0.01, -1.19, {
      collide: false,
    });
  }
  S.solid(-1.95, 0, -1.95, 1.95, 1.0, -1.15);
  // glass towers along the side walls with velvet busts
  for (const x of [-3.9, 3.9]) {
    for (const z of [-1.4, 1.2]) {
      S.round(M.wood, x - 0.35, 0, z - 0.35, x + 0.35, 0.9, z + 0.35, 0.02, {
        collide: true,
      });
      S.box(M.glass, x - 0.33, 0.9, z - 0.33, x + 0.33, 1.9, z + 0.33, {
        collide: false,
      });
      S.box(M.gold, x - 0.35, 1.9, z - 0.35, x + 0.35, 1.93, z + 0.35, {
        collide: false,
      });
      S.lathe(M.velvet, x, 0.9, z, [
        [0.0, 0],
        [0.09, 0.0],
        [0.05, 0.12],
        [0.12, 0.3],
        [0.06, 0.42],
        [0.0, 0.43],
      ]);
      S.solid(x - 0.35, 0.9, z - 0.35, x + 0.35, 1.93, z + 0.35);
    }
  }
  // the back wall: the shop's sign, the marble wrapping desk
  S.quad(
    sign(S, 'Coral Coast', 'JEWELERS · KEY LARGO · EST. 1987'),
    0,
    2.15,
    -3.48,
    2.8,
    0.7,
  );
  S.model('story3/desk_marble', 2.9, 0, -3.0, Math.PI, { clone: true });
  S.solid(2.1, 0, -3.4, 3.7, 1.05, -2.6);
  // plants by the door and in the back corner
  S.model('story3/planter_tree', -3.8, 0, 2.8, 0.4, {
    clone: true,
    scale: 0.85,
  });
  S.solid(-4.4, 0, 2.3, -3.2, 1.0, 3.3);
  S.model('story3/white_shrub', 3.9, 0, 2.9, 1.2, { clone: true, scale: 1.1 });
  S.model('story3/white_shrub', -3.9, 0, -3.0, 2.0, { clone: true });

  // the necklaces in the counter (the solid finish) and their tags
  const shown = {};
  for (const [kind, p] of Object.entries(SHOW)) {
    const n = makeNecklace(kind, { solid: true });
    n.rotation.x = -Math.PI / 2;
    n.position.set(p.x, 0.84, p.z - 0.08);
    n.scale.setScalar(1.6);
    S.add(n);
    shown[kind] = n;
    const tag = { pearl: '$1,850', emerald: '$6,400', shell: '$980' }[kind];
    S.quad(
      priceTag(S, tag),
      p.x + 0.38,
      0.845,
      p.z + 0.2,
      0.16,
      0.06,
      0,
      -Math.PI / 2,
    );
  }
  // the towers' pieces
  for (const [x, z, kind] of [
    [-3.9, -1.4, 'pearl'],
    [-3.9, 1.2, 'shell'],
    [3.9, -1.4, 'emerald'],
    [3.9, 1.2, 'pearl'],
  ]) {
    const n = makeNecklace(kind, { solid: true });
    n.position.set(x + (x < 0 ? 0.08 : -0.08), 1.3, z);
    n.rotation.y = x < 0 ? Math.PI / 2 : -Math.PI / 2;
    n.scale.setScalar(1.15);
    S.add(n);
  }
  S.build();
  return { S, shown };
}

export async function openJewelers(ctx) {
  const game = ctx.game;
  const B = build(game);
  const env = floatRoom(game, {
    site: SITE,
    box: { x0: -4.6, x1: 4.6, z0: -3.6, z1: 3.6 },
    name: JEWELERS_NAME,
    mood: { hemi: 0.12, envIntensity: 0.55, exposure: 1.05 },
  });
  env.start();
  ctx.track(B, () => {
    env.stop();
    B.S.dispose();
  });
  await B.S.ready(8000);
  const at = (x, z, heading = 0, y = 0) => ({
    x: SITE.x + x,
    y: SITE.y + y,
    z: SITE.z + z,
    heading,
  });
  return {
    root: B.S.root,
    at,
    spot: (name) => {
      const s = SPOTS[name];
      return at(s.x, s.z, s.heading);
    },
    // a look point on a necklace in the counter (world [x, y, z])
    necklaceAt: (kind) => {
      const p = SHOW[kind];
      return [SITE.x + p.x, SITE.y + 0.86, SITE.z + p.z - 0.1];
    },
    shown: B.shown,
    inside: () => env.inside(),
  };
}
