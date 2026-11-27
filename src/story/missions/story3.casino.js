// The casino job: HOUSE MONEY (Lou, for Vale; after the eight story2 jobs). One mission, a little more involved than
// the others, not a heist with preps (user, Nov 20). Nico walks into the Golden Palm on Collins Ave as a guest, cases
// the floor (the cage, the staff door, the fire alarm, the Palm Fortune slots), then picks the distraction:
//   - the fire alarm: strobes, a PA announcement, the floor walks out; the staff door fails open; the fire department
//     is three minutes out (the window);
//   - a rigged jackpot: he pries the Palm Fortune machine, it pays out, bells and lights pull the crowd, the pit boss
//     and the guards to the ring, and the cage runner props the staff door; the window is the payout count.
// Through the staff corridor into the count room, the cash into the bag, out by the loading dock (its door is alarmed:
// three stars), the getaway car, lose the police, and the bag to Lou's lockup on Washington Ave.
import { defineMission } from '../runner.js';
import { loadCast, setHour } from './lib/intro.js';
import {
  playAs,
  runner,
  statusPill,
  setWanted,
  clearWanted,
  wantedLevel,
  inVehicle,
  placeCar,
  holster,
} from './lib/story2.js';
import { CASINO, REQUIRES, CAST3, HOURS3, goThrough } from './lib/story3.js';
import { line, lineMs, say, sayAll } from './lib/story3Lines.js';
import { openCasino, CAROUSEL, FLOOR_BLOCKS } from '../sets/casino.js';
import {
  CASINO_SPOTS,
  TOWER,
  awaitTower,
  installCasinoTower,
} from '../sets/casinoExterior.js';
import { makeCashBag, carryBag } from '../sets/robberyFx.js';
import { playMoment, clearShot } from '../moments.js';

const PAY = 21000; // Nico's cut of the float
const WINDOW = { alarm: 95, jackpot: 80 }; // s before the floor fills again
const LOCKUP = { x: 2380, z: -760, heading: Math.PI / 2 };

// ---------------------------------------------------------------- big moments (user, Nov 21)
// Two short filmed beats, once per run (a retry from the checkpoint does not replay them): the job goes loud as he
// bursts out of the loading dock with the bag, and the getaway once the police are lost.
const filmed = new Set();

// a world point `back` m behind, `side` m to the right of and `up` m over p, facing heading h
function offset(p, h, back, side, up) {
  const fx = Math.sin(h);
  const fz = Math.cos(h);
  return [p.x - fx * back - fz * side, p.y + up, p.z - fz * back + fx * side];
}

// Out of the dock door: low on him with the bag and the alarm bell ringing, the tower over the plaza behind him, then
// over his shoulder to the getaway car (about 8.5 s). Scored with the "intense to epic" cue, which plays on into the
// run to the car.
function loudMoment(ctx) {
  const game = ctx.game;
  const P0 = game.player.position;
  const h = game.player.heading || 0;
  const me = { x: P0.x, y: P0.y, z: P0.z };
  const head = [me.x, me.y + 1.45, me.z];
  const car = ctx.pos('getaway') || CASINO_SPOTS.car;
  const carLook = [car.x, (car.y ?? me.y) + 0.9, car.z];
  return playMoment(
    game,
    {
      id: 'moment.casinoLoud',
      fadeIn: false,
      readyMaxMs: 1500,
      shots: [
        {
          dur: 2.6,
          mm: 24,
          from: {
            pos: clearShot(game, head, offset(me, h, -2.6, 0.6, 0.45)),
            look: head,
          },
          to: { pos: clearShot(game, head, offset(me, h, -2.2, 0.9, 0.5)) },
          aperture: 1.2,
          handheld: 0.75,
        },
        {
          // low and wide in front of him, the lit street behind (Nov 24: the old high wide, 11 m up and 16 m out,
          // stood inside the building across the lot: a dark frame)
          dur: 3.2,
          mm: 30,
          from: {
            pos: clearShot(game, head, offset(me, h, -12, -5, 1.6)),
            look: head,
          },
          to: {
            pos: clearShot(game, head, offset(me, h, -10, -4, 1.9)),
            look: head,
          },
          aperture: 0.5,
          ease: 'inOut',
        },
        {
          dur: 2.7,
          mm: 40,
          from: {
            pos: clearShot(game, head, offset(me, h, 1.6, 0.55, 1.7)),
            look: carLook,
          },
          focus: carLook,
          aperture: 1.4,
          handheld: 0.6,
        },
      ],
    },
    { cue: 'loud', keepCue: true },
  );
}

