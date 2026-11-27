// The Golden Palm casino floor (story3.casino, "House Money"): a closed mission set (setKit.js) that floats over the open
// Gulf like the prison, entered through the tower's front doors on Collins Ave (a fade) and left through the loading
// dock at the back. Built from the user's library models (public/assets/models/story3, tools/v2/story/
// build_story3_props.sh): slot machines with the house's own "Palm Fortune" toppers over the stock art, roulette and
// poker tables with chips, the stone-arch cashier cage (the bank teller counter), the armored vault door of the count
// room, a fire alarm pull station, planters, a brass bar cart, dome cameras.
//
//   const C = await openCasino(ctx)      // builds it (tracked on ctx: disposed on pass / fail / quit)
//   C.spot('entry') -> world { x, y, z, heading }      C.at(x, z, heading) -> world spot from set meters
//   C.alarm(on), C.jackpot(on), C.vaultCash(k)        the scripted moments
//
// Set frame: x east, z south, floor y = 0. The gaming floor is x -22..22, z -14..14 (5.4 m ceiling); the staff
// corridor runs behind its north wall (z -18..-14, x -6..21), the count room is north of it (x 6..15, z -25..-18).
import * as THREE from 'three';
import { createSet } from './setKit.js';
import { floatRoom } from './floatRoom.js';
import { rand } from './prisonLook.js';

// open air over the Gulf, away from the prison set (x -7050, y 300, z 1500)
const SITE = { x: -7000, y: 420, z: 2300 };
const H = 5.4; // the floor's ceiling
const HC = 3.0; // corridor and count room ceiling
export const CASINO_NAME = 'Golden Palm Casino';
const HOUR = 22.4;

// Spots in set meters (heading 0 faces +z / south, PI faces the cage wall)
export const SPOTS = {
  entry: { x: 0, z: 12.2, heading: Math.PI },
  cage: { x: 10, z: -9.6, heading: Math.PI },
  staffDoor: { x: -2.4, z: -13.1, heading: Math.PI },
  alarm: { x: 21.2, z: 6, heading: Math.PI / 2 },
  slots: { x: -11, z: -3.2, heading: Math.PI },
  jackpotSlot: { x: -11, z: -3.25, heading: Math.PI },
  corridorIn: { x: -2.4, z: -15.8, heading: Math.PI / 2 },
  vault: { x: 10.5, z: -20.75, heading: Math.PI },
  vaultFront: { x: 10.5, z: -16.4, heading: Math.PI },
  dockDoor: { x: 19.6, z: -16, heading: Math.PI / 2 },
};

// the six Palm Fortune machines in a ring round a pillar (the jackpot is the one facing the cage side)
export const CAROUSEL = { x: -11, z: -5.4, r: 1.35 };

// what people on the floor walk round, in set meters [x0, z0, x1, z1] (the colliders below; story3.casino plans its
// crowd's walks through the gaps between them)
export const FLOOR_BLOCKS = [
  [-17.9, 5.25, -10.2, 6.75],
  [-17.9, 9.45, -10.2, 10.95],
  [CAROUSEL.x - 1.9, CAROUSEL.z - 1.9, CAROUSEL.x + 1.9, CAROUSEL.z + 1.9],
  [4.2, 2.5, 5.8, 5.5],
  [12.2, 2.5, 13.8, 5.5],
  [4.3, -5.3, 5.7, -2.7],
  [12.3, -5.3, 13.7, -2.7],
  [8.6, -0.8, 9.4, 0.8],
  [-20.6, -4.2, -18.6, 2.2],
];

