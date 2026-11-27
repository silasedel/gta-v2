// Nico's front yard and street corner, hand placed (track: keys, r2-keys). Target: docs/v2/plan/nico_house/0_front_deck_mockup.webp,
// seen from the west deck (MOCKUP_CAM below). HOUSE-LOCAL meters (same frame as plan.js): +X east of the plan, +Z toward the street,
// y = 0 at the yard grade. The house is turned 0.72 rad in its lot (nicoHouse.v2.js HOUSE_YAW), so the lot is a corner lot:
// Pelican Point Ln (east leg, edge 3210) runs along the front at z ~ 30 (asphalt edge z ~ 27.3 at x = -10, 28.4 at x = 0..8) into the
// STOP corner J at (-20.9, 23.8); the west leg (3215) leaves J along (-0.51, -0.86) down the lot's west side (asphalt edge x ~ -22.2
// at z = 15, -28 at z = 5); the north leg leaves J toward (-26.5, 32.5). Positions of the cars, bins, planter, poles, STOP, puddle
// and roll-off were unprojected from the mock-up through the fitted camera, then nudged off the asphalt. Every item is an explicit
// choice; nothing is scattered at random. Headings: 0 faces +Z, PI faces the house. Sizes in meters.

// the mock-up camera (fitted to the deck rail corner and the STOP corner; tools/v2/keys/spots_refs.json r0b_deck)
import { HtoG } from './r4/plan4.js';

export const MOCKUP_CAM = {
  eye: [-8.39, 4.65, 1.34],
  look: [-16.29, -2.64, 18.21],
  fov: 56,
}; // refit with the cars and the STOP corner as landmarks
export const JUNCTION = [-20.9, 23.8];

// ---- parked cars: the cars helper places them (src/vehicles/vehicles.js NICO_CARS); these spots document the mock-up and every
// prop below stays clear of them ----
export const CAR_SPOTS = [
  // front-door view (front_door_south_view_TARGET): the gray pickup in the dirt right below the front walkway, nose toward the deck and turned to camera-left
  {
    id: 'nico_pickup',
    kind: 'pickup',
    look: 'gray_lifted',
    x: -12.75,
    z: 3.9,
    heading: 2.1,
    locked: false,
    owner: 'nico',
  },
  // the orange coupe-utility in the small dirt spot beside it (right of the view)
  {
    id: 'nico_ute',
    kind: 'ute',
    look: 'yellow_orange',
    // Nov 20: out of the drive, on the grass by the house's west corner (vehicles.js NICO_CARS ute1)
    x: -22.8,
    z: 7.2,
    heading: 2.0,
    locked: false,
    owner: 'nico',
  },
  // a neighbor's dark pickup parked behind the lattice fence, left of the drive
  {
    id: 'dark_pickup',
    kind: 'pickup',
    look: 'black',
    x: -8.27,
    z: 12.9,
    heading: -0.535,
    locked: true,
    owner: 'neighbor',
  },
];

// ---- the driveway: from the drive mouth at the STOP corner past the pickup, with a branch to the carport bay under the house ----
// r7 (playtest Nov 18 eve, item 6; mock-up r4/01 roof view): the house is square to the street again, so the drive runs STRAIGHT out of
// the front of the house to the STOP corner (lot frame S: x ~ -5.8 .. -4.1 from the end of Pelican Point Ln at z ~ 28 to the pickup at z ~ 7.5),
// then bends under the front deck to the carport. Same yard frame G as everything here (converted from S with r4/plan4.js toG).
export const DRIVE = {
  // front-door view (front_door_south_view_TARGET): a short, matted, compacted dirt drive straight from under the
  // front walkway to the paved road (FRONT_ROAD), a spur to the under-house pad and a small pad for the ute beside the pickup
  main: [
    [-9.38, -1.79],
    [-13.25, 2.62],
    [-15.85, 8.03],
    [-17.86, 13.18],
    [-20.56, 19.22],
  ],
  branch: [
    [-9.38, -1.79],
    [-4.74, -0.73],
  ],
  halfWidth: 2.7,
  // f24: the small dirt pull-off right of the drive where the ute stands backed in
  loop: [
    [-17.4, 6.6],
    [-20.4, 6.8],
    [-23.6, 7.6],
  ],
};

// ---- white lattice planter box between the deck and the drive (bougainvillea grows out of it, part 50) ----
// [ax, az, bx, bz] runs; height of the lattice, depth of the box
export const PLANTER = {
  library: true,
  // front-door view (front_door_south_view_TARGET): the short white lattice fence-planter with flowers runs along the
  // left edge of the drive and on along the lot edge to the road, so the neighbors on that side stay hidden
  // Nov 20: one short box square to the view, left of the drive, the bins at its drive end (as in the target)
  runs: [[-11.57, 6.88, -8.99, 8.41]],
  h: 0.45,
  depth: 0.85,
  plants: [],
};

// ---- bins: model piece of keys/bins.glb, heading (front: 0 = +Z), tint ----
export const BINS = [
  // front-door view (front_door_south_view_TARGET): the galvanized can and the blue carts at the drive end of the fence
  // Nov 20: at the planter's drive end, the can in front, a blue cart behind it
  { x: -12.2, z: 6.25, can: 'galv', h: 0 },
  {
    x: -12.45,
    z: 7.45,
    piece: 'trashcan_blue',
    h: 2.6,
    tint: [1.0, 1.0, 1.05],
  },
];

