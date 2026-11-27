// The counselor's office in the women's prison (intro v2, storyboard panel 4): painted block walls, a window with blinds
// behind the counselor, filing cabinets, a framed palm print, a desk with a notebook and a mug, two chairs.
// Used by intro2.counselor1 (after the cell block walk) and intro2.counselor2 (after the robbery flashback): the same room,
// the same counselor, the same spots.
//
// Reuse from another mission (the office alone, the cell block is not built):
//
//   import { openPrisonOffice, officeShots, COUNSELOR } from '../sets/prisonOffice.js';
//   async setup(ctx) { await openPrisonOffice(ctx); }          // builds it, puts Mari in her chair, the counselor at the desk
//   steps: [{ cutscene: (ctx) => ({ id: 'x', ...officeShots(ctx), lines: [...] }) }]
//
// openPrisonOffice(ctx) tracks everything on ctx (released on pass / fail / quit; the set is disposed once nobody holds it
// and the player has left it). officeShots(ctx) gives frame + over-the-shoulder shots; build your own shots from SPOTS.
import * as THREE from 'three';
import { acquirePrisonSet, releasePrisonSet, PRISON } from './prison.js';
import { loadPerson } from '../../npc/people/lib.js';
import {
  paintedSteel,
  brushedSteel,
  blindStripes,
  floorAO,
} from './prisonLook.js';

// libswap (Nov 21): a library model, or null when ?libswap=0 (review: the code-built prop) or the file fails to load
const SWAP_OFF =
  typeof location !== 'undefined' && /[?&]libswap=0\b/.test(location.search);
const libSwapModel = (S, ...a) =>
  SWAP_OFF || globalThis.__libswapOff ? Promise.resolve(null) : S.model(...a);

// the counselor (the user's NPC 194) and how the prison staff call Mari
export const COUNSELOR = { person: 'p194', name: 'Ms. Harlow' };

// Office-local frame: origin on the floor in the middle of the room, +x toward the window (east), +z south.
// Room inside: x -2.4 .. 2.4, z -2.2 .. 2.2, drop ceiling at 2.75. Door in the west wall at z 0.55 .. 1.45.
export const OFFICE_ROOM = {
  x0: -2.4,
  x1: 2.4,
  z0: -2.2,
  z1: 2.2,
  h: 2.75,
  doorZ: 1.0,
};

// Spots in office-local meters (heading 0 faces +z, PI/2 faces +x toward the window)
export const SPOTS = {
  counselorChair: { x: 1.62, z: 0.05, heading: -Math.PI / 2 },
  // the front edge of her chair's seat (the hero's bench sit puts the root there)
  mariChair: { x: -0.32, z: -0.05, heading: Math.PI / 2 },
  // where Mari stands when she comes in (just inside the door)
  mariDoor: { x: -1.9, z: 1.0, heading: Math.PI / 2 },
  desk: { x: 0.95, z: 0 },
};

