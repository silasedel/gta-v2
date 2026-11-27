// HALL PASS (Lou; after Night Run, next to the casino job). The user's school mission
// (docs/v2/plan/MISSION_SCHOOL_ABANDONED_CLASSROOM.md), the night route: Edgewater Senior High after hours, empty, the
// doors locked, one night guard with a flashlight on his beat round the courtyard and cameras on the corridors, the
// police substation 179 m away. Dale Purcell, the school board's facilities man, skims the building money and keeps the
// real numbers on a flash drive in a filing cabinet in room 114. Lou's client wants it.
//
// The way in is the one the plan describes: the abandoned classroom at the back of the school (nobody uses it, its
// back window has been broken for months and faces the service alley, not the street). In through the window, out of
// its door onto the courtyard, across to room 114 in the east wing without being seen (lib/schoolWatch.js: line of
// sight, the eye meter, a short window to break sight once spotted, a choke-out from behind), the drive, and back out
// the same way. Nobody else is in the building; no student is anywhere near it.
//
// Places: the school (src/story/sets/schoolExterior.js, school-local meters), the two rooms you go inside
// (src/story/sets/schoolRooms.js, the user's library classrooms on a floating set). Music: the briefing bed (the
// `.brief` rule), the swamp tension bed under the sneaking, an action cue while spotted, the big-success cue on the
// way out (game.score).
import * as THREE from 'three';
import { defineMission } from '../runner.js';
import { loadCast, setHour } from './lib/intro.js';
import { playAs, clearWanted, statusPill } from './lib/story2.js';
import { goThrough } from './lib/story3.js';
import { subtitle } from '../ui.js';
import {
  SCHOOL,
  SCHOOL_NAME,
  schoolAt,
  floorAt,
  awaitSchool,
  installSchool,
} from '../sets/schoolExterior.js';
import { openSchoolRooms } from '../sets/schoolRooms.js';
import { createSchoolWatch } from './lib/schoolWatch.js';
import { loadPerson } from '../../npc/people/lib.js';

const ID = 'story3.school';
const PAY = 6500;
const HOUR = 23.3;
const LOU = 'p162';
const GUARD = 'p123'; // the user's security guard in a black uniform

// ---------------------------------------------------------------- places (school-local x, z; heading 0 = toward the street)
const L = {
  start: [-30, -37.5, Math.PI * 0.85], // the service alley behind the back block
  window: [-19.5, -33.4, 0], // outside the abandoned classroom's broken back window (facing the wall)
  abandonedOut: [-19, -18.4, 0], // out of its door, at the edge of the courtyard
  door114: [23.3, 8, Math.PI / 2], // room 114's door in the east wing corridor
  out114: [22.4, 8, -Math.PI / 2],
  clear: [-40.5, -44, Math.PI], // the far end of the alley, off the school's lot
};

// the guard's beat: round the courtyard along the corridors, a stop at each corner and one at the stage
const BEAT = [
  [-21.5, -17.5, 3],
  [-5, -17.5, 0],
  [6, -10, 2.5],
  [21.5, -17.5, 3],
  [21.5, 2, 0],
  [21.5, 21.5, 3],
  [2, 23, 0],
  [-21.5, 21.5, 3],
  [-21.5, 2, 2],
];

// wall cameras: [x, z, local yaw the lens faces, sweep]
const CAMS = [
  [0, -19.6, 0, 0.6], // the back block, over the courtyard
  [23.6, -7, 0, 0.35], // the east corridor, down toward room 114
  [-23.6, 19.5, Math.PI, 0.4], // the west corridor, from the front
];

// a school-local spot -> world, on the walking surface there
function spot(k) {
  const [x, z, h] = L[k];
  const p = schoolAt(x, z, h);
  return { ...p, y: floorAt(globalThis.game, p.x, p.z, SCHOOL.y + 1) + 0.05 };
}