// ---- STOP signs (user review shot_25): one per approach of J, each at its stop bar on the RIGHT of the approaching lane, 0.9 m off the
// pavement edge, plate facing the oncoming traffic. Computed from the road graph legs at J (house frame): east leg out of J along
// (0.763, 0.645), west leg (-0.508, -0.862), north leg (-0.541, 0.841); pos = J + leg * setback + right-of-travel * (3.25 + 0.9),
// face = leg direction. The street kit's regulatory STOPs (regulatory.v2.js) have none at this corner (no 'stop' control on 3210 / 3215).
// r7: Pelican Point Ln ends at the front of the lot (lot frame S x -6, z 28.9; there is no corner here any more): one STOP at the right
// of the drive mouth, its face toward the house, as in the roof-view mock-up (01)
export const STOPS = [];

// ---- wooden utility poles: [x, z, height, lean, crossarm yaw (square to the wires)]; wires: [poleA, poleB | WIRE_ENDS key], sag in m.
// Pole 0 is the corner pole of the mock-up (transformer, street lamp) and carries the house's service drop (part 40) ----
// every span ends at a pole (user review: no wire may end in mid-air); the outer poles (3-5) are dead-end poles on the street edges
export const POLES = [
  // front-door view (front_door_south_view_TARGET): ONE pole line along the near edge of the front road (Nov 20, lead review:
  // the second line across the road stacked wires over the whole view); the service pole by the drive end (0)
  [-21.73, 16.82, 9.6, 0.012, -2.05],
  [-7.46, 17.58, 9.4, -0.015, -2.05],
  [-37.08, 15.8, 9.6, 0.01, -2.05],
  [3.15, 24.37, 9.6, -0.012, -2.05],
];
export const WIRE_ENDS = {};
export const WIRES = [
  { a: 1, b: 0, n: 3, sag: 1.0 },
  { a: 0, b: 2, n: 3, sag: 1.0 },
  { a: 3, b: 1, n: 3, sag: 0.9 },
];
export const SERVICE_POLE = 0; // index into POLES: the service drop from the house mast lands here

// ---- the mailbox at the drive mouth (part 45), facing the west leg ----
export const MAILBOX = { x: -22.84, z: 16.68, h: 2.661 }; // at the drive mouth by the road

// ---- red roll-off at the street edge of the yard, along the west leg, behind the right-hand bins (mock-up: mid-frame right): a long,
// LOW 20-yard box (sy), rust-darkened ----
// r4-keys (user, Nov 18: "move it more to the side so there's room to drive out"; r4 ref 01_roof_view_yard_dumpster: off to the RIGHT of
// the drive against the bushes by the street, drive clear): slid 13 m down the west leg's verge toward the bay, past the classic. The pickup
// backs out along (-0.71, +0.70) into the drive mouth; the old spot (-22.0, 12.55) stood 1.3 m off the drive edge in that swing.
export const DUMPSTER = {
  // front-door view (front_door_south_view_TARGET): the red roll-off at the road corner right of the drive, half behind the big green trees
  // Nov 20: further into the corner by the road, the green mass round its right end (PLANTING)
  x: -27.4,
  z: 14.1,
  heading: -1.625,
  scale: 0.62,
  load: false,
  sy: 1,
  tint: [0.96, 0.93, 0.9],
};

// ---- pale limestone / coral boulders: [x, z, piece (1..6 of keys/rocks.glb), scale, heading, sink] ----
export const ROCKS = [
  // front-door view (front_door_south_view_TARGET): the stones lining the right edge of the dirt (Nov 20: the left row is gone,
  // the target has a rock border on the right only)
  [-17.48, 3.8, 1, 0.338, 0.0, 0.06],
  [-18.21, 5.33, 3, 0.432, 2.74, 0.06],
  [-18.92, 6.88, 5, 0.408, 5.48, 0.06],
  [-19.54, 8.47, 1, 0.385, 1.94, 0.06],
  [-20.17, 10.06, 3, 0.362, 4.68, 0.06],
  [-20.79, 11.66, 5, 0.338, 1.14, 0.06],
  [-21.48, 13.21, 1, 0.432, 3.88, 0.06],
  [-22.17, 14.77, 3, 0.408, 0.34, 0.06],
  [-18.8, 2.43, 5, 0.385, 3.08, 0.06],
  [-19.65, 2.78, 6, 0.432, 4.45, 0.06],
  [-18.03, 2.27, 1, 0.362, 5.82, 0.06],
  [-23.81, -0.07, 2, 0.408, 0.91, 0.06],
  [-24.75, 0.45, 3, 0.338, 2.28, 0.06],
  [-23.64, 5.66, 4, 0.385, 3.65, 0.06],
];

