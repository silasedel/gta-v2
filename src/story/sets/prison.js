// The women's prison of the intro v2 (storyboard panels 2-4): Mari's cell, the cell block corridor with its dayroom, and
// the counselor's office at the end of it. A closed interior set (src/story/sets/setKit.js) that floats high above the
// open Gulf west of Naples, where nothing else streams in, so it costs nothing while it is not in use:
//   - it is built only when a prison mission asks for it (acquirePrisonSet), shared by the missions that follow each other
//     (cell -> walk -> counselor), and disposed (meshes, materials, colliders, lights) as soon as no mission holds it and
//     the player is out of it (releasePrisonSet + a small watcher);
//   - while the player is inside: indoor exposure, no rain / haze / sun glare, the clock held at 6:10 in the morning.
// 'office' mode builds the office alone (intro2.counselor2 comes back to it after the flashback).
import * as THREE from 'three';
import { createSet } from './setKit.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildOffice } from './prisonOffice.js';
import {
  paintedSteel,
  brushedSteel,
  windowShaft,
  floorAO,
  flicker,
  gritty,
  paintedBlock,
  roomGrime,
  wool,
  polishedSteel,
} from './prisonLook.js';

// libswap (Nov 21): a library model, or null when ?libswap=0 (review: the code-built prop) or the file fails to load
const SWAP_OFF =
  typeof location !== 'undefined' && /[?&]libswap=0\b/.test(location.search);
const libSwapModel = (S, ...a) =>
  SWAP_OFF || globalThis.__libswapOff ? Promise.resolve(null) : S.model(...a);

// Where the set floats (world meters): open water in the Gulf of Mexico, 300 m up
const SITE = { x: -7050, y: 300, z: 1500 };
const HOUR = 6.17;
const PLACE_NAME = 'Women’s Correctional'; // 6:10 in the morning: the first count, the counselor's first appointment

// Set-frame anchors (x east, z south, floor y = 0). The corridor runs along +x from the cell to the office.
export const PRISON = {
  site: SITE,
  hour: HOUR,
  office: { x: 32.6, z: 0 },
  cell: {
    x0: 0,
    x1: 4.6,
    z0: 1.8,
    z1: 6.6,
    // Mari starts in the middle of the cell facing the back wall (the barred window), the bunk on her right
    mariStart: { x: 1.9, z: 3.7, heading: 0.35 },
    // the cellmate sits on the edge of the lower bunk, turned a little toward the door
    // (x, y: the hips on the mattress, 12 cm in from its edge, on its top at 0.42 m; Nov 21 pm bunk fit)
    cellmate: { x: 3.87, y: 0.05, z: 5.3, heading: -Math.PI / 2 - 0.35 },
    // the two cellmates across the room, lying on the east bunk stack (lower and upper), talking
    lying: [
      // y = the bunk's base; heads on the pillows (both at the door end)
      { person: 'p197', x: 4.2, y: 0, z: 3.95, heading: 0 },
      // (the upper bunks are turned end for end: the back one's pillow is at its front, z 4.65)
      { person: 'p199', x: 4.2, y: 1.08, z: 6.2, heading: 0 },
    ],
    doorX: 2.4,
    // the guard stops in the corridor in the door's east half, facing in: the door shot looks past Mari through the
    // opening and has to find him there (at x 3.35 he stood behind the jamb, story polish Nov 21); the west half
    // stays free for her to walk out
    guardDoor: { x: 2.75, z: 0.8, heading: 0.1 },
  },
  // the guard's route from the cell door to the office door
  walk: [
    { x: 2.4, z: 0.7 },
    { x: 5.5, z: 0.15 },
    { x: 14, z: -0.1 },
    { x: 22, z: -0.1 },
    { x: 28.4, z: 0.55 },
    { x: 29.35, z: 1.0 },
  ],
  officeDoor: { x: 29.35, z: 1.0, heading: Math.PI / 2 },
  // inmates out on the floor: two at a dayroom table, one leaning on the corridor wall
  inmates: [
    { person: 'p198', x: 5.05, z: -3.39, heading: Math.PI, pose: 'sit' },
    { person: 'p199', x: 5.05, z: -4.81, heading: 0, pose: 'sit' },
    { person: 'p197', x: 12.6, z: -1.28, heading: 0.15, pose: 'lean_cross' },
  ],
};

// the cell's inner box for roomGrime (set frame; the shader works in world space minus the site)
const CELL_ROOM = {
  x0: 0,
  x1: 4.6,
  z0: 1.812,
  z1: 6.6,
  h: 3.1,
  ox: SITE.x,
  oy: SITE.y,
  oz: SITE.z,
};

// ---------------------------------------------------------------- the shared set (one at a time)
let cur = null; // { S, mode, holders, door, officeDoor, built }
let watching = false;
const env = {
  on: false,
  saved: null,
  districtAt: null,
  setIndoor: null,
  update: null,
  wrapper: null,
  groundHeightAt: null,
  outT: 0,
};

// The mood inside: the set floats in the open sky, so the world's sun, sky fill and sky reflections would light it
// through its roof (flat and over-bright). While the player is inside they are turned right down after every
// environment update, and the set's own lights (window sun, fluorescents, desk lamp) light the rooms.
const MOOD = {
  hemi: 0.05, // sky / ground fill (the world's is ~0.5)
  envIntensity: 0.16, // image-based reflections and fill (the world's is 0.85 .. 1.1)
  exposure: 1.18, // on top of the world's indoor exposure
};

function worldOf(x, z, y = 0) {
  return { x: SITE.x + x, y: SITE.y + y, z: SITE.z + z };
}

// A set-frame spot as world { x, y, z, heading }
export function prisonSpot(s) {
  return { ...worldOf(s.x, s.z, s.y || 0), heading: s.heading ?? 0 };
}

// Build the set (or reuse the one standing). mode 'full' (cell block + office) or 'office'. Resolves once its textures are in.
export async function acquirePrisonSet(game, mode = 'full') {
  // the office alone is standing (the counselor scenes) but the cell block is wanted: build the whole set anew (an old
  // holder's release then no longer counts, see releasePrisonSet)
  if (cur && cur.mode === 'office' && mode === 'full') {
    disposeSet();
  }
  if (!cur) cur = buildSet(game, mode);
  cur.holders++;
  watch(game);
  await cur.S.ready();
  return cur.api;
}

// A mission is done with it: the set goes once nobody holds it and the player has left it. `api` = what
// acquirePrisonSet returned (a release for a set that was rebuilt since does nothing).
export function releasePrisonSet(game, api) {
  if (!cur) return;
  if (api && api !== cur.api) return;
  cur.holders = Math.max(0, cur.holders - 1);
}

export function prisonActive() {
  return !!cur;
}

function disposeSet() {
  if (!cur) return;
  try {
    cur.S.dispose();
  } catch (e) {
    console.warn('[prison] dispose', e);
  }
  cur = null;
}

// Every frame while a set exists: the indoor look while the player is in it, disposal once he is gone and nobody holds it.
function watch(game) {
  if (watching) return;
  watching = true;
  const tick = () => {
    const inside = playerInside(game);
    if (inside && !env.on) enterEnv(game);
    if (!inside && env.on) leaveEnv(game);
    if (env.on) {
      game.timeOfDay = HOUR;
    }
    // gone once nobody holds it and the player is out; a holder left over with no mission running (a mission that never
    // reached its cleanup) does not keep it alive either
    env.outT = inside ? 0 : (env.outT || 0) + 1;
    // (the story loading screen holds it before the first part runs: src/story/storyLoad.js)
    const stale = !game.story?.active && !game.storyLoading && env.outT > 30;
    if (cur && !inside && (cur.holders === 0 || stale)) disposeSet();
    if (!cur && !env.on) {
      const i = game.updaters.indexOf(tick);
      if (i >= 0) game.updaters.splice(i, 1);
      watching = false;
    }
  };
  game.updaters.push(tick);
}

function playerInside(game) {
  if (!cur) return false;
  const p = game.player?.position;
  if (!p) return false;
  return (
    p.x > SITE.x - 8 &&
    p.x < SITE.x + 40 &&
    p.z > SITE.z - 10 &&
    p.z < SITE.z + 10 &&
    Math.abs(p.y - SITE.y) < 12
  );
}