// ---------------------------------------------------------------- building (called by prison.js)
// S = the set kit (setKit.js), (ox, oz) = where the office origin sits in the set frame.
// Returns { door, anchors } (door: { open(t), group }).
export function buildOffice(S, ox, oz) {
  const R = OFFICE_ROOM;
  const H = R.h;
  const B = (m, x0, y0, z0, x1, y1, z1, o) =>
    S.box(m, ox + x0, y0, oz + z0, ox + x1, y1, oz + z1, o);
  // rounded pieces in office-local coordinates
  const Q = (m, x0, y0, z0, x1, y1, z1, r = 0.012, o) =>
    S.round(m, ox + x0, y0, oz + z0, ox + x1, y1, oz + z1, r, o);
  const M = {
    wall: S.surf(
      'cmu',
      { c: [204, 198, 180], wear: 0.45 },
      { rough: 0.85, ambient: 0x050504 },
    ),
    wallLow: S.surf(
      'cmu',
      { c: [112, 128, 116], wear: 0.55 },
      { rough: 0.8, ambient: 0x030403 },
    ),
    floor: S.surf(
      'vct',
      { c: [164, 158, 144], c2: [140, 136, 124], wear: 0.6 },
      { rough: 0.5, ambient: 0x040403 },
    ),
    ceil: S.surf(
      'dropTile',
      { c: [218, 216, 208] },
      { rough: 0.95, ambient: 0x060606 },
    ),
    trim: paintedSteel(S, 0x3a3f3c, { seed: 41, wear: 0.4, meters: 0.8 }),
    frame: brushedSteel(S, { seed: 42, meters: 0.6 }),
    slat: S.flat(0xe2ddd0, { rough: 0.55, ambient: 0x0a0a08 }),
    glass: S.glow(0xffe8c8, 0.62),
    desk: S.surf(
      'wood',
      { c: [120, 84, 54], c2: [96, 66, 42] },
      { rough: 0.42, ambient: 0x030201 },
    ),
    deskBody: paintedSteel(S, 0x3c3f42, {
      seed: 43,
      wear: 0.35,
      meters: 0.9,
      r: 0.5,
    }),
    cabinet: paintedSteel(S, 0xaaa89e, {
      seed: 44,
      wear: 0.45,
      meters: 0.9,
      r: 0.45,
    }),
    handle: brushedSteel(S, { seed: 45, meters: 0.3 }),
    mug: S.flat(0xd6cfbf, { rough: 0.25 }),
    coffee: S.flat(0x2a1708, { rough: 0.08 }),
    paper: S.flat(0xefebe2, { rough: 0.92, ambient: 0x060606 }),
    paper2: S.flat(0xe6e0cc, { rough: 0.92, ambient: 0x060606 }),
    folder: S.flat(0xc9a45c, { rough: 0.8 }),
    folderB: S.flat(0x6f8fa8, { rough: 0.8 }),
    binderR: S.flat(0x7a2a2a, { rough: 0.55 }),
    binderK: S.flat(0x22262a, { rough: 0.55 }),
    phone: S.flat(0x1c1e21, { rough: 0.35 }),
    boardWood: S.surf(
      'wood',
      { c: [150, 112, 74], c2: [126, 92, 60] },
      { rough: 0.5, ambient: 0x030201 },
    ),
    door: paintedSteel(S, 0x55655e, {
      seed: 46,
      wear: 0.5,
      meters: 1.2,
      r: 0.5,
    }),
    troffer: S.glow(0xf0f4fa, 1.6),
    housing: S.flat(0xe4e4e0, { rough: 0.5 }),
    cork: S.surf(
      'fabric',
      { c: [170, 126, 80] },
      { rough: 0.95, ambient: 0x030201 },
    ),
    lampShade: S.flat(0x2a4a38, { rough: 0.35, metal: 0.4 }),
    lampBrass: S.flat(0xb08a4a, { rough: 0.3, metal: 0.9 }),
    bulb: S.glow(0xffd9a0, 4),
  };

  // ---- shell: slab, ceiling, four walls (the west wall has the door; the east wall the window)
  B(M.floor, R.x0 - 0.2, -0.3, R.z0 - 0.2, R.x1 + 0.2, 0, R.z1 + 0.2);
  B(M.ceil, R.x0, H, R.z0, R.x1, H + 0.05, R.z1);
  B(M.trim, R.x0 - 0.2, H + 0.05, R.z0 - 0.2, R.x1 + 0.2, H + 0.35, R.z1 + 0.2);
  wallTwoTone(B, M, R.x0, R.z0 - 0.2, R.x1, R.z0, 'z', H); // north
  wallTwoTone(B, M, R.x0, R.z1, R.x1, R.z1 + 0.2, 'z', H); // south
  const dz0 = R.doorZ - 0.45;
  const dz1 = R.doorZ + 0.45;
  wallTwoTone(B, M, R.x0 - 0.2, R.z0 - 0.2, R.x0, dz0, 'x', H);
  wallTwoTone(B, M, R.x0 - 0.2, dz1, R.x0, R.z1 + 0.2, 'x', H);
  B(M.wall, R.x0 - 0.2, 2.1, dz0, R.x0, H, dz1);
  Q(M.frame, R.x0, 0, dz0 - 0.06, R.x0 + 0.03, 2.16, dz0, 0.006);
  Q(M.frame, R.x0, 0, dz1, R.x0 + 0.03, 2.16, dz1 + 0.06, 0.006);
  Q(M.frame, R.x0, 2.1, dz0 - 0.06, R.x0 + 0.03, 2.16, dz1 + 0.06, 0.006);
  // rubber base all round, and the dark band where walls meet the floor
  for (const [x0, z0, x1, z1] of [
    [R.x0, R.z0, R.x1, R.z0 + 0.012],
    [R.x0, R.z1 - 0.012, R.x1, R.z1],
    [R.x1 - 0.012, R.z0, R.x1, R.z1],
    [R.x0, R.z0, R.x0 + 0.012, dz0 - 0.06],
    [R.x0, dz1 + 0.06, R.x0 + 0.012, R.z1],
  ]) {
    Q(M.binderK, x0, 0, z0, x1, 0.1, z1, 0.004);
  }
  floorAO(S, ox + R.x0, oz + R.z0, ox + R.x1, oz + R.z0, 1, 0.45, 0.5);
  floorAO(S, ox + R.x0, oz + R.z1, ox + R.x1, oz + R.z1, -1, 0.45, 0.5);
  floorAO(S, ox + R.x1, oz + R.z0, ox + R.x1, oz + R.z1, 1, 0.45, 0.5);
  floorAO(S, ox + R.x0, oz + R.z0, ox + R.x0, oz + R.z1, -1, 0.45, 0.5);
  // east wall with the window (z -0.8 .. 0.8, sill 0.95, head 2.15)
  const wz0 = -0.8;
  const wz1 = 0.8;
  const sill = 0.95;
  const head = 2.15;
  wallTwoTone(B, M, R.x1, R.z0 - 0.2, R.x1 + 0.2, wz0, 'x', H);
  wallTwoTone(B, M, R.x1, wz1, R.x1 + 0.2, R.z1 + 0.2, 'x', H);
  B(M.wallLow, R.x1, 0, wz0, R.x1 + 0.2, sill, wz1);
  B(M.wall, R.x1, head, wz0, R.x1 + 0.2, H, wz1);
  // window: aluminum frame, the morning behind it, blinds tilted half open
  Q(
    M.frame,
    R.x1 - 0.04,
    sill - 0.04,
    wz0 - 0.04,
    R.x1 + 0.02,
    sill,
    wz1 + 0.04,
    0.008,
  );
  Q(
    M.frame,
    R.x1 - 0.04,
    head,
    wz0 - 0.04,
    R.x1 + 0.02,
    head + 0.04,
    wz1 + 0.04,
    0.008,
  );
  Q(M.frame, R.x1 - 0.04, sill, wz0 - 0.04, R.x1 + 0.02, head, wz0, 0.008);
  Q(M.frame, R.x1 - 0.04, sill, wz1, R.x1 + 0.02, head, wz1 + 0.04, 0.008);
  Q(M.frame, R.x1 + 0.08, sill, -0.02, R.x1 + 0.1, head, 0.02, 0.006);
  B(M.glass, R.x1 + 0.12, sill, wz0, R.x1 + 0.14, head, wz1, {
    collide: false,
  });
  Q(
    M.trim,
    R.x1 - 0.08,
    sill - 0.04,
    wz0 - 0.1,
    R.x1 + 0.02,
    sill,
    wz1 + 0.1,
    0.01,
  );
  for (let y = sill + 0.05; y < head - 0.02; y += 0.048) {
    S.rbox(M.slat, ox + R.x1 - 0.07, y, oz, 0.003, 0.044, wz1 - wz0 - 0.02, 0, {
      roll: 0.55,
    });
  }
  Q(
    M.slat,
    R.x1 - 0.1,
    head - 0.06,
    wz0 - 0.02,
    R.x1 - 0.04,
    head,
    wz1 + 0.02,
    0.01,
  );
  for (const z of [-0.45, 0.45]) {
    B(
      M.slat,
      R.x1 - 0.075,
      sill + 0.02,
      z - 0.004,
      R.x1 - 0.07,
      head - 0.06,
      z + 0.004,
      {
        collide: false,
      },
    );
  }
  S.cyl(M.slat, ox + R.x1 - 0.09, 1.3, oz + wz1 - 0.06, 0.004, 0.8, { seg: 6 }); // the wand
  // morning light through the blinds: stripes on the floor in front of the window and across the desk
  const sx = ox + R.x1;
  blindStripes(
    S,
    [
      [sx - 0.05, 0.004, oz + wz0 + 0.05],
      [sx - 0.05, 0.004, oz + wz1 - 0.05],
      [sx - 1.45, 0.004, oz + wz1 + 0.35],
      [sx - 1.45, 0.004, oz + wz0 + 0.35],
    ],
    { opacity: 0.28 },
  );
  blindStripes(
    S,
    [
      [ox + 1.35, 0.7565, oz - 0.75],
      [ox + 1.35, 0.7565, oz + 0.75],
      [ox + 0.55, 0.7565, oz + 0.95],
      [ox + 0.55, 0.7565, oz - 0.55],
    ],
    { opacity: 0.18, bands: 10 },
  );

  // ---- lights: the window (soft morning daylight), a warm desk lamp on her face, the troffers low
  // the window behind her: a warm rim on her hair and shoulders, the room's daylight
  S.light(ox + R.x1 - 0.35, 1.95, oz + 0.35, 0xffdcb0, 3.2, 4.5);
  // her key: daylight bounced off the pale wall in front of the desk (high, from the side, so faces keep some shape)
  S.light(ox + 0.95, 1.85, oz - 0.85, 0xfff1df, 2.2, 3.4);
  // Mari's key: the window light across the desk onto her face, from her right (a side key, not flat front light)
  S.light(ox + 0.25, 1.5, oz + 1.0, 0xffe6c8, 2.0, 2.6);
  // her rim: the cool corridor light through the door's glass behind her, separating her hair and shoulders from
  // the dark door in the reverse shots
  S.light(ox + R.x0 + 0.45, 1.75, oz + 0.55, 0xa9c4e6, 1.3, 2.2);
  for (const [x, z] of [
    [-0.9, 0],
    [1.2, 0],
  ]) {
    B(M.housing, x - 0.62, H - 0.02, z - 0.31, x + 0.62, H, z + 0.31, {
      collide: false,
    });
    Q(
      M.troffer,
      x - 0.58,
      H - 0.03,
      z - 0.27,
      x + 0.58,
      H - 0.018,
      z + 0.27,
      0.005,
    );
  }
  S.light(ox - 0.9, H - 0.45, oz, 0xeef2ff, 1.4, 5);

  // ---- the desk (top at 0.75): a wood top with a rounded edge on a steel body, drawers on her side
  const dx = SPOTS.desk.x;
  Q(M.desk, dx - 0.42, 0.715, -0.82, dx + 0.42, 0.75, 0.82, 0.012, {
    collide: true,
  });
  Q(M.deskBody, dx - 0.39, 0.02, -0.79, dx + 0.37, 0.715, -0.75, 0.01, {
    collide: true,
  });
  Q(M.deskBody, dx - 0.39, 0.02, 0.75, dx + 0.37, 0.715, 0.79, 0.01, {
    collide: true,
  });
  Q(M.deskBody, dx - 0.37, 0.25, -0.75, dx - 0.34, 0.71, 0.75, 0.008);
  // the modesty panel's pressed frame, brushed kick plates on the legs, a rubber edge under the top
  for (const [y0, y1] of [
    [0.25, 0.28],
    [0.67, 0.7],
  ]) {
    Q(M.trim, dx - 0.382, y0, -0.74, dx - 0.366, y1, 0.74, 0.006);
  }
  for (const z of [-0.74, 0.71])
    Q(M.trim, dx - 0.382, 0.28, z, dx - 0.366, 0.67, z + 0.03, 0.006);
  for (const z of [-0.79, 0.75])
    Q(M.handle, dx - 0.394, 0.02, z - 0.005, dx + 0.374, 0.1, z + 0.045, 0.008);
  Q(M.binderK, dx - 0.425, 0.708, -0.825, dx + 0.425, 0.72, 0.825, 0.006);
  Q(M.deskBody, dx - 0.02, 0.02, 0.3, dx + 0.37, 0.71, 0.75, 0.012);
  for (const [y0, y1] of [
    [0.04, 0.3],
    [0.32, 0.5],
    [0.52, 0.69],
  ]) {
    Q(M.deskBody, dx + 0.365, y0, 0.33, dx + 0.38, y1, 0.72, 0.006);
    S.tube(
      M.handle,
      [
        [ox + dx + 0.38, y1 - 0.05, oz + 0.46],
        [ox + dx + 0.405, y1 - 0.05, oz + 0.47],
        [ox + dx + 0.405, y1 - 0.05, oz + 0.58],
        [ox + dx + 0.38, y1 - 0.05, oz + 0.59],
      ],
      0.006,
    );
  }
  for (const z of [-0.77, 0.77])
    S.cyl(M.binderK, ox + dx - 0.38, 0.01, oz + z, 0.02, 0.02, { seg: 10 });
  S.blob(ox + dx, oz, 1.2, 1.9, 0.5);
  deskThings(S, M, ox, oz, dx);

  // ---- chairs: her leather office chair (the user's model), Mari's molded plastic visitor chair
  const cc = SPOTS.counselorChair;
  S.model('office_chair', ox + cc.x + 0.1, 0, oz + cc.z, -Math.PI / 2);
  S.solid(
    ox + cc.x - 0.2,
    0,
    oz + cc.z - 0.32,
    ox + cc.x + 0.42,
    0.48,
    oz + cc.z + 0.32,
  );
  S.blob(ox + cc.x + 0.1, oz + cc.z, 0.8, 0.8, 0.5);
  // Mari's visitor chair: the same padded office chair (the user's model), turned to the desk
  S.model(
    'office_chair',
    ox + SPOTS.mariChair.x - 0.12,
    0,
    oz + SPOTS.mariChair.z,
    Math.PI / 2,
  );
  S.blob(ox + SPOTS.mariChair.x - 0.23, oz + SPOTS.mariChair.z, 0.7, 0.7, 0.45);

  // ---- filing cabinets in the north-east corner, a plant and binders on top
  // Nov 21 inbox: the user's four-drawer cabinet (filing-cabinet-16mb.zip -> story/filing_cab4.glb, 0.57 x 0.74 x 1.32 m)
  // fitted to the 0.48 x 0.66 m slots, solid as before; ?libswap=0 = the code-built cabinets
  if (SWAP_OFF || globalThis.__libswapOff) codeCabinets();
  else
    for (const x of [1.0, 1.52]) {
      S.model('filing_cab4', ox + x, 0.01, oz + R.z0 + 0.335, 0, {
        clone: true,
        stretch: [0.48 / 0.569, 1, 0.66 / 0.742],
      });
      S.solid(
        ox + x - 0.24,
        0,
        oz + R.z0 + 0.005,
        ox + x + 0.24,
        1.32,
        oz + R.z0 + 0.665,
      );
      S.blob(ox + x, oz + R.z0 + 0.33, 0.62, 0.8, 0.5);
    }
  function codeCabinets() {
    for (const [i, x] of [1.0, 1.52].entries()) {
      Q(
        M.cabinet,
        x - 0.24,
        0.01,
        R.z0 + 0.005,
        x + 0.24,
        1.32,
        R.z0 + 0.66,
        0.015,
        {
          collide: true,
        },
      );
      for (let d = 0; d < 4; d++) {
        const y = 0.06 + d * 0.315;
        Q(
          M.cabinet,
          x - 0.225,
          y,
          R.z0 + 0.655,
          x + 0.225,
          y + 0.29,
          R.z0 + 0.675,
          0.008,
        );
        S.tube(
          M.handle,
          [
            [ox + x - 0.08, y + 0.2, oz + R.z0 + 0.675],
            [ox + x - 0.07, y + 0.2, oz + R.z0 + 0.7],
            [ox + x + 0.07, y + 0.2, oz + R.z0 + 0.7],
            [ox + x + 0.08, y + 0.2, oz + R.z0 + 0.675],
          ],
          0.006,
        );
        Q(
          M.handle,
          x - 0.035,
          y + 0.235,
          R.z0 + 0.674,
          x + 0.035,
          y + 0.265,
          R.z0 + 0.68,
          0.003,
        );
        Q(
          i ? M.paper : M.paper2,
          x - 0.03,
          y + 0.24,
          R.z0 + 0.676,
          x + 0.03,
          y + 0.26,
          R.z0 + 0.681,
          0.001,
        );
      }
      S.blob(ox + x, oz + R.z0 + 0.33, 0.62, 0.8, 0.5);
    }
  }
  // the user's snake plant (scan) on the cabinet
  S.model('keys/plants/snake_pot', ox + 1.55, 1.32, oz + R.z0 + 0.3, 0.4);
  for (let k = 0; k < 4; k++) {
    const m = [M.binderR, M.binderK, M.folderB, M.binderR][k];
    Q(
      m,
      0.8 + k * 0.075,
      1.32,
      R.z0 + 0.12,
      0.865 + k * 0.075,
      1.61,
      R.z0 + 0.42,
      0.008,
    );
  }
  // the water cooler (the user's model) in the south-west corner
  S.model('water_cooler', ox + R.x0 + 0.55, 0, oz + R.z1 - 0.2, 0);
  S.solid(
    ox + R.x0 + 0.3,
    0,
    oz + R.z1 - 0.38,
    ox + R.x0 + 0.8,
    1.12,
    oz + R.z1,
  );
  S.blob(ox + R.x0 + 0.55, oz + R.z1 - 0.2, 0.6, 0.5, 0.5);

  // ---- the framed palm print (east wall, beside the window) and a calendar
  const palm = S.picture(256, 320, drawPalmPrint, { ambient: 0x080808 });
  Q(M.binderK, R.x1 - 0.035, 1.22, 1.18, R.x1, 1.98, 1.8, 0.008);
  S.quad(palm, ox + R.x1 - 0.037, 1.6, oz + 1.49, 0.52, 0.66, -Math.PI / 2);
  const cal = S.picture(256, 320, drawCalendar, { ambient: 0x060606 });
  S.quad(cal, ox + R.x1 - 0.01, 1.55, oz - 1.55, 0.34, 0.44, -Math.PI / 2);

  // ---- the west wall: bulletin board and a clock (the background of the reverse shot), a bookshelf
  Q(M.boardWood, R.x0, 1.05, -1.55, R.x0 + 0.03, 1.85, -0.15, 0.008);
  B(M.cork, R.x0 + 0.03, 1.08, -1.52, R.x0 + 0.035, 1.82, -0.18, {
    collide: false,
  });
  const notes = S.picture(512, 288, drawBoardNotes);
  S.quad(notes, ox + R.x0 + 0.04, 1.45, oz - 0.85, 1.3, 0.72, Math.PI / 2);
  // libswap (Nov 21): the user's wall clock (Wall Clock 1 with its hands as their own parts, story/wall_clock_parts.glb) with
  // the hands turned to ten past six; the painted code clock only if the file does not load
  libSwapModel(
    S,
    'wall_clock_parts',
    ox + R.x0 + 0.024,
    2.3 - 0.16,
    oz - 0.6,
    Math.PI / 2,
    { onLoad: (g) => setClockHands(g, 6, 10) },
  ).then((g) => {
    if (g) return;
    const clock = S.picture(128, 128, drawClock, { transparent: true });
    const ring = new THREE.Mesh(
      new THREE.CylinderGeometry(0.17, 0.17, 0.03, 32).rotateZ(Math.PI / 2),
      M.binderK,
    );
    ring.position.set(ox + R.x0 + 0.02, 2.3, oz - 0.6);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.32), clock);
    face.position.set(ox + R.x0 + 0.037, 2.3, oz - 0.6);
    face.rotation.y = Math.PI / 2;
    S.add(ring);
    S.add(face);
  });
  // the user's grey metal stock shelf under the board, case binders standing on top
  S.model('metal_shelf', ox + R.x0 + 0.15, 0, oz - 1.0, 0);
  S.solid(ox + R.x0, 0, oz - 1.5, ox + R.x0 + 0.3, 1.0, oz - 0.5);
  for (let k = 0; k < 7; k++) {
    const m = [M.folder, M.binderR, M.folderB, M.binderK][k % 4];
    const z0 = -1.42 + k * 0.075 + (k > 3 ? 0.06 : 0);
    Q(
      m,
      R.x0 + 0.04,
      1.0,
      z0,
      R.x0 + 0.27,
      1.27 + (k % 3) * 0.02,
      z0 + 0.062,
      0.006,
    );
  }
  S.blob(ox + R.x0 + 0.16, oz - 1.0, 0.5, 1.3, 0.45);

  // ---- the door: wood with a narrow window, swings into the room (hinge on the north jamb)
  const door = makeDoor(S, M, ox + R.x0, oz + dz0, oz + dz1);

  return { door };
}