// Clear of the police: the getaway car from low behind it, then high and wide ahead as it runs off down the street
// (about 6 s, the camera rides with the car). Scored with the "epic success" cue.
function escapeMoment(ctx) {
  const game = ctx.game;
  const v = game.player.state?.vehicle;
  const at = () => {
    const t = v?.body?.translation?.() || game.player.position;
    const q = v?.body?.rotation?.();
    const h = q
      ? Math.atan2(2 * (q.w * q.y + q.x * q.z), 1 - 2 * (q.y * q.y + q.z * q.z))
      : game.player.heading;
    return { p: { x: t.x, y: t.y, z: t.z }, h };
  };
  const look = () => {
    const c = at();
    return [c.p.x, c.p.y + 0.7, c.p.z];
  };
  return playMoment(
    game,
    {
      id: 'moment.casinoGetaway',
      fadeIn: false,
      readyMaxMs: 800,
      shots: [
        {
          dur: 2.8,
          mm: 28,
          from: { pos: () => offset(at().p, at().h, 7.5, 2.6, 0.9), look },
          aperture: 0.9,
          handheld: 0.5,
        },
        {
          dur: 3.2,
          mm: 35,
          cut: 'dissolve',
          from: { pos: () => offset(at().p, at().h, -26, 9, 11), look },
          aperture: 0.5,
        },
      ],
      lines: [
        {
          at: 0.6,
          who: 'Nico',
          text: 'Lost them. Lou, I’m coming in hot.',
          ms: 2400,
        },
      ],
    },
    { cue: 'success', keepCue: true },
  );
}

// the choice the run took (the steps' text and triggers read it; set again on a retry from the checkpoint)
let HOW = 'alarm';
// the choice keys a dev auto-play driver asks for (tools/v2/story/story*_play.mjs --pick)
const testPicks = () => window.__s2?.pick || window.__s3?.pick || [];

// the floor's people (set meters): who, where, pose, and what they do when the distraction starts
const FLOOR = [
  {
    name: 'dealer1',
    person: CAST3.dealers[0],
    at: [6.05, 3.2, -Math.PI / 2],
    pose: 'bartend',
    role: 'staff',
  },
  {
    name: 'dealer2',
    person: 'p19',
    at: [13, -5.6, 0],
    pose: 'bartend',
    role: 'staff',
  },
  {
    name: 'g1',
    person: CAST3.guests[0],
    at: [3.95, 4.4, Math.PI / 2],
    pose: 'drink',
    role: 'guest',
  },
  {
    name: 'g2',
    person: CAST3.guests[1],
    at: [3.95, 3.2, Math.PI / 2],
    pose: 'talk_g',
    role: 'guest',
  },
  {
    name: 'g3',
    person: CAST3.guests[2],
    at: [12.2, -2.6, Math.PI],
    pose: 'idle_f',
    role: 'guest',
  },
  {
    name: 'g4',
    person: CAST3.guests[3],
    at: [13.9, -2.7, Math.PI],
    pose: 'drink',
    role: 'guest',
  },
  {
    name: 'g5',
    person: CAST3.guests[4],
    at: [-15.72, 7.15, Math.PI],
    pose: 'idle',
    role: 'guest',
  },
  {
    name: 'g6',
    person: CAST3.guests[5],
    at: [-13.2, 7.15, Math.PI],
    pose: 'phone_text',
    role: 'guest',
  },
  {
    name: 'g7',
    person: CAST3.guests[6],
    at: [-12.36, 11.3, Math.PI],
    pose: 'idle',
    role: 'guest',
  },
  {
    name: 'g8',
    person: CAST3.guests[7],
    at: [-8.7, -5.0, Math.PI / 2],
    pose: 'idle_f',
    role: 'guest',
  },
  {
    name: 'bartender',
    person: CAST3.dealers[1],
    at: [-21.1, -1.6, Math.PI / 2],
    pose: 'bartend',
    role: 'staff',
  },
  {
    name: 'cashier',
    person: CAST3.cashier,
    at: [10.6, -13.55, 0],
    pose: 'bartend',
    role: 'staff',
  },
  {
    name: 'guardCage',
    person: CAST3.guards[0],
    at: [7.0, -10.4, 0.3],
    pose: 'cross_arms',
    role: 'guard',
  },
  {
    name: 'guardDoor',
    person: 'p163',
    at: [-4.6, -12.4, 0.5],
    pose: 'cross_arms',
    role: 'guard',
  },
  {
    name: 'pitBoss',
    person: CAST3.guards[1],
    at: [9.2, 1.3, 0],
    pose: 'cross_arms',
    role: 'guard',
  },
];