// ---------------------------------------------------------------- lines
const LINES = {
  'school.brief.01': {
    who: 'Lou',
    text: 'Dale Purcell. School board, facilities. Every roof and air conditioner the district buys goes through him.',
  },
  'school.brief.02': {
    who: 'Lou',
    text: 'And a third of it goes in his pocket. He keeps the real numbers on a flash drive.',
  },
  'school.brief.03': {
    who: 'Lou',
    text: 'Room one-fourteen, east wing. Filing cabinet by the windows. Nobody audits a classroom.',
  },
  'school.brief.04': {
    who: 'Lou',
    text: 'Building’s empty after ten. One night guard with a flashlight, cameras on the halls.',
  },
  'school.brief.05': {
    who: 'Lou',
    text: 'Old classroom at the back has a busted window. They never fixed it. That’s your door.',
  },
  'school.brief.06': { who: 'Nico', text: 'Cops are two blocks away.' },
  'school.brief.07': {
    who: 'Lou',
    text: 'So don’t get seen. Nobody gets hurt. In and out.',
  },
  'school.in.01': {
    who: 'Nico',
    text: 'Smells like nobody’s been in here in years.',
  },
  'school.court.01': {
    who: 'Nico',
    text: 'Guard with a flashlight. Cameras on the corridors. Stay low, stay dark.',
  },
  'school.drive.01': {
    who: 'Nico',
    text: 'Purcell, Dale. Here we go. One flash drive, taped under the drawer.',
  },
  'school.back.01': { who: 'Nico', text: 'Same way out.' },
  'school.out.01': {
    who: 'Nico',
    text: 'Lou. I’ve got it. Nobody saw a thing.',
  },
  'school.out.02': {
    who: 'Lou',
    text: 'That’s my guy. Bring it to the lockup.',
  },
  'school.takedown.01': { who: 'Nico', text: 'Sleep it off, chief.' },
};

function line(id, at, ms) {
  const l = LINES[id];
  return {
    id,
    at,
    who: l.who,
    text: l.text,
    ms: ms ?? Math.max(2200, 900 + l.text.length * 50),
  };
}

function say(ctx, id) {
  const l = LINES[id];
  const ms = Math.max(2000, 900 + l.text.length * 48);
  subtitle(l.who, l.text, ms);
  ctx.game.emit?.('story:line', { id, who: l.who, text: l.text });
  return ms / 1000;
}

// ---------------------------------------------------------------- the briefing (Lou on the phone, in the alley)
function briefScene() {
  const me = spot('start');
  const w = (lx, ly, lz) => {
    const p = schoolAt(lx, lz);
    return [p.x, SCHOOL.y + ly, p.z];
  };
  const lines = [];
  let t = 0.6;
  for (const id of [
    'school.brief.01',
    'school.brief.02',
    'school.brief.03',
    'school.brief.04',
    'school.brief.05',
    'school.brief.06',
    'school.brief.07',
  ]) {
    const l = line(id, t);
    lines.push(l);
    t += l.ms / 1000 + 0.25;
  }
  const end = t + 0.4;
  return {
    id: 'story3.school.brief',
    player: { at: me },
    readyMaxMs: 12000,
    shots: [
      {
        // the back block over the alley wall, dark windows, the street light behind
        dur: 7.5,
        mm: 24,
        from: { pos: w(-44, 2.2, -46), look: w(-10, 6, -25) },
        to: { pos: w(-42, 2.6, -44), look: w(-6, 6, -24) },
        aperture: 0.6,
      },
      {
        // Nico on the phone, the school behind him
        dur: 8.5,
        mm: 45,
        from: { pos: w(-33.5, 1.65, -40.5), look: 'player' },
        to: { pos: w(-33.0, 1.6, -40.2), look: 'player' },
        aperture: 1.8,
      },
      {
        // the broken window, the way in
        dur: 7.0,
        mm: 35,
        from: { pos: w(-23, 1.6, -38.5), look: w(-19.5, 1.8, -31.5) },
        to: { pos: w(-22, 1.55, -37.5), look: w(-19.5, 1.8, -31.5) },
        aperture: 1.2,
      },
      {
        dur: Math.max(4, end - 23),
        mm: 55,
        from: { pos: w(-31.8, 1.66, -39.8), look: 'player' },
        aperture: 2,
      },
    ],
    phone: { who: 'Lou', from: 0.3, to: end - 0.3 },
    lines,
    end: { player: { at: me } },
  };
}

// ---------------------------------------------------------------- the night (lights, the guard, the cameras)
// a few sodium lights under the corridor roofs: pools of light to avoid, dark between them
const LAMPS = [
  [-23.5, -12],
  [-23.5, 12],
  [23.5, -12],
  [23.5, 14],
  [-8, -19.5],
  [10, -19.5],
];

function lightTheCourt(ctx) {
  const game = ctx.game;
  const group = new THREE.Group();
  group.name = 'school:night';
  for (const [x, z] of LAMPS) {
    const p = schoolAt(x, z);
    const l = new THREE.PointLight(0xffb066, 9, 14, 2);
    l.position.set(p.x, SCHOOL.y + 3.4, p.z);
    group.add(l);
  }
  game.scene.add(group);
  ctx.track(group, () => game.scene.remove(group));
}