function enterEnv(game) {
  env.on = true;
  env.saved = {
    timeExternal: game.timeExternal,
    hour: game.timeOfDay,
    haze: game.lookHaze,
  };
  game.timeExternal = true;
  game.timeOfDay = HOUR;
  game.lookHaze = { day: 0, golden: 0, night: 0 };
  // no rain on the hero indoors: her satin wet look (hair in shiny clumps) follows the outdoor rain, so dry the weather
  // and her skin while she is in here
  if ((game.weather?.rain ?? 0) > 0)
    game.weather?.set?.('partly', { instant: true });
  const skin = game.playerCharacter?.skin;
  if (skin) skin.wetness = 0;
  // the HUD names the district under the player: here that would be the open Gulf
  const city = game.city;
  if (city?.districtAt && !env.districtAt) {
    const orig = city.districtAt;
    env.districtAt = orig;
    city.districtAt = function districtAtPrison(x, z, ...rest) {
      if (Math.abs(x - SITE.x - 16) < 60 && Math.abs(z - SITE.z) < 30)
        return PLACE_NAME;
      return orig.call(this, x, z, ...rest);
    };
  }
  // the ground under the set is the Gulf 300 m down: the render's near plane grows with the camera's height over the
  // ground (up to 1.2 m), which cut the corridor's walls next to the camera and showed the dark shell behind them.
  // Inside the set the ground is its floor.
  if (city?.groundHeightAt && !env.groundHeightAt) {
    const origG = city.groundHeightAt;
    env.groundHeightAt = origG;
    city.groundHeightAt = function groundHeightAtPrison(x, z, ...rest) {
      if (x > SITE.x - 8 && x < SITE.x + 40 && Math.abs(z - SITE.z) < 10)
        return SITE.y;
      return origG.call(this, x, z, ...rest);
    };
  }
  // the legacy shop manager clears the indoor flag every frame the player is not in one of its shops: while in the
  // prison the flag stays on whatever it asks
  const E = game.env;
  if (E?.setIndoor && !env.setIndoor) {
    env.setIndoor = E.setIndoor;
    E.setIndoor = function setIndoorPrison() {
      return env.setIndoor.call(this, true);
    };
    env.setIndoor.call(E, true);
  }
  if (game.player?.state) game.player.state.indoor = true;
  moodOn(game);
}

// Wrap the environment's per-frame update: run it, then put the set's mood on top (the sun off, the sky fill and
// reflections low). Undone by moodOff.
function moodOn(game) {
  const E = game.env;
  if (!E?.update || env.wrapper) return;
  const inner = E.update;
  env.update = inner;
  env.wrapper = function envUpdatePrison(dt) {
    const r = inner.call(this, dt);
    if (env.on) applyMood(game);
    return r;
  };
  E.update = env.wrapper;
  applyMood(game);
}

function applyMood(game) {
  const E = game.env;
  if (E.sun) E.sun.intensity = 0;
  if (E.hemi) E.hemi.intensity = MOOD.hemi;
  if ('environmentIntensity' in game.scene)
    game.scene.environmentIntensity = MOOD.envIntensity;
  if (game.renderer) {
    E.exposure *= MOOD.exposure;
    game.renderer.toneMappingExposure = E.exposure;
  }
}

// Undo the wrap; if someone wrapped the update on top of it meanwhile, it stays in the chain as a pass-through (it only
// acts while the player is inside) and is reused next time
function moodOff(game) {
  const E = game.env;
  if (!env.wrapper || !E) return;
  if (E.update === env.wrapper) {
    E.update = env.update;
    env.update = null;
    env.wrapper = null;
  }
  // the next environment update restores the sun, the fill and the exposure on its own
}

function leaveEnv(game) {
  moodOff(game);
  env.on = false;
  const s = env.saved || {};
  game.timeExternal = s.timeExternal || false;
  if (env.districtAt && game.city) {
    game.city.districtAt = env.districtAt;
    env.districtAt = null;
  }
  if (env.groundHeightAt && game.city) {
    game.city.groundHeightAt = env.groundHeightAt;
    env.groundHeightAt = null;
  }
  if (s.haze) game.lookHaze = s.haze;
  else delete game.lookHaze;
  if (env.setIndoor && game.env) {
    game.env.setIndoor = env.setIndoor;
    env.setIndoor = null;
    game.env.setIndoor(false);
  }
  if (game.player?.state) game.player.state.indoor = false;
  env.saved = null;
}

// ---------------------------------------------------------------- building
function buildSet(game, mode) {
  const S = createSet(game, { ...SITE, name: 'prison-' + mode });
  const set = { S, mode, holders: 0, cellDoor: null, officeDoor: null };
  if (mode === 'full') {
    const M = blockMaterials(S);
    buildCorridor(S, M);
    set.cellDoor = buildCell(S, M, game);
    buildDayroom(S, M);
  }
  const office = buildOffice(S, PRISON.office.x, PRISON.office.z);
  set.officeDoor = office.door;
  // a dark shell around the whole set: where the camera's near plane cuts a wall, it shows dark fill instead of the open
  // Gulf 300 m below
  const shell = new THREE.Mesh(
    new THREE.BoxGeometry(48, 9, 18),
    new THREE.MeshBasicMaterial({ color: 0x0b0c0d, side: THREE.BackSide }),
  );
  shell.position.set(mode === 'full' ? 15 : PRISON.office.x, 1.5, -1);
  S.add(shell);
  S.build();
  set.api = {
    mode,
    root: S.root,
    cellDoor: set.cellDoor,
    officeDoor: set.officeDoor,
    spot: prisonSpot,
    seatPlayer: (ctx, at) => seatPlayer(game, at),
  };
  return set;
}

function blockMaterials(S) {
  return {
    // painted block: low ambient so corners fall off into shadow (the lights do the work)
    wallUp: gritty(
      S,
      S.surf(
        'cmu',
        { c: [170, 172, 166], wear: 0.7 },
        { rough: 0.9, ambient: 0x020202 },
      ),
      { amount: 2.2, scale: 1.7 },
    ),
    wallLow: gritty(
      S,
      S.surf(
        'cmu',
        { c: [84, 98, 108], wear: 0.8 },
        { rough: 0.7, ambient: 0x020202 },
      ),
      { amount: 2, scale: 1.7 },
    ),
    // the cell (Nov 20 polish): painted block with real mortar depth, chipped paint and stains, grime up from the
    // floor and shadow in the corners and along the ceiling (prisonLook.js paintedBlock / roomGrime)
    cellWall: roomGrime(
      S,
      gritty(
        S,
        paintedBlock(S, { paint: [168, 163, 150], wear: 0.9, seed: 41 }),
        {
          amount: 1.7,
          scale: 1.4,
        },
      ),
      CELL_ROOM,
    ),
    cellBase: paintedSteel(S, 0x3d4144, {
      seed: 12,
      wear: 0.6,
      meters: 0.6,
      metal: 0.05,
    }),
    // a painted concrete slab overhead (the scan's pits read as craters this close)
    cellCeil: roomGrime(
      S,
      S.surf(
        'concrete',
        { c: [168, 165, 156], wear: 0.6 },
        { rough: 0.95, ambient: 0x020202 },
      ),
      CELL_ROOM,
      { k: 0.9 },
    ),
    mirror: polishedSteel(S),
    bracket: paintedSteel(S, 0x9a9fa2, {
      seed: 15,
      wear: 0.6,
      meters: 0.5,
      metal: 0.3,
    }),
    rivet: paintedSteel(S, 0x4a5258, {
      seed: 14,
      wear: 0.5,
      meters: 0.3,
      metal: 0.4,
    }),
    floor: S.scanned('concrete', {
      rough: 0.55,
      meters: 2.4,
      tint: 0xb8b8b4,
      ambient: 0x020202,
    }),
    cellFloor: roomGrime(
      S,
      S.scanned('concrete', {
        rough: 0.85,
        meters: 1.8,
        tint: 0x9a9890,
        ambient: 0x020202,
      }),
      CELL_ROOM,
    ),
    ceil: S.scanned('plaster', {
      rough: 1,
      meters: 2,
      tint: 0xa8a8a4,
      ambient: 0x030303,
    }),
    steel: brushedSteel(S, { seed: 4 }),
    paintedSteel: paintedSteel(S, 0x67717a, {
      seed: 3,
      wear: 0.7,
      meters: 0.8,
    }),
    bars: paintedSteel(S, 0x2e3338, {
      seed: 5,
      wear: 0.5,
      meters: 0.5,
      r: 0.45,
    }),
    housing: S.flat(0xd8d9d2, { rough: 0.5 }),
    tube: S.glow(0xe6f2ea, 2.2),
    dawn: S.glow(0xffe0b4, 4.6),
    tubeWarm: S.glow(0xffe8c8, 0.9), // the cell's caged tubes, turned low for the night count
    dark: S.flat(0x050607, { rough: 1 }),
    line: S.flat(0xb8921f, { rough: 0.65 }),
    pipe: paintedSteel(S, 0x7a7f84, {
      seed: 6,
      wear: 0.4,
      meters: 0.6,
      metal: 0.5,
    }),
    tv: S.flat(0x0d0f12, { rough: 0.2 }),
    book: S.flat(0x6a2a26, { rough: 0.8 }),
    bookB: S.flat(0x2a465e, { rough: 0.8 }),
    paper: S.flat(0xe8e4d8, { rough: 0.95, ambient: 0x080808 }),
    cup: S.flat(0xd8d2c4, { rough: 0.35 }),
    rubber: S.flat(0x1a1b1c, { rough: 0.9 }),
    redGlow: S.glow(0xff2a1e, 2.4),
    soap: S.flat(0xd9cfa8, { rough: 0.6 }),
    cupBlue: S.flat(0x3d6f9a, { rough: 0.45 }),
    brush: S.flat(0xe0e2e4, { rough: 0.4 }),
  };
}