// ---------------------------------------------------------------- the scenes
// Nov 24 (showcase pass): a short line ("And the guards?", 1.8 s) spent most of its time fading in and out and read
// as faint grey text; every scene line now stays up at least 2.4 s, and the cuts follow the speakers (the last line
// of the briefing ran 3.3 s past the end of the scene and was cut off).
const MIN_LINE_MS = 2400;

// cutscene lines back to back from `at`, each `gap` s after the one before ends
function readableRun(ids, at, gap = 0.35) {
  const out = [];
  let t = at;
  for (const id of ids) {
    const l = line(id, t);
    l.ms = Math.max(MIN_LINE_MS, lineMs(l.text));
    out.push(l);
    t += l.ms / 1000 + gap;
  }
  return out;
}

// Fill in the shot lengths from the lines: shot 0 (the establishing shot) runs until the second line, then each run
// of lines by one speaker gets that speaker's next shot template (`who`), cut 0.2 s before the first of them speaks;
// the last shot holds `tail` s past the last line.
function cutToSpeakers(def, tail = 0.8) {
  const L = def.lines;
  const [first, ...templates] = def.shots;
  const byWho = {};
  for (const t of templates) (byWho[t.who] ||= []).push(t);
  const used = {};
  const shots = [{ ...first }];
  const starts = [0];
  for (let i = 1; i < L.length; i++) {
    if (i > 1 && L[i].who === L[i - 1].who) continue;
    const list = byWho[L[i].who] || templates;
    const k = used[L[i].who] || 0;
    used[L[i].who] = k + 1;
    const { who, ...shot } = list[k % list.length];
    shots.push(shot);
    starts.push(Math.max(0, L[i].at - 0.2));
  }
  const last = L[L.length - 1];
  starts.push(last.at + last.ms / 1000 + tail);
  shots.forEach((sh, i) => {
    sh.dur = starts[i + 1] - starts[i];
  });
  return { ...def, shots };
}

function briefScene(ctx) {
  const b = CASINO_SPOTS.brief;
  const l = CASINO_SPOTS.briefLou;
  // the axis toward the tower (the wide) and the axis Nico -> Lou (the close shots)
  const td = Math.hypot(TOWER.x - b.x, TOWER.z - b.z);
  const tx = (TOWER.x - b.x) / td;
  const tz = (TOWER.z - b.z) / td;
  const ld = Math.hypot(l.x - b.x, l.z - b.z);
  const ux = (l.x - b.x) / ld;
  const uz = (l.z - b.z) / ld;
  // `back` m from Nico away from the tower, `side` m across
  const wide = (back, side, up) => [
    b.x - tx * back - tz * side,
    up,
    b.z - tz * back + tx * side,
  ];
  // `along` m from Nico toward Lou, `side` m to the right of that line
  const pair = (along, side, up) => [
    b.x + ux * along - uz * side,
    up,
    b.z + uz * along + ux * side,
  ];
  const D = CASINO_SPOTS.doors;
  const toDoors = Math.atan2(D.x - b.x, D.z - b.z);
  const ids = [
    's3.casino.brief.01',
    's3.casino.brief.02',
    's3.casino.brief.03',
    's3.casino.brief.04',
    's3.casino.brief.05',
    's3.casino.brief.06',
    's3.casino.brief.07',
  ];
  return cutToSpeakers({
    id: 's3.casino.brief',
    player: { at: b },
    actors: { lou: { person: CAST3.lou, at: l, pose: 'talk_g' } },
    readyMaxMs: 12000,
    // the wide over Lou's first line, then the camera goes to whoever speaks
    shots: [
      {
        // low and wide on the tower over the two of them
        mm: 22,
        from: {
          pos: wide(8, -3, 1.0),
          look: [b.x + tx * 60, 30, b.z + tz * 60],
        },
        to: {
          pos: wide(7, -2.4, 1.1),
          look: [b.x + tx * 60, 22, b.z + tz * 60],
        },
        aperture: 0.7,
      },
      {
        who: 'Lou',
        mm: 50,
        from: { pos: pair(-0.7, 0.45, 1.68), look: 'actor:lou' },
        aperture: 1.8,
      },
      {
        who: 'Nico',
        mm: 55,
        from: { pos: pair(ld + 0.7, -0.45, 1.64), look: 'player' },
        aperture: 1.8,
      },
      {
        who: 'Lou',
        mm: 65,
        from: { pos: pair(-0.6, 0.4, 1.66), look: 'actor:lou' },
        aperture: 2,
      },
    ],
    lines: readableRun(ids, 0.8),
    // he ends facing the front doors (the camera came back behind him looking up Collins Ave, the tower behind him)
    end: { player: { at: { ...b, heading: toDoors } } },
  });
}