// music: the action cue while spotted, the tension bed again once he has lost you (game.on has no off: the listeners
// are added once and act only while this mission runs)
let musicOn = false;
function listenMusic(game) {
  if (musicOn) return;
  musicOn = true;
  const mine = () => game.story?.active?.def?.id === ID;
  game.on?.('school:spotted', () => {
    if (mine()) game.score?.play?.('action_b', { xf: 0.4 });
  });
  game.on?.('school:lost', () => {
    if (mine()) game.score?.play?.('swamp', { xf: 2 });
  });
}

const personOf = (a) =>
  a?.character?.personMeta?.id || a?.character?.meta?.id || null;

function startWatch(ctx) {
  const game = ctx.game;
  const route = BEAT.map(([x, z, pause]) => {
    const p = schoolAt(x, z);
    return { x: p.x, z: p.z, pause };
  });
  const first = route[ctx.data.guardStart || 0];
  const a = ctx.spawnActor('guard', {
    person: GUARD,
    at: { x: first.x, z: first.z, heading: 0 },
    pose: 'idle',
  });
  try {
    a?.setPose?.(null);
  } catch (e) {
    /* */
  }
  const cams = CAMS.map(([x, z, yaw, sweep]) => {
    const p = schoolAt(x, z);
    return {
      x: p.x,
      z: p.z,
      y: SCHOOL.y + 3.1,
      yaw: SCHOOL.ry + yaw,
      sweep,
    };
  });
  const W = createSchoolWatch(ctx, {
    route,
    cams,
    floorAt: (x, z, y) => floorAt(game, x, z, y),
    onFail: (why) => {
      const text = {
        guard: 'The guard saw you and called it in.',
        camera: 'A camera caught you. The alarm company called the police.',
        caught: 'The guard caught you.',
      }[why];
      game.score?.stop?.(1);
      ctx.fail(text || 'You were seen.');
    },
    onTakedown: () => say(ctx, 'school.takedown.01'),
  });
  W.placeAt(ctx.data.guardStart || 0);
  // a slow load gave a street stand-in: the user's guard takes over as soon as his model is in
  if (personOf(a) !== GUARD) {
    loadPerson(GUARD)
      .then(() => {
        if (ctx.data.W !== W || !ctx.h.guard) return;
        const old = ctx.h.guard;
        const r = old.root;
        const b = ctx.spawnActor('guard', {
          person: GUARD,
          at: {
            x: r.position.x,
            y: r.position.y,
            z: r.position.z,
            heading: r.rotation.y,
          },
          pose: 'idle',
        });
        if (!b || personOf(b) !== GUARD) return;
        W.swapActor(b);
        old.remove?.();
      })
      .catch(() => null);
  }
  ctx.data.W = W;
  if (typeof window !== 'undefined') window.__schoolWatch = W;
  listenMusic(game);
  ctx.track(W, () => {
    W.quiet();
    if (window.__schoolWatch === W) window.__schoolWatch = null;
  });
  // the watch runs every frame of the mission (it is harmless while he is in one of the rooms or outside)
  const tick = (dt) => {
    if (!ctx.data.watchOn) return;
    W.update(Math.min(dt, 0.1));
  };
  game.updaters.push(tick);
  ctx.track(tick, () => {
    const i = game.updaters.indexOf(tick);
    if (i >= 0) game.updaters.splice(i, 1);
  });
}

function carryPill(ctx) {
  statusPill(ctx, 'school-drive', ctx.data.drive ? 'Flash drive' : null);
}