// The corridor: 3.2 m wide, x -3.4 .. 30, two-tone painted block, polished concrete, caged fluorescent fixtures (one
// failing), grey steel doors both sides, conduit, a camera dome.
function buildCorridor(S, M) {
  const X0 = -3.4;
  const X1 = 30.0;
  const H = 3.2;
  S.box(M.floor, X0 - 0.2, -0.3, -1.8, X1, 0, 1.8);
  S.box(M.ceil, X0 - 0.2, H, -1.8, X1, H + 0.2, 1.8);
  // painted lines with rounded ends, worn
  S.round(M.line, X0 + 0.3, -0.002, 1.14, X1 - 0.3, 0.004, 1.22, 0.003);
  S.round(M.line, X0 + 0.3, -0.002, -1.22, X1 - 0.3, 0.004, -1.14, 0.003);
  // both walls with an opening for every cell door (the library's steel door in its frame stands in each one);
  // the north wall is open to the dayroom between x 3.4 and 9.4 (two square columns with rounded corners)
  wallWithDoors(S, M, X0, X1, 1.6, 1.8, H, SOUTH_DOORS);
  wallWithDoors(
    S,
    M,
    X0,
    3.4,
    -1.8,
    -1.6,
    H,
    NORTH_DOORS.filter((x) => x < 3.4),
  );
  wallWithDoors(
    S,
    M,
    9.4,
    X1,
    -1.8,
    -1.6,
    H,
    NORTH_DOORS.filter((x) => x > 9.4),
  );
  S.box(M.wallUp, 3.4, 2.5, -1.8, 9.4, H, -1.6);
  for (const x of [5.4, 7.4]) {
    S.round(M.wallLow, x - 0.16, 0, -1.82, x + 0.16, 1.2, -1.48, 0.03, {
      collide: true,
    });
    S.round(M.wallUp, x - 0.16, 1.2, -1.82, x + 0.16, 2.5, -1.48, 0.03, {
      collide: true,
    });
  }
  // rubber base along both walls (no hard floor-to-wall line)
  for (const z of [1.585, -1.585]) {
    S.round(M.rubber, X0, 0, z - 0.012, X1, 0.1, z + 0.012, 0.004);
  }
  floorAO(S, X0, 1.6, X1, 1.6, 1, 0.5, 0.55);
  floorAO(S, X0, -1.6, X1, -1.6, -1, 0.5, 0.55);
  // the west end: the library's sliding mesh gate onto a dark sally port (the opening z -1.25 .. 1.25)
  S.box(M.wallUp, X0 - 0.2, 0, -1.8, X0, H, -1.25);
  S.box(M.wallUp, X0 - 0.2, 0, 1.25, X0, H, 1.8);
  S.box(M.wallUp, X0 - 0.2, 2.1, -1.25, X0, H, 1.25);
  S.box(M.dark, X0 - 1.4, 0, -1.3, X0 - 1.2, 2.3, 1.3);
  S.box(M.dark, X0 - 1.4, -0.3, -1.4, X0 - 0.2, 0, 1.4, { collide: false });
  S.box(M.dark, X0 - 1.4, 2.3, -1.4, X0 - 0.2, 2.5, 1.4, { collide: false });
  S.solid(X0 - 0.2, 0, -1.25, X0 + 0.25, 2.3, 1.25);
  // panel along the model's -x, its track running on past it into the north wall: turned to run along z
  S.model('prison_gate', X0 + 0.13, 0, -1.28, Math.PI / 2, { look: gateLook });
  // the east end wall (the office's west wall stands behind it): the office door opening at z 0.55 .. 1.45
  S.box(M.wallUp, 29.8, 0, -1.8, X1, H, 0.55);
  S.box(M.wallUp, 29.8, 0, 1.45, X1, H, 1.8);
  S.box(M.wallUp, 29.8, 2.1, 0.55, X1, H, 1.45);
  // the other cells' doors along both walls (closed, dark behind their barred windows); Mari's is the cell's own
  SOUTH_DOORS.forEach((x, i) => {
    if (i > 0) corridorDoor(S, M, x, 1, i);
  });
  // the last two on the north side, by the office, are the solitary cells: keypad doors with a barred slot
  NORTH_DOORS.forEach((x, i) =>
    corridorDoor(S, M, x, -1, i + 20, {
      solitary: i >= NORTH_DOORS.length - 2,
    }),
  );
  // caged fluorescent fixtures every 3.2 m (the user's model), a real light on every other one, one tube failing
  for (let x = -1.6; x < X1; x += 3.2) {
    S.model('caged_fluorescent', x, H - 0.19, 0, 0);
    S.round(M.tube, x - 0.5, H - 0.12, -0.06, x + 0.5, H - 0.08, 0.06, 0.015);
  }
  const lights = [1.6, 8.0, 14.4, 20.8, 27.2].map((x) =>
    S.light(x, H - 0.55, 0, 0xe8f2ea, 9, 7),
  );
  const bad = S.glow(0xe6f2ea, 2.2);
  S.round(bad, 20.3, H - 0.115, -0.06, 21.3, H - 0.075, 0.06, 0.015);
  flicker(S, lights[3], bad, { seed: 9 });
  // conduit and a sprinkler pipe with hangers under the ceiling, a camera dome, the exit sign over the office door
  S.cyl(M.pipe, (X0 + X1) / 2, H - 0.12, 1.3, 0.025, X1 - X0, {
    axis: 'x',
    seg: 12,
  });
  S.cyl(M.pipe, (X0 + X1) / 2, H - 0.16, -1.32, 0.04, X1 - X0, {
    axis: 'x',
    seg: 14,
  });
  for (let x = X0 + 1; x < X1; x += 2.4) {
    S.cyl(M.pipe, x, H - 0.06, 1.3, 0.006, 0.12, { seg: 6 });
    S.cyl(M.pipe, x, H - 0.08, -1.32, 0.006, 0.16, { seg: 6 });
  }
  // wall cameras (the-prison's model) high on the walls, each looking along the corridor
  wallCamera(S, 3.9, 1, 0.35);
  wallCamera(S, 14.8, -1, -0.35);
  wallCamera(S, 27.2, 1, -0.35);
  S.round(M.paintedSteel, 29.68, 2.3, 0.75, 29.8, 2.52, 1.25, 0.012);
  S.box(M.redGlow, 29.672, 2.36, 0.85, 29.68, 2.46, 1.15, { collide: false });
  const sign = S.picture(512, 128, drawBlockSign);
  S.quad(sign, 0.9, 2.55, -1.595, 1.8, 0.45, 0);
  const plate = S.picture(512, 128, drawCounselorPlate);
  S.quad(plate, 29.79, 2.25, 0.25, 0.4, 0.1, -Math.PI / 2);
}

