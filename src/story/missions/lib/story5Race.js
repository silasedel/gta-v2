// The Southline Cup (story5.boatRace): the race courses and the race itself. A course is a start line and a chain of
// gates (two red channel-marker buoys each, the user's Buoy 1 model) on open water; 4 AI boats line up on the grid
// with the player, each with a seated captain (vehicles/boats/airboatPilot.js), driven on rails along a smooth racing
// line (railDriver below). Countdown, then the gates in order; positions come from the distance left along the course.
// The AI is rubber-banded a little toward the player so the pack stays in one shot (and inside the boat system's
// 320 m simulation ring) for filming.
//
//   const race = await createRace(ctx, course, { boat: 'console', colors })
//   race.update(dt)   every tick of the race step (AI, gates, positions, HUD)
//   race.go()         the start (after the countdown)
//   race.place        the player's finishing place once he crossed the line (else 0)
import { seatCaptain } from '../../../vehicles/boats/airboatPilot.js';
import { placeBoat } from './intro.js';
import { statusPill, inVehicle } from './story2.js';
import { campPoint, gusPier, loadModel5 } from './story5.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
// how far the buoy's base sits under the surface (the float is at the bottom of the model)
const BUOY_SINK = 0.15;

// ---------------------------------------------------------------- courses
// Gates in order (the last is the finish line); all checked on the live map with tools/v2/story/story5_water.mjs.
export const COURSES = {
  // Biscayne Bay, south of downtown: a lap around the little island off the port, from the Bayfront dock. The grid is
  // out past x 950: boats stall on something invisible near x 870-930 off this shore (seen Nov 22, story5_ai.mjs)
  bay: {
    name: 'Biscayne Bay',
    boat: 'console',
    cruise: 21,
    width: 26,
    marker: { x: 640, z: 290, heading: Math.PI / 2 },
    start: () => ({ x: 1010, z: 300, heading: Math.PI / 2 }),
    gates: () => [
      { x: 1250, z: 278 },
      { x: 1780, z: 250 },
      { x: 1850, z: 420 },
      { x: 1700, z: 480 },
      { x: 1300, z: 420 },
      { x: 1110, z: 400 },
      { x: 1030, z: 340 },
    ],
  },
  // Key Largo: from the bay side down the shore, around the south-west tip and back up the ocean side
  keys: {
    name: 'Key Largo Channel',
    boat: 'racer',
    cruise: 24,
    width: 34,
    marker: { x: -1305, z: 5575, heading: -Math.PI / 2 },
    start: () => ({ x: -1480, z: 5600, heading: -1.03 }),
    gates: () => [
      { x: -1800, z: 5800 },
      { x: -2050, z: 6050 },
      { x: -2130, z: 6290 },
      { x: -1900, z: 6340 },
      { x: -1550, z: 6200 },
      { x: -1100, z: 5900 },
      { x: -950, z: 5600 },
    ],
  },
  // The Everglades: airboats out from Gator Gus's pier, west across the slough, a right-hander into the channel past
  // the pier, north up the channel and the center slough, the finish on the open lake at the top.
  // Nov 24 (showcase pass): rerouted through open water only. The old loop cut across two cypress hammocks (dense
  // trunks: a boat a few meters off the racing line stopped dead in the trees), its first leg ran into the Josie
  // Billie Hwy embankment, and one buoy stood inside it. Every leg here is open water 9 m to both sides (and the AI's
  // 120 m run-out past the finish), every buoy floats; no hairpins (an airboat at speed turned too wide for them).
  glades: {
    name: 'Everglades',
    boat: 'airboat',
    cruise: 15,
    width: 22,
    marker: (game) => campPoint(game, 'gator_gus', 6, 8),
    brief: gusPier,
    start: () => ({ x: -1684, z: -958, heading: Math.PI }),
    gates: () => [
      { x: -1745, z: -1000 },
      { x: -1815, z: -990 },
      { x: -1835, z: -930 },
      { x: -1840, z: -865 },
      { x: -1885, z: -790 },
      { x: -1932, z: -705 },
      { x: -2000, z: -650 },
      { x: -2070, z: -618 },
      { x: -2150, z: -612 },
    ],
  },
};