// ---------------------------------------------------------------- the mission
export default defineMission({
  id: ID,
  title: 'Hall Pass',
  giver: 'Lou',
  color: '#e8b04a',
  requires: (s) => s.meets(['intro.done', 'story2.nightRun']),
  start: { marker: true, at: () => spot('start') },
  end: { at: () => spot('clear') },
  rewards: { money: PAY },
  flags: { 'lou.purcellDrive': true },
  async setup(ctx, fromStep) {
    const game = ctx.game;
    await playAs(ctx, 'nico');
    setHour(game, HOUR);
    clearWanted(game);
    installSchool(game);
    // the guard must be the user's guard, never a street stand-in: his load gets longer than the cast race
    await loadCast([LOU, GUARD], 20000);
    await awaitSchool(game, 20000);
    ctx.data.R = await openSchoolRooms(ctx);
    lightTheCourt(ctx);
    // a retry starts the guard somewhere else on his beat
    ctx.data.guardStart = fromStep > 0 ? 3 + Math.floor(Math.random() * 4) : 0;
    startWatch(ctx);
  },
  steps: [
    { id: 'brief', cutscene: briefScene },
    {
      id: 'approach',
      text: 'Get to the broken window behind the school. Stay out of sight.',
      enter(ctx) {
        ctx.data.watchOn = true;
        ctx.game.score?.play?.('swamp', { xf: 2.5 });
      },
      trigger: { reach: { at: () => spot('window'), r: 2.2, onFoot: true } },
    },
    {
      id: 'window',
      text: 'Climb in through the window.',
      checkpoint: {
        at: () => spot('window'),
        restore(ctx) {
          ctx.data.watchOn = true;
          ctx.game.score?.play?.('swamp', { xf: 1 });
        },
      },
      ringRadius: 1.2,
      trigger: {
        interact: {
          at: () => spot('window'),
          r: 1.8,
          label: 'climb in through the window',
        },
      },
      async exit(ctx) {
        await goThrough(ctx, ctx.data.R.spot('abandonedIn'));
        say(ctx, 'school.in.01');
      },
    },
    {
      id: 'classroom',
      text: 'Slip out into the courtyard.',
      checkpoint: {
        at: () => spot('window'),
        async restore(ctx) {
          ctx.data.watchOn = true;
          ctx.game.score?.play?.('swamp', { xf: 1 });
          await goThrough(ctx, ctx.data.R.spot('abandonedIn'), { fadeOut: 10 });
        },
      },
      trigger: {
        interact: {
          at: (ctx) => ctx.data.R.spot('abandonedDoor'),
          r: 1.6,
          label: 'open the door',
        },
      },
      async exit(ctx) {
        await goThrough(ctx, spot('abandonedOut'));
        say(ctx, 'school.court.01');
      },
    },
    {
      id: 'cross',
      text: 'Get to room 114 in the east wing. Don’t let the guard or the cameras see you.',
      ringRadius: 1.2,
      trigger: {
        interact: { at: () => spot('door114'), r: 1.6, label: 'pick the lock' },
      },
      async exit(ctx) {
        await goThrough(ctx, ctx.data.R.spot('classroomIn'));
      },
    },
    {
      id: 'drive',
      text: 'Find the flash drive in the filing cabinet.',
      ringRadius: 1.0,
      trigger: {
        interact: {
          at: (ctx) => ctx.data.R.spot('cabinet'),
          r: 1.5,
          label: 'search the filing cabinet',
        },
      },
      exit(ctx) {
        ctx.data.drive = true;
        ctx.game.audio?.play?.('pickup');
        carryPill(ctx);
        say(ctx, 'school.drive.01');
      },
    },
    {
      id: 'leave',
      text: 'Get back to the abandoned classroom.',
      checkpoint: {
        at: () => spot('door114'),
        async restore(ctx) {
          ctx.data.drive = true;
          carryPill(ctx);
          ctx.data.watchOn = true;
          ctx.game.score?.play?.('swamp', { xf: 1 });
          await goThrough(ctx, ctx.data.R.spot('classroomIn'), { fadeOut: 10 });
        },
      },
      trigger: {
        interact: {
          at: (ctx) => ctx.data.R.spot('classroomDoor'),
          r: 1.6,
          label: 'open the door',
        },
      },
      async exit(ctx) {
        await goThrough(ctx, spot('out114'));
        say(ctx, 'school.back.01');
      },
    },
    {
      id: 'sneakBack',
      text: 'Get back to the abandoned classroom without being seen.',
      ringRadius: 1.2,
      trigger: {
        interact: {
          at: () => spot('abandonedOut'),
          r: 1.6,
          label: 'slip back inside',
        },
      },
      async exit(ctx) {
        await goThrough(ctx, ctx.data.R.spot('abandonedFromDoor'));
      },
    },
    {
      id: 'windowOut',
      text: 'Climb out through the window.',
      ringRadius: 1.0,
      trigger: {
        interact: {
          at: (ctx) => ctx.data.R.spot('abandonedWindow'),
          r: 1.5,
          label: 'climb out',
        },
      },
      async exit(ctx) {
        ctx.data.watchOn = false;
        ctx.data.W?.quiet();
        await goThrough(ctx, spot('window'));
        ctx.game.score?.moment?.('bigSuccess');
      },
    },
    {
      id: 'clear',
      text: 'Get clear of the school.',
      trigger: { reach: { at: () => spot('clear'), r: 4 } },
      async exit(ctx) {
        await ctx.wait(say(ctx, 'school.out.01'));
        say(ctx, 'school.out.02');
        await ctx.wait(1.5);
      },
    },
  ],
  onPass(ctx) {
    ctx.game.hud?.notify?.(
      `${SCHOOL_NAME}: the flash drive is Lou’s now.`,
      5000,
    );
  },
});