// Nov 20 (lead review: "scattered stones" in the target's drive): small loose stones along the drive, a fixed hash per stone
// (no random), clear of the rut lines
{
  const M = [
    [-9.38, -1.79],
    [-13.25, 2.62],
    [-15.85, 8.03],
    [-17.86, 13.18],
    [-20.56, 19.22],
  ];
  const h = (i, k) => {
    const v = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453;
    return v - Math.floor(v);
  };
  for (let i = 0; i < 130; i++) {
    const seg = Math.floor(h(i, 1) * (M.length - 1));
    const t = h(i, 2);
    const [ax, az] = M[seg];
    const [bx, bz] = M[seg + 1];
    const L = Math.hypot(bx - ax, bz - az);
    const nx = -(bz - az) / L;
    const nz = (bx - ax) / L;
    // across the track: in the hump, between rut and edge, or out on the edge
    const o =
      [0, 1.5, -1.5, 2.4, -2.4, 2.9, -2.8][Math.floor(h(i, 3) * 7)] +
      (h(i, 4) - 0.5) * 0.5;
    ROCKS.push([
      +(ax + (bx - ax) * t + nx * o).toFixed(2),
      +(az + (bz - az) * t + nz * o).toFixed(2),
      1 + Math.floor(h(i, 5) * 6),
      +(0.05 + h(i, 6) * h(i, 8) * 0.12).toFixed(3),
      +(h(i, 7) * 6.28).toFixed(2),
      0.02,
    ]);
  }
}

// ---- clutter and debris (own models, part 55): kind, x, z, heading, extra ----
export const DEBRIS = [
  // front-door view (front_door_south_view_TARGET): only the old post lying in the grass right of the pickup
  { k: 'lumber', x: -18.56, z: -0.83, h: -2.343 },
  { k: 'husks', x: -4.69, z: 12.16, h: 0 },
  { k: 'tarp', x: -21.5, z: -6.0, h: 0.4 },
];

// ---- yard surface: puddles (fill with the weather's puddle level), tire tracks, leaf-litter / shell / matted-grass patches ----
// the drive-end puddle (user review): in the low spot where the drive meets the STOP corner; it fills after rain and dries out
// Nov 20: off (its dark mud blot sat in the front-door view's foreground); the standing water is FRONT_YARD.puddles now
export const CORNER_PUDDLE = null;
// small sticks, twigs, palm-frond bits and bark scraps: [x, z, radius, count]
export const STICKS = [
  [-11.79, 8.46, 2.5, 14],
  [-15.22, -0.1, 2.5, 12],
  [-7.39, 13.0, 2.5, 14],
  [-19.73, 2.06, 3, 16],
  [-18.07, 9.69, 2.5, 10],
];
// [x, z, half length, half width, yaw]: small rut puddles (decals). The drive-end puddle is r2-ground's patchPuddles on the yard sheet
// itself over the sheet's low spot (DRIVE_PUDDLE; nicoHouse.v2.js): fills while it rains, shrinks back as the weather dries
export const DRIVE_PUDDLE = { x: -9.7, z: 1.42, r: 1.2 };
// Nov 20: none (their dry stains sat under the standing puddles of FRONT_YARD.puddles)
export const PUDDLES = [];
// Nov 20 (lead review: the strip decals read as stripes): the ruts are soft shading in the front yard sheet (part r14) now
export const TRACKS = [];
export const LITTER = [
  // [x, z, radius, density 0..1, kind]: the front-door view
  [-15.64, -1.45, 3.0, 0.95, 'matted'],
  [-19.92, 0.27, 3.0, 0.95, 'matted'],
  [-20.06, -4.88, 3.0, 0.95, 'matted'],
  [-24.43, 2.43, 2.6, 0.95, 'matted'],
  [-17.87, 3.25, 2.0, 0.95, 'matted'],
  [-7.74, 1.99, 1.8, 0.95, 'matted'],
  [-13.2, -2.88, 2.2, 0.95, 'matted'],
  [-22.3, 5.91, 2.4, 0.95, 'matted'],
  [-8.76, 9.13, 2.4, 0.95, 'matted'],
  [-6.5, 13.47, 2.6, 0.95, 'matted'],
  [-1.82, 14.22, 2.6, 0.95, 'matted'],
  [-12.14, 13.46, 2.0, 0.95, 'matted'],
  [-24.78, -3.39, 3.0, 0.95, 'matted'],
  [-0.99, 18.03, 2.4, 0.95, 'matted'],
  [-17.81, -0.55, 2.2, 0.95, 'matted'],
  [-19.65, -2.41, 2.4, 0.95, 'matted'],
  [-16.14, 1.67, 1.8, 0.95, 'matted'],
  [-24.37, -0.93, 2.4, 0.95, 'matted'],
  [-21.75, 2.7, 2.0, 0.95, 'matted'],
  [-12.61, -0.77, 1.6, 0.95, 'matted'],
  [-15.25, -3.28, 1.8, 0.95, 'matted'],
  [-24.61, 4.93, 2.0, 0.95, 'matted'],
  [-9.2, 14.31, 2.0, 0.95, 'matted'],
  [-3.34, 11.73, 2.0, 0.95, 'matted'],
  [-18.9, 5.88, 1.6, 0.95, 'matted'],
  [-17.63, 9.92, 1.6, 0.95, 'matted'],
  [-15.72, 3.02, 2.4, 0.5, 'leaves'],
  [-7.85, 13.89, 2.5, 0.5, 'leaves'],
  [-24.7, 5.11, 2.5, 0.6, 'leaves'],
  [-13.17, 11.12, 2.2, 0.4, 'leaves'],
  // Nov 20 (lead review: the back lawn and the hoop side were one flat green): leaf litter under the palms and trees
  [-17.5, -12.0, 2.6, 0.6, 'leaves'],
  [-9.5, -9.0, 2.4, 0.55, 'leaves'],
  [-11.96, -8.15, 2.2, 0.5, 'leaves'],
  [9.0, -10.0, 2.4, 0.55, 'leaves'],
  [6.98, 14.11, 2.2, 0.5, 'leaves'],
  [5.0, 20.4, 2.0, 0.5, 'leaves'],
  [-22.72, -6.27, 2.6, 0.55, 'leaves'],
  [4.0, 4.0, 2.4, 0.5, 'matted'],
  [-4.0, -14.0, 2.6, 0.6, 'matted'],
];

