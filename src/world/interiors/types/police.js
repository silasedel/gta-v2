// Store type: a walk-in police precinct (TODO 21, "police station and jail interiors"). Claims only the lots in
// PRECINCT_LOTS: the storefront next to each Miami-core station site of src/gameplay/police/stations.js. The street door
// opens on a public lobby (benches, a front desk behind glass, the department seal, wanted posters); a staff door at the
// side of the desk leads back to the holding block: a corridor along one wall, the cells along the back (their bars,
// bunks and cell doors are built by src/gameplay/police/walkInJail.js with the prison set kit, so a jailed player can
// open or lose a door at run time), and a steel back door to the police lot.
// The jail reads `store.precinct` (store-local points) once the interior is built.
import { registerStoreType } from '../registry.js';
import { cut } from '../plan.js';
import { clamp } from '../kit/util.js';
import { text } from '../kit/atlas.js';
import {
  family,
  trashCan,
  cctvDome,
  exitSign,
  floorMat,
} from '../fixtures/retail.js';
import { officeDesk, wallClock, lockers } from '../fixtures/backroom.js';
import { waitingChairs } from '../fixtures/specialty.js';
import { plantPot } from '../fixtures/dining.js';
import { pottedPalm } from '../fixtures/venue.js';
import { libModel } from '../kit/models.js';

// storefront ids (spots.json) next to the station sites, with the precinct's name (callsign in stations.js)
export const PRECINCT_LOTS = {
  2135: { name: 'Southline PD Headquarters', callsign: 'Harbor' },
  1108: { name: 'Beach District Station', callsign: 'Coral' },
  4078: { name: 'Brickell Substation', callsign: 'Ledger' },
  324: { name: 'Edgewater Substation', callsign: 'Mural' },
  2159: { name: 'Little Havana Station', callsign: 'Domino' },
  119: { name: 'Gardens Station', callsign: 'Stadium' },
};

const NAVY = '#1c2a44';
const GOLD = '#c9a646';
const INK = '#14161a';

// a printed panel with lines of text, drawn once into the store's atlas
function panel(ctx, key, wpx, hpx, lines, bg) {
  return ctx.prints.make(
    key,
    wpx,
    hpx,
    (g, w, h) => {
      g.fillStyle = bg;
      g.fillRect(0, 0, w, h);
      const n = lines.length;
      for (let i = 0; i < n; i++) {
        const ln = lines[i];
        text(
          g,
          ln.t,
          w * 0.06,
          (h * (0.1 + (i * 0.8) / n)) | 0,
          w * 0.88,
          (h * 0.8) / n - h * 0.05,
          {
            role: ln.role || 'block',
            color: ln.c || '#fff',
            upper: true,
          },
        );
      }
    },
    { lit: true },
  );
}