// a block wall from (xa, za) to (xb, zb) (one of them thin), the lower 1.1 m in the darker band color
function wallTwoTone(B, M, xa, za, xb, zb, axis, H) {
  B(M.wallLow, xa, 0, za, xb, 1.1, zb);
  B(M.wall, xa, 1.1, za, xb, H, zb);
  // the chair rail between the two paints, 12 mm proud on the room side (the room is around the origin)
  const t = 0.012;
  if (axis === 'z') {
    const inner = Math.abs(za) < Math.abs(zb) ? za : zb;
    const dir = inner < 0 ? 1 : -1;
    B(
      M.trim,
      xa,
      1.08,
      Math.min(inner, inner + dir * t),
      xb,
      1.12,
      Math.max(inner, inner + dir * t),
      {
        collide: false,
      },
    );
  } else {
    const inner = Math.abs(xa) < Math.abs(xb) ? xa : xb;
    const dir = inner < 0 ? 1 : -1;
    B(
      M.trim,
      Math.min(inner, inner + dir * t),
      1.08,
      za,
      Math.max(inner, inner + dir * t),
      1.12,
      zb,
      {
        collide: false,
      },
    );
  }
}

function deskThings(S, M, ox, oz, dx) {
  const top = 0.75;
  const X = ox + dx;
  // the open notebook in front of the counselor on a blue cover, a pen beside it
  const page = S.picture(512, 360, drawNotebook, { ambient: 0x0a0a0a });
  S.round(
    M.folderB,
    X + 0.02,
    top,
    oz - 0.16,
    X + 0.3,
    top + 0.008,
    oz + 0.24,
    0.003,
  );
  S.quad(
    page,
    X + 0.16,
    top + 0.0095,
    oz + 0.04,
    0.39,
    0.27,
    Math.PI / 2,
    -Math.PI / 2,
  );
  S.tube(
    M.binderK,
    [
      [X + 0.1, top + 0.01, oz + 0.28],
      [X + 0.14, top + 0.01, oz + 0.41],
    ],
    0.0045,
  );
  S.tube(
    M.lampBrass,
    [
      [X + 0.098, top + 0.01, oz + 0.274],
      [X + 0.1, top + 0.01, oz + 0.282],
    ],
    0.0048,
  );
  // the mug, with coffee and a ring stain
  S.lathe(
    M.mug,
    X - 0.22,
    top,
    oz + 0.42,
    [
      [0.001, 0],
      [0.036, 0],
      [0.041, 0.006],
      [0.043, 0.1],
      [0.039, 0.1],
      [0.037, 0.01],
      [0.001, 0.01],
    ],
    { seg: 28 },
  );
  S.lathe(
    M.coffee,
    X - 0.22,
    top + 0.082,
    oz + 0.42,
    [
      [0.001, 0],
      [0.038, 0],
    ],
    { seg: 24 },
  );
  S.torus(M.mug, X - 0.22, top + 0.055, oz + 0.42 + 0.052, 0.026, 0.006, {
    yaw: Math.PI / 2,
    arc: Math.PI,
    pitch: 0,
  });
  // a case file with loose pages, slightly askew
  S.round(
    M.folder,
    X - 0.24,
    top,
    oz - 0.66,
    X + 0.02,
    top + 0.012,
    oz - 0.3,
    0.004,
    {
      yaw: 0.06,
    },
  );
  S.round(
    M.paper,
    X - 0.23,
    top + 0.012,
    oz - 0.64,
    X + 0.0,
    top + 0.015,
    oz - 0.32,
    0.002,
    {
      yaw: 0.1,
    },
  );
  S.round(
    M.paper2,
    X - 0.22,
    top + 0.015,
    oz - 0.63,
    X + 0.01,
    top + 0.018,
    oz - 0.33,
    0.002,
    {
      yaw: -0.05,
    },
  );
  // the desk phone: the user's gray keypad office phone (Nov 21 inbox office-phone.zip -> story/desk_phone.glb, 0.24 m)
  // facing the counselor's chair, its cord off the back; ?libswap=0 = the code-built phone
  if (SWAP_OFF || globalThis.__libswapOff) codePhone();
  else
    S.model('desk_phone', X + 0.22, top, oz + 0.6, Math.PI / 2 - 0.35, {
      clone: true,
    });
  function codePhone() {
    S.round(
      M.phone,
      X + 0.12,
      top,
      oz + 0.5,
      X + 0.32,
      top + 0.05,
      oz + 0.7,
      0.02,
      { yaw: 0.35 },
    );
    S.round(
      M.phone,
      X + 0.14,
      top + 0.05,
      oz + 0.52,
      X + 0.19,
      top + 0.08,
      oz + 0.68,
      0.014,
      {
        yaw: 0.35,
      },
    );
    S.tube(
      M.phone,
      [
        [X + 0.16, top + 0.05, oz + 0.5],
        [X + 0.05, top + 0.004, oz + 0.45],
        [X - 0.02, top + 0.004, oz + 0.55],
        [X + 0.06, top + 0.004, oz + 0.62],
      ],
      0.004,
    );
  }
  // a brass-and-green banker's lamp at the far corner: the warm light on her face
  const lx = X + 0.34;
  const lz = oz - 0.72;
  S.lathe(
    M.lampBrass,
    lx,
    top,
    lz,
    [
      [0.001, 0],
      [0.075, 0],
      [0.08, 0.012],
      [0.06, 0.025],
      [0.014, 0.03],
      [0.012, 0.3],
      [0.001, 0.3],
    ],
    { seg: 24 },
  );
  S.lathe(
    M.lampShade,
    lx - 0.04,
    top + 0.3,
    lz,
    [
      [0.001, 0.06],
      [0.05, 0.055],
      [0.12, 0.0],
      [0.115, -0.004],
      [0.045, 0.048],
      [0.001, 0.052],
    ],
    { seg: 32, scaleX: 0.55 },
  );
  S.lathe(
    M.bulb,
    lx - 0.04,
    top + 0.27,
    lz,
    [
      [0.001, 0],
      [0.07, 0],
      [0.001, 0.02],
    ],
    { seg: 20, scaleX: 0.5 },
  );
  S.light(lx - 0.16, top + 0.2, lz + 0.1, 0xffb874, 1.4, 2.2);
  S.blob(lx, lz, 0.3, 0.3, 0.45, top + 0.002);
}