// ---- planting through the vegetation helper (game.vegetation.place when it exists, else game.vegetation.field) ----
// [kind, x, z, opts]: poincianas (red flowering), hibiscus / bougainvillea bushes, sea grape, palms, gumbo limbo. Seven kinds
// only: every kind is its own instanced vegetation field (LOD meshes + shadows), so new kinds cost draw calls
// r7b: the low north view from the drive (MAIN mock-up 14) sees the west deck over an open grassy island: the palm, bed and hibiscus
// that stood in that line are gone or moved
export const PLANTING = [
  ['seagrape', 0.5, 23.5, { s: 1.0 }],
  ['seagrape', 9.0, 4.0, { s: 1.0 }],
  ['coconut', 9.5, -4.0, { s: 0.95, lean: [-0.4, 0.6] }],
  [
    'coconut',
    20.62,
    24.45,
    { s: 1.05, lean: [0.2, 0.4], model: 'coconut_palm' },
  ],
  ['seagrape', 30.79, 5.84, { s: 1.3 }],
  // front-door view (front_door_south_view_TARGET): the fence planting, palms along the lot edge,
  // the green mass round the roll-off, palms and red poincianas round the bungalow across the road
  ['bougainvillea_hd', -10.65, 7.55, { s: 0.85, ry: 0.0 }],
  ['bougainvillea_hd', -3.63, 10.12, { s: 1.05, ry: 8.5 }],
  ['bougainvillea_hd', -2.3, 10.81, { s: 0.95, ry: 10.2 }],
  ['bougainvillea_hd', -0.97, 11.5, { s: 1.1, ry: 11.9 }],
  ['bougainvillea_hd', 0.36, 12.2, { s: 1.0, ry: 13.6 }],
  ['bougainvillea_hd', 1.69, 12.89, { s: 0.95, ry: 15.3 }],
  ['bougainvillea_hd', 2.93, 13.54, { s: 1.05, ry: 17.0 }],
  ['bougainvillea_hd', 4.24, 14.68, { s: 0.95, ry: 0.0 }],
  ['bougainvillea_hd', 3.79, 16.49, { s: 1.05, ry: 2.1 }],
  ['bougainvillea_hd', 3.33, 18.3, { s: 0.9, ry: 4.2 }],
  ['bougainvillea_hd', 2.88, 20.11, { s: 1.0, ry: 6.3 }],
  ['bougainvillea_hd', 2.43, 21.92, { s: 1.1, ry: 8.4 }],
  ['bougainvillea_hd', 1.97, 23.73, { s: 1.0, ry: 10.5 }],
  ['hibiscus', -10.0, 7.75, { s: 1.0, model: 'hibiscus_hd' }],
  [
    'coconut',
    5.64,
    14.84,
    { s: 1.15, lean: [0.2, 0.3], model: 'coconut_palm' },
  ],
  [
    'coconut',
    5.39,
    18.77,
    { s: 1.05, lean: [0.2, 0.3], model: 'coconut_palm' },
  ],
  ['coconut', 3.28, 21.95, { s: 1.1, lean: [0.2, 0.3], model: 'coconut_palm' }],
  [
    'coconut',
    -1.21,
    12.39,
    { s: 1.2, lean: [0.2, 0.3], model: 'coconut_palm' },
  ],
  ['coconut', 0.89, 15.29, { s: 1.1, lean: [0.2, 0.3], model: 'coconut_palm' }],
  [
    'coconut',
    -3.86,
    10.56,
    { s: 1.25, lean: [0.2, 0.3], model: 'coconut_palm' },
  ],
  [
    'coconut',
    -0.78,
    24.12,
    { s: 1.0, lean: [0.2, 0.3], model: 'coconut_palm' },
  ],
  // Nov 20: out of the canal (it stood in the water by the hoop) onto Nico's bank
  ['coconut', 6.98, 14.11, { s: 1.0, lean: [0.2, 0.3], model: 'coconut_palm' }],
  [
    'coconut',
    -3.92,
    14.14,
    { s: 1.3, lean: [0.2, 0.3], model: 'coconut_palm' },
  ],
  [
    'coconut',
    -2.73,
    17.47,
    { s: 1.2, lean: [0.2, 0.3], model: 'coconut_palm' },
  ],
  [
    'coconut',
    -0.54,
    20.63,
    { s: 1.1, lean: [0.2, 0.3], model: 'coconut_palm' },
  ],
  ['tropical_leaf', 4.1, 16.06, { s: 1.8 }],
  ['tropical_leaf', 3.32, 19.72, { s: 1.8 }],
  ['tropical_leaf', -2.88, 10.84, { s: 1.8 }],
  ['tropical_leaf', 0.57, 12.87, { s: 1.8 }],
  ['green_shrub', 5.86, 17.1, { s: 2.0 }],
  ['green_shrub', 4.2, 22.6, { s: 2.0 }],
  ['green_shrub', 9.0, 9.9, { s: 2.1 }],
  ['green_shrub', -31.19, 8.04, { s: 2.4 }],
  ['green_shrub', -32.68, 6.13, { s: 2.2 }],
  ['green_shrub', -28.88, 3.6, { s: 2.2 }],
  ['green_shrub', -31.41, 10.18, { s: 2.4 }],
  ['green_shrub', -32.27, 13.56, { s: 2.2 }],
  ['green_shrub', -34.01, 10.85, { s: 2.0 }],
  ['green_shrub', -9.51, 32.2, { s: 2.0 }],
  ['green_shrub', -5.98, 35.17, { s: 2.0 }],
  ['green_shrub', -1.3, 35.92, { s: 2.0 }],
  ['green_shrub', -37.09, 10.49, { s: 2.2 }],
  ['green_shrub', -16.85, 30.06, { s: 1.6 }],
  ['seagrape', -27.11, -0.66, { s: 1.4 }],
  ['seagrape', -30.56, 2.5, { s: 1.3 }],
  // Nov 20 (lead review: the drive must be in sun at the shot time): the shade trees west of the drive moved further out
  ['gumbo', -36.5, 1.0, { s: 1.2, seed: 5 }],
  ['rubber_fig', -40.5, 6.0, { s: 1.0 }],
  ['liveoak', -39.0, -3.0, { s: 1.0 }],
  ['liveoak', -33.19, 4.51, { s: 1.15 }],
  [
    'coconut',
    -10.82,
    30.39,
    { s: 1.1, lean: [0.2, 0.4], model: 'coconut_palm' },
  ],
  [
    'coconut',
    -22.19,
    28.41,
    { s: 1.05, lean: [0.2, 0.4], model: 'coconut_palm' },
  ],
  [
    'coconut',
    -29.86,
    32.3,
    { s: 1.1, lean: [0.2, 0.4], model: 'coconut_palm' },
  ],
  [
    'coconut',
    -10.95,
    38.21,
    { s: 1.0, lean: [0.2, 0.4], model: 'coconut_palm' },
  ],
  [
    'coconut',
    -33.74,
    23.51,
    { s: 1.0, lean: [0.2, 0.4], model: 'coconut_palm' },
  ],
  [
    'coconut',
    -3.96,
    34.53,
    { s: 1.1, lean: [0.2, 0.4], model: 'coconut_palm' },
  ],
  [
    'coconut',
    -8.66,
    34.9,
    { s: 1.15, lean: [0.2, 0.4], model: 'coconut_palm' },
  ],
  [
    'coconut',
    -6.94,
    39.18,
    { s: 1.1, lean: [0.2, 0.4], model: 'coconut_palm' },
  ],
  ['coconut', -1.56, 38.6, { s: 1.1, lean: [0.2, 0.4], model: 'coconut_palm' }],
  [
    'coconut',
    -35.86,
    16.77,
    { s: 1.05, lean: [0.2, 0.4], model: 'coconut_palm' },
  ],
  [
    'coconut',
    -39.79,
    11.33,
    { s: 1.0, lean: [0.2, 0.4], model: 'coconut_palm' },
  ],
  ['poinciana', -28.34, 34.79, { s: 1.15, seed: 4, model: 'poinciana_hd1' }],
  ['poinciana', -36.68, 25.92, { s: 1.1, seed: 3, model: 'poinciana_hd1' }],
  ['poinciana', -11.47, 42.45, { s: 1.0, seed: 6, model: 'poinciana_hd1' }],
  ['poinciana', -35.49, 34.44, { s: 1.0, seed: 6, model: 'poinciana_hd1' }],
  ['poinciana', 3.95, 30.19, { s: 1.05, seed: 3, model: 'poinciana_hd1' }],
  ['poinciana', -40.52, 14.9, { s: 1.1, seed: 1, model: 'poinciana_hd1' }],
  // Nov 20 (user: no neighbors visible, palms and dense tropical green all round, flowering red trees, shrubs)
  // flowers on the fence corner at the road, both sides of the fence
  ['bougainvillea_hd', -14.94, 17.08, { s: 1.2, ry: 0.6 }],
  ['bougainvillea_hd', -10.1, 17.5, { s: 1.15, ry: 1.4 }],
  ['hibiscus', -14.2, 16.0, { s: 1.15, model: 'hibiscus_hd' }],
  ['bougainvillea_hd', -13.56, 17.9, { s: 1.3, ry: 2.2 }],
  ['hibiscus', -12.6, 17.1, { s: 1.2, model: 'hibiscus_hd' }],
  // the canal's end by the side road on the left
  [
    'coconut',
    2.81,
    25.79,
    { s: 1.15, lean: [0.2, 0.4], model: 'coconut_palm' },
  ],
  // the green mass round the roll-off's right end and behind it
  ['green_shrub', -30.2, 15.6, { s: 2.4 }],
  ['green_shrub', -29.6, 11.6, { s: 2.2 }],
  ['green_shrub', -31.8, 18.4, { s: 2.2 }],
  ['liveoak', -32.5, 14.5, { s: 1.25 }],
  ['liveoak', -37.5, 5.0, { s: 1.2 }],
  ['gumbo', -38.0, 19.5, { s: 1.3, seed: 2 }],
  [
    'coconut',
    -35.5,
    21.0,
    { s: 1.15, lean: [0.2, 0.4], model: 'coconut_palm' },
  ],
  // the far side of the front road (Nov 20: the cottages that stood there are gone, keysStreet.data.js): a jungle behind the
  // board fence (PRIVACY_FENCE), red poincianas, palms and big shade trees over a dense shrub layer
  ['green_shrub', -7.4, 28.8, { s: 2.3 }],
  ['green_shrub', -11.2, 28.7, { s: 2.2 }],
  ['green_shrub', -15.1, 28.8, { s: 2.4 }],
  ['green_shrub', -19.0, 28.6, { s: 2.2 }],
  ['green_shrub', -22.8, 28.5, { s: 2.3 }],
  ['hibiscus', -13.2, 29.4, { s: 1.4, model: 'hibiscus_hd' }],
  ['hibiscus', -20.9, 29.2, { s: 1.3, model: 'hibiscus_hd' }],
  ['poinciana', -10.0, 32.5, { s: 1.25, seed: 2, model: 'poinciana_hd1' }],
  ['poinciana', -20.5, 33.0, { s: 1.2, seed: 5, model: 'poinciana_hd1' }],
  ['coconut', -6.5, 30.8, { s: 1.2, lean: [0.2, 0.4], model: 'coconut_palm' }],
  [
    'coconut',
    -25.2,
    31.0,
    { s: 1.25, lean: [0.3, 0.3], model: 'coconut_palm' },
  ],
  ['green_shrub', -13.0, 35.0, { s: 2.4 }],
  ['green_shrub', -24.0, 36.0, { s: 2.4 }],
  ['poinciana', -13.0, 40.0, { s: 1.3, seed: 11, model: 'poinciana_hd1' }],
  ['poinciana', -24.5, 47.0, { s: 1.2, seed: 7, model: 'poinciana_hd1' }],
  ['green_shrub', -19.0, 43.0, { s: 2.4 }],
  // Nov 20 (lead review: more open sky): the tall canopy across the road is thinned; mid-height red flowering trees and
  // shrub masses keep the houses behind hidden
  ['poinciana', -16.5, 37.0, { s: 1.15, seed: 12, model: 'poinciana_hd1' }],
  ['poinciana', -27.5, 41.0, { s: 1.1, seed: 13, model: 'poinciana_hd1' }],
  ['poinciana', -6.0, 41.0, { s: 1.1, seed: 14, model: 'poinciana_hd1' }],
  ['green_shrub', -9.5, 36.5, { s: 2.6 }],
  ['green_shrub', -16.0, 39.5, { s: 2.6 }],
  ['green_shrub', -23.0, 40.0, { s: 2.6 }],
  ['green_shrub', -30.0, 46.0, { s: 2.6 }],
  ['seagrape', -4.5, 36.0, { s: 1.5 }],
  ['seagrape', -27.0, 33.5, { s: 1.5 }],
  ['green_shrub', -27.5, 44.5, { s: 2.2 }],
  // the hoop side (user: "more trees and shrubs between the neighbors by the hoop"): the far bank of the canal in front of the
  // blue cottage, and past the canal's end
  ['coconut', 30.6, 5.8, { s: 1.2, lean: [-0.3, 0.3], model: 'coconut_palm' }],
  ['liveoak', 31.3, 9.2, { s: 1.3 }],
  ['green_shrub', 29.0, 11.0, { s: 2.3 }],
  [
    'coconut',
    27.4,
    13.6,
    { s: 1.15, lean: [-0.2, 0.4], model: 'coconut_palm' },
  ],
  ['green_shrub', 26.6, 15.4, { s: 2.2 }],
  ['green_shrub', 24.6, 21.5, { s: 2.4 }],
  [
    'coconut',
    24.4,
    25.5,
    { s: 1.25, lean: [-0.3, 0.3], model: 'coconut_palm' },
  ],
  ['coconut', 22.0, 29.2, { s: 1.1, lean: [-0.2, 0.4], model: 'coconut_palm' }],
  ['green_shrub', 20.0, 33.3, { s: 2.2 }],
  ['coconut', 16.0, 44.0, { s: 1.25, lean: [0.2, 0.4], model: 'coconut_palm' }],
  ['liveoak', 22.0, 42.0, { s: 1.35 }],
  ['green_shrub', 12.0, 45.0, { s: 2.3 }],
  // both sides of the street that runs on away from the corner (kept clear of its asphalt)
  ['green_shrub', -38.5, 26.5, { s: 2.4 }],
  ['coconut', -40.5, 30.5, { s: 1.2, lean: [0.2, 0.4], model: 'coconut_palm' }],
  ['poinciana', -43.5, 38.0, { s: 1.15, seed: 8, model: 'poinciana_hd1' }],
  ['coconut', -30.5, 40.0, { s: 1.2, lean: [0.2, 0.4], model: 'coconut_palm' }],
  ['green_shrub', -29.0, 44.5, { s: 2.4 }],
  ['green_shrub', 27.8, 12.6, { s: 2.4 }],
  ['poinciana', 32.5, 4.5, { s: 1.15, seed: 10, model: 'poinciana_hd1' }],
  ['poinciana', -49.0, 56.0, { s: 1.2, seed: 9, model: 'poinciana_hd1' }],
  ['gumbo', -45.0, 31.0, { s: 1.35, seed: 6 }],
  ['coconut', -34.0, 63.0, { s: 1.3, lean: [0.2, 0.4], model: 'coconut_palm' }],
];