function endScene(ctx) {
  const L = LOCKUP;
  const fx = Math.sin(L.heading);
  const fz = Math.cos(L.heading);
  const pt = (fwd, side, up) => [
    L.x + fx * fwd - fz * side,
    up,
    L.z + fz * fwd + fx * side,
  ];
  const at = (fwd, side, turn) => {
    const p = pt(fwd, side, 0);
    return { x: p[0], z: p[2], heading: L.heading + turn };
  };
  const ids = [
    's3.casino.end.01',
    `s3.casino.end.${HOW}`,
    's3.casino.end.02',
    's3.casino.end.03',
  ];
  return cutToSpeakers({
    id: 's3.casino.end',
    player: { at: at(0, 0, 0) },
    actors: {
      lou: { person: CAST3.lou, at: at(1.6, 0.2, Math.PI), pose: 'talk_g' },
    },
    props: { bag: { prop: 'cash_case_open', at: { ...at(0.8, -0.9, 0.4) } } },
    readyMaxMs: 9000,
    shots: [
      {
        mm: 28,
        from: { pos: pt(-4.5, 3.5, 1.8), look: pt(0.8, 0, 1.2) },
        to: { pos: pt(-3.8, 3, 1.7) },
        aperture: 1,
      },
      {
        who: 'Lou',
        mm: 55,
        from: { pos: pt(0.2, -0.8, 1.64), look: 'actor:lou' },
        aperture: 1.8,
      },
      {
        who: 'Nico',
        mm: 55,
        from: { pos: pt(1.3, 1.0, 1.62), look: 'player' },
        aperture: 1.8,
      },
      {
        who: 'Lou',
        mm: 65,
        from: { pos: pt(0.3, -0.7, 1.62), look: 'actor:lou' },
        aperture: 2,
      },
    ],
    lines: readableRun(ids, 0.6),
    end: {},
  });
}

// The bag filling, filmed from across the counting table (Nov 24: the follow camera stood behind him in the count
// room's door frame, so the whole fill was a dark wall). He ends facing the way out, the camera back in the room.
function fillShot(ctx) {
  const C = ctx.data.C;
  const from = C.at(12.6, -24.0, 0, 1.75);
  const to = C.at(12.0, -23.7, 0, 1.6);
  const out = C.at(10.5, -20.6, 0);
  return {
    id: 's3.casino.fill',
    fadeIn: false,
    readyMaxMs: 800,
    shots: [
      {
        dur: 4.3,
        mm: 35,
        from: { pos: [from.x, from.y, from.z], look: 'player' },
        to: { pos: [to.x, to.y, to.z] },
        aperture: 1.4,
      },
    ],
    end: { player: { at: { x: out.x, y: out.y, z: out.z, heading: 0 } } },
  };
}

// ---------------------------------------------------------------- the floor
function stageFloor(ctx) {
  const C = ctx.data.C;
  for (const f of FLOOR) {
    ctx.spawnActor(f.name, {
      person: f.person,
      at: C.at(f.at[0], f.at[1], f.at[2]),
      pose: f.pose,
    });
  }
}

// A walk across the floor that goes round the tables, slot banks and the pillar (Nov 24, showcase: the crowd walked
// in straight lines through the tables). A* on a 0.5 m grid in set meters, the blocks grown by a body's half-width,
// then the path pulled straight wherever the line between two points is clear. Returns set points, `to` last.
const GRID = 0.5;
const BODY = 0.45;
const FLOOR_X = [-21.5, 21.5];
const FLOOR_Z = [-13.5, 13.8];

function blocked(x, z) {
  if (x < FLOOR_X[0] || x > FLOOR_X[1] || z < FLOOR_Z[0] || z > FLOOR_Z[1]) {
    return true;
  }
  for (const [x0, z0, x1, z1] of FLOOR_BLOCKS) {
    if (x > x0 - BODY && x < x1 + BODY && z > z0 - BODY && z < z1 + BODY) {
      return true;
    }
  }
  return false;
}

function clearLine(a, b) {
  const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.2);
  for (let i = 1; i < n; i++) {
    const t = i / n;
    if (blocked(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t)) {
      return false;
    }
  }
  return true;
}