registerStoreType({
  type: 'police',
  label: 'Police precinct',
  kinds: [],
  minSize: { w: 6, d: 8 },
  variants: 1,
  match(sf) {
    return PRECINCT_LOTS[sf.id] ? 1 : 0;
  },
  // deep enough for a lobby and a holding block behind it
  depth(sf, { room }) {
    return clamp(room, 15, 19);
  },
  profile(base, { sf }) {
    return {
      name: PRECINCT_LOTS[sf.id]?.name || 'Southline Police',
      tier: 'mid',
      wear: 0.45,
      accent: NAVY,
      lamp: 'coolwhite',
      hours: [0, 24],
      open24: true,
      floor: [
        'terrazzo',
        { c: [176, 172, 162], c2: [120, 118, 112], probe: 0.3 },
      ],
      ceil: { type: 'drop' },
      wall: {
        surf: ['paint', { c: [208, 212, 214] }],
        wainscot: { h: 1.15, surf: ['paint', { c: [38, 52, 78] }] },
        base: '#1a2130',
        band: { y: 1.15, h: 0.06, c: GOLD },
      },
      facade: { style: 'block' },
      lore: { story: 'The desk sergeant has seen everything twice.' },
    };
  },
  plan(P) {
    // lobby at the street, the holding block behind; the block is one open room (corridor + cells built at run time)
    const lobbyD = clamp(P.D * 0.38, 5, 6.5);
    const [block, lobby] = cut(P.lot, 'back', P.D - lobbyD);
    P.room('lobby', 'sales', lobby, { h: Math.min(3.1, P.H - 0.3) });
    P.room('block', 'stock', block, {
      h: 2.9,
      floor: ['concrete', { c: [132, 130, 124] }],
      wall: { surf: ['cmu', { c: [196, 198, 190] }], base: '#3a3f48' },
      ceil: { type: 'open', c: [84, 86, 90] },
    });
    // the staff door beside the desk (left end), the steel back door to the lot
    P.door('lobby', 'block', { kind: 'hinged', w: 1.0, at: 0.12, staff: true });
    P.door('block', 'outside:back', {
      kind: 'hinged',
      w: 1.0,
      at: 0.15,
      sign: false,
    });
    P.storefront({
      style: 'block',
      door: { kind: 'double', w: P.doorW, x: P.doorX },
      bulkhead: 0.7,
      bars: false,
    });
  },
  *fixtures(ctx) {
    const { G, M, plan: P } = ctx;
    const L = P.get('lobby');
    const B = P.get('block');
    family(ctx, 'black');
    const ch = L.ceilY;
    // ---- the front desk: a long counter across the lobby's back half, glass above, the staff door at its left end
    const dz = L.z0 + clamp(L.d * 0.35, 1.6, 2.2);
    const x0 = L.x0 + 1.25;
    const x1 = L.x1;
    const cx = (x0 + x1) / 2;
    const wood = M.surf('laminate', { c: [52, 60, 78], wear: 0.4 });
    const top = M.surf('laminate', { c: [200, 196, 186], wear: 0.3 });
    const steel = M.flat('#9aa1a8', { metal: 0.7, rough: 0.35 });
    const glass = M.glass({
      opacity: 0.08,
      tint: '#e6eef6',
      rough: 0.02,
      env: 0.25,
    });
    G.boxB(wood, cx, 0, dz, x1 - x0, 1.08, 0.55);
    G.boxB(top, cx, 1.08, dz + 0.04, x1 - x0 + 0.02, 0.05, 0.66);
    G.box(glass, cx, (1.13 + ch) / 2, dz, x1 - x0, ch - 1.13, 0.012);
    G.box(steel, cx, ch - 0.03, dz, x1 - x0, 0.06, 0.07);
    ctx.solid(x0, 0, dz - 0.3, x1, ch, dz + 0.35);
    // the seal and the precinct name on the back wall over the desk
    const name = ctx.profile.name;
    const seal = panel(
      ctx,
      'pd-name',
      1024,
      200,
      [
        { t: 'SOUTHLINE POLICE', c: GOLD, role: 'block' },
        { t: name, c: '#ffffff', role: 'block' },
      ],
      NAVY,
    );
    G.plane(
      seal.mat,
      cx,
      ch - 0.55,
      L.z0 + 0.02,
      Math.min(4.2, x1 - x0 - 0.4),
      0.8,
      {
        uvRect: seal.rect,
      },
    );
    // desk workstations behind the glass (monitors), a poi for the desk sergeant
    for (const k of [-0.25, 0.25]) {
      const tx = cx + k * (x1 - x0);
      officeDesk(ctx, tx, L.z0 + 0.6, 0);
      ctx.poi('post', tx, dz - 0.9, Math.PI, { role: 'desk' });
    }
    // waiting benches by the windows, a notice board of wanted posters, the usual lobby things
    waitingChairs(ctx, L.x0 + 1.4, L.z1 - 1.2, Math.PI / 2, 4);
    const wanted = panel(
      ctx,
      'pd-wanted',
      512,
      360,
      [
        { t: 'WANTED', c: '#b3261e' },
        { t: 'HAVE YOU SEEN', c: INK },
        { t: 'THESE PEOPLE?', c: INK },
      ],
      '#efe8d6',
    );
    G.plane(wanted.mat, L.x1 - 0.02, 1.6, L.z1 - 2.0, 1.0, 0.7, {
      ry: -Math.PI / 2,
      uvRect: wanted.rect,
    });
    // a second row of seats facing the desk, plants in the corners, the water cooler by the seats
    waitingChairs(ctx, L.x1 - 1.4, L.z1 - 1.2, -Math.PI / 2, 3);
    plantPot(ctx, L.x0 + 0.4, 0, L.z1 - 0.45, { h: 1.4 });
    pottedPalm(ctx, L.x1 - 0.5, L.z1 - 0.5, { h: 1.9 });
    plantPot(ctx, L.x0 + 0.4, 0, dz + 0.75, { h: 1.2 });
    libModel(ctx, 'water_cooler', L.x0 + 0.35, L.z1 - 2.9, Math.PI / 2);
    ctx.solid(L.x0 + 0.1, 0, L.z1 - 3.15, L.x0 + 0.6, 1.2, L.z1 - 2.65);
    // the flags either side of the seal: the state flag and the city's (navy, the gold star)
    const pole = M.flat('#c9c2a8', { metal: 0.8, rough: 0.3 });
    const flagA = panel(
      ctx,
      'pd-flag-a',
      256,
      160,
      [{ t: '★', c: GOLD }],
      NAVY,
    );
    const flagB = panel(
      ctx,
      'pd-flag-b',
      256,
      160,
      [{ t: 'SOUTHLINE', c: NAVY }],
      '#e9e4d4',
    );
    for (const [k, fl] of [
      [-1, flagA],
      [1, flagB],
    ]) {
      const fx = cx + k * (Math.min(4.2, x1 - x0 - 0.4) / 2 + 0.45);
      G.cylB(pole, fx, 0, L.z0 + 0.35, 0.02, 2.4, { seg: 8 });
      G.sphere(pole, fx, 2.42, L.z0 + 0.35, 0.04);
      G.boxB(pole, fx, 0, L.z0 + 0.35, 0.3, 0.05, 0.3);
      G.plane(fl.mat, fx + k * 0.33, 1.95, L.z0 + 0.36, 0.62, 0.42, {
        uvRect: fl.rect,
      });
    }
    // the community board: cork with notices and two more wanted sheets
    const cork = M.flat('#9c7448', { rough: 0.95 });
    G.box(cork, L.x0 + 0.03, 1.55, L.z1 - 4.2, 0.03, 0.9, 1.4);
    const notes = [
      [
        'pd-n1',
        [
          { t: 'MOST WANTED', c: '#b3261e' },
          { t: 'REWARD', c: INK },
        ],
        '#efe8d6',
      ],
      [
        'pd-n2',
        [
          { t: 'SEE SOMETHING', c: INK },
          { t: 'SAY SOMETHING', c: NAVY },
        ],
        '#f4f1e8',
      ],
      [
        'pd-n3',
        [
          { t: 'MISSING', c: '#b3261e' },
          { t: 'CALL 311', c: INK },
        ],
        '#efe8d6',
      ],
    ];
    notes.forEach(([key, lines, bg], i) => {
      const n = panel(ctx, key, 360, 460, lines, bg);
      G.plane(
        n.mat,
        L.x0 + 0.05,
        1.55 + (i === 1 ? 0.12 : -0.05),
        L.z1 - 4.65 + i * 0.45,
        0.34,
        0.44,
        {
          ry: Math.PI / 2,
          uvRect: n.rect,
        },
      );
    });
    trashCan(ctx, L.x0 + 0.35, L.z1 - 0.4);
    floorMat(ctx, P.doorX, L.z1 - 0.7, 1.6, 0.9);
    cctvDome(ctx, cx, ch, dz + 0.8);
    wallClock(ctx, L.x0 + 0.02, 2.4, L.z0 + 1.0, Math.PI / 2);
    exitSign(ctx, P.doorX, ch - 0.15, L.z1 - 0.1, Math.PI);
    ctx.gridRig(L, { type: 'troffer', k: 1.15, sx: 2.4, sz: 2.4 });
    yield;
    // ---- the holding block: lockers along the corridor wall; the cells are built by walkInJail.js along the back wall
    lockers(ctx, B.x0 + 0.3, B.z1 - 1.6, Math.PI / 2, 3);
    ctx.gridRig(B, { type: 'strip', k: 0.8 });
    // where the jail module builds things (store-local): the cells' row along the back wall, the corridor in front,
    // the desk, the staff door, the back door to the lot
    const cellD = clamp(B.d * 0.45, 2.6, 3.4);
    ctx.store.precinct = {
      name,
      block: { x0: B.x0, x1: B.x1, z0: B.z0, z1: B.z1, h: B.ceilY },
      cells: { x0: B.x0 + 1.4, x1: B.x1, z0: B.z0, z1: B.z0 + cellD },
      corridorZ: B.z0 + cellD + 0.9,
      desk: { x: cx, z: dz - 0.9 },
      lobby: { x: cx, z: L.z1 - 1.5 },
      staffDoor: { x: L.x0 + 0.6, z: L.z0 },
      backDoor: { x: B.x0 + 0.15 * (B.x1 - B.x0) + 0.5, z: B.z0 },
    };
  },
});