// Nov 20 (lead review: the blue cottage and the orange-roof house showed across the canal from the hoop and the back lawn):
// a clipped buttonwood-style hedge along the far canal wall, sea grapes and red poincianas behind it (site frame H: the far
// wall is at x 26.6, the cottage's front at ~30.3)
for (let z = -15; z <= 21.5; z += 1.35) {
  const [x, zz] = HtoG(27.75, z);
  PLANTING.push(['hedge', +x.toFixed(2), +zz.toFixed(2), { s: 1.25 }]);
}
for (const [z, kind, sc] of [
  [-13.5, 'seagrape', 1.5],
  [-9.5, 'poinciana', 1.15],
  [-5.0, 'seagrape', 1.6],
  [-0.5, 'seagrape', 1.5],
  [3.5, 'poinciana', 1.2],
  [8.0, 'seagrape', 1.6],
  [12.5, 'seagrape', 1.5],
  [16.0, 'poinciana', 1.1],
  [20.0, 'seagrape', 1.5],
]) {
  const [x, zz] = HtoG(29.4, z);
  PLANTING.push([
    kind,
    +x.toFixed(2),
    +zz.toFixed(2),
    kind === 'poinciana'
      ? { s: sc, seed: 20 + z, model: 'poinciana_hd1' }
      : { s: sc },
  ]);
}