function planFloor(from, to) {
  if (clearLine(from, to)) {
    return [to];
  }
  const nx = Math.round((FLOOR_X[1] - FLOOR_X[0]) / GRID) + 1;
  const nz = Math.round((FLOOR_Z[1] - FLOOR_Z[0]) / GRID) + 1;
  const cell = (p) => [
    Math.round((p.x - FLOOR_X[0]) / GRID),
    Math.round((p.z - FLOOR_Z[0]) / GRID),
  ];
  const pos = (i, k) => ({
    x: FLOOR_X[0] + i * GRID,
    z: FLOOR_Z[0] + k * GRID,
  });
  const [si, sk] = cell(from);
  const [ti, tk] = cell(to);
  const key = (i, k) => k * nx + i;
  const g = new Map([[key(si, sk), 0]]);
  const prev = new Map();
  const open = [[Math.hypot(ti - si, tk - sk), si, sk]];
  const done = new Set();
  let found = false;
  while (open.length) {
    open.sort((a, b) => a[0] - b[0]);
    const [, i, k] = open.shift();
    const kk = key(i, k);
    if (done.has(kk)) continue;
    done.add(kk);
    if (i === ti && k === tk) {
      found = true;
      break;
    }
    for (let di = -1; di <= 1; di++) {
      for (let dk = -1; dk <= 1; dk++) {
        if (!di && !dk) continue;
        const a = i + di;
        const b = k + dk;
        if (a < 0 || b < 0 || a >= nx || b >= nz) continue;
        const p = pos(a, b);
        // the start and the goal may stand inside a grown block (a seat at a table): only the cells between count
        const end = (a === ti && b === tk) || (a === si && b === sk);
        if (!end && blocked(p.x, p.z)) continue;
        const cost = g.get(kk) + Math.hypot(di, dk);
        const nk = key(a, b);
        if (cost < (g.get(nk) ?? Infinity)) {
          g.set(nk, cost);
          prev.set(nk, kk);
          open.push([cost + Math.hypot(ti - a, tk - b), a, b]);
        }
      }
    }
  }
  if (!found) {
    return [to];
  }
  const cells = [];
  for (let c = key(ti, tk); c !== undefined; c = prev.get(c)) {
    cells.unshift(pos(c % nx, Math.floor(c / nx)));
  }
  // pull it straight: from each kept point, jump to the farthest point it can see
  const path = [];
  let at = from;
  let i = 0;
  while (i < cells.length - 1) {
    let j = cells.length - 1;
    while (j > i + 1 && !clearLine(at, cells[j])) j--;
    path.push(cells[j]);
    at = cells[j];
    i = j;
  }
  path[path.length - 1] = to;
  return path;
}

// people walk off: guests and staff out of the front doors (the alarm), or into a crowd round the ring (the jackpot)
function moveFloor(ctx, how) {
  const C = ctx.data.C;
  const exitSet = { x: 0, z: 13.4 };
  const ring = C.ring;
  const toWorld = (pts) => pts.map((p) => C.at(p.x, p.z));
  const runs = [];
  FLOOR.forEach((f, i) => {
    const a = ctx.h[f.name];
    if (!a) return;
    if (how === 'alarm') {
      if (f.name === 'cashier' && i % 2) return;
      const from = { x: f.at[0], z: f.at[1] };
      runs.push({
        a,
        r: runner(ctx.game, a, toWorld(planFloor(from, exitSet)), {
          speed: f.role === 'guard' ? 2.4 : 1.6 + (i % 3) * 0.3,
        }),
        hideAtEnd: true,
      });
    } else {
      if (f.role === 'staff' && f.name !== 'cashier') return;
      const k = ring[i % ring.length];
      // a spot in the crowd outside the ring's block, in set meters (the ring's machine i faces out at angle a)
      const ang =
        ((i % ring.length) / 6) * Math.PI * 2 + ((i % 2) - 0.5) * 0.35;
      const rad = 2.9 + (i % 3) * 0.5;
      const spot = {
        x: CAROUSEL.x + Math.sin(ang) * rad,
        z: CAROUSEL.z + Math.cos(ang) * rad,
      };
      const from = { x: f.at[0], z: f.at[1] };
      runs.push({
        a,
        r: runner(ctx.game, a, toWorld(planFloor(from, spot)), {
          speed: f.role === 'guard' ? 2.0 : 1.4,
        }),
        face: k,
      });
    }
  });
  ctx.data.floorRuns = runs;
}