// The grid behind the start line: two boats a row, `n` slots (slot 0 front left)
export function courseGrid(game, course, n) {
  const s = course.start(game);
  const g0 = course.gates(game)[0];
  const h = Math.atan2(g0.x - s.x, g0.z - s.z);
  const fx = Math.sin(h);
  const fz = Math.cos(h);
  const sideW = course.boat === 'racer' ? 6 : 5;
  const rowL = course.boat === 'racer' ? 22 : 15;
  const out = [];
  for (let i = 0; i < n; i++) {
    const row = Math.floor(i / 2);
    const side = i % 2 ? 1 : -1;
    // the odd row is staggered toward the middle so nobody is boxed in
    const k = side * sideW * (row % 2 ? 0.55 : 1);
    out.push({
      x: s.x - fx * rowL * row + fz * k,
      z: s.z - fz * rowL * row - fx * k,
      heading: h,
    });
  }
  return out;
}

// ---------------------------------------------------------------- the buoys
async function placeBuoys(ctx, gates, width) {
  const game = ctx.game;
  const src = await loadModel5('buoy');
  if (!src) return [];
  // the model's glow map (the lamp on top) blooms into a white blob in daylight: keep it a small light
  src.traverse((o) => {
    if (!o.isMesh) return;
    for (const m of [].concat(o.material)) {
      if (m?.emissive)
        m.emissiveIntensity = Math.min(m.emissiveIntensity ?? 1, 0.25);
    }
  });
  const sea = game.city?.seaLevel ?? -0.12;
  const list = [];
  for (let i = 0; i < gates.length; i++) {
    const g = gates[i];
    const a = gates[i - 1] || g;
    const b = gates[i + 1] || g;
    const h = Math.atan2(b.x - a.x, b.z - a.z);
    for (const side of [-1, 1]) {
      const m = src.clone(true);
      const x = g.x + Math.cos(h) * side * (width / 2);
      const z = g.z - Math.sin(h) * side * (width / 2);
      m.position.set(x, sea - BUOY_SINK, z);
      m.rotation.y = h;
      // the finish line buoys stand a little taller
      if (i === gates.length - 1) m.scale.setScalar(1.3);
      m.userData.bob = Math.random() * 6;
      game.scene.add(m);
      list.push(m);
    }
  }
  ctx.track(list, () => {
    for (const m of list) m.parent?.remove(m);
  });
  return list;
}

// ---------------------------------------------------------------- the race
const RACER_COLORS = [0xd8342c, 0x1d6fd8, 0xf0b81c, 0x1b9a5a, 0xe86a1a];