// ---- weed clumps (part 05 weeds): [x, z, radius, count, size] where weeds really grow: around rocks, posts, bins, the planter
// foot, the drive's middle strip between the ruts, and the lot edges (the rest of the yard is trodden bare)
export const WEEDS = [
  // front-door view (front_door_south_view_TARGET):
  [-8.35, 6.19, 1.2, 40, 1.1],
  [-3.91, 8.5, 1.2, 40, 1.1],
  [0.52, 10.81, 1.2, 36, 1.1],
  [3.18, 17.39, 1.2, 36, 1.1],
  [-17.22, 7.2, 1.0, 30, 1.1],
  [-19.51, 4.88, 1.2, 36, 1.2],
  [-21.98, 3.14, 1.2, 36, 1.2],
  [-12.07, 14.62, 0.5, 20, 1.1],
  [-7.68, 17.02, 0.5, 18, 1.0],
  [-27.32, 6.89, 0.5, 18, 1.0],
  [-17.21, 1.12, 1.5, 40, 1.2],
  [-19.67, -1.29, 1.8, 50, 1.2],
  [-9.2, 14.31, 1.4, 40, 1.2],
  [-3.42, 16.2, 1.8, 40, 1.1],
  [-14.04, -3.44, 1.5, 30, 1.1],
];

