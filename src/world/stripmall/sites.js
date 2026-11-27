// Strip-mall sites: where the kit (kit.js) replaces a map building with a 1980s Florida strip mall (data only).
// Frame: x, z, heading (u = meters along the facade toward local +x, v = meters toward the street, three.js rotation.y =
// heading). Numbers were measured in the game (tools/v2/strip/probe.mjs, probe2.mjs): building footprints, the sidewalk
// (0.15 m) and the street (0.05 m) heights, the curb line.
//
// A site:
//   storefront    the storefront id (spots.json) whose interior is hosted in the middle bay; its host building is replaced
//                 (src/world/reserve.js mode 'replace': the city draws no shell, shop front or collider for it)
//   building      u0, u1 (ends), back, front (facade plane); optional overrides of kit.js DEF (floor2, soffit, wallTop...)
//   host          the hosted store's opening between the pier faces (u0, u1) and its room's side walls (room)
//   bays          side storefront bays (glass, blinds, paper: posters 'advance' | 'payday' | 'notice', an OPEN neon)
//   units         upstairs doors: first number, count, which windows carry an AC unit, where the hanging plant hangs
//   signs         fascia box signs: { u, y, w, h, bg, border, lines: [{ t, c, font, italic, outline, size }] }
//   lot           walk / landing / flares / curb / apron / stalls / wheel stops / bollards / decals / puddle
//   bin, palm, poles, drops   props (the user's models) and wires
//   reserve       rectangles where the city's street props (lamps, trees, bins...) are left out: the lot brings its own
import { FRAME as ROBBERY_FRAME } from '../../story/sets/robberyBlock.js';
import { FONT } from './signs.js';

// ?downtown=1: the downtown site (overpass, cafe, roof stair, fire escape) instead of the 21st St one
export const DOWNTOWN =
  typeof location !== 'undefined' &&
  /[?&]downtown=1\b/.test(location.search || '');

const RED = '#c8201f';
const BLUE = '#1f4f9e';
const YEL = '#f1c62e';