function tickFloor(ctx, dt) {
  for (const it of ctx.data.floorRuns || []) {
    if (it.done) continue;
    it.r.update(dt);
    if (!it.r.done) continue;
    it.done = true;
    if (it.hideAtEnd && it.a.root) it.a.root.visible = false;
    else if (it.face && it.a.root) {
      const r = it.a.root.position;
      it.a.root.rotation.y = Math.atan2(it.face.x - r.x, it.face.z - r.z);
      it.a.setPose?.(Math.random() < 0.5 ? 'cross_arms' : 'phone_text');
    }
  }
}

// the window after the distraction: a pill counts it down, the alarm keeps sounding
function startWindow(ctx, how) {
  const game = ctx.game;
  ctx.data.windowT = WINDOW[how];
  let ring = 0;
  const tick = (dt) => {
    if (game.ui?.paused) return;
    if (ctx.data.out) {
      statusPill(ctx, 's3-window', null);
      return;
    }
    ctx.data.windowT -= dt;
    tickFloor(ctx, dt);
    ring -= dt;
    if (ring <= 0) {
      ring = how === 'alarm' ? 2.6 : 1.1;
      game.audio?.play?.(how === 'alarm' ? 'alarm' : 'cash');
    }
    const t = Math.max(0, Math.ceil(ctx.data.windowT));
    const label = how === 'alarm' ? 'Fire department in' : 'Pit boss back in';
    statusPill(
      ctx,
      's3-window',
      `${label} ${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`,
      t < 20,
    );
  };
  game.updaters.push(tick);
  ctx.track(tick, () => {
    const i = game.updaters.indexOf(tick);
    if (i >= 0) game.updaters.splice(i, 1);
    statusPill(ctx, 's3-window', null);
  });
}

async function pullAlarm(ctx) {
  const C = ctx.data.C;
  C.alarm(true);
  ctx.game.audio?.play?.('alarm');
  ctx.story.state.set('story3.casino.how', 'alarm');
  moveFloor(ctx, 'alarm');
  startWindow(ctx, 'alarm');
  C.openDoor();
  await sayAll(ctx, ['s3.casino.alarm.01', 's3.casino.alarm.02']);
}

async function rigJackpot(ctx) {
  const C = ctx.data.C;
  say(ctx, 's3.casino.jackpot.01', 1600);
  await ctx.wait(1.4);
  C.jackpot(true);
  ctx.game.audio?.play?.('cash');
  ctx.story.state.set('story3.casino.how', 'jackpot');
  moveFloor(ctx, 'jackpot');
  startWindow(ctx, 'jackpot');
  await sayAll(ctx, ['s3.casino.jackpot.02']);
  C.openDoor();
  say(ctx, 's3.casino.jackpot.03');
}

function pressE() {
  setTimeout(
    () =>
      dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE', key: 'e' })),
    400,
  );
}