// a corridor wall from (xa, za) to (xb, zb): the lower 1.2 m in the dark band color, block above
function wall2(S, M, xa, za, xb, zb, H) {
  S.box(M.wallLow, xa, 0, za, xb, 1.2, zb);
  S.box(M.wallUp, xa, 1.2, za, xb, H, zb);
}

// ---------------------------------------------------------------- cell doors (the library's steel door)
// public/assets/models/story/prison_cell_door.glb (tools/v2/story/build_prison_props.sh): the user's old prison door,
// repainted gray-blue, two nodes around the frame's center: the frame (prison_door_2_2) and the leaf (prison_door_2_3).
// In the model the door's width runs along z (hinges at z -0.5, handles at z +0.35) and its thickness along x; turned
// by +-90 degrees it stands in a wall that runs along x. Leaf: a barred viewing window, a food hatch, worn paint.
const DOOR_HALF = 0.532; // the frame's half width (the wall opening)
const DOOR_TOP = 2.2;
const DOOR_Z = 0.1; // the frame's center, this deep into the wall from the corridor face
// door centers along the corridor walls (x): south i * 3.2 + 2.4 (the first one is Mari's), north i * 3.2 + 0.6
const SOUTH_DOORS = [2.4, 5.6, 8.8, 12.0, 15.2, 18.4, 21.6, 24.8, 28.0];
const NORTH_DOORS = [0.6, 10.2, 13.4, 16.6, 19.8, 23.0, 26.2];

// A corridor wall from xa to xb (za .. zb thick) with a door-sized opening at every x in `doors`: the two-tone block
// between them and the block header over each frame
function wallWithDoors(S, M, xa, xb, za, zb, H, doors) {
  let x = xa;
  for (const cx of [...doors].sort((p, q) => p - q)) {
    wall2(S, M, x, za, cx - DOOR_HALF, zb, H);
    S.box(M.wallUp, cx - DOOR_HALF, DOOR_TOP, za, cx + DOOR_HALF, H, zb);
    x = cx + DOOR_HALF;
  }
  wall2(S, M, x, za, xb, zb, H);
}

// the door model's yaw and frame center for a wall: side +1 = south wall (corridor face z 1.6, facing -z),
// -1 = north wall (face z -1.6, facing +z)
function doorPlace(cx, side) {
  return {
    x: cx,
    z: side * (1.6 + DOOR_Z),
    yaw: side > 0 ? Math.PI / 2 : -Math.PI / 2,
  };
}

// steel rivets round the leaf's edges on both faces (model frame: faces at x -0.054 / +0.062, z across, y up)
let rivetGeo = null;
function rivets(material) {
  if (!rivetGeo) {
    const parts = [];
    const dome = new THREE.SphereGeometry(
      0.0075,
      8,
      4,
      0,
      Math.PI * 2,
      0,
      Math.PI / 2,
    );
    const put = (x, y, z, face) => {
      const g = dome.clone();
      g.rotateZ(face > 0 ? -Math.PI / 2 : Math.PI / 2);
      g.translate(x, y, z);
      parts.push(g);
    };
    for (const [fx, face] of [
      [0.06, 1],
      [-0.052, -1],
    ]) {
      for (let y = 0.1; y <= 2.12; y += 0.12) {
        put(fx, y, -0.465, face);
        put(fx, y, 0.47, face);
      }
      for (let z = -0.39; z <= 0.4; z += 0.12) {
        put(fx, 0.085, z, face);
        put(fx, 2.12, z, face);
      }
    }
    rivetGeo = mergeGeometries(parts.map((g) => g.toNonIndexed()));
    parts.forEach((g) => g.dispose());
    dome.dispose();
  }
  const m = new THREE.Mesh(rivetGeo, material);
  m.name = 'rivets';
  return m;
}

// worn steel: keep the scan's paint and rust, give the metal a little sheen in the dim cell block
function doorLook(mt) {
  mt.metalness = 0.35;
  mt.metalnessMap = null;
  mt.roughness = 0.9;
  mt.envMapIntensity = 1.6;
  mt.needsUpdate = true;
}

function gateLook(mt) {
  mt.color.multiply(new THREE.Color(0xa9aeb2));
  mt.metalness = 0.5;
  mt.metalnessMap = null;
  mt.roughness = 0.75;
  mt.needsUpdate = true;
}

// the solitary door's rusty brown and blue paint, cooled toward the block's gray-blue and dulled
function solitaryLook(mt) {
  mt.color.multiply(new THREE.Color(0x9ea7ae));
  mt.metalness = 0.3;
  mt.metalnessMap = null;
  mt.roughness = 0.85;
  mt.needsUpdate = true;
}

// A security camera (the-prison's wall camera) on a corridor wall at x, side +1 south / -1 north, turned `pan`
// radians along the corridor; its wall plate is the model's +z face
function wallCamera(S, x, side, pan, y = 2.55) {
  const face = side * 1.6;
  const yaw = (side > 0 ? 0 : Math.PI) + pan;
  S.model('prison_wall_camera', x, y, face - side * 0.17, yaw, {
    look: cameraLook,
  });
}

function cameraLook(mt) {
  mt.roughness = 0.6;
  mt.metalness = 0.2;
  mt.metalnessMap = null;
  mt.needsUpdate = true;
}

// a closed cell door on the corridor wall: the library door in its frame, rivets, dark behind its barred window and
// a stenciled number over it
function corridorDoor(S, M, cx, side, n, o = {}) {
  const at = doorPlace(cx, side);
  S.model('prison_cell_door', at.x, 0, at.z, at.yaw, {
    look: doorLook,
    onLoad: (g) => {
      const leaf = g.getObjectByName('prison_door_2_3');
      if (!leaf) return;
      // a solitary cell keeps the frame and takes the solitary door's leaf instead
      if (o.solitary) leaf.visible = false;
      else leaf.add(rivets(M.rivet));
    },
  });
  if (o.solitary) {
    S.model('prison_solitary_door', cx, 0.045, at.z, side > 0 ? Math.PI : 0, {
      look: solitaryLook,
    });
  }
  // the cell behind, unlit
  const back = side * 1.8;
  S.box(
    M.dark,
    cx - DOOR_HALF,
    0,
    Math.min(back, back + side * 0.02),
    cx + DOOR_HALF,
    DOOR_TOP,
    Math.max(back, back + side * 0.02),
    {
      collide: false,
    },
  );
  S.solid(
    cx - DOOR_HALF,
    0,
    Math.min(side * 1.6, side * 1.8),
    cx + DOOR_HALF,
    DOOR_TOP,
    Math.max(side * 1.6, side * 1.8),
  );
  doorNumber(S, cx, side * 1.6, side, n);
}

// the stenciled number over a cell door (101-132 in a 4 x 8 atlas)
const DOOR_NUMS = new Map();
function doorNumber(S, cx, zf, side, n) {
  if (!DOOR_NUMS.has(S)) {
    DOOR_NUMS.set(
      S,
      S.picture(512, 512, drawDoorNumbers, { transparent: true }),
    );
  }
  const nums = DOOR_NUMS.get(S);
  const q = S.quad(
    nums,
    cx,
    2.38,
    zf - side * 0.002,
    0.34,
    0.12,
    side > 0 ? Math.PI : 0,
  );
  const k = n % 32;
  const uv = q.geometry.attributes.uv;
  const u0 = (k % 4) / 4;
  const v0 = 1 - (Math.floor(k / 4) + 1) / 8;
  uv.setXY(0, u0, v0 + 1 / 8);
  uv.setXY(1, u0 + 1 / 4, v0 + 1 / 8);
  uv.setXY(2, u0, v0);
  uv.setXY(3, u0 + 1 / 4, v0);
  uv.needsUpdate = true;
}