export async function createRace(ctx, course, opts = {}) {
  const game = ctx.game;
  const gates = course.gates(game);
  const start = course.start(game);
  const n = opts.racers ?? 4;
  const grid = courseGrid(game, course, n + 1);
  const playerSlot = opts.playerSlot ?? 2;
  const width = course.width;

  // distance along the course to each gate (from the start line)
  const cum = [];
  let acc = 0;
  for (let i = 0; i < gates.length; i++) {
    const a = gates[i - 1] || start;
    acc += Math.hypot(gates[i].x - a.x, gates[i].z - a.z);
    cum.push(acc);
  }
  const total = acc;

  const buoys = await placeBuoys(ctx, gates, width);

  // the player's boat on his slot
  const me = ctx.spawnBoat('boat', course.boat, grid[playerSlot], {
    color: 0xf4f4f0,
    keepOnPass: true,
  });

  // the AI boats: a lateral offset each through the gates, a captain at the stick
  const racers = [];
  let slot = 0;
  for (let i = 0; i < n; i++) {
    if (slot === playerSlot) slot++;
    const at = grid[slot++];
    const b = ctx.spawnBoat('racer' + i, course.boat, at, {
      color: RACER_COLORS[i % RACER_COLORS.length],
      keepOnPass: false,
    });
    if (!b) continue;
    const off = (i - (n - 1) / 2) * (width / (n + 1)) * 0.8;
    // the racing line: from the grid slot through each gate (at this boat's lateral offset) and on past the finish
    const pts = [at];
    for (let k = 0; k < gates.length; k++) {
      const g = gates[k];
      const a = gates[k - 1] || start;
      const h = Math.atan2(g.x - a.x, g.z - a.z);
      pts.push({ x: g.x + Math.cos(h) * off, z: g.z - Math.sin(h) * off });
    }
    const last = gates[gates.length - 1];
    const prev = gates[gates.length - 2] || start;
    const lh = Math.atan2(last.x - prev.x, last.z - prev.z);
    pts.push({
      x: last.x + Math.sin(lh) * 120,
      z: last.z + Math.cos(lh) * 120,
    });
    // a little spread in pace: the best AI boat is a touch quicker than the cruise
    const base = course.cruise * (0.93 + (i / Math.max(1, n - 1)) * 0.12);
    const r = {
      name: 'racer' + i,
      b,
      base,
      next: 0,
      finished: false,
    };
    b.ai = { rail: true, cruise: 0 };
    b.engineOn = true;
    r.pilot = railDriver(b, pts, (k) => {
      r.next = k + 1;
      if (k === gates.length - 1 && !r.finished) finish(r);
    });
    try {
      const cap = seatCaptain(game, b, null);
      seatOnBoat(game, b, cap);
    } catch (e) {
      console.warn('[story5] captain', e);
    }
    racers.push(r);
  }

  const R = {
    gates,
    buoys,
    racers,
    me,
    total,
    started: false,
    t: 0,
    next: 0, // the player's next gate
    order: [], // finishing order: racer objects and 'me'
    place: 0,
    position: 1,
    offBoatT: 0,
    hold: grid[playerSlot],
  };

  function finish(r) {
    r.finished = true;
    R.order.push(r);
  }

  // distance left along the course for a racer whose next gate is `next`
  function left(p, next) {
    if (next >= gates.length) return -1000 * (gates.length - next + 1);
    const g = gates[next];
    return total - cum[next] + Math.hypot(p.x - g.x, p.z - g.z);
  }

  R.go = () => {
    R.started = true;
    for (const r of racers) r.b.ai.cruise = r.base;
  };

  R.update = (dt) => {
    const sea = game.city?.seaLevel ?? -0.12;
    for (const m of buoys) {
      m.userData.bob += dt * 1.3;
      m.position.y = sea - BUOY_SINK + Math.sin(m.userData.bob) * 0.12;
      m.rotation.z = Math.sin(m.userData.bob * 0.8) * 0.04;
    }
    if (!R.started) {
      // on the grid: everyone holds the line until GO
      if (me && inVehicle(game) === me) placeBoat(me, R.hold, R.hold.heading);
      for (const r of racers) r.pilot.update(dt);
      return;
    }
    R.t += dt;
    const mp = ctx.pos(me) || game.player.position;
    // the player's gates: anywhere inside the gate span counts
    const g = gates[R.next];
    if (g && !R.place && Math.hypot(mp.x - g.x, mp.z - g.z) < width * 0.62) {
      R.next++;
      game.audio?.play?.('checkpoint');
      if (R.next >= gates.length) {
        R.order.push('me');
        R.place = R.order.length;
      }
    }
    const myLeft = R.place ? -1e9 : left(mp, R.next);
    let pos = 1;
    for (const r of racers) {
      const p = r.b.body.translation();
      const rl = r.finished ? -1e9 - 1 : left(p, r.next);
      if (rl < myLeft || (r.finished && !R.place)) pos++;
      // rubber band: ahead of the player eases off, far behind pushes on a little
      const gap = myLeft - rl;
      const k = clamp(1 - gap / 1400, 0.78, 1.14);
      if (!r.finished) r.b.ai.cruise = r.base * k;
      avoid(r);
      r.pilot.update(dt);
    }
    R.position = R.place || pos;
    R.offBoatT = inVehicle(game) === me ? 0 : R.offBoatT + dt;
    const t = R.t;
    const time = `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;
    statusPill(
      ctx,
      's5-race',
      `Position <b>${R.position}/${racers.length + 1}</b> · Gate ${Math.min(R.next + 1, gates.length)}/${gates.length} · ${time}`,
    );
  };

  // Look ahead for a hull in this boat's lane (the player's, another racer's): ease off to its speed and step to
  // the side away from it, the way a driver goes around; a light touch still bumps (the hulls are solid)
  function avoid(r) {
    const D = r.pilot;
    const p = r.b.body.translation();
    const h = r.b.heading;
    const fx = Math.sin(h);
    const fz = Math.cos(h);
    D.capV = Infinity;
    let want = 0;
    const others = [me, ...racers.map((o) => o.b)].filter(
      (o) => o && o !== r.b,
    );
    for (const o of others) {
      const q = o.body.translation();
      const dx = q.x - p.x;
      const dz = q.z - p.z;
      const ahead = dx * fx + dz * fz;
      const side = dx * fz - dz * fx;
      if (ahead < 0 || ahead > 26 || Math.abs(side) > 5.5) continue;
      const ov = o.body.linvel();
      const theirs = ov.x * fx + ov.z * fz;
      D.capV = Math.min(D.capV, Math.max(2, theirs + 1 + ahead * 0.15));
      want = side >= 0 ? -6.5 : 6.5;
    }
    D.sideWant = want;
  }

  R.nextGate = () => gates[Math.min(R.next, gates.length - 1)];

  // dev auto-play: through the player's next gate, the AI held back a little
  R.auto = () => {
    const g = gates[R.next];
    if (!g || !me) return;
    const a = gates[R.next - 1] || start;
    const h = Math.atan2(g.x - a.x, g.z - a.z);
    // every other call: lined up 40 m short of the gate (the stills show the buoys ahead), then through it
    R.autoNear = !R.autoNear;
    const back = R.autoNear ? 40 : 0;
    placeBoat(
      me,
      { x: g.x - Math.sin(h) * back, z: g.z - Math.cos(h) * back },
      h,
    );
    for (const r of racers) r.b.ai.cruise = r.base * 0.5;
  };

  return R;
}

// ---------------------------------------------------------------- the AI boats' driving
// The AI boats run on rails: a smooth curve (Catmull-Rom) through their points, at a speed that eases toward
// b.ai.cruise. Each frame the hull is put on the curve, turned along it and given the matching velocity, so the boat
// system still floats it, throws its wake and plays its engine. (The free-steering pilot circled the gates in the big
// hulls and hung up on banks in the glades: for a race that has to look right on camera, rails are the safe choice.)
function railDriver(b, pts, onGate) {
  const path = [];
  const gateS = [];
  let len = 0;
  const P = (k) => pts[Math.max(0, Math.min(pts.length - 1, k))];
  let px = pts[0].x;
  let pz = pts[0].z;
  path.push({ x: px, z: pz, s: 0 });
  for (let k = 0; k < pts.length - 1; k++) {
    const p0 = P(k - 1);
    const p1 = P(k);
    const p2 = P(k + 1);
    const p3 = P(k + 2);
    const seg = Math.hypot(p2.x - p1.x, p2.z - p1.z);
    const steps = Math.max(2, Math.ceil(seg / 3));
    for (let j = 1; j <= steps; j++) {
      const t = j / steps;
      const t2 = t * t;
      const t3 = t2 * t;
      const cr = (a, b1, c, d) =>
        0.5 *
        (2 * b1 +
          (-a + c) * t +
          (2 * a - 5 * b1 + 4 * c - d) * t2 +
          (-a + 3 * b1 - 3 * c + d) * t3);
      const x = cr(p0.x, p1.x, p2.x, p3.x);
      const z = cr(p0.z, p1.z, p2.z, p3.z);
      len += Math.hypot(x - px, z - pz);
      path.push({ x, z, s: len });
      px = x;
      pz = z;
    }
    // pts[k + 1] is gate k (pts[0] is the grid slot); the last point is past the finish
    if (k < pts.length - 2) gateS.push(len);
  }
  const D = {
    s: 0,
    v: 0,
    gi: 0,
    i: 0,
    len,
    err: 0,
    bumpT: 0,
    wob: 0,
    side: 0,
    sideWant: 0,
    capV: Infinity,
  };
  D.update = (dt) => {
    if (b.disposed || !b.body) return;
    const want = D.s >= len - 1 ? 0 : (b.ai?.cruise ?? 0);
    D.v += clamp(Math.min(want, D.capV) - D.v, -6 * dt, 3.5 * dt);
    if (D.v < 0.05 && want === 0) {
      b.ctrl.throttle = 0;
      return;
    }
    // a boat held back by a bump (another hull, the player) lets its point on the line wait for it
    const lag = D.err > 6 ? 0.25 : 1;
    D.s = Math.min(len, D.s + D.v * dt * lag);
    while (D.gi < gateS.length && D.s >= gateS[D.gi]) onGate(D.gi++);
    while (D.i < path.length - 2 && path[D.i + 1].s < D.s) D.i++;
    const a = path[D.i];
    const c = path[D.i + 1] || a;
    const f = c.s > a.s ? (D.s - a.s) / (c.s - a.s) : 0;
    const x0 = a.x + (c.x - a.x) * f;
    const z0 = a.z + (c.z - a.z) * f;
    const h = Math.atan2(c.x - a.x, c.z - a.z);
    // the side step around a boat ahead (set by avoid()), eased so the line bends smoothly
    D.side += clamp(D.sideWant - D.side, -3 * dt, 3 * dt);
    const x = x0 + Math.cos(h) * D.side;
    const z = z0 - Math.sin(h) * D.side;
    D.bumpT = Math.max(0, D.bumpT - dt);
    try {
      steerToRail(b, D, x, z, h, dt);
    } catch (e) {
      /* the boat went away */
    }
    b.ctrl.throttle = want > 0 ? 0.85 : 0;
    b.ctrl.steer = 0;
  };
  return D;
}

// Drive a rail boat by velocity, not by teleporting: the hull is a normal dynamic body, so it collides and bumps
// (other racers, the player). It is pulled toward its point on the racing line and turned along it; knocked well off
// the line it loses speed and wobbles for a moment (the bump reaction); far off (stuck behind something) it is put back.
function steerToRail(b, D, x, z, h, dt) {
  const body = b.body;
  const tr = body.translation();
  const lv = body.linvel();
  const av = body.angvel();
  const ex = x - tr.x;
  const ez = z - tr.z;
  D.err = Math.hypot(ex, ez);
  if (D.err > 30) {
    body.setTranslation({ x, y: tr.y, z }, true);
    body.setRotation(
      { x: 0, y: Math.sin(h / 2), z: 0, w: Math.cos(h / 2) },
      true,
    );
    D.err = 0;
    return;
  }
  if (D.err > 3.5 && D.bumpT <= 0) {
    D.v *= 0.65;
    D.bumpT = 1.6;
    D.wob = 1;
  }
  D.wob = Math.max(0, D.wob - dt * 1.4);
  const pull = Math.min(1, 6 / Math.max(D.err, 0.001));
  const vx = Math.sin(h) * D.v + ex * 1.2 * pull;
  const vz = Math.cos(h) * D.v + ez * 1.2 * pull;
  // ease toward the wanted velocity (a hard set would cancel the collision push every frame)
  const k = Math.min(1, dt * 4);
  body.setLinvel(
    { x: lv.x + (vx - lv.x) * k, y: lv.y, z: lv.z + (vz - lv.z) * k },
    true,
  );
  const yawErr = Math.atan2(Math.sin(h - b.heading), Math.cos(h - b.heading));
  const wobble = D.wob * Math.sin(performance.now() / 90) * 1.2;
  body.setAngvel({ x: av.x, y: yawErr * 3 + wobble, z: av.z }, true);
}

// The captain on a boat that is not an airboat: the seat of that hull (its type's seat, else the helm the player
// boards to), facing the bow
function seatOnBoat(game, b, cap) {
  if (!cap?.root || b.typeKey === 'airboat') return;
  const t = b.spec || game.boatSystem?.types?.[b.typeKey] || null;
  if (!t) return;
  const seat = t.seat
    ? { x: t.seat[0], y: t.seat[1], z: t.seat[2] }
    : { x: 0, y: t.sheer * 0.55, z: -t.L * 0.12 };
  cap.root.position.set(seat.x, seat.y - 0.44, seat.z + 0.05);
}