// the office door: a group that swings about its hinge (north jamb); its collider follows open(t)
function makeDoor(S, M, x, z0, z1) {
  return S.swingDoor({
    hingeX: x + 0.03,
    hingeZ: z0,
    width: z1 - z0,
    height: 2.1,
    thick: 0.045,
    material: M.door,
    trim: M.handle,
    window: M.glass,
    openYaw: 1.45,
  });
}

// ---------------------------------------------------------------- canvas art (original)
function drawPalmPrint(g, w, h) {
  // a faded sunset print with two palms, in a white mat
  g.fillStyle = '#f2efe6';
  g.fillRect(0, 0, w, h);
  const ix = 26;
  const iy = 30;
  const iw = w - 52;
  const ih = h - 60;
  const sky = g.createLinearGradient(0, iy, 0, iy + ih);
  sky.addColorStop(0, '#f6c98a');
  sky.addColorStop(0.45, '#f29b74');
  sky.addColorStop(0.7, '#c86d7e');
  sky.addColorStop(1, '#4a5c7a');
  g.fillStyle = sky;
  g.fillRect(ix, iy, iw, ih);
  g.fillStyle = 'rgba(255,236,190,0.9)';
  g.beginPath();
  g.arc(ix + iw * 0.62, iy + ih * 0.58, 22, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#35465e';
  g.fillRect(ix, iy + ih * 0.72, iw, ih * 0.28);
  g.fillStyle = 'rgba(255,220,170,0.35)';
  for (let i = 0; i < 6; i++)
    g.fillRect(ix + iw * 0.55, iy + ih * (0.75 + i * 0.03), 40 - i * 5, 2);
  palm(g, ix + iw * 0.28, iy + ih * 0.78, 0.9, -0.15);
  palm(g, ix + iw * 0.4, iy + ih * 0.8, 0.65, 0.1);
  g.strokeStyle = '#2b2b2b';
  g.lineWidth = 2;
  g.strokeRect(ix, iy, iw, ih);
}

function palm(g, x, y, s, lean) {
  g.strokeStyle = '#1e1a20';
  g.lineWidth = 6 * s;
  g.beginPath();
  g.moveTo(x, y);
  const tx = x + lean * 120 * s + 14 * s;
  const ty = y - 150 * s;
  g.quadraticCurveTo(x + 30 * s, y - 80 * s, tx, ty);
  g.stroke();
  g.lineWidth = 3 * s;
  for (let i = 0; i < 9; i++) {
    const a = -Math.PI + (i / 8) * Math.PI + (i % 2) * 0.12;
    const len = (55 + (i % 3) * 10) * s;
    g.beginPath();
    g.moveTo(tx, ty);
    g.quadraticCurveTo(
      tx + Math.cos(a) * len * 0.6,
      ty + Math.sin(a) * len * 0.4 - 12 * s,
      tx + Math.cos(a) * len,
      ty + Math.sin(a) * len * 0.5 + 18 * s,
    );
    g.stroke();
  }
}

function drawNotebook(g, w, h) {
  g.fillStyle = '#f4f1e8';
  g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(80,120,190,0.45)';
  g.lineWidth = 1;
  for (let y = 40; y < h; y += 18) {
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(w, y);
    g.stroke();
  }
  g.strokeStyle = 'rgba(200,60,60,0.5)';
  g.beginPath();
  g.moveTo(40, 0);
  g.lineTo(40, h);
  g.moveTo(w / 2 + 40, 0);
  g.lineTo(w / 2 + 40, h);
  g.stroke();
  // the spine
  g.fillStyle = 'rgba(0,0,0,0.12)';
  g.fillRect(w / 2 - 3, 0, 6, h);
  // handwriting scribbles on the left page
  g.strokeStyle = 'rgba(30,40,90,0.8)';
  g.lineWidth = 1.4;
  let seed = 7;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (let row = 0; row < 11; row++) {
    const y = 36 + row * 18;
    let x = 48;
    const end = w / 2 - 20 - rnd() * 60;
    g.beginPath();
    g.moveTo(x, y);
    while (x < end) {
      const nx = x + 4 + rnd() * 6;
      g.lineTo(nx, y - 3 - rnd() * 6);
      x = nx;
      g.lineTo(x + 2, y);
      if (rnd() < 0.12) {
        x += 8;
        g.moveTo(x, y);
      }
    }
    g.stroke();
  }
}

function drawCalendar(g, w, h) {
  g.fillStyle = '#fbfaf6';
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#3b6e8f';
  g.fillRect(0, 0, w, 90);
  g.fillStyle = '#fff';
  g.font = 'bold 34px sans-serif';
  g.fillText('NOVEMBER', 24, 58);
  g.strokeStyle = '#c9c6bd';
  for (let r = 0; r < 6; r++) {
    for (let c = 0; c < 7; c++) {
      g.strokeRect(10 + c * 34, 104 + r * 34, 34, 34);
    }
  }
  g.fillStyle = '#c0392b';
  g.font = 'bold 18px sans-serif';
  g.fillText('X', 22, 128);
  g.fillText('X', 56, 128);
  g.fillText('X', 90, 128);
}

function drawBoardNotes(g, w, h) {
  g.clearRect(0, 0, w, h);
  const notes = [
    [20, 18, 120, 150, '#f7f3e8', 'VISITATION'],
    [160, 30, 110, 130, '#fff6a8', ''],
    [290, 14, 140, 170, '#eef3f8', 'GED CLASSES'],
    [40, 180, 150, 90, '#f7f3e8', 'REENTRY'],
    [220, 190, 100, 80, '#ffd7c2', ''],
    [350, 200, 140, 80, '#eef3f8', 'WORK RELEASE'],
  ];
  for (const [x, y, nw, nh, c, title] of notes) {
    g.fillStyle = 'rgba(0,0,0,0.25)';
    g.fillRect(x + 3, y + 4, nw, nh);
    g.fillStyle = c;
    g.fillRect(x, y, nw, nh);
    g.fillStyle = '#333';
    g.font = 'bold 13px sans-serif';
    if (title) g.fillText(title, x + 8, y + 20);
    g.fillStyle = 'rgba(40,40,40,0.5)';
    for (let k = 0; k < 6; k++)
      g.fillRect(x + 8, y + 32 + k * 10, nw - 16 - (k % 3) * 14, 3);
    g.fillStyle = '#c0392b';
    g.beginPath();
    g.arc(x + nw / 2, y + 6, 4, 0, Math.PI * 2);
    g.fill();
  }
}

// Wall Clock 1's hands as converted (wall_clock_parts.glb, clock frame: face toward +z, center 0.16 m up) point at about
// 10:09:28; turn them about the center to h:m (+angle = counterclockwise seen from the front)
function setClockHands(g, h, m) {
  const C = new THREE.Vector3(0, 0.16, 0),
    Z = new THREE.Vector3(0, 0, 1),
    now = {
      wall_clock_hours_hand: 306.8,
      wall_clock_minute_hand: 57.0,
    },
    want = {
      wall_clock_hours_hand: ((h % 12) + m / 60) * 30,
      wall_clock_minute_hand: m * 6,
    };
  g.traverse((o) => {
    const k = o.name.replace(/\.\d+$/, '');
    if (!(k in now)) return;
    const a = ((now[k] - want[k]) * Math.PI) / 180;
    o.rotation.z = a;
    o.position.copy(C).sub(C.clone().applyAxisAngle(Z, a));
  });
}

function drawClock(g, w, h) {
  const r = w / 2 - 4;
  g.clearRect(0, 0, w, h);
  g.fillStyle = '#222';
  g.beginPath();
  g.arc(w / 2, h / 2, r + 3, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#f6f4ee';
  g.beginPath();
  g.arc(w / 2, h / 2, r - 2, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = '#222';
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    g.lineWidth = i % 3 ? 2 : 4;
    g.beginPath();
    g.moveTo(w / 2 + Math.sin(a) * (r - 12), h / 2 - Math.cos(a) * (r - 12));
    g.lineTo(w / 2 + Math.sin(a) * (r - 4), h / 2 - Math.cos(a) * (r - 4));
    g.stroke();
  }
  // ten past six in the morning
  hand(g, w, h, (6 + 10 / 60) / 12, r * 0.5, 5);
  hand(g, w, h, 10 / 60, r * 0.75, 3);
}

function hand(g, w, h, turn, len, width) {
  const a = turn * Math.PI * 2;
  g.lineWidth = width;
  g.beginPath();
  g.moveTo(w / 2, h / 2);
  g.lineTo(w / 2 + Math.sin(a) * len, h / 2 - Math.cos(a) * len);
  g.stroke();
}

// ---------------------------------------------------------------- mission helpers
// Office-local -> world point
export function officeWorld(x, z, y = 0) {
  return {
    x: PRISON.site.x + PRISON.office.x + x,
    y: PRISON.site.y + y,
    z: PRISON.site.z + PRISON.office.z + z,
  };
}

// a spot in SPOTS as a world { x, y, z, heading }
export function officeSpot(name) {
  const s = SPOTS[name];
  return { ...officeWorld(s.x, s.z), heading: s.heading };
}

// The cutscene frame for the office: local [right, up, forward] arrays with the frame facing the window (+x), origin in
// the middle of the room on the floor. In this frame (right = +z of the office) Mari sits at [-0.05, 0, -0.42] and the counselor at [0.05, 0, 1.62].
export function officeFrame() {
  const o = officeWorld(0, 0);
  return { x: o.x, y: o.y, z: o.z, heading: Math.PI / 2 };
}

// Build (or reuse) the office, seat the counselor at her desk and put Mari in her chair. Everything is released on the
// mission's cleanup. Returns { counselor } (the staged actor; also ctx.h.counselor).
export async function openPrisonOffice(ctx, opts = {}) {
  const { game } = ctx;
  const set = await acquirePrisonSet(game, opts.mode || 'office');
  ctx.track(set, () => releasePrisonSet(game, set));
  const c = officeSpot('counselorChair');
  // the crowd system frees people nobody uses, so the counselor loaded at the mission start may be gone again by now:
  // load her right before she is placed (instant when she is still in), never a stand-in from the street crowd
  await Promise.race([
    loadPerson(COUNSELOR.person).catch(() => null),
    new Promise((resolve) => setTimeout(resolve, 30000)),
  ]);
  const counselor = ctx.spawnActor('counselor', {
    person: COUNSELOR.person,
    at: c,
    pose: 'sit',
  });
  if (counselor && counselor.character?.personMeta?.id !== COUNSELOR.person) {
    swapWhenLoaded(ctx, counselor, c);
  }
  if (opts.seatMari !== false) {
    await set.seatPlayer(ctx, officeSpot('mariChair'));
  }
  return { counselor, set };
}

// A stand-in counselor (her model was not in yet) is replaced by the real one as soon as it is
function swapWhenLoaded(ctx, standIn, at) {
  loadPerson(COUNSELOR.person)
    .then(() => {
      if (ctx.h.counselor !== standIn) return;
      standIn.remove();
      ctx.spawnActor('counselor', {
        person: COUNSELOR.person,
        at,
        pose: 'sit',
      });
    })
    .catch(() => {});
}

// Frame and over-the-shoulder shots for an office conversation (the storyboard's panel 4). `lines` is up to you.
export function officeShots() {
  return {
    frame: officeFrame(),
    shots: [
      // establishing: from the door corner, both at the desk, the window and blinds behind the counselor
      {
        dur: 4.5,
        mm: 28,
        from: { pos: [1.9, 1.75, -1.9], look: [-0.1, 1.05, 0.9] },
        to: { pos: [1.6, 1.7, -1.6] },
      },
      // over Mari's right shoulder onto the counselor: Mari's head and shoulder soft in the left of the frame, the
      // counselor sharp against the blinds
      {
        dur: 5,
        mm: 40,
        from: { pos: [0.21, 1.34, -1.08], look: [0.0, 1.2, 1.66] },
        to: { pos: [0.19, 1.33, -1.0] },
        focus: [0.02, 1.22, 1.66],
        aperture: 2.0,
      },
      // reverse: over the counselor's right shoulder onto Mari, the bulletin board behind her
      {
        dur: 5,
        mm: 40,
        from: { pos: [-0.27, 1.34, 2.22], look: [-0.04, 1.16, -0.45] },
        to: { pos: [-0.25, 1.34, 2.16] },
        focus: [-0.05, 1.18, -0.45],
        aperture: 2.0,
      },
    ],
  };
}