// Mari's cell: grey block, a steel bunk with thin stained mattresses, a stainless toilet-sink, a desk shelf, a barred
// window high in the back wall with a cold shaft of first light. Returns the sliding steel door.
function buildCell(S, M, game) {
  const C = PRISON.cell;
  // 3.1 m to the ceiling (user: a foot higher than the first cell; the window, shaft and fixtures moved up with it)
  const H = 3.1;
  const WY0 = 2.3; // the window opening's sill
  const WY1 = 2.75; // and its head
  S.box(M.cellFloor, C.x0 - 0.2, -0.3, C.z0, C.x1 + 0.2, 0, C.z1 + 0.2);
  S.box(M.cellCeil, C.x0 - 0.2, H, C.z0, C.x1 + 0.2, H + 0.2, C.z1 + 0.2);
  // the cell's own front wall skin (the corridor's two-tone paint is the other face of the same block), with the
  // door opening
  const dx0 = C.doorX - DOOR_HALF;
  const dx1 = C.doorX + DOOR_HALF;
  S.box(M.cellWall, C.x0, 0, C.z0, dx0, H, C.z0 + 0.012, { collide: false });
  S.box(M.cellWall, dx1, 0, C.z0, C.x1, H, C.z0 + 0.012, { collide: false });
  S.box(M.cellWall, dx0, DOOR_TOP, C.z0, dx1, H, C.z0 + 0.012, {
    collide: false,
  });
  cellJoins(S, M, C, H, dx0, dx1);
  S.box(M.cellWall, C.x0 - 0.2, 0, C.z0, C.x0, H, C.z1 + 0.2);
  S.box(M.cellWall, C.x1, 0, C.z0, C.x1 + 0.2, H, C.z1 + 0.2);
  // back wall with the window opening (x WX0 .. WX1, y 2.0 .. 2.45), a deep splayed reveal
  const WX0 = 1.85;
  const WX1 = 2.75;
  S.box(M.cellWall, C.x0, 0, C.z1, C.x1, WY0, C.z1 + 0.2);
  S.box(M.cellWall, C.x0, WY1, C.z1, C.x1, H, C.z1 + 0.2);
  S.box(M.cellWall, C.x0, WY0, C.z1, WX0, WY1, C.z1 + 0.2);
  S.box(M.cellWall, WX1, WY0, C.z1, C.x1, WY1, C.z1 + 0.2);
  S.box(M.dawn, WX0, WY0, C.z1 + 0.17, WX1, WY1, C.z1 + 0.19, {
    collide: false,
  });
  for (let x = WX0 + 0.1; x < WX1; x += 0.16)
    S.cyl(M.bars, x, (WY0 + WY1) / 2, C.z1 + 0.07, 0.016, WY1 - WY0, {
      seg: 10,
    });
  S.round(
    M.bars,
    WX0,
    WY0 + 0.2,
    C.z1 + 0.04,
    WX1,
    WY0 + 0.25,
    C.z1 + 0.1,
    0.01,
  );
  for (const [xa, za, xb, zb, sd] of [
    [C.x0, C.z0, C.x0, C.z1, -1],
    [C.x1, C.z0, C.x1, C.z1, 1],
    [C.x0, C.z1, C.x1, C.z1, -1],
  ]) {
    floorAO(S, xa, za, xb, zb, sd, 0.42, 0.6);
  }
  // (Nov 20: the bigger room spread the light thin; shaft, dust, window glow and the warm bounce lifted back, the cold
  // fluorescent fill lowered for the contrast the user liked)
  // the low morning sun through the bars: a warm shaft with dust, the barred patch on the floor where Mari stands,
  // its warm bounce off the floor, and the cold block around it left in shadow
  windowShaft(
    S,
    game,
    {
      x0: WX0 + 0.02,
      x1: WX1 - 0.02,
      y0: WY0 + 0.02,
      y1: WY1 - 0.02,
      z: C.z1 + 0.02,
    },
    [0.22, -1, -0.82],
    {
      color: 0xffc98e,
      beam: 0.15,
      patch: 1.1,
      dust: 760,
      dustSize: 0.022,
    },
  );
  S.light((WX0 + WX1) / 2, WY0 + 0.15, C.z1 - 0.45, 0xffc48a, 3.2, 3.6);
  S.light(2.7, 0.3, 4.9, 0xffb27a, 3.2, 3.4);
  // two caged fluorescent fixtures (the user's model, as in the corridor), their tubes turned low and warm: the
  // window stays the light of the scene, these only keep the corners from going black
  for (const fz of [3.2, 5.3]) {
    S.model('caged_fluorescent', 2.3, H - 0.19, fz, Math.PI / 2, {
      scale: 0.8,
    });
    S.round(
      M.tubeWarm,
      2.26,
      H - 0.12,
      fz - 0.4,
      2.34,
      H - 0.085,
      fz + 0.4,
      0.012,
    );
  }
  S.light(2.3, H - 0.45, 4.25, 0xffe2bd, 1.4, 5.5);
  // corridor light leaking in round the door and through its slot: a cold fill on the front of the cell
  S.light(2.3, 1.7, 2.15, 0xa8bccf, 1.8, 3.2);

  // ---- four beds (2 x 2): two stacks of the library's wall-hung steel bunks along the east wall, the one on your
  // left when you look in from the door (user, Nov 20). Near the door: Keisha below, Mari's bed above; at the back:
  // Dolores below, Rosa above. Each upper bunk turned end for end; the pillows of the lower ones face the door.
  for (const z of [3.125, 5.375]) {
    S.model('prison_wall_bunk', C.x1 - 0.392, 0, z, Math.PI, {
      look: bunkLook,
    });
    S.model('prison_wall_bunk', C.x1 - 0.392, 1.08, z, Math.PI, {
      look: bunkLook,
      stretch: [1, 1, -1],
    });
    S.solid(C.x1 - 0.78, 0, z - 0.98, C.x1, 0.5, z + 0.98);
    S.solid(C.x1 - 0.78, 1.08, z - 0.98, C.x1, 1.58, z + 0.98);
    S.blob(C.x1 - 0.42, z, 1.0, 2.3, 0.5);
    bunkBrackets(S, M, C.x1, 0, z);
    bunkBrackets(S, M, C.x1, 1.08, z);
  }
  // a tally of days scratched on the wall over Mari's bunk, a photo taped over Dolores' pillow
  const tally = S.picture(256, 128, drawTally, {
    transparent: true,
    ambient: 0x040404,
  });
  S.quad(tally, C.x1 - 0.006, 2.2, 3.1, 0.5, 0.25, -Math.PI / 2);
  const photo = S.picture(128, 96, drawSnapshot);
  S.quad(photo, C.x1 - 0.006, 0.86, 4.75, 0.13, 0.1, -Math.PI / 2);

  // ---- the stainless toilet-sink combination (the library's prison unit) on the back wall, left of the window as
  // you look in: its back to the wall, the sink tower toward the window, the bowl toward the west wall
  const TX = 1.0;
  S.model('prison_toilet_sink', TX, 0, C.z1 - 0.4, Math.PI / 2, {
    look: stainlessLook,
  });
  S.solid(TX - 0.36, 0, C.z1 - 0.8, TX + 0.36, 1.08, C.z1);
  S.blob(TX, C.z1 - 0.4, 0.85, 0.95, 0.5);
  // the polished steel mirror over the sink: a plate with rounded corners and a rolled edge on four tamper screws
  steelMirrorBack(S, M, C.z1, 1.5, TX + 0.12);
  // a toilet roll on the floor by the bowl
  S.lathe(
    M.paper,
    TX - 0.62,
    0,
    C.z1 - 0.3,
    [
      [0.02, 0],
      [0.058, 0],
      [0.06, 0.004],
      [0.06, 0.1],
      [0.058, 0.104],
      [0.02, 0.104],
      [0.02, 0],
    ],
    { seg: 24 },
  );
  S.blob(TX - 0.62, C.z1 - 0.3, 0.2, 0.2, 0.5);
  // a thin prison towel over a steel towel bar on the west wall, past the desk
  towelOnBar(S, M, C.x0, 1.55, 3.45, -1);

  // ---- desk shelf and bolted stool on the west wall near the door
  S.round(M.paintedSteel, C.x0, 0.74, 1.95, 0.4, 0.78, 2.9, 0.012, {
    collide: true,
  });
  S.round(M.paintedSteel, C.x0, 0.42, 2.37, 0.06, 0.74, 2.49, 0.008);
  S.cyl(M.paintedSteel, 0.68, 0.23, 2.43, 0.04, 0.46, { seg: 14 });
  S.lathe(
    M.paintedSteel,
    0.68,
    0.45,
    2.43,
    [
      [0.001, 0],
      [0.16, 0],
      [0.175, 0.012],
      [0.17, 0.035],
      [0.001, 0.035],
    ],
    { seg: 28 },
  );
  S.cyl(M.paintedSteel, 0.68, 0.01, 2.43, 0.12, 0.02, { seg: 20 });
  S.solid(0.52, 0, 2.27, 0.84, 0.48, 2.59);
  S.blob(0.68, 2.43, 0.5, 0.5, 0.4);
  S.round(M.book, 0.05, 0.78, 2.05, 0.28, 0.815, 2.33, 0.006);
  S.round(M.bookB, 0.07, 0.815, 2.07, 0.26, 0.845, 2.29, 0.006, { yaw: 0.12 });
  S.round(M.paper, 0.1, 0.78, 2.51, 0.34, 0.784, 2.81, 0.002, { yaw: -0.2 });
  S.lathe(
    M.cup,
    0.18,
    0.78,
    2.7,
    [
      [0.001, 0],
      [0.032, 0],
      [0.037, 0.095],
      [0.033, 0.095],
      [0.029, 0.006],
      [0.001, 0.006],
    ],
    { seg: 20 },
  );

  // a toothbrush in a plastic cup and a worn bar of soap on the desk
  S.lathe(
    M.cupBlue,
    0.3,
    0.78,
    2.2,
    [
      [0.001, 0],
      [0.03, 0],
      [0.036, 0.1],
      [0.032, 0.1],
      [0.026, 0.006],
      [0.001, 0.006],
    ],
    { seg: 18 },
  );
  S.tube(
    M.brush,
    [
      [0.3, 0.82, 2.2],
      [0.285, 0.92, 2.22],
      [0.275, 0.96, 2.23],
    ],
    0.005,
  );
  S.round(M.soap, 0.28, 0.78, 2.37, 0.36, 0.805, 2.42, 0.012, { yaw: 0.3 });

  // ---- the cell door: the library's steel door in its frame, hinged on the west side, swinging out into the corridor
  return cellDoor(S, M, PRISON.cell.doorX);
}