// ---------------------------------------------------------------- painted materials
function carpet(S) {
  const R = rand(31);
  return S.painted(
    1024,
    (g, N) => {
      g.fillStyle = '#4a0f1c';
      g.fillRect(0, 0, N, N);
      // a loud casino pattern: gold palm fronds and teal fans on deep burgundy, two scales of repeat
      const frond = (x, y, s, rot, col) => {
        g.save();
        g.translate(x, y);
        g.rotate(rot);
        g.strokeStyle = col;
        g.lineWidth = s * 0.05;
        g.lineCap = 'round';
        for (let i = -4; i <= 4; i++) {
          const a = (i / 4) * 1.15;
          g.beginPath();
          g.moveTo(0, 0);
          g.quadraticCurveTo(
            Math.sin(a) * s * 0.45,
            -s * 0.5,
            Math.sin(a) * s,
            -Math.cos(a) * s,
          );
          g.stroke();
        }
        g.restore();
      };
      const cell = N / 4;
      for (let i = 0; i < 4; i++) {
        for (let j = 0; j < 4; j++) {
          const cx = i * cell + cell / 2;
          const cy = j * cell + cell / 2;
          frond(cx, cy, cell * 0.36, ((i + j) % 2) * Math.PI, '#c99a3e');
          g.fillStyle = '#0f4a4f';
          g.beginPath();
          g.arc(cx + cell / 2, cy + cell / 2, cell * 0.12, 0, Math.PI * 2);
          g.fill();
          g.strokeStyle = '#d7b061';
          g.lineWidth = 3;
          g.stroke();
        }
      }
      // pile: fine speckle and wear lanes
      for (let i = 0; i < 26000; i++) {
        const k = (R() - 0.5) * 0.22;
        g.fillStyle = k > 0 ? `rgba(255,220,200,${k})` : `rgba(0,0,0,${-k})`;
        g.fillRect(R() * N, R() * N, 1.4, 1.4);
      }
    },
    { meters: 3.2, roughness: 1, ambient: 0x080203 },
  );
}

function wallPaper(S) {
  return S.painted(
    512,
    (g, N) => {
      g.fillStyle = '#123b3f';
      g.fillRect(0, 0, N, N);
      // damask-ish stripes with a gold pin line
      for (let i = 0; i < 8; i++) {
        const x = (i * N) / 8;
        g.fillStyle = i % 2 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.08)';
        g.fillRect(x, 0, N / 8, N);
        g.fillStyle = 'rgba(215,176,97,0.55)';
        g.fillRect(x, 0, 2, N);
      }
    },
    { meters: 2, roughness: 0.85, ambient: 0x020606 },
  );
}

function gold(S) {
  return S.flat(0xc9a14a, { rough: 0.32, metal: 0.95, ambient: 0x1a1206 });
}

// a sign: lettering on a dark plate, glowing (neon-ish) or printed
function signMat(S, text, o = {}) {
  const w = o.w || 1024;
  const h = o.h || 256;
  return S.picture(
    w,
    h,
    (g) => {
      g.fillStyle = o.bg || '#140608';
      g.fillRect(0, 0, w, h);
      if (o.frame !== false) {
        g.strokeStyle = o.frameColor || '#d7b061';
        g.lineWidth = h * 0.05;
        g.strokeRect(h * 0.06, h * 0.06, w - h * 0.12, h * 0.88);
      }
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = o.font || `bold ${Math.round(h * 0.5)}px Georgia, serif`;
      if (o.glow) {
        g.shadowColor = o.glow;
        g.shadowBlur = h * 0.18;
      }
      g.fillStyle = o.ink || '#f4d27a';
      g.fillText(text, w / 2, h * 0.53);
      if (o.sub) {
        g.shadowBlur = 0;
        g.font = `600 ${Math.round(h * 0.14)}px Georgia, serif`;
        g.fillText(o.sub, w / 2, h * 0.86);
      }
    },
    { ambient: o.ambient ?? 0xffffff },
  );
}

// the house art over a slot machine's stock topper and jackpot glass (made-up brand: Palm Fortune)
function slotArt(S) {
  const topper = S.picture(
    512,
    160,
    (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, '#7a0d16');
      gr.addColorStop(1, '#2a0408');
      g.fillStyle = gr;
      g.fillRect(0, 0, w, h);
      g.strokeStyle = '#f2c35b';
      g.lineWidth = 6;
      g.strokeRect(6, 6, w - 12, h - 12);
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.shadowColor = '#ffcf6a';
      g.shadowBlur = 16;
      g.fillStyle = '#ffe29a';
      g.font = 'bold 64px Georgia, serif';
      g.fillText('PALM', w / 2, h * 0.36);
      g.font = 'bold 50px Georgia, serif';
      g.fillText('FORTUNE', w / 2, h * 0.75);
    },
    { ambient: 0xffffff },
  );
  const panel = S.picture(
    512,
    264,
    (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, '#2b0b3f');
      gr.addColorStop(1, '#0d0518');
      g.fillStyle = gr;
      g.fillRect(0, 0, w, h);
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      const row = (label, value, y, size, col) => {
        g.fillStyle = '#f2c35b';
        g.font = `bold ${Math.round(size * 0.5)}px Georgia, serif`;
        g.fillText(label, w / 2, y - size * 0.55);
        g.fillStyle = col;
        g.shadowColor = col;
        g.shadowBlur = 10;
        g.font = `bold ${size}px Georgia, serif`;
        g.fillText(value, w / 2, y + size * 0.1);
        g.shadowBlur = 0;
      };
      row('GRAND', '$48,212.60', 74, 56, '#ffd76e');
      row('MAJOR', '$2,904.15', 170, 36, '#7fe3ff');
      g.fillStyle = '#ff7ab8';
      g.font = 'bold 26px Georgia, serif';
      g.fillText('MINOR $250   ·   MINI $100', w / 2, 238);
    },
    { ambient: 0xffffff },
  );
  return { topper, panel };
}