// Nov 20 (lead review: grass tufts growing through the drive and breaking up its edges): clumps along both drive edges and
// on the hump between the ruts, every ~2.5 m
{
  const M = [
    [-9.38, -1.79],
    [-13.25, 2.62],
    [-15.85, 8.03],
    [-17.86, 13.18],
    [-20.56, 19.22],
  ];
  for (let s = 0; s < M.length - 1; s++) {
    const [ax, az] = M[s];
    const [bx, bz] = M[s + 1];
    const L = Math.hypot(bx - ax, bz - az);
    const nx = -(bz - az) / L;
    const nz = (bx - ax) / L;
    for (let t = 0.6; t < L; t += 1.6) {
      const x = ax + ((bx - ax) * t) / L;
      const z = az + ((bz - az) * t) / L;
      const w = Math.sin(t * 3.1 + s) * 0.3;
      WEEDS.push([
        +(x + nx * (2.6 + w)).toFixed(2),
        +(z + nz * (2.6 + w)).toFixed(2),
        0.9,
        22,
        1.0,
      ]);
      WEEDS.push([
        +(x - nx * (2.5 - w)).toFixed(2),
        +(z - nz * (2.5 - w)).toFixed(2),
        0.9,
        22,
        1.0,
      ]);
      if (s > 0) {
        WEEDS.push([
          +(x + nx * w * 0.3).toFixed(2),
          +(z + nz * w * 0.3).toFixed(2),
          0.55,
          18,
          0.9,
        ]);
      }
      // f24: grass beside the wheel tracks, between them and the drive edges
      for (const o of [1.9, -1.9]) {
        WEEDS.push([
          +(x + nx * o).toFixed(2),
          +(z + nz * o).toFixed(2),
          0.6,
          14,
          0.9,
        ]);
      }
    }
  }
}