// Mari's door: the frame stands in the wall; the leaf (with its rivets) moves to a pivot on the hinge line, so the
// door turns about its hinges. door.set(1) = open (about 95 degrees, into the corridor).
function cellDoor(S, M, cx) {
  const at = doorPlace(cx, 1);
  const pivot = new THREE.Group();
  // hinge line: the leaf's west edge (model z -0.5 -> world x cx - 0.5), mid-thickness (model x 0.01 -> world z - 0.01)
  pivot.position.set(cx - 0.5, 0, at.z - 0.01);
  const OPEN = 1.66;
  const door = S.customDoor(
    pivot,
    [cx - 0.5, 0, 1.6, cx + 0.5, DOOR_TOP, 1.8],
    (t) => {
      pivot.rotation.y = OPEN * t;
    },
  );
  S.model('prison_cell_door', at.x, 0, at.z, at.yaw, {
    look: doorLook,
    onLoad: (g) => {
      const leaf = g.getObjectByName('prison_door_2_3');
      if (!leaf) return;
      leaf.add(rivets(M.rivet));
      // attach with the door shut, then put it back where it is now
      const t = door.t;
      pivot.rotation.y = 0;
      pivot.updateMatrixWorld(true);
      g.updateMatrixWorld(true);
      pivot.attach(leaf);
      door.set(t);
    },
  });
  // the cell behind its own front wall: block skin on the cell side (the corridor's wall paint stays outside)
  return door;
}

// Two straight steel brackets under a wall-hung bunk on the wall at x (facing -x), base height y, middle z: a flat
// bar up the wall, an arm under the frame and a 45 degree brace between them, welded square (the library bunk's own
// braces stood out at odd angles; bunk_no_braces.py takes them off)
function bunkBrackets(S, M, x, y, z) {
  const arm = 0.62; // how far the arm reaches under the frame
  const top = y + 0.355; // the underside of the bunk's frame
  const drop = y > 0.5 ? 0.42 : 0.3; // the lower bunk's brace is shorter (the floor)
  for (const dz of [-0.72, 0.72]) {
    const zc = z + dz;
    S.round(
      M.bracket,
      x - 0.012,
      top - drop - 0.04,
      zc - 0.03,
      x,
      top + 0.01,
      zc + 0.03,
      0.004,
    );
    S.round(
      M.bracket,
      x - arm,
      top - 0.04,
      zc - 0.018,
      x,
      top,
      zc + 0.018,
      0.004,
    );
    // the brace from low on the wall plate up to the arm, a box turned about z
    const run = drop - 0.03;
    const len = Math.hypot(run, run);
    S.rbox(
      M.bracket,
      x - run / 2,
      top - 0.02 - run / 2,
      zc,
      len,
      0.035,
      0.03,
      0,
      {
        roll: -Math.PI / 4,
      },
    );
    for (const by of [top - drop + 0.0, top - 0.06]) {
      S.cyl(M.steel, x - 0.016, by, zc, 0.009, 0.008, { axis: 'x', seg: 10 });
    }
  }
}

// The library bunk: its brackets are white plastic-looking paint; gray them down to worn steel, keep the bedding
function bunkLook(mt) {
  mt.color.multiply(new THREE.Color(0xc4c4c0));
  mt.roughness = 0.85;
  mt.metalnessMap = null;
  mt.metalness = 0.15;
  mt.needsUpdate = true;
}

// The toilet-sink's scan reads like concrete under the cell's dim fill: stainless with a satin sheen, its grime kept
function stainlessLook(mt) {
  mt.color.multiply(new THREE.Color(0xd2d6da));
  mt.metalnessMap = null;
  mt.metalness = 0.6;
  mt.roughness = 0.55;
  mt.envMapIntensity = 2.2;
  mt.needsUpdate = true;
}

// A polished stainless mirror on the back wall at z (facing -z), center (y, x): 0.32 x 0.42 m, 6 mm plate with a
// rolled edge, four domed tamper screws
function steelMirrorBack(S, M, z, y, x) {
  const w = 0.32;
  const h = 0.42;
  S.round(
    M.mirror,
    x - w / 2,
    y - h / 2,
    z - 0.008,
    x + w / 2,
    y + h / 2,
    z,
    0.003,
    { seg: 2 },
  );
  const e = 0.006;
  const zs = z - 0.008;
  S.tube(
    M.steel,
    [
      [x - w / 2 + e, y - h / 2 + e, zs],
      [x - w / 2 + e, y + h / 2 - e, zs],
      [x + w / 2 - e, y + h / 2 - e, zs],
      [x + w / 2 - e, y - h / 2 + e, zs],
      [x - w / 2 + e, y - h / 2 + e, zs],
    ],
    0.005,
    { seg: 40, tension: 0 },
  );
  for (const dy of [-1, 1]) {
    for (const dx of [-1, 1]) {
      const sy = y + dy * (h / 2 - 0.025);
      const sx = x + dx * (w / 2 - 0.025);
      S.cyl(M.steel, sx, sy, zs - 0.002, 0.0075, 0.004, {
        axis: 'z',
        seg: 12,
        r1: 0.005,
      });
    }
  }
}

// A thin prison towel folded over a steel towel bar on the wall at x (facing -x, or +x with dir -1): the bar stands 6 cm off the wall on
// two brackets; the towel goes over it in one fold, the wall-side half shorter, both halves with real thickness and
// soft folds that deepen toward the hems. (barY, z) = the bar's middle.
function towelOnBar(S, M, x, barY, z, dir = 1) {
  const off = 0.06;
  const half = 0.22;
  const Rb = 0.011;
  S.cyl(M.steel, x - dir * off, barY, z, Rb, half * 2, { axis: 'z', seg: 16 });
  for (const dz of [-half, half]) {
    S.cyl(M.steel, x - (dir * off) / 2, barY, z + dz, 0.008, off, {
      axis: 'x',
      seg: 12,
    });
    S.cyl(M.steel, x - dir * 0.004, barY, z + dz, 0.022, 0.008, {
      axis: 'x',
      seg: 18,
    });
    S.cyl(M.steel, x - dir * off, barY, z + dz, 0.013, 0.012, {
      axis: 'z',
      seg: 14,
    });
  }
  S.add(towelMesh(S, x - dir * off, barY, z, Rb, dir));
}