// dress one slot machine clone: the house topper and jackpot glass over the stock art
function dressSlot(g, art) {
  const top = new THREE.Mesh(new THREE.PlaneGeometry(0.64, 0.2), art.topper);
  top.position.set(0, 1.73, 0.083);
  g.add(top);
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(0.66, 0.34), art.panel);
  panel.position.set(0, 1.4, 0.048);
  panel.rotation.x = -0.124;
  g.add(panel);
}

// ---------------------------------------------------------------- the build
function build(game) {
  const S = createSet(game, { ...SITE, name: 'casino' });
  const M = {
    carpet: carpet(S),
    paper: wallPaper(S),
    wood: S.surf(
      'wood',
      { c: [74, 38, 26], wear: 0.15 },
      { rough: 0.5, ambient: 0x060302 },
    ),
    gold: gold(S),
    marble: S.surf(
      'terrazzo',
      { c: [222, 214, 200], wear: 0.1 },
      { rough: 0.25, ambient: 0x0a0a0a },
    ),
    ceil: S.flat(0x17110f, { rough: 0.9, ambient: 0x040302 }),
    coffer: S.flat(0x2a1d16, { rough: 0.6, ambient: 0x050302 }),
    cove: S.glow(0xffc77a, 2.4),
    staffWall: S.surf(
      'cmu',
      { c: [196, 192, 182], wear: 0.35 },
      { rough: 0.85, ambient: 0x070707 },
    ),
    staffFloor: S.surf(
      'vct',
      { c: [150, 148, 140], wear: 0.4 },
      { rough: 0.7, ambient: 0x050505 },
    ),
    steel: S.flat(0x7c8288, { rough: 0.35, metal: 0.8, ambient: 0x060606 }),
    door: S.flat(0x4a4f55, { rough: 0.5, metal: 0.5, ambient: 0x040404 }),
    glass: S.flat(0x88aab0, { rough: 0.05, metal: 0.2, ambient: 0x020404 }),
    black: S.flat(0x0b0b0c, { rough: 0.4 }),
    crystal: S.glow(0xfff1d6, 3.2),
    strobe: new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0,
    }),
  };
  const art = slotArt(S);
  const T = 0.3; // wall thickness

  // ---- shell: floor, walls, ceiling
  S.box(M.carpet, -22, -0.1, -14, 22, 0, 14);
  // south wall with the entrance (glass doors x -2..2, painted shut: the way out is the fade)
  S.box(M.paper, -22, 0, 14, -2.2, H, 14 + T);
  S.box(M.paper, 2.2, 0, 14, 22, H, 14 + T);
  S.box(M.paper, -2.2, 2.9, 14, 2.2, H, 14 + T);
  S.box(M.glass, -2.2, 0, 14.12, 2.2, 2.9, 14.18);
  S.box(M.gold, -2.25, 0, 14.05, -2.1, 2.95, 14.25);
  S.box(M.gold, 2.1, 0, 14.05, 2.25, 2.95, 14.25);
  S.box(M.gold, -0.05, 0, 14.08, 0.05, 2.9, 14.22, { collide: false });
  S.box(M.gold, -2.2, 2.9, 14.05, 2.2, 3.0, 14.25, { collide: false });
  // east and west walls
  S.box(M.paper, 22, 0, -14, 22 + T, H, 14);
  S.box(M.paper, -22 - T, 0, -14, -22, H, 14);
  // north wall with the staff door gap (x -3.0..-1.8) and the cage window band behind the teller counter
  S.box(M.paper, -22, 0, -14 - T, -3.0, H, -14);
  S.box(M.paper, -1.8, 0, -14 - T, 22, H, -14);
  S.box(M.paper, -3.0, 2.3, -14 - T, -1.8, H, -14);
  // wood wainscot and a gold dado rail round the floor
  const wain = (x0, z0, x1, z1) => {
    S.box(M.wood, x0, 0, z0, x1, 1.1, z1, { collide: false });
    S.box(M.gold, x0, 1.1, z0, x1, 1.16, z1, { collide: false });
    S.box(M.gold, x0, 3.6, z0, x1, 3.66, z1, { collide: false });
  };
  wain(-22, 13.9, -2.2, 14);
  wain(2.2, 13.9, 22, 14);
  wain(21.9, -14, 22, 14);
  wain(-22, -14, -21.9, 14);
  wain(-22, -14, -3.0, -13.9);
  wain(-1.8, -14, 22, -13.9);
  // ceiling: dark coffers between gold-trimmed beams, warm cove light strips
  S.box(M.ceil, -22, H, -14, 22, H + 0.2, 14);
  for (let x = -22; x <= 22; x += 5.5) {
    S.box(M.coffer, x - 0.25, H - 0.45, -14, x + 0.25, H, 14, {
      collide: false,
    });
    S.box(M.gold, x - 0.26, H - 0.47, -14, x + 0.26, H - 0.44, 14, {
      collide: false,
    });
  }
  for (let z = -14; z <= 14; z += 7) {
    S.box(M.coffer, -22, H - 0.45, z - 0.25, 22, H, z + 0.25, {
      collide: false,
    });
  }
  for (const z of [-10.5, -3.5, 3.5, 10.5]) {
    S.box(M.cove, -21.5, H - 0.5, z - 0.06, 21.5, H - 0.47, z + 0.06, {
      collide: false,
    });
  }

  // ---- marble columns with gold capitals
  for (const [x, z] of [
    [-4, -7],
    [-4, 7],
    [18, -7],
    [18, 7],
  ]) {
    S.cyl(M.marble, x, H / 2, z, 0.42, H, { seg: 24 });
    S.cyl(M.gold, x, 0.12, z, 0.52, 0.24, { seg: 24 });
    S.cyl(M.gold, x, H - 0.7, z, 0.5, 0.18, { seg: 24 });
    S.solid(x - 0.45, 0, z - 0.45, x + 0.45, H, z + 0.45);
  }

  // ---- crystal chandeliers over the tables and the slots
  const chandelier = (x, z, r) => {
    S.cyl(M.gold, x, H - 0.45, z, 0.02, 0.9);
    S.torus(M.gold, x, H - 1.0, z, r, 0.03, {
      pitch: Math.PI / 2,
      tubular: 32,
    });
    S.torus(M.gold, x, H - 1.35, z, r * 0.62, 0.025, {
      pitch: Math.PI / 2,
      tubular: 28,
    });
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      S.lathe(M.crystal, x + Math.cos(a) * r, H - 1.25, z + Math.sin(a) * r, [
        [0.0, 0],
        [0.035, 0.08],
        [0.0, 0.22],
      ]);
    }
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + 0.2;
      const rr = r * 0.62;
      S.lathe(M.crystal, x + Math.cos(a) * rr, H - 1.6, z + Math.sin(a) * rr, [
        [0.0, 0],
        [0.03, 0.07],
        [0.0, 0.2],
      ]);
    }
    S.light(x, H - 1.5, z, 0xffd9a0, 34, 18);
  };
  chandelier(9, 0, 0.9);
  chandelier(-11, 4.5, 0.8);

  // ---- lights: the slots' glow, the cage, the entrance, the bar
  S.light(-14, 2.8, 6, 0xff9a6a, 16, 11);
  S.light(-8, 2.8, -4, 0xffb27a, 16, 11);
  S.light(10, 3.2, -10.5, 0xffe2b8, 18, 10);
  S.light(0, 3.2, 10, 0xffe0b0, 14, 11);
  S.light(-18, 2.6, -2, 0xffc890, 12, 10);
  S.light(15, 3.0, 8, 0xffd2a0, 12, 11);

  // ---- slot banks: two back-to-back rows by the entrance, the Palm Fortune ring by the pillar
  const slotAt = (x, z, yaw) =>
    S.model('story3/slot_machine', x, 0, z, yaw, {
      clone: true,
      onLoad: (g) => dressSlot(g, art),
    });
  for (let i = 0; i < 9; i++) {
    const x = -17.4 + i * 0.84;
    slotAt(x, 6.4, 0);
    slotAt(x, 5.6, Math.PI);
    slotAt(x, 10.6, 0);
    slotAt(x, 9.8, Math.PI);
  }
  // end caps of the rows: gold trim and colliders over each bank
  for (const z of [6.0, 10.2]) {
    S.solid(-17.9, 0, z - 0.75, -10.2, 1.9, z + 0.75);
    S.box(M.gold, -17.95, 0, z - 0.04, -10.15, 0.08, z + 0.04, {
      collide: false,
    });
  }
  const ring = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const x = CAROUSEL.x + Math.sin(a) * CAROUSEL.r;
    const z = CAROUSEL.z + Math.cos(a) * CAROUSEL.r;
    ring.push({ x, z, yaw: a });
    slotAt(x, z, a);
  }
  S.cyl(M.marble, CAROUSEL.x, H / 2, CAROUSEL.z, 0.55, H, { seg: 24 });
  S.cyl(M.gold, CAROUSEL.x, 2.6, CAROUSEL.z, 0.62, 0.1, { seg: 24 });
  S.solid(
    CAROUSEL.x - 1.9,
    0,
    CAROUSEL.z - 1.9,
    CAROUSEL.x + 1.9,
    2,
    CAROUSEL.z + 1.9,
  );
  // the ring's sign: four faces round the pillar
  const pf = signMat(S, 'PALM FORTUNE', {
    glow: '#ffbf4a',
    sub: 'PROGRESSIVE JACKPOT',
  });
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    S.quad(
      pf,
      CAROUSEL.x + Math.sin(a) * 0.68,
      3.25,
      CAROUSEL.z + Math.cos(a) * 0.68,
      1.25,
      0.32,
      a,
    );
  }

  // ---- table games: two roulette wheels, two poker tables, a pit podium between them
  S.model('story3/roulette', 5, 0, 4, 0, { clone: true });
  S.model('story3/roulette', 13, 0, 4, 0, { clone: true });
  S.model('story3/poker_table', 5, 0, -4, 0, { clone: true });
  S.model('story3/poker_table', 13, 0, -4, 0, { clone: true });
  S.model('story3/poker_set', 5.1, 0.8, -4.2, 0.4, { clone: true });
  S.model('story3/poker_set', 12.9, 0.8, -3.6, 2.2, { clone: true });
  for (const [x, z, w, d] of [
    [5, 4, 0.8, 1.5],
    [13, 4, 0.8, 1.5],
    [5, -4, 0.7, 1.3],
    [13, -4, 0.7, 1.3],
  ]) {
    S.solid(x - w, 0, z - d, x + w, 0.95, z + d);
    S.blob(x, z, w * 2.6, d * 2.4, 0.5);
  }
  S.model('story3/desk_marble', 9, 0, 0, Math.PI / 2, { clone: true });
  S.solid(8.6, 0, -0.8, 9.4, 1.05, 0.8);

  // ---- the cage: the stone-arch teller counter against the north wall, a dark back office behind its glass
  S.model('story3/teller', 10, 0, -12.6, 0);
  S.solid(6.3, 0, -13.2, 13.7, 1.2, -12.0);
  S.box(M.wood, 6.2, 0, -14, 13.8, H, -13.9, { collide: false });
  S.quad(
    signMat(S, 'CAGE', { glow: '#ffc65a', sub: 'CASHIER · CHIPS · MARKERS' }),
    10,
    3.3,
    -13.85,
    3.0,
    0.75,
  );
  S.model('mission/cash_100', 9.2, 1.18, -12.55, 0.2, {
    clone: true,
    scale: 1,
  });

  // ---- the bar along the west wall
  S.model('story3/desk_long', -19.6, 0, -1, 0, { clone: true });
  S.solid(-20.6, 0, -4.2, -18.6, 1.1, 2.2);
  S.model('story3/brass_cart', -21.2, 0, 4.0, 0.6, { clone: true });
  S.quad(
    signMat(S, 'THE FROND BAR', { glow: '#7fe3ff', ink: '#c9f6ff' }),
    -21.85,
    3.0,
    -1,
    3.4,
    0.85,
    Math.PI / 2,
  );

  // ---- planters in the corners
  for (const [x, z] of [
    [-20.6, 12.6],
    [20.6, 12.6],
    [-20.6, -12.6],
    [3.2, 12.6],
    [-3.2, 12.6],
  ]) {
    S.model('story3/planter_tree', x, 0, z, x * 0.37, { clone: true });
    S.solid(x - 0.7, 0, z - 0.65, x + 0.7, 1.2, z + 0.65);
  }

  // ---- signs: the house name over the entrance, exits, restrooms, staff only
  S.quad(
    signMat(S, 'GOLDEN PALM', { glow: '#ffbf4a', sub: 'CASINO · MIAMI BEACH' }),
    0,
    3.9,
    13.85,
    5.2,
    1.3,
    Math.PI,
  );
  const exitSign = signMat(S, 'EXIT', {
    bg: '#0a2a12',
    ink: '#7dff8a',
    glow: '#3dff5a',
    frame: false,
    w: 256,
    h: 96,
  });
  S.quad(exitSign, 0, 3.15, 13.84, 0.6, 0.22, Math.PI);
  S.quad(exitSign, 19.6, 2.5, -14.0 - T - 0.01, 0.6, 0.22, Math.PI);
  S.quad(
    signMat(S, 'RESTROOMS', {
      bg: '#1a1a1a',
      ink: '#f2f2f2',
      frame: false,
      w: 512,
      h: 128,
    }),
    21.84,
    2.6,
    8.2,
    1.2,
    0.3,
    -Math.PI / 2,
  );
  S.quad(
    signMat(S, 'STAFF ONLY', {
      bg: '#3a0a0a',
      ink: '#ffffff',
      frame: false,
      w: 512,
      h: 128,
    }),
    -2.4,
    2.55,
    -13.84,
    1.0,
    0.25,
  );
  // restroom doors (wood leaves in gold frames) by the fire alarm
  for (const z of [3.6, 9.8]) {
    S.box(M.wood, 21.85, 0, z - 0.55, 21.95, 2.25, z + 0.55, {
      collide: false,
    });
    S.box(M.gold, 21.8, 2.25, z - 0.6, 21.97, 2.32, z + 0.6, {
      collide: false,
    });
  }

  // ---- the fire alarm pull station, between the restroom doors
  S.model('story3/fire_alarm', 21.97, 1.2, 6, -Math.PI / 2, { clone: true });

  // ---- dome cameras in the ceiling
  for (const [x, z] of [
    [0, -8],
    [10, -10.5],
    [-11, 0],
    [-2.4, -16],
    [10.5, -22],
  ]) {
    const y = z < -14 ? HC : H;
    S.model('story/dome_camera', x, y - 0.2, z, 0, { clone: true });
  }

  // ---- the staff door: a steel leaf in the north wall that slides open
  const door = S.slideDoor({
    x0: -3.0,
    x1: -1.8,
    z0: -14.2,
    z1: -14.1,
    height: 2.3,
    material: M.door,
    slide: [1.25, 0],
  });
  S.quad(
    signMat(S, '• • •', {
      bg: '#101214',
      ink: '#3dff8a',
      frame: false,
      w: 128,
      h: 128,
    }),
    -1.62,
    1.35,
    -13.98,
    0.1,
    0.12,
  );

  // ---- staff corridor (z -18..-14, x -6..21)
  const cx0 = -6;
  const cx1 = 21;
  S.box(M.staffFloor, cx0, -0.1, -18, cx1, 0, -14 - T);
  S.box(M.staffWall, cx0 - T, 0, -18, cx0, HC, -14);
  S.box(M.staffWall, cx0, HC, -18, cx1, HC + 0.2, -14);
  // its north wall, with the vault opening (x 8.8..12.2) into the count room
  S.box(M.staffWall, cx0, 0, -18 - T, 8.8, HC, -18);
  S.box(M.staffWall, 12.2, 0, -18 - T, cx1, HC, -18);
  S.box(M.staffWall, 8.8, 2.3, -18 - T, 12.2, HC, -18);
  // east end: the loading dock door
  S.box(M.staffWall, cx1, 0, -18, cx1 + T, HC, -14);
  S.box(M.door, cx1 - 0.08, 0, -16.7, cx1, 2.4, -15.3, { collide: false });
  S.box(M.steel, cx1 - 0.16, 1.0, -16.5, cx1 - 0.08, 1.06, -15.5, {
    collide: false,
  });
  S.quad(
    signMat(S, 'LOADING DOCK', {
      bg: '#202428',
      ink: '#ffd34a',
      frame: false,
      w: 512,
      h: 128,
    }),
    cx1 - 0.02,
    2.65,
    -16,
    1.4,
    0.35,
    -Math.PI / 2,
  );
  for (let x = -4; x < cx1; x += 4) {
    S.box(M.cove, x, HC - 0.05, -16.2, x + 1.2, HC - 0.02, -15.8, {
      collide: false,
    });
  }
  S.light(2, HC - 0.4, -16, 0xe8f0ff, 7, 10);
  S.light(15, HC - 0.4, -16, 0xe8f0ff, 7, 10);

  // ---- the count room (x 6..15, z -25..-18): the armored door stands open in its frame
  S.box(M.staffFloor, 6, -0.1, -25, 15, 0, -18 - T);
  S.box(M.staffWall, 6 - T, 0, -25, 6, HC, -18);
  S.box(M.staffWall, 15, 0, -25, 15 + T, HC, -18);
  S.box(M.staffWall, 6, 0, -25 - T, 15, HC, -25);
  S.box(M.staffWall, 6, HC, -25, 15, HC + 0.2, -18);
  S.model('story3/vault_door', 10.5, 0, -18.15, 0);
  // steel shelving along the side walls, the counting table in the middle, two pallets of strapped bundles
  S.model('story/metal_shelf', 6.4, 0, -21.6, 0, { clone: true, scale: 1.7 });
  S.model('story/metal_shelf', 14.6, 0, -21.6, Math.PI, {
    clone: true,
    scale: 1.7,
  });
  S.solid(6.0, 0, -22.5, 6.8, 1.8, -20.7);
  S.solid(14.2, 0, -22.5, 15.0, 1.8, -20.7);
  const TABLE = { x: 10.5, z: -21.9, w: 2.2, d: 1.0, h: 0.92 };
  S.round(
    M.steel,
    TABLE.x - TABLE.w / 2,
    TABLE.h - 0.05,
    TABLE.z - TABLE.d / 2,
    TABLE.x + TABLE.w / 2,
    TABLE.h,
    TABLE.z + TABLE.d / 2,
    0.01,
  );
  for (const [sx, sz] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ]) {
    const lx = TABLE.x + sx * (TABLE.w / 2 - 0.06);
    const lz = TABLE.z + sz * (TABLE.d / 2 - 0.06);
    S.cyl(M.steel, lx, (TABLE.h - 0.05) / 2, lz, 0.025, TABLE.h - 0.05);
  }
  S.solid(
    TABLE.x - TABLE.w / 2,
    0,
    TABLE.z - TABLE.d / 2,
    TABLE.x + TABLE.w / 2,
    TABLE.h,
    TABLE.z + TABLE.d / 2,
  );
  S.blob(TABLE.x, TABLE.z, TABLE.w + 0.4, TABLE.d + 0.4, 0.5);
  const pallet = (x, z) => {
    for (let i = 0; i < 5; i++) {
      S.box(
        M.wood,
        x - 0.6,
        0.1,
        z - 0.5 + i * 0.235,
        x + 0.6,
        0.13,
        z - 0.43 + i * 0.235,
        {
          collide: false,
        },
      );
    }
    for (const dx of [-0.55, 0, 0.55]) {
      S.box(M.wood, x + dx - 0.05, 0, z - 0.5, x + dx + 0.05, 0.1, z + 0.5, {
        collide: false,
      });
    }
    S.solid(x - 0.6, 0, z - 0.5, x + 0.6, 1.0, z + 0.5);
  };
  pallet(7.4, -24.2);
  pallet(13.6, -24.2);
  for (const x of [6.4, 14.6]) {
    S.box(M.cove, x - 0.1, HC - 0.05, -24, x + 0.1, HC - 0.02, -19, {
      collide: false,
    });
  }
  S.light(10.5, HC - 0.4, -21.5, 0xfff3dc, 14, 10);
  S.light(10.5, HC - 0.4, -24.0, 0xfff3dc, 6, 7);
  // the cash: banded stacks on the table and strapped bundles on the pallets (hidden as the bag fills)
  const cash = [];
  const cashAt = (id, x, y, z, yaw) => {
    cash.push(S.model(id, x, y, z, yaw, { clone: true }));
  };
  for (let i = 0; i < 5; i++) {
    for (let j = 0; j < 2; j++) {
      for (let k = 0; k < 3; k++) {
        const x = TABLE.x - 0.85 + i * 0.36;
        const z = TABLE.z - 0.2 + j * 0.3;
        cashAt(
          'mission/money_stack_20',
          x,
          TABLE.h + k * 0.042,
          z,
          (i + j) % 2 ? 0.04 : -0.03,
        );
      }
    }
  }
  cashAt('mission/cash_pile', TABLE.x + 0.75, TABLE.h, TABLE.z + 0.2, -0.3);
  for (const px of [7.4, 13.6]) {
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 5; j++) {
        for (let k = 0; k < 6; k++) {
          cashAt(
            'mission/money_stack_20',
            px - 0.36 + i * 0.36,
            0.13 + k * 0.042,
            -24.6 + j * 0.16 + 0.04,
            0,
          );
        }
      }
    }
  }

  // ---- the alarm: strobes on the walls and a red wash; the jackpot: a gold light over the ring
  const strobes = [];
  for (const [x, z, yaw] of [
    [0, 13.83, Math.PI],
    [21.83, 0, -Math.PI / 2],
    [-21.83, 6, Math.PI / 2],
    [-8, -13.83, 0],
    [8, 13.83, Math.PI],
  ]) {
    S.box(M.black, x - 0.08, 2.9, z - 0.08, x + 0.08, 3.1, z + 0.08, {
      collide: false,
    });
    strobes.push(
      S.quad(
        M.strobe,
        x,
        3.0,
        z + (yaw === Math.PI ? -0.1 : yaw === 0 ? 0.1 : 0),
        0.36,
        0.36,
        yaw,
      ),
    );
  }
  const alarmLight = S.light(0, 3.6, 0, 0xff3a2a, 0, 40);
  const jackLight = S.light(CAROUSEL.x, 2.6, CAROUSEL.z + 1.6, 0xffc24a, 0, 9);

  S.build();
  return { S, door, cash, strobes, alarmLight, jackLight, M, ring };
}