// Nov 20: clover and weed tufts scattered over the back lawn and the hoop side (fixed hash grid in the site frame H)
for (let hx = -22; hx <= 11; hx += 3.2) {
  for (let hz = -15; hz <= 2; hz += 3.0) {
    const v = Math.sin(hx * 12.9898 + hz * 78.233) * 43758.5453;
    const f = v - Math.floor(v);
    if (f < 0.45) {
      continue;
    }
    const [x, z] = HtoG(hx + (f - 0.7) * 2.4, hz + (f - 0.5) * 2.0);
    WEEDS.push([
      +x.toFixed(2),
      +z.toFixed(2),
      0.8 + f * 0.6,
      14 + Math.round(f * 14),
      0.9,
    ]);
  }
}

// ---- front-door view (docs/v2/plan/nico_house/front_door_south_view_TARGET.webp, tools/v2/keys/frontdoor) ----
// The paved road straight across the front of the lot: from the turning circle at the canal end (world road graph dead end) round
// the canal's end, straight across the front, on to the street to the west; a short spur joins the dead end of Pelican Point Ln.
// Built by part r14_57_frontroad (asphalt, yellow center lines, a puddle); the yard sheet sinks under it like under any asphalt.
export const FRONT_ROAD = {
  // [x, z] polylines (lines: true = faded double yellow center lines)
  paths: [
    {
      pts: [
        [10.07, 37.59],
        [3.59, 35.2],
        [-0.54, 31.24],
        [-2.26, 26.96],
        [-4.42, 22.45],
        [-24.17, 21.4],
        [-26.61, 21.21],
        [-29.89, 24.96],
      ],
      lines: true,
    },
  ],
  halfWidth: 3.25,
  puddle: { x: -15.53, z: 21.05, a: 2.0, b: 0.85, rot: -1.625 },
};
// boats on trailers (the user's trailer model): one at the right edge of the view on the grass, one beside the roll-off
export const BOATS = [
  { x: -23.47, z: 1.46, heading: -0.332, len: 5.6 },
  { x: -35.6, z: 10.3, heading: -1.625, len: 6.2 },
];
// the short white picket fence by the lattice planter (built by part r14_57_frontroad with its colliders): [ax, az, bx, bz] runs
export const FENCE = {
  // f24 (user: like the target, nothing cutting across the lawn in front of the porch): a low picket from the planter's far
  // end round the back of the neighbor's dark pickup, then along the lot line to the road
  // Nov 22 (user: "the whole white fence is too close and at the wrong angle"): the zig-zag round the neighbor's pickup
  // is gone; ONE straight picket on the front lot line, parallel to the road (its edge runs along +X here, z ~ 19), 1.9 m
  // in from the asphalt and 12+ m from the porch, from the bougainvillea at the drive edge to the palms by the canal side
  runs: [[-9.2, 17.1, 2.2, 17.1]],
  h: 0.8,
};
// Nov 20: the weathered board privacy fence along the far side of the front road (the target's brown fence): [ax, az, bx, bz]
export const PRIVACY_FENCE = {
  runs: [[-6.6, 26.7, -24.2, 26.5]],
  // Nov 20 (lead review): lower and darker, flat-topped boards like the target (built in part r14 from Fence 4's board maps)
  h: 1.45,
};
// the front yard surface (part r14_57_frontroad): packed gravel and dirt on the drive (DRIVE), a patchy lawn round it
export const FRONT_YARD = {
  region: [
    [8.03, 5.93],
    [-19.73, -10.91],
    [-30.89, 0.75],
    [-34.45, 12.99],
    [0.61, 26.65],
  ],
  // Nov 20 (lead review: the hoop side and the back lawn were one flat green): the same sheet over the back lawn and the hoop
  // side (site frame rect x -24..12.3, z -16.1..3 converted to this frame; the canal, the bay and the slab are cut out in r14)
  back: [
    [-17.63, -18.82],
    [16.36, -6.09],
    [9.66, 11.8],
    [-24.33, -0.94],
  ],
  // worn dirt where people walk: the hoop lane, and from under the house and the gym-deck stair to the dock walk's start
  paths: [
    [
      [1.09, 0.83],
      [1.05, 5.0],
      [1.02, 8.93],
    ],
    [
      [-0.19, -6.58],
      [5.5, -7.6],
      [11.0, -6.2],
      [15.3, -4.3],
    ],
    [
      [11.63, -8.07],
      [13.6, -6.0],
      [15.3, -4.3],
    ],
  ],
  // standing water in the ruts after the afternoon rain (part r14 buildPuddle): beside the pickup and halfway down the drive
  puddles: [
    // f24: in the wheel tracks, bigger so the deck view reads them
    { x: -15.66, z: 9.89, a: 1.4, b: 0.5, rot: -1.95 },
    { x: -17.6, z: 10.7, a: 1.2, b: 0.45, rot: -1.95 },
    { x: -16.25, z: 7.3, a: 0.8, b: 0.4, rot: -2.0 },
  ],
};
// the reference camera (camera frame of tools/v2/keys/frontdoor/shot.mjs view 'door'): house frame B eye, compass heading
// Nov 20: just outside the walkway's outer rail, so the rail cap runs down the left of the frame as in the target
export const FRONT_DOOR_CAM = {
  eye: [-7.88, 1.6, -8.2],
  hdg: 141,
  pitch: -16,
  fov: 60,
};