// ---------------------------------------------------------------- the mission
export default defineMission({
  id: CASINO,
  title: 'House Money',
  giver: 'Lou',
  color: '#e8b04a',
  requires: REQUIRES[CASINO],
  start: { marker: true, at: () => CASINO_SPOTS.brief },
  end: { at: LOCKUP },
  rewards: { money: PAY },
  flags: { 'vale.casino': true },
  fail: {
    custom: (ctx) =>
      ctx.data.windowT !== undefined && ctx.data.windowT <= 0 && !ctx.data.out
        ? HOW === 'alarm'
          ? 'The fire department cleared the floor. Staff came back in.'
          : 'The pit boss came back to the cage.'
        : false,
  },
  async setup(ctx, fromStep) {
    if (!fromStep) filmed.clear();
    await playAs(ctx, 'nico');
    holster(ctx.game);
    // drop a free-roam GPS route (Free Roam routes to the next story marker): the minimap kept its distance,
    // '9.6 km', while the objective stood 10 m away
    ctx.game.waypoint = null;
    // start healthy (the same top-up as the story6 jobs)
    if (ctx.game.player.health < 100) ctx.game.player.health = 100;
    setHour(ctx.game, HOURS3.casino);
    installCasinoTower(ctx.game);
    await loadCast([CAST3.lou, ...new Set(FLOOR.map((f) => f.person))]);
    ctx.data.C = await openCasino(ctx);
    // a fail, quit or retry inside takes the floating set away under him: he fell from 420 m over the Gulf behind
    // the fail screen. Put him on the sidewalk at the front doors instead.
    ctx.track(null, () => {
      const P = ctx.game.player.position;
      if (P.y > 300) {
        const d = CASINO_SPOTS.doors;
        ctx.game.teleport(d.x, null, d.z, d.heading + Math.PI);
      }
    });
    stageFloor(ctx);
    await ctx.spawnVehicle('getaway', 'sports', CASINO_SPOTS.car, {
      color: 0x1b1d22,
    });
    if (fromStep > 0) HOW = ctx.story.state.get('story3.casino.how') || HOW;
    await awaitTower(ctx.game, 9000);
  },
  steps: [
    { id: 'brief', cutscene: briefScene },
    {
      id: 'enter',
      text: 'Walk into the Golden Palm.',
      trigger: {
        interact: { at: () => CASINO_SPOTS.doors, r: 3.2, label: 'walk in' },
      },
      async exit(ctx) {
        await goThrough(ctx, ctx.data.C.spot('entry'));
        say(ctx, 's3.casino.inside.01');
      },
    },
    {
      id: 'case',
      text: 'Case the floor',
      checkpoint: {
        at: (game) => ({ ...CASINO_SPOTS.doors }),
        async restore(ctx) {
          await goThrough(ctx, ctx.data.C.spot('entry'));
        },
      },
      trigger: {
        collect: {
          items: (ctx) => {
            const C = ctx.data.C;
            return [
              { ...C.at(10, -9.4), line: 's3.casino.case.cage' },
              { ...C.at(-2.4, -11.6), line: 's3.casino.case.door' },
              { ...C.at(20.4, 6), line: 's3.casino.case.alarm' },
              { ...C.at(-11, -3.3), line: 's3.casino.case.slots' },
            ];
          },
          r: 2.2,
          onCollect: (ctx, p) => {
            const s = say(ctx, p.line);
            ctx.data.caseLineEnd = performance.now() + s * 1000;
          },
        },
      },
    },
    // No menu: the way the floor empties is the thing he does. Both spots were cased on the walk-through
    {
      id: 'empty',
      text: 'Empty the floor: pull the fire alarm by the restrooms, or rig the Palm Fortune machine.',
      waypoint: false,
      enter(ctx) {
        // after the last casing line has been read (it was replaced at once, mid-sentence); not awaited, so the two
        // prompts are live meanwhile
        const left = Math.max(
          0,
          (ctx.data.caseLineEnd || 0) - performance.now(),
        );
        ctx.wait(left / 1000 + 0.25).then(() => {
          if (ctx.game.story?.active?.ctx !== ctx || ctx.data.picked) return;
          say(ctx, 's3.casino.choice.01');
        });
      },
      trigger: {
        anyOf: [
          {
            key: 'alarm',
            trigger: {
              interact: {
                at: (ctx) => ctx.data.C.spot('alarm'),
                r: 1.6,
                label: 'pull the fire alarm',
              },
            },
          },
          {
            key: 'jackpot',
            trigger: {
              interact: {
                at: (ctx) => ctx.data.C.spot('jackpotSlot'),
                r: 1.5,
                label: 'pry the panel and rig the machine',
              },
            },
          },
        ],
      },
      exit(ctx) {
        HOW = ctx.data.picked === 'jackpot' ? 'jackpot' : 'alarm';
        ctx.data.how = HOW;
        ctx.story.state.set('story3.casino.how', HOW);
        if (HOW === 'alarm') pullAlarm(ctx);
        else rigJackpot(ctx);
      },
      // dev auto-play: walk to one of the two spots (--pick jackpot takes the machine) and press E
      auto(ctx) {
        const want = testPicks().includes('jackpot') ? 'jackpotSlot' : 'alarm';
        const p = ctx.data.C.spot(want);
        ctx.game.teleport(p.x, p.y, p.z, p.heading);
        setTimeout(
          () =>
            dispatchEvent(
              new KeyboardEvent('keydown', { code: 'KeyE', key: 'e' }),
            ),
          400,
        );
      },
    },
    {
      id: 'staff',
      text: 'Slip through the staff door.',
      trigger: {
        interact: {
          at: (ctx) => ctx.data.C.spot('staffDoor'),
          r: 1.6,
          label: 'slip through the staff door',
        },
      },
      async exit(ctx) {
        // a quick dip through the door (a bare teleport was a hard pop on camera)
        await goThrough(ctx, ctx.data.C.spot('corridorIn'), {
          fadeOut: 220,
          fadeIn: 320,
          maxMs: 1500,
        });
        say(ctx, 's3.casino.door.01');
      },
    },
    {
      id: 'vault',
      text: 'Get into the count room.',
      trigger: {
        reach: { at: (ctx) => ctx.data.C.spot('vaultFront'), r: 1.8 },
      },
    },
    {
      id: 'fill',
      text: 'Fill the bag.',
      trigger: {
        interact: {
          at: (ctx) => ctx.data.C.spot('vault'),
          r: 1.8,
          label: 'fill the bag',
        },
      },
    },
    {
      id: 'filling',
      waypoint: false,
      async enter(ctx) {
        const C = ctx.data.C;
        ctx.objective('Filling the bag…');
        say(ctx, 's3.casino.vault.01');
        const counting = (async () => {
          for (let k = 5; k >= 0; k--) {
            C.vaultCash(k / 6);
            ctx.game.audio?.play?.('cash');
            await ctx.wait(0.7);
          }
        })();
        await ctx.cutscene(fillShot(ctx));
        await counting;
        // the bag is on: no 'Filling the bag…' under the next lines
        ctx.objective(null);
        const bag = makeCashBag();
        bag.scale.setScalar(1.9);
        ctx.data.bag = bag;
        ctx.track(bag, carryBag(ctx.game, bag));
        await sayAll(ctx, ['s3.casino.vault.02', 's3.casino.vault.03']);
      },
    },
    {
      id: 'dock',
      text: 'Out through the loading dock.',
      trigger: {
        interact: {
          at: (ctx) => ctx.data.C.spot('dockDoor'),
          r: 1.6,
          label: 'push the dock door',
        },
      },
      async exit(ctx) {
        ctx.data.out = true;
        ctx.data.C.alarm(false);
        ctx.data.C.jackpot(false);
        // under the door's black, also wait for the city around the going-loud moment's wide and car shots: coming
        // back from the floating set 9 km out, the wide was still streaming in (a dark untextured roof filled it)
        const dk = CASINO_SPOTS.dock;
        const y = ctx.game.city?.groundHeightAt?.(dk.x, dk.z) ?? 0;
        const me = { x: dk.x, y, z: dk.z };
        const car = CASINO_SPOTS.car;
        await goThrough(ctx, dk, {
          points: [
            offset(me, dk.heading, -12, -5, 1.6),
            [car.x, y + 1.6, car.z],
          ],
          maxMs: 9000,
        });
        say(ctx, 's3.casino.out.01');
      },
    },
    {
      id: 'car',
      text: 'Get in the car.',
      checkpoint: {
        at: () => CASINO_SPOTS.dock,
        restore(ctx) {
          ctx.data.out = true;
        },
      },
      async enter(ctx) {
        if (!filmed.has('loud')) {
          filmed.add('loud');
          // the dock step's exit takes him through the door under a fade and is not awaited: film him outside, not
          // the corridor wall he leaves (the first cut looked at the EXIT sign)
          for (let i = 0; i < 90 && ctx.dist(CASINO_SPOTS.dock) > 4; i++)
            await ctx.wait(0.1);
          await ctx.wait(0.7);
          await loudMoment(ctx);
        }
        // the stars come after the moment (Nov 24: set at the door, the police shot him through the 8.5 s of the
        // moment, and he died before he reached the car)
        if (ctx.game.story?.active?.ctx === ctx) setWanted(ctx.game, 3);
      },
      trigger: { enterVehicle: 'getaway' },
      fail: { vehicleDestroyed: 'getaway' },
    },
    {
      id: 'lose',
      text: 'Lose the police.',
      waypoint: false,
      until: (ctx) => wantedLevel(ctx.game) === 0,
      exit(ctx) {
        if (!filmed.has('getaway') && inVehicle(ctx.game)) {
          filmed.add('getaway');
          escapeMoment(ctx).then(() => say(ctx, 's3.casino.lost.01'));
        } else say(ctx, 's3.casino.lost.01');
      },
      auto(ctx) {
        clearWanted(ctx.game, 'test');
      },
    },
    {
      id: 'lockup',
      text: 'Take the bag to Lou’s lockup.',
      trigger: { reach: { at: () => LOCKUP, r: 9 } },
      exit(ctx) {
        if (inVehicle(ctx.game)) ctx.game.exitVehicle?.();
      },
      auto(ctx) {
        const v = inVehicle(ctx.game);
        if (v) placeCar(v, { ...LOCKUP, x: LOCKUP.x - 3 });
        else ctx.game.teleport(LOCKUP.x, null, LOCKUP.z, 0);
      },
    },
    { id: 'end', cutscene: endScene },
  ],
});