// ---------------------------------------------------------------- the mission's handle
// Build the casino for a mission run: tracked on ctx (disposed on pass / fail / quit / retry). Resolves once its
// textures and models are in (under the black of the mission start).
export async function openCasino(ctx) {
  const game = ctx.game;
  const B = build(game);
  const env = floatRoom(game, {
    site: SITE,
    box: { x0: -23, x1: 23, z0: -26, z1: 15 },
    name: CASINO_NAME,
    hour: HOUR,
    mood: { hemi: 0.1, envIntensity: 0.45, exposure: 1.3 },
  });
  env.start();
  const fx = { alarm: false, jackpot: false, t: 0 };
  const tick = (dt) => {
    fx.t += dt;
    // strobes: a hard white double flash every second; the red wash pulses
    const s = fx.t % 1;
    const on = fx.alarm && (s < 0.06 || (s > 0.14 && s < 0.2));
    B.M.strobe.opacity = on ? 1 : 0;
    // (Nov 24: 6 +- 4 was lost under the floor's 34-candela pendants; the alarm read as nothing happening)
    B.alarmLight.intensity = fx.alarm ? 90 + Math.sin(fx.t * 6) * 50 : 0;
    B.jackLight.intensity = fx.jackpot ? 14 + Math.sin(fx.t * 14) * 10 : 0;
    if (fx.jackpot)
      B.jackLight.color.setHSL(0.1 + 0.05 * Math.sin(fx.t * 3), 1, 0.6);
  };
  game.updaters.push(tick);
  ctx.track(B, () => {
    const i = game.updaters.indexOf(tick);
    if (i >= 0) game.updaters.splice(i, 1);
    env.stop();
    B.S.dispose();
  });
  await B.S.ready(9000);
  const cashObjs = (await Promise.all(B.cash)).filter(Boolean);
  const at = (x, z, heading = 0, y = 0) => ({
    x: SITE.x + x,
    y: SITE.y + y,
    z: SITE.z + z,
    heading,
  });
  return {
    root: B.S.root,
    site: SITE,
    env,
    at,
    spot: (name) => {
      const s = SPOTS[name];
      return at(s.x, s.z, s.heading);
    },
    ring: B.ring.map((r) => at(r.x, r.z, r.yaw)),
    openDoor: () => B.door.animate(1, 0.8),
    alarm(on) {
      fx.alarm = !!on;
    },
    jackpot(on) {
      fx.jackpot = !!on;
    },
    // k 0..1 of the cash still on the desk and shelves
    vaultCash(k) {
      const n = Math.ceil(cashObjs.length * k);
      cashObjs.forEach((o, i) => {
        o.visible = i < n;
      });
    },
    inside: () => env.inside(),
  };
}