export const SITES = [
  {
    id: 'moneyshift',
    enabled: !DOWNTOWN,
    name: 'MONEYSHIFT Payday Loans',
    storefront: 882, // the payday loans interior (types/payday.js), the robbery block on 21st St, Miami Beach
    seed: 21,
    frame: {
      x: ROBBERY_FRAME.x,
      z: ROBBERY_FRAME.z,
      heading: ROBBERY_FRAME.heading,
    },
    ground: 0.15,
    road: 0.05,
    building: { u0: -9.05, u1: 9.35, back: -5.2, front: 4.94 },
    host: { u0: -3.86, u1: 3.95, room: [-4.22, 4.31] },
    bays: [
      {
        u0: -8.63,
        u1: -4.56,
        paper: [
          { kind: 'advance', at: 0.55, y: 1.55, seed: 1 },
          { kind: 'payday', at: 1.35, y: 1.6, seed: 2 },
          { kind: 'notice', at: 3.55, y: 1.45, seed: 3 },
          { kind: 'notice', at: 3.25, y: 1.5, seed: 4 },
        ],
        neon: { at: 2.55, y: 2.05 },
      },
      {
        u0: 4.65,
        u1: 8.93,
        paper: [
          { kind: 'notice', at: 0.35, y: 1.45, seed: 5 },
          { kind: 'payday', at: 1.55, y: 1.6, seed: 6 },
          { kind: 'advance', at: 3.1, y: 1.55, seed: 7 },
          { kind: 'notice', at: 3.75, y: 1.4, seed: 8 },
        ],
      },
    ],
    columns: [
      [-9.09, -8.49],
      [-4.42, -4.0],
      [4.09, 4.51],
      [8.79, 9.39],
    ],
    units: { first: 203, n: 6, ac: [1, 4], plant: 2 },
    // concrete-and-steel stair up the west side wall to the walkway's west end
    stair: { side: -1, w: 1.2 },
    soffitLights: [-6.6, -2.2, 2.3, 6.8],
    signs: [
      {
        u: -6.6,
        y: 4.03,
        w: 3.5,
        h: 0.8,
        bg: YEL,
        border: '#8a1a16',
        lines: [{ t: 'CHECKS CASHED', c: '#8e1b1b', font: FONT.block }],
        seed: 3,
        wear: 2,
      },
      {
        u: 0.045,
        y: 4.03,
        w: 5.6,
        h: 1.18,
        depth: 0.24,
        bg: '#f6f4ee',
        border: RED,
        padY: 0.08,
        lines: [
          {
            t: 'MONEYSHIFT',
            c: RED,
            font: FONT.block,
            italic: true,
            outline: '#5c0e0e',
            inline: '#ffffff',
            size: 1.75,
          },
          {
            t: 'PAYDAY LOANS',
            c: BLUE,
            font: FONT.cond,
            weight: '700',
            size: 1,
            width: 0.6,
          },
        ],
        seed: 5,
        wear: 2,
      },
      {
        u: 6.79,
        y: 4.03,
        w: 3.5,
        h: 0.8,
        bg: YEL,
        border: BLUE,
        lines: [
          { t: 'FAST CASH', c: RED, font: FONT.block, size: 1.3 },
          {
            t: 'PAYDAY LOANS',
            c: BLUE,
            font: FONT.cond,
            weight: '700',
            size: 0.9,
            width: 0.7,
          },
        ],
        seed: 9,
        wear: 2,
      },
    ],
    lot: {
      walkY: 0.3,
      lowY: 0.168,
      walkV1: 6.95,
      landing: [-1.26, 1.34],
      flare: 1.3,
      curbV: 10.75,
      apronV: 11.5,
      stallEnd: 12.0,
      stopOff: 0.55,
      stallLines: [-8.9, -6.2, -3.48, 3.54, 6.24, 8.94],
      aisle: [-0.76, 0.84],
      stallCenters: [-7.55, -4.84, -2.12, 2.19, 4.89, 7.59],
      bollards: [-7.7, -6.2, -3.3, 3.4, 6.3, 7.8],
      decals: [
        [0, -5.5, 9.2, 2.2, 0.9, 0.2],
        [1, 3.0, 9.9, 2.0, 1.6],
        [0, 7.8, 8.4, 1.8, 0.7, 1.4],
        [3, -2.0, 10.15, 1.3, 1.3],
        [7, -4.9, 9.4, 1.5, 1.1],
        [8, 4.9, 8.9, 1.4, 1.0],
        [7, 7.6, 9.9, 1.0, 0.8],
        [1, -8.0, 10.1, 1.6, 1.0],
        [0, 0.4, 9.7, 1.5, 0.6, 0.3],
      ],
      puddle: [5.9, 10.2, 2.2, 0.95],
    },
    bin: [-3.12, 5.45],
    palm: [-11.7, 7.3],
    palmH: 8.8,
    poles: [
      { u: -34, v: 10.25, model: 'upole_gear', h: 10.5 },
      { u: -12.9, v: 10.25, lamp: true, h: 10.5 },
      { u: 13.3, v: 10.25, lamp: true, h: 10.5 },
      { u: 36, v: 10.25, model: 'upole_gear', h: 10.5 },
    ],
    drops: [
      { pole: 1, side: -1, v: -3.9 },
      { pole: 2, side: 1, v: -1.2 },
    ],
    // street props the city would put inside the lot / where the planter and poles stand
    reserve: [
      { u: 0.15, v: 8.2, hw: 10.4, hd: 3.6 },
      { u: -11.7, v: 7.6, hw: 1.6, hd: 2.8 },
      { u: -10.0, v: 1.2, hw: 1.4, hd: 4.6 }, // the west stair
      { u: -34, v: 10.25, hw: 1.2, hd: 0.8 },
      { u: 13.3, v: 10.25, hw: 1.2, hd: 0.8 },
      { u: 36, v: 10.25, hw: 1.2, hd: 0.8 },
    ],
    // the hosted store's front (src/world/interiors/types/payday.js reads sf.hostFront): dark aluminum, no bars
    hostFront: { style: 'black', bars: false },
    // parked cars: nose in, wholly on the lot and the apron (the stall is 4.5 m deep before the street's lane, so no
    // pickup fits: the library pickups are 5.3 m long); L = model length used to place them
    parked: [
      { u: -7.55, look: 'faded', kind: 'marlin_hatch', L: 4.1 },
      { u: 4.89, look: 'old', kind: 'compact', L: 4.0 },
    ],
  },
  {
    id: 'moneyshift-downtown',
    // the downtown relocation (Nov 21, work in progress): only with ?downtown=1 (docs/v2/briefs/resume_nov20/stripmall.md)
    enabled: DOWNTOWN,
    name: 'MONEYSHIFT Payday Loans',
    // the payday loans interior (types/payday.js), downtown on NE 2nd Ave (the robbery block: src/story/sets/robberyBlock.js);
    // the map's building there (No. 6927, 28 m) is replaced
    storefront: 1418,
    seed: 21,
    frame: { x: 507.71, z: -534.37, heading: -1.676 }, // storefront 1418, NE 2nd Ave
    ground: 0.15,
    road: 0.05,
    building: { u0: -9.05, u1: 9.35, back: -17.8, front: 4.94 },
    host: { u0: -3.86, u1: 3.95, room: [-4.22, 4.31] },
    bays: [
      {
        u0: -8.63,
        u1: -4.56,
        paper: [
          { kind: 'advance', at: 0.55, y: 1.55, seed: 1 },
          { kind: 'payday', at: 1.35, y: 1.6, seed: 2 },
          { kind: 'notice', at: 3.55, y: 1.45, seed: 3 },
          { kind: 'notice', at: 3.25, y: 1.5, seed: 4 },
        ],
        neon: { at: 2.55, y: 2.05 },
      },
      {
        u0: 4.65,
        u1: 8.93,
        paper: [
          { kind: 'notice', at: 0.35, y: 1.45, seed: 5 },
          { kind: 'payday', at: 1.55, y: 1.6, seed: 6 },
          { kind: 'advance', at: 3.1, y: 1.55, seed: 7 },
          { kind: 'notice', at: 3.75, y: 1.4, seed: 8 },
        ],
      },
    ],
    columns: [
      [-9.09, -8.49],
      [-4.42, -4.0],
      [4.09, 4.51],
      [8.79, 9.39],
    ],
    units: { first: 203, n: 6, ac: [1, 4], plant: 2 },
    // concrete-and-steel stair up the west side wall to the walkway's west end
    stair: { side: -1, w: 1.2 },
    // a steel roof stair from the walkway's east end, and a fire escape down the west side near the back (the escape)
    roofStair: { side: 1 },
    fireEscape: { side: -1, v: -8 },
    // the elevated highway over the cross street (NE 5th St) just past the west end (overpass.js): a straight deck from
    // v -58 to 50 (buildings close in beyond), straddle bents with the columns on the sidewalks, clear of both streets
    overpass: {
      a: [-19.5, -58],
      b: [-19.5, 50],
      deckY: 11.15,
      hw: 6.2,
      bents: [
        { t: 4, colU: [-9.5, 6.0] },
        { t: 34, colU: [-7.0, 6.9] },
        { t: 64, colU: [-7.0, 6.9] },
        { t: 105, colU: [-5.0, 12.5] },
      ],
    },
    // the one-story cafe across the street (cafe.js), storefront 1408 (the map's No. 6919 is replaced)
    cafe: { storefront: 1408, name: 'CAFE CUBANO', wide: 6.2 },
    soffitLights: [-6.6, -2.2, 2.3, 6.8],
    signs: [
      {
        u: -6.6,
        y: 4.03,
        w: 3.5,
        h: 0.8,
        bg: YEL,
        border: '#8a1a16',
        lines: [{ t: 'CHECKS CASHED', c: '#8e1b1b', font: FONT.block }],
        seed: 3,
        wear: 2,
      },
      {
        u: 0.045,
        y: 4.03,
        w: 5.6,
        h: 1.18,
        depth: 0.24,
        bg: '#f6f4ee',
        border: RED,
        padY: 0.08,
        lines: [
          {
            t: 'MONEYSHIFT',
            c: RED,
            font: FONT.block,
            italic: true,
            outline: '#5c0e0e',
            inline: '#ffffff',
            size: 1.75,
          },
          {
            t: 'PAYDAY LOANS',
            c: BLUE,
            font: FONT.cond,
            weight: '700',
            size: 1,
            width: 0.6,
          },
        ],
        seed: 5,
        wear: 2,
      },
      {
        u: 6.79,
        y: 4.03,
        w: 3.5,
        h: 0.8,
        bg: YEL,
        border: BLUE,
        lines: [
          { t: 'FAST CASH', c: RED, font: FONT.block, size: 1.3 },
          {
            t: 'PAYDAY LOANS',
            c: BLUE,
            font: FONT.cond,
            weight: '700',
            size: 0.9,
            width: 0.7,
          },
        ],
        seed: 9,
        wear: 2,
      },
    ],
    lot: {
      walkY: 0.3,
      lowY: 0.168,
      walkV1: 6.95,
      landing: [-1.26, 1.34],
      flare: 1.3,
      curbV: 10.75,
      apronV: 11.5,
      stallEnd: 12.0,
      stopOff: 0.55,
      stallLines: [-8.9, -6.2, -3.48, 3.54, 6.24, 8.94],
      aisle: [-0.76, 0.84],
      stallCenters: [-7.55, -4.84, -2.12, 2.19, 4.89, 7.59],
      bollards: [-7.7, -6.2, -3.3, 3.4, 6.3, 7.8],
      decals: [
        [0, -5.5, 9.2, 2.2, 0.9, 0.2],
        [1, 3.0, 9.9, 2.0, 1.6],
        [0, 7.8, 8.4, 1.8, 0.7, 1.4],
        [3, -2.0, 10.15, 1.3, 1.3],
        [7, -4.9, 9.4, 1.5, 1.1],
        [8, 4.9, 8.9, 1.4, 1.0],
        [7, 7.6, 9.9, 1.0, 0.8],
        [1, -8.0, 10.1, 1.6, 1.0],
        [0, 0.4, 9.7, 1.5, 0.6, 0.3],
      ],
      puddle: [5.9, 10.2, 2.2, 0.95],
    },
    bin: [-3.12, 5.45],
    // the palm in its planter on the east corner (the overpass bent stands at the west one)
    palm: [12.7, 8.8],
    palmH: 8.8,
    // the power line runs east of the overpass only (the deck is too low over the wires to the west)
    poles: [
      { u: 15.6, v: 10.25, lamp: true, h: 10.5 },
      { u: 38, v: 10.25, model: 'upole_gear', h: 10.5 },
    ],
    drops: [{ pole: 0, side: 1, v: -12 }],
    // street props the city would put inside the lot / where the planter and poles stand
    reserve: [
      { u: 0.15, v: 8.2, hw: 10.4, hd: 3.6 },
      { u: 12.7, v: 8.8, hw: 1.4, hd: 1.4 }, // the palm planter
      { u: -10.0, v: 1.2, hw: 1.4, hd: 4.6 }, // the west stair
      { u: -11.1, v: -12.6, hw: 1.8, hd: 5.2 }, // the fire escape
      { u: 11.0, v: 2.0, hw: 2.0, hd: 5.6 }, // the roof stair
      { u: 15.6, v: 10.25, hw: 1.2, hd: 0.8 },
      { u: 38, v: 10.25, hw: 1.2, hd: 0.8 },
      // overpass column footings
      { u: -29, v: -54, hw: 2, hd: 2 },
      { u: -13.5, v: -54, hw: 2, hd: 2 },
      { u: -26.5, v: -24, hw: 2, hd: 2 },
      { u: -12.6, v: -24, hw: 2, hd: 2 },
      { u: -26.5, v: 6, hw: 2, hd: 2 },
      { u: -12.6, v: 6, hw: 2, hd: 2 },
      { u: -24.5, v: 47, hw: 2, hd: 2 },
      { u: -7, v: 47, hw: 2, hd: 2 },
      // the cafe's sidewalk (tables) across the street
      { u: 0.4, v: 23.3, hw: 6.8, hd: 2.2 },
    ],
    // the hosted store's front (src/world/interiors/types/payday.js reads sf.hostFront): dark aluminum, no bars
    hostFront: { style: 'black', bars: false },
    // parked cars: nose in, wholly on the lot and the apron (the stall is 4.5 m deep before the street's lane, so no
    // pickup fits: the library pickups are 5.3 m long); L = model length used to place them
    parked: [
      { u: -7.55, look: 'faded', kind: 'marlin_hatch', L: 4.1 },
      { u: 4.89, look: 'old', kind: 'compact', L: 4.0 },
    ],
  },
];

// site-local (u, v) -> world (x, z)
export function toWorld(site, u, v) {
  const c = Math.cos(site.frame.heading),
    s = Math.sin(site.frame.heading);
  return { x: site.frame.x + u * c + v * s, z: site.frame.z - u * s + v * c };
}