function towelMaterial(S) {
  const mat = wool(S, [196, 192, 180], { seed: 34, meters: 0.5 });
  const nor = S.texture(
    'setpieces/nicoHouse/tex/terry_cloth_nor_gl.jpg',
    false,
  );
  nor.repeat.set(4, 4);
  mat.normalMap = nor;
  mat.normalScale.setScalar(0.9);
  mat.side = THREE.DoubleSide;
  mat.roughness = 1;
  return mat;
}

function towelMesh(S, hx, hy, hz, barR, dir = 1) {
  const W = 0.36; // the towel's width
  const BACK = 0.3; // the wall-side half below the bar
  const FRONT = 0.44; // the room-side half
  const T = 0.006; // cloth thickness
  const NU = 20;
  const NS = 48;
  const R = barR + T / 2 + 0.001; // the fold's radius around the bar
  const ARC = Math.PI * R;
  const L = BACK + ARC + FRONT;
  // the cloth's middle line in (out, y): out = toward the room from the bar's center
  const path = (s) => {
    if (s < BACK) {
      const d = BACK - s;
      return [-R - d * 0.035, hy - d];
    }
    if (s < BACK + ARC) {
      const th = Math.PI - (s - BACK) / R;
      return [R * Math.cos(th), hy + R * Math.sin(th)];
    }
    const d = s - BACK - ARC;
    return [R + d * 0.07, hy - d];
  };
  const pos = [];
  const uvs = [];
  const index = [];
  const sheet = (side) => {
    const base = pos.length / 3;
    for (let j = 0; j <= NS; j++) {
      const s = (j / NS) * L;
      const [o0, y0] = path(s);
      const [o1, y1] = path(Math.min(L, s + 0.002));
      const [oa, ya] = path(Math.max(0, s - 0.002));
      // the normal of the middle line (in the out / y plane), pointing away from the bar on the outer face
      let tx = o1 - oa;
      let ty = y1 - ya;
      const tl = Math.hypot(tx, ty) || 1;
      tx /= tl;
      ty /= tl;
      const nx = -ty;
      const ny = tx;
      // folds: shallow at the bar (pulled taut over it), deeper toward each hem
      const fromBar = s < BACK ? BACK - s : s > BACK + ARC ? s - BACK - ARC : 0;
      const amp = 0.003 + 0.014 * Math.min(1, fromBar / 0.35);
      const flare = 1 + 0.05 * Math.min(1, fromBar / 0.4);
      for (let i = 0; i <= NU; i++) {
        const u = i / NU - 0.5;
        const fold =
          Math.sin(u * Math.PI * 4.2 + (s < BACK ? 0.7 : 2.1)) * amp +
          Math.sin(u * Math.PI * 9 + s * 4) * amp * 0.3;
        const k = fold + (side * T) / 2;
        const out = o0 + nx * k;
        const y = y0 + ny * k;
        pos.push(hx - dir * out, y, hz + u * W * flare);
        uvs.push((u * W) / 0.5, s / 0.5);
      }
    }
    return base;
  };
  const a = sheet(-1);
  const b = sheet(1);
  const row = NU + 1;
  for (let j = 0; j < NS; j++) {
    for (let i = 0; i < NU; i++) {
      const p = a + j * row + i;
      index.push(p, p + row, p + 1, p + 1, p + row, p + row + 1);
      const q = b + j * row + i;
      index.push(q, q + 1, q + row, q + 1, q + row + 1, q + row);
    }
  }
  // the edges: stitch the two layers along both sides and both hems (the cloth's thickness)
  const stitch = (p0, p1, q0, q1) => index.push(p0, q0, p1, p1, q0, q1);
  for (let j = 0; j < NS; j++) {
    stitch(a + j * row, a + (j + 1) * row, b + j * row, b + (j + 1) * row);
    stitch(
      b + j * row + NU,
      b + (j + 1) * row + NU,
      a + j * row + NU,
      a + (j + 1) * row + NU,
    );
  }
  for (let i = 0; i < NU; i++) {
    stitch(b + i, b + i + 1, a + i, a + i + 1);
    stitch(
      a + NS * row + i,
      a + NS * row + i + 1,
      b + NS * row + i,
      b + NS * row + i + 1,
    );
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  // an off-white cotton towel gone gray in the prison laundry; the terry loops
  // from the library's terry cloth normal map
  const mat = towelMaterial(S);
  const m = new THREE.Mesh(g, mat);
  m.name = 'towel';
  return m;
}

// Where the cell's walls meet the floor, the ceiling and each other: a dark painted epoxy base with a rounded top,
// a 45 degree fillet at the ceiling line, a chamfer in each vertical corner (the shader darkens all of these joins
// too, roomGrime). dx0 .. dx1 = the door opening in the front wall.
function cellJoins(S, M, C, H, dx0, dx1) {
  const B = 0.11; // base height
  const P = 0.016; // how far it stands off the wall
  const z0 = C.z0 + 0.012;
  const runs = [
    // [x0, z0, x1, z1] wall faces, the base sits on the room side
    [C.x0, z0, C.x0 + P, C.z1],
    [C.x1 - P, z0, C.x1, C.z1],
    [C.x0, C.z1 - P, C.x1, C.z1],
    [C.x0, z0, dx0, z0 + P],
    [dx1, z0, C.x1, z0 + P],
  ];
  for (const [xa, za, xb, zb] of runs) {
    S.round(M.cellBase, xa, 0, za, xb, B, zb, 0.006, { seg: 2 });
  }
  // the ceiling fillet: a square bar turned 45 degrees about its length, centered on the join line
  const F = 0.06;
  S.rbox(M.cellWall, C.x0, H, (z0 + C.z1) / 2, F, F, C.z1 - z0, 0, {
    roll: Math.PI / 4,
  });
  S.rbox(M.cellWall, C.x1, H, (z0 + C.z1) / 2, F, F, C.z1 - z0, 0, {
    roll: Math.PI / 4,
  });
  S.rbox(M.cellWall, (C.x0 + C.x1) / 2, H, C.z1, C.x1 - C.x0, F, F, 0, {
    pitch: Math.PI / 4,
  });
  S.rbox(M.cellWall, (C.x0 + C.x1) / 2, H, z0, C.x1 - C.x0, F, F, 0, {
    pitch: Math.PI / 4,
  });
  // vertical corner chamfers
  const V = 0.05;
  for (const [x, z] of [
    [C.x0, C.z1],
    [C.x1, C.z1],
    [C.x0, z0],
    [C.x1, z0],
  ]) {
    S.rbox(M.cellWall, x, H / 2, z, V, H, V, Math.PI / 4);
  }
}

// The dayroom off the corridor (x 3.4 .. 9.4, z -6.0 .. -1.8): the long steel table with its stools, a caged wall TV.
function tableLook(mt) {
  // the scan's top is near white: brushed steel gray under the dayroom tubes
  mt.color.multiply(new THREE.Color(0x8e959b));
  mt.metalnessMap = null;
  mt.metalness = 0.55;
  mt.roughness = 0.5;
  mt.needsUpdate = true;
}

function buildDayroom(S, M) {
  const H = 3.2;
  const x0 = 3.4;
  const x1 = 9.4;
  const z0 = -6.0;
  S.box(M.floor, x0 - 0.2, -0.3, z0 - 0.2, x1 + 0.2, 0, -1.8);
  S.box(M.ceil, x0 - 0.2, H, z0 - 0.2, x1 + 0.2, H + 0.2, -1.8);
  wall2(S, M, x0 - 0.2, z0 - 0.2, x0, -1.8, H);
  wall2(S, M, x1, z0 - 0.2, x1 + 0.2, -1.8, H);
  // the back wall with the steel double door out to the yard (the-prison's door, shut)
  const DX0 = 7.2;
  const DX1 = 9.2;
  wall2(S, M, x0, z0 - 0.2, DX0, z0, H);
  wall2(S, M, DX1, z0 - 0.2, x1, z0, H);
  S.box(M.wallUp, DX0, 2.04, z0 - 0.2, DX1, H, z0);
  S.box(M.dark, DX0, 0, z0 - 0.2, DX1, 2.04, z0 - 0.18, { collide: false });
  S.solid(DX0, 0, z0 - 0.2, DX1, 2.04, z0);
  S.model('prison_double_door', (DX0 + DX1) / 2, 0, z0 - 0.1, 0, {
    look: gateLook,
  });
  // a camera in the corner over the TV wall, looking across the room
  S.model('prison_wall_camera', x0 + 0.13, 2.65, z0 + 0.13, -Math.PI * 0.75, {
    look: cameraLook,
  });
  floorAO(S, x0, z0, x1, z0, -1, 0.5, 0.55);
  floorAO(S, x0, z0, x0, -1.8, 1, 0.5, 0.55);
  floorAO(S, x1, z0, x1, -1.8, -1, 0.5, 0.55);
  // the library's steel dayroom table with eight bolted stools, long side along the corridor
  const TX = 6.3;
  const TZ = -4.1;
  S.model('prison_table', TX, 0, TZ, 0, { look: tableLook });
  S.solid(TX - 1.69, 0, TZ - 0.42, TX + 1.69, 0.78, TZ + 0.42);
  S.blob(TX, TZ, 3.9, 2.4, 0.45);
  // the TV in a steel cage on the back wall, playing something blue. libswap (Nov 21): the user's flat TV (the interiors'
  // tv.glb, copied to story/tv.glb: 1.08 x 0.68 m with its foot) standing on a steel shelf inside the cage; the code box only
  // if the file does not load. The news picture sits on its screen either way.
  const news = S.picture(320, 180, drawTvNews, {
    ambient: 0xb0b0b0,
    rough: 0.15,
  });
  S.box(M.bars, 5.92, 1.8, z0, 6.88, 1.83, z0 + 0.16);
  for (const x of [5.95, 6.85])
    S.box(M.bars, x - 0.015, 1.62, z0, x + 0.015, 1.8, z0 + 0.03);
  libSwapModel(S, 'tv', 6.4, 1.83, z0 + 0.12, 0, { scale: 0.88 }).then((g) => {
    if (g) return;
    const box = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.6, 0.1), M.tv);
    box.position.set(6.4, 2.16, z0 + 0.085);
    S.add(box);
  });
  S.quad(news, 6.4, 2.156, z0 + 0.137, 0.86, 0.48, 0);
  S.light(6.4, 2.0, z0 + 0.6, 0x7fa6d8, 0.8, 2.6);
  for (let x = 5.9; x <= 6.91; x += 0.1)
    S.cyl(M.bars, x, 2.2, z0 + 0.17, 0.006, 0.66, { seg: 6 });
  for (const y of [1.88, 2.52])
    S.cyl(M.bars, 6.4, y, z0 + 0.17, 0.008, 1.02, { axis: 'x', seg: 6 });
  for (const x of [5.05, 7.55]) {
    S.model('caged_fluorescent', x, H - 0.19, -4.1, 0);
    S.round(M.tube, x - 0.5, H - 0.12, -4.16, x + 0.5, H - 0.08, -4.04, 0.015);
  }
  S.light(6.4, H - 0.6, -4.0, 0xe8f2ea, 9, 7);
}

// ---------------------------------------------------------------- seating the player (office chair)
// Mari sits on a chair spot: the player stands on it, and while seated (P.script.seated) the hero plays her sitting pose.
function seatPlayer(game, at) {
  try {
    game.teleport(at.x, at.y, at.z, at.heading);
  } catch (e) {
    /* */
  }
}

// Mari's sitting pose for cutscenes on a chair: the hero's bench sit (root on the seat's front edge, seat ~0.45 m) while
// the scene's player script runs. Call with true from a cutscene's setup and with false from its onEnd.
export function seatedPose(game, on) {
  const s = game.player?.script;
  if (!s) return;
  s.anim = on
    ? { speed: 0, grounded: true, idleStyle: 'sitBench' }
    : { speed: 0, grounded: true };
}

// A talking idle for the player during a cutscene (hands move as she speaks)
export function talkPose(game, on) {
  const s = game.player?.script;
  if (!s) return;
  s.anim = on
    ? { speed: 0, grounded: true, idleStyle: 'talk' }
    : { speed: 0, grounded: true };
}

// ---------------------------------------------------------------- canvas art (original)
function drawBlockSign(g, w, h) {
  g.clearRect(0, 0, w, h);
  g.fillStyle = 'rgba(30,34,40,0.92)';
  g.font = 'bold 96px Arial, sans-serif';
  g.fillText('C', 20, 104);
  g.font = 'bold 60px Arial, sans-serif';
  g.fillText('BLOCK  101-118', 110, 96);
}

function drawCounselorPlate(g, w, h) {
  g.fillStyle = '#2f3b44';
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#e8e4d8';
  g.font = 'bold 44px Arial, sans-serif';
  g.fillText('COUNSELOR', 24, 58);
  g.font = '30px Arial, sans-serif';
  g.fillText('M. HARLOW', 24, 104);
}

function drawTally(g, w, h) {
  g.clearRect(0, 0, w, h);
  g.strokeStyle = 'rgba(40,40,46,0.7)';
  g.lineWidth = 3;
  let x = 10;
  for (let grp = 0; grp < 9; grp++) {
    const y = grp < 5 ? 14 : 74;
    const gx = grp < 5 ? x : 10 + (grp - 5) * 48;
    for (let k = 0; k < 4; k++) {
      g.beginPath();
      g.moveTo(gx + k * 8, y);
      g.lineTo(gx + k * 8 + 2, y + 40);
      g.stroke();
    }
    g.beginPath();
    g.moveTo(gx - 4, y + 34);
    g.lineTo(gx + 32, y + 6);
    g.stroke();
    if (grp < 5) x += 48;
  }
}

function drawSnapshot(g, w, h) {
  g.fillStyle = '#f4f1ea';
  g.fillRect(0, 0, w, h);
  const sky = g.createLinearGradient(0, 6, 0, h - 16);
  sky.addColorStop(0, '#7fb2d8');
  sky.addColorStop(0.6, '#e8c89a');
  sky.addColorStop(1, '#3d7f96');
  g.fillStyle = sky;
  g.fillRect(6, 6, w - 12, h - 22);
  g.fillStyle = '#2b2b2b';
  g.fillRect(40, 40, 10, 34);
  g.fillRect(66, 36, 10, 38);
  g.fillStyle = 'rgba(255,255,255,0.4)';
  g.fillRect(4, 0, 30, 8);
}

// the morning news on the dayroom TV (made-up channel)
function drawTvNews(g, w, h) {
  const sky = g.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#1d3d66');
  sky.addColorStop(1, '#0d1b30');
  g.fillStyle = sky;
  g.fillRect(0, 0, w, h);
  // the anchor desk and a weather map behind it
  g.fillStyle = '#2f6aa8';
  g.fillRect(170, 20, 130, 80);
  g.fillStyle = '#4fae6a';
  g.beginPath();
  g.moveTo(200, 40);
  g.lineTo(240, 34);
  g.lineTo(262, 70);
  g.lineTo(226, 92);
  g.closePath();
  g.fill();
  g.fillStyle = '#c9d8ea';
  g.beginPath();
  g.arc(95, 78, 26, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#26303d';
  g.fillRect(58, 102, 74, 50);
  g.fillStyle = '#e8eef6';
  g.fillRect(0, 140, w, 40);
  g.fillStyle = '#b3202a';
  g.fillRect(0, 140, 96, 40);
  g.fillStyle = '#fff';
  g.font = 'bold 20px Arial, sans-serif';
  g.fillText('WAKE UP', 8, 167);
  g.fillStyle = '#1b2533';
  g.font = 'bold 16px Arial, sans-serif';
  g.fillText('GULF COAST: HEAT ADVISORY THROUGH FRIDAY', 104, 166);
}

// door numbers 101-132 in a 4 x 8 atlas (stenciled white on the frame header)
function drawDoorNumbers(g, w, h) {
  g.clearRect(0, 0, w, h);
  g.fillStyle = 'rgba(226,222,210,0.92)';
  g.font = 'bold 40px Arial, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  for (let k = 0; k < 32; k++) {
    const cx = (k % 4) * (w / 4) + w / 8;
    const cy = Math.floor(k / 4) * (h / 8) + h / 16;
    g.fillText('C-' + (101 + k), cx, cy);
  }
}
