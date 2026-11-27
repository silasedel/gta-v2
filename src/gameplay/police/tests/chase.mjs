// Scripted police chase (police AI v2, Nov 20): the player's car drives itself along the road graph (an autopilot on the
// W / A / D keys) with 3 stars, then 5 stars. Measures spawn counts, pursuit tactics (PIT, cut-offs, rolling blocks,
// roadblocks), the helicopter, the military convoy at 5, the police's own frame cost and frame spikes over 100 ms,
// console errors. Then (part 'extra') the search phase with the radar view cones, the swept car-vs-person hits and the
// arrest -> booking -> holding cell -> release scene.
//   perl -e 'alarm shift; exec @ARGV' 900 node src/gameplay/police/tests/chase.mjs [chase|extra]
// Shots and the JSON report: docs/v2/shots/police_nov20/
import fs from 'node:fs';
import { withBrowser, startGame } from '../../../../tools/v2/browser.mjs';

const OUT = 'docs/v2/shots/police_nov20/';
const part = process.argv[2] || 'chase';
fs.mkdirSync(OUT, { recursive: true });
const report = { part, at: new Date().toISOString(), checks: [], phases: {} };
let fails = 0;
function ok(c, m, extra) {
  if (!c) fails++;
  const line = `${c ? 'ok  ' : 'FAIL'} ${m}${extra !== undefined ? '  ' + JSON.stringify(extra) : ''}`;
  report.checks.push(line);
  console.log(line);
}

// in-page helpers: frame monitor, police cost meter, the autopilot
const SETUP = `(() => {
  const T = (window.__pc = { frames: 0, spikes: [], spikeWithSpawn: 0, policeMax: 0, policeSpikes: [], spawnEvents: 0 });
  let last = performance.now(), spawnedThisFrame = false;
  const loop = (now) => {
    const d = now - last; last = now; T.frames++;
    if (d > 100) { T.spikes.push(Math.round(d)); if (spawnedThisFrame) T.spikeWithSpawn++; }
    spawnedThisFrame = false;
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  const po = game.police;
  const up = po.update;
  po.update = (dt) => { const t0 = performance.now(); up(dt); const ms = performance.now() - t0;
    if (ms > T.policeMax) T.policeMax = ms; if (ms > 100) T.policeSpikes.push(Math.round(ms)); };
  const vs = game.vehicles, sp = vs.spawn;
  vs.spawn = (...a) => { spawnedThisFrame = true; T.spawnEvents++; return sp(...a); };
  // autopilot: hold W / A / D from a route on the road graph
  const keys = {}; const inp = game.input; const down0 = inp.down.bind(inp);
  inp.down = (k) => (k in keys ? keys[k] : down0(k));
  const A = (window.__ap = { on: false, route: null, i: 0, target: 24, stuckT: 0, revT: 0 });
  A.plan = (far) => {
    const p = game.player.position, C = game.gameplay.G.city;
    for (let k = 0; k < 12; k++) {
      const a = Math.random() * Math.PI * 2;
      const r = C.findPath(p.x, p.z, p.x + Math.sin(a) * far, p.z + Math.cos(a) * far);
      if (r && r.length > 8) { A.route = r; A.i = 0; return r.length; }
    }
    return 0;
  };
  A.tick = (dt) => {
    keys.KeyW = keys.KeyA = keys.KeyD = keys.KeyS = false;
    if (A.manualW) { keys.KeyW = true; return; }
    const v = game.player.state.vehicle;
    if (!A.on || !v || !A.route) return;
    const t = v.body.translation();
    while (A.i < A.route.length - 1 && Math.hypot(A.route[A.i].x - t.x, A.route[A.i].z - t.z) < 14) A.i++;
    if (A.i >= A.route.length - 2) A.plan(1600);
    const q = A.route[Math.min(A.i + 1, A.route.length - 1)];
    const r = v.body.rotation();
    const fx = 2 * (r.x * r.z + r.w * r.y), fz = 1 - 2 * (r.x * r.x + r.y * r.y);
    const want = Math.atan2(q.x - t.x, q.z - t.z), head = Math.atan2(fx, fz);
    let d = want - head; d = Math.atan2(Math.sin(d), Math.cos(d));
    const spd = Math.abs(v.speed || 0);
    if (A.revT > 0) { A.revT -= dt; keys.KeyS = true; if (d > 0) keys.KeyD = true; else keys.KeyA = true; return; }
    A.stuckT = spd < 1.5 ? A.stuckT + dt : 0;
    if (A.stuckT > 2.5) { A.stuckT = 0; A.revT = 1.4; A.stuckN = (A.stuckN || 0) + 1; if (A.stuckN >= 2) { A.stuckN = 0; A.plan(1600); } return; } // blocked twice: back out and take a new route from here
    if (d > 0.08) keys.KeyA = true; else if (d < -0.08) keys.KeyD = true;
    const tgt = Math.abs(d) > 0.6 ? 9 : A.target;
    if (spd < tgt) keys.KeyW = true; else if (spd > tgt + 4) keys.KeyS = true;
  };
  game.updaters.push(A.tick);
  return true;
})()`;

const STATE = `(() => { const W = game.wanted, po = game.police, r = po.response?.stats || {}, m = po.military?.stats || {};
  const T = window.__pc;
  return JSON.stringify({ level: W.level, phase: W.phase, seen: W.seen, evading: W.evading,
    units: po.units.filter(u => u.active && !u.dead).length, swat: po.units.filter(u => u.active && u.swat).length,
    cars: po.cars.length, deployed: po.cars.filter(c => c.deployed).length, swatVans: po.cars.filter(c => c.swat).length,
    roles: po.cars.map(c => c.role).join(','), helis: r.helis || 0, heliOn: r.heliOn || 0, spot: po.response.helis.some(h => h.spotOn),
    blocks: po.blocks.length, spikes: r.spikes || 0, humvees: m.humvees || 0, soldiers: m.soldiers || 0, milReady: !!m.ready,
    tactics: { ...po.tactics }, kmh: Math.round(game.player.state.vehicle?.speedKmh || 0), inCar: !!game.player.state.inVehicle,
    spikesMs: T.spikes.length, spikeWithSpawn: T.spikeWithSpawn, policeMax: +T.policeMax.toFixed(1), policeSpikes: T.policeSpikes.length,
    radio: (po.law.radio?.log || []).slice(-3).map(l => l.speaker + ': ' + l.text) }); })()`;

await withBrowser({ width: 1280, height: 720, maxSeconds: 480 }, async (b) => {
  const ev = (js, ms) => b.eval(js, ms);
  const J = async (js, ms) => JSON.parse(await ev(js, ms));
  const wait = (ms) => b.sleep(ms);
  const shot = (n) =>
    b.screenshot(OUT + n + '.jpg', { format: 'jpeg', quality: 82 });
  const t0 = Date.now();
  const log = (m) =>
    console.log(`  [${Math.round((Date.now() - t0) / 1000)}s] ${m}`);
  await b.goto('http://127.0.0.1:5200/?mute=1');
  log('page');
  await startGame(b, 150);
  log('game started');
  await ev(SETUP);
  const state = () => J(STATE);
  // a district title card plays on the first visit: skip it (Enter), like a player
  const skipIntro = async () => {
    for (let i = 0; i < 3; i++) {
      await b.key('Enter');
      await b.key('Enter', false);
      await wait(700);
    }
  };
  // keep the police on him: an officer's sighting every half second while the phase runs (the chase is the test, not
  // the escape)
  const holdStars = (lv, secs) =>
    ev(
      `(async () => { for (let i = 0; i < ${secs * 2}; i++) { const P = game.player; P.health = 100; P.armor = 100;
        if (game.wanted.level < ${lv}) game.wanted.set(${lv}, P.position, { visual: true });
        game.wanted.law.core.sighting(P.position, { visual: true, by: 'officer' }); await new Promise(r => setTimeout(r, 500)); } return 1; })()`,
      secs * 1000 + 20000,
    );

  if (part === 'chase') {
    // a car on a downtown road, the autopilot on a long route
    log('teleport');
    await ev(
      `(async () => { await game.dev.teleportTo(407, -110); return 1; })()`,
      60000,
    );
    await wait(4000);
    await skipIntro();
    const n =
      await ev(`(() => { const p = game.player.position; const r = game.gameplay.G.city.roadPoint(p, 0, 40);
      const v = game.vehicles.spawn('sedan', r.position, r.heading, {}); game.enterVehicle(v); return 1; })()`);
    await wait(2500);
    const len = await ev(`window.__ap.plan(1600)`);
    ok(len > 8, 'autopilot route on the road graph', len);
    await ev(
      `(() => { window.__ap.on = true; game.timeOfDay = 21.5; return 1; })()`,
    );
    await wait(4000);

    // ---- 3 stars, at night (searchlight)
    await ev(
      `(() => { game.wanted.set(3, game.player.position, { visual: true }); return 1; })()`,
    );
    const t3 = [];
    for (let k = 0; k < 6; k++) {
      await holdStars(3, 10);
      const s = await state();
      t3.push(s);
      console.log('  3*', k, JSON.stringify(s));
      if (k === 2) await shot('star3_chase');
      if (s.blocks && !report.phases.blockShot) {
        report.phases.blockShot = true;
        await ev(`(() => { const b = game.police.blocks[0]; const c = b.center; game.cameraOverride = (dt, cam) => {
          cam.position.set(c.x + 10, c.y + 6, c.z + 10); cam.lookAt(c.x, c.y + 1, c.z); return true; }; return 1; })()`);
        await wait(700);
        await shot('star3_roadblock');
        await ev(`(() => { game.cameraOverride = null; return 1; })()`);
      }
    }
    // the helicopter and its searchlight
    await ev(`(() => { const h = game.police.response.helis.find(h => h.state !== 'gone'); if (!h) return 0;
      game.cameraOverride = (dt, c) => { const p = game.player.position; c.position.set(p.x + 18, p.y + 6, p.z + 18); c.lookAt(h.m.group.position); return true; }; return 1; })()`);
    await wait(900);
    await shot('star3_heli');
    await ev(`(() => { game.cameraOverride = null; return 1; })()`);
    const s3 = t3[t3.length - 1];
    const max3 = (k) => Math.max(...t3.map((s) => s[k]));
    report.phases.star3 = { samples: t3, last: s3 };
    ok(
      s3.level >= 3,
      '3+ stars held for the run (crimes in the chase may raise it)',
      s3.level,
    );
    ok(max3('cars') >= 3, '3 stars: cars dispatched (max)', max3('cars'));
    ok(max3('helis') >= 1, '3 stars: helicopter up', max3('helis'));
    ok(
      t3.some((s) => s.spot),
      '3 stars at night: searchlight on',
    );
    console.log('  tactics after 3*:', JSON.stringify(s3.tactics));

    // ---- 5 stars, daytime
    await ev(
      `(() => { game.timeOfDay = 13; game.wanted.set(5, game.player.position, { visual: true }); return 1; })()`,
    );
    const t5 = [];
    for (let k = 0; k < 7; k++) {
      await holdStars(5, 10);
      const s = await state();
      t5.push(s);
      console.log('  5*', k, JSON.stringify(s));
      if (s.humvees && !report.phases.humveeShot) {
        report.phases.humveeShot = true;
        await ev(`(() => { const c = game.police.cars.find(c => c.military); const v = c.v; game.cameraOverride = (dt, cam) => {
          const t = v.body.translation(); cam.position.set(t.x + 7, t.y + 3, t.z + 7); cam.lookAt(t.x, t.y + 0.8, t.z); return true; }; return 1; })()`);
        await wait(700);
        await shot('star5_humvee');
        await ev(`(() => { game.cameraOverride = null; return 1; })()`);
      }
    }
    // stop: the convoy boxes him in and the soldiers get out
    await ev(`(() => { window.__ap.on = false; return 1; })()`);
    await holdStars(5, 12);
    const s5stop = await state();
    console.log('  5* stopped', JSON.stringify(s5stop));
    // eye level on the convoy: a military car and its soldiers, from the side with a clear view
    await ev(
      `(() => { const po = game.police; const c = po.cars.find(c => c.military && c.cops.some(u => !u.dead)) || po.cars.find(c => c.military); if (!c) return 0;
      const t = c.v.body.translation(); const V = t.constructor; let cx = t.x, cz = t.z, n = 1;
      for (const u of c.cops) if (u.active && !u.dead) { cx += u.pos.x; cz += u.pos.z; n++; }
      cx /= n; cz /= n; const gy = t.y - (c.v.groundOff || 0.6);
      const tgt = new THREE_V(cx, gy + 1.2, cz); let best = null;
      for (let k = 0; k < 12; k++) { const a = k * Math.PI / 6; const eye = new THREE_V(cx + Math.sin(a) * 12, gy + 1.7, cz + Math.cos(a) * 12); if (po.canSee(eye, null, 60, 0, tgt)) { best = eye; break; } }
      if (!best) best = new THREE_V(cx + 12, gy + 1.7, cz);
      game.cameraOverride = (dt, cam) => { cam.position.copy(best); cam.lookAt(tgt); return true; }; return 1; })()`.replace(
        /THREE_V/g,
        'game.player.position.constructor',
      ),
    );
    await wait(800);
    await shot('star5_soldiers');
    await ev(`(() => { game.cameraOverride = null; return 1; })()`);
    await shot('star5_stopped');
    const all5 = [...t5, s5stop];
    const max5 = (k) => Math.max(...all5.map((s) => s[k]));
    report.phases.star5 = { samples: t5, stopped: s5stop };
    ok(
      all5.every((s) => s.level === 5),
      '5 stars held',
    );
    ok(
      max5('humvees') >= 1,
      '5 stars: military Humvees in the pursuit (max)',
      max5('humvees'),
    );
    ok(
      max5('soldiers') >= 1,
      '5 stars: soldiers on foot (max)',
      max5('soldiers'),
    );
    ok(
      max5('swatVans') >= 1 || max5('swat') >= 1,
      '5 stars: SWAT too',
      max5('swatVans'),
    );
    const last = all5[all5.length - 1];
    report.tactics = last.tactics;
    ok(
      last.tactics.roadblocks >= 1,
      'roadblocks set during the chase',
      last.tactics.roadblocks,
    );
    ok(
      last.tactics.pit +
        last.tactics.cutoff +
        last.tactics.rollingBlock +
        last.tactics.boxIn >=
        1,
      'pursuit tactics used (PIT / cut-off / rolling block / box-in)',
      last.tactics,
    );
    const pc = await J(
      `JSON.stringify({ spikes: window.__pc.spikes, withSpawn: window.__pc.spikeWithSpawn, policeMax: window.__pc.policeMax, policeSpikes: window.__pc.policeSpikes, frames: window.__pc.frames, spawns: window.__pc.spawnEvents, slow: game.police.perf.slow })`,
    );
    report.frames = pc;
    console.log('  slow police steps', JSON.stringify(pc.slow));
    ok(
      pc.policeSpikes.length === 0,
      'police update never over 100 ms (spawning included)',
      {
        max: +pc.policeMax.toFixed(1),
      },
    );
    ok(
      pc.withSpawn === 0,
      'no frame over 100 ms in a frame that spawned a police vehicle',
      pc,
    );
  }

  if (part === 'lots') {
    // QA Nov 21: the Marathon station slab against the town sidewalk, and the hospital lots (Brickell Bay, Marathon,
    // Southline General): built, then a high three-quarter view of the lot and a view straight down at its front edge
    const SITES = [
      ['marathon_station', 'police', -2912, 6614],
      ['brickell_hospital', 'hospital', 168, 1895],
      ['marathon_hospital', 'hospital', -2750, 6550],
      ['southline_hospital', 'hospital', 732, -358],
    ];
    for (const [name, kind, x, z] of SITES) {
      log('teleport ' + name);
      await ev(
        `(async () => { await game.dev.teleportTo(${x}, ${z}); return 1; })()`,
        60000,
      );
      await wait(4000);
      await skipIntro();
      const info =
        await J(`(() => { const R = game.police.respawn; const s = R.spot('${kind}', { x: ${x}, z: ${z} });
        if (!s) return JSON.stringify(null); R.prepare(s); window.__lot = s;
        return JSON.stringify({ name: s.name, civic: !!s.civic, x: Math.round(s.x), z: Math.round(s.z) }); })()`);
      console.log('  lot', name, JSON.stringify(info));
      await wait(3000);
      await ev(`(() => { const s = window.__lot; if (!s) return 0; const h = s.heading, ox = Math.sin(h), oz = Math.cos(h), sx = Math.cos(h), sz = -Math.sin(h);
        game.timeOfDay = 13; game.cameraOverride = (dt, c) => { c.position.set(s.x + ox * 16 + sx * 14, s.y + 14, s.z + oz * 16 + sz * 14); c.lookAt(s.x + ox * 4, s.y, s.z + oz * 4); return true; }; return 1; })()`);
      await wait(1500);
      await shot(`lot_${name}_high`);
      await ev(`(() => { const s = window.__lot; const h = s.heading, ox = Math.sin(h), oz = Math.cos(h);
        game.cameraOverride = (dt, c) => { c.position.set(s.x + ox * 9, s.y + 9, s.z + oz * 9 + 0.01); c.lookAt(s.x + ox * 9, s.y, s.z + oz * 9); return true; }; return 1; })()`);
      await wait(1200);
      await shot(`lot_${name}_down`);
      await ev(`(() => { game.cameraOverride = null; return 1; })()`);
      ok(!!info?.civic, `${name}: built`, info);
    }
  }

  if (part === 'chase2') {
    // QA Nov 21: a 2-star call downtown (no officer saw it), the car drives off at about 47 km/h. The first cruisers
    // must arrive within ~15 s, get eyes on him and pursue; the stars only go once he breaks line of sight.
    log('teleport');
    await ev(
      `(async () => { await game.dev.teleportTo(407, -110); return 1; })()`,
      60000,
    );
    await wait(4000);
    await skipIntro();
    await ev(`(() => { const p = game.player.position; const r = game.gameplay.G.city.roadPoint(p, 0, 40);
      const v = game.vehicles.spawn('sedan', r.position, r.heading, {}); game.enterVehicle(v); game.timeOfDay = 14; return 1; })()`);
    await wait(2500);
    await ev(
      `(() => { window.__ap.plan(1600); window.__ap.target = 13; window.__ap.on = true; return 1; })()`,
    );
    await wait(3000);
    await ev(
      `(() => { game.wanted.set(2, game.player.position, { visual: false }); window.__t2 = performance.now(); return 1; })()`,
    );
    const rows = [];
    let firstNear = null,
      firstSeen = null,
      shotTaken = false;
    for (let k = 0; k < 50; k++) {
      await wait(1000);
      const r =
        await J(`(() => { const W = game.wanted, po = game.police, p = game.player.position; let near = 1e9, nc = null;
        for (const c of po.cars) { const t = c.v.body.translation(); const d = Math.hypot(t.x - p.x, t.z - p.z); if (d < near) { near = d; nc = c; } }
        window.__nearCop = nc ? nc.v : null;
        return JSON.stringify({ t: Math.round((performance.now() - window.__t2) / 1000), level: W.level, phase: W.phase, seen: W.seen, cars: po.cars.length, near: Math.round(near), kmh: Math.round(game.player.state.vehicle?.speedKmh || 0) }); })()`);
      rows.push(r);
      if (firstNear === null && r.near < 60) firstNear = r.t;
      if (firstSeen === null && r.seen) firstSeen = r.t;
      if (!shotTaken && r.near < 45) {
        shotTaken = true;
        await ev(`(() => { const v = window.__nearCop; if (!v) return 0; game.cameraOverride = (dt, cam) => { const t = v.body.translation(), p = game.player.position;
          cam.position.set(p.x + (p.x - t.x) * 0.25, p.y + 4, p.z + (p.z - t.z) * 0.25); cam.lookAt(t.x, t.y + 0.8, t.z); return true; }; return 1; })()`);
        await wait(400);
        await shot('chase2_cruiser');
        await ev(`(() => { game.cameraOverride = null; return 1; })()`);
      }
      if (k >= 30 && r.level === 0) break;
    }
    console.log(
      '  chase2',
      rows
        .map(
          (r) =>
            `${r.t}s L${r.level} ${r.phase}${r.seen ? '*' : ''} c${r.cars} ${r.near}m`,
        )
        .join(' | '),
    );
    report.phases.chase2 = rows;
    ok(
      firstNear !== null && firstNear <= 20,
      '2 stars: a cruiser within 60 m in about 15 s',
      {
        firstNear,
      },
    );
    ok(
      firstSeen !== null && firstSeen <= 25,
      '2 stars: units get eyes on him and pursue',
      {
        firstSeen,
      },
    );
    const seenRows = rows.filter((r) => r.seen);
    ok(
      seenRows.every((r) => r.level >= 2),
      'stars never clear while a unit sees him',
      seenRows.length,
    );
    await shot('chase2_end');
    await ev(`(() => { window.__ap.on = false; return 1; })()`);
  }

  if (part === 'extra') {
    log('teleport');
    await ev(
      `(async () => { await game.dev.teleportTo(407, -110); return 1; })()`,
      60000,
    );
    await wait(4000);
    await skipIntro();
    // ---- search phase: flashing stars, view cones on the radar
    await ev(`(() => { game.timeOfDay = 13; const p = game.player.position;
      game.wanted.set(2, p, { visual: false });
      for (let i = 0; i < 3; i++) { const a = i * 2.1; game.police.spawnCop(new p.constructor(p.x + Math.sin(a) * 85, p.y, p.z + Math.cos(a) * 85), a + Math.PI); }
      return 1; })()`);
    await wait(4000);
    const s = await state();
    const cones = await ev(`game.police.visionCones().length`);
    const cls = await ev(
      `document.querySelector('.ps-corner')?.className || ''`,
    );
    ok(s.evading && s.phase === 'search', 'search phase: stars flash', {
      phase: s.phase,
      cls,
    });
    ok(cones >= 1, 'search phase: police view cones for the radar', cones);
    await shot('search_cones');

    // ---- arrest -> booking -> holding cell -> release
    await ev(
      `(() => { game.police.hardReset(); game.wanted.clear('test'); game.player.money = Math.max(game.player.money || 0, 2400); game.timeOfDay = 15; return 1; })()`,
    );
    await wait(1500);
    await ev(`(() => { const p = game.player.position; game.wanted.set(1, p, { visual: true });
      const a = game.player.heading; game.police.spawnCop(new p.constructor(p.x + Math.sin(a) * 5, p.y, p.z + Math.cos(a) * 5), a + Math.PI);
      setTimeout(() => game.police.arrest.setSurrender(true), 1500); return 1; })()`);
    const cuffed = await ev(
      `(async () => { const t0 = performance.now(); while (performance.now() - t0 < 25000) { if (game.police.arrest.jail) return true; await new Promise(r => setTimeout(r, 100)); } return false; })()`,
      30000,
    );
    ok(cuffed, 'hands up: cuffed and booked');
    const stage = (n, ms) =>
      ev(
        `(async () => { const t0 = performance.now(); while (performance.now() - t0 < ${ms}) { const j = game.police.arrest.jail; if (!j || j.stage >= ${n}) return j ? j.stage : -1; await new Promise(r => setTimeout(r, 50)); } return -2; })()`,
        ms + 5000,
      );
    await shot('busted');
    await stage(4, 12000);
    await wait(500);
    await shot('jail_mugshot');
    const st8 = await stage(8, 12000);
    await wait(2600);
    await shot('jail_cell_night');
    const cellOn = await ev(
      `!!(game.police.arrest.jail && game.police.arrest.jail.cellReady)`,
    );
    ok(
      st8 === 8 && cellOn,
      'a night in the holding cell (the cell set built and shown)',
      {
        st8,
        cellOn,
      },
    );
    await stage(10, 9000);
    await wait(1600);
    await shot('jail_release');
    const card = await ev(
      `document.querySelector('.pl-jail .pl-card')?.innerText || ''`,
    );
    ok(
      /Bail \$/.test(card) && /Weapons confiscated/.test(card),
      'release card: bail paid, weapons taken',
      card,
    );
    const done = await ev(
      `(async () => { const t0 = performance.now(); while (performance.now() - t0 < 12000) { if (!game.police.arrest.jail) return true; await new Promise(r => setTimeout(r, 100)); } return false; })()`,
      15000,
    );
    const after = await J(
      `JSON.stringify({ level: game.wanted.level, hour: +game.timeOfDay.toFixed(2), script: !!game.player.script, cam: !!game.cameraOverride })`,
    );
    ok(
      done && after.level === 0 && !after.script && !after.cam,
      'released: control back, wanted clear',
      after,
    );
    await wait(800);
    await shot('jail_after');
    // ---- car vs people. A car on a straight road, its real forward from its rotation. (1) the swept test: a person
    // 6 m ahead, the car jumps 9 m in one frame (a long frame at speed) and must still hit; (2) the player floors it
    // (W held) at an officer 45 m ahead: hit at about 60 km/h, a ragdoll
    await ev(
      `(() => { game.police.hardReset(); game.wanted.clear('test'); game.player.health = 100; return 1; })()`,
    );
    const hit = await J(
      `(async () => {
      const P = game.player, C = game.gameplay.G.city, V = P.position.constructor;
      const r = C.roadPoint(P.position, 0, 60);
      const v = game.vehicles.spawn('sedan', r.position, r.heading, {}); game.enterVehicle(v);
      await new Promise(res => setTimeout(res, 1800));
      const fwdOf = () => { const q = v.body.rotation(); const x = 2 * (q.x * q.z + q.w * q.y), z = 1 - 2 * (q.x * q.x + q.y * q.y), l = Math.hypot(x, z) || 1; return { x: x / l, z: z / l }; };
      const ground = () => v.body.translation().y - (v.groundOff || 0.6);
      let f = fwdOf(), t = v.body.translation();
      const ped = game.peds.spawnAt(new V(t.x + f.x * 6, ground(), t.z + f.z * 6), { heading: 0 });
      await new Promise(res => setTimeout(res, 300));
      v.body.setLinvel({ x: f.x * 25, y: 0, z: f.z * 25 }, true);
      await new Promise(res => requestAnimationFrame(res));
      const t2 = v.body.translation();
      v.body.setTranslation({ x: t2.x + f.x * 9, y: t2.y, z: t2.z + f.z * 9 }, true);
      await new Promise(res => setTimeout(res, 500));
      const out = { pedSpawned: !!ped, pedHit: !!ped && (ped.dead || ped.state === 'down' || ped.state === 'dead'), pedRag: !!ped?.rag };
      // (2) stop, then floor it at the officer
      v.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      if (!P.state.inVehicle || P.state.vehicle !== v) { game.exitVehicle?.(); await new Promise(res => setTimeout(res, 800)); game.enterVehicle(v); }
      await new Promise(res => setTimeout(res, 2500));
      out.inCar = P.state.vehicle === v;
      f = fwdOf(); t = v.body.translation();
      // no wanted level: an officer at one star would walk to the driver door and pull him out
      game.wanted.clear('test');
      // the officer 7 m ahead; the car at 61 km/h (17 m/s), and one long frame carries it 9 m: through him without the swept test
      const u = game.police.spawnCop(new V(t.x + f.x * 7, ground(), t.z + f.z * 7), Math.atan2(-f.x, -f.z));
      if (u) u.wander = new V(u.pos.x, 0, u.pos.z); // stand on the spot (off duty at no stars)
      let hitKmh = null;
      const orig = game.police.carHitCop;
      game.police.carHitCop = (uu, vv, kmh, dir) => { if (uu === u && hitKmh === null) hitKmh = Math.round(kmh); return orig(uu, vv, kmh, dir); };
      await new Promise(res => setTimeout(res, 200));
      v.body.setLinvel({ x: f.x * 17, y: 0, z: f.z * 17 }, true);
      await new Promise(res => requestAnimationFrame(res));
      const t3 = v.body.translation();
      v.body.setLinvel({ x: f.x * 17, y: 0, z: f.z * 17 }, true);
      v.body.setTranslation({ x: t3.x + f.x * 9, y: t3.y, z: t3.z + f.z * 9 }, true);
      await new Promise(res => setTimeout(res, 600));
      game.police.carHitCop = orig;
      out.copDist = u ? Math.round(Math.hypot(u.pos.x - v.body.translation().x, u.pos.z - v.body.translation().z)) : null; out.playerDriven = !!v.playerDriven;
      out.copSpawned = !!u; out.copDead = !!u?.dead; out.copRag = !!u?.rag; out.hitKmh = hitKmh;
      window.__hitCam = { x: u.pos.x, y: u.pos.y, z: u.pos.z };
      return JSON.stringify(out); })()`,
      40000,
    );
    ok(
      hit.pedHit,
      'swept hit: a person the car jumped past in one frame is hit',
      hit,
    );
    ok(
      hit.copDead && hit.copRag && hit.hitKmh >= 45,
      'car vs officer at speed: knocked down as a ragdoll',
      hit,
    );
    await ev(
      `(() => { const c = window.__hitCam; game.cameraOverride = (dt, cam) => { cam.position.set(c.x + 6, c.y + 2, c.z + 6); cam.lookAt(c.x, c.y + 0.4, c.z); return true; }; return 1; })()`,
    );
    await wait(700);
    await shot('carhit_ragdoll');
    await ev(`(() => { game.cameraOverride = null; return 1; })()`);
  }

  // eye-level views of the building at a respawn spot, day and night
  const eyeShots = async (name) => {
    await ev(`(() => { const s = game.gameplay.G.lastRespawn; if (!s) return 0; const h = s.heading, ox = Math.sin(h), oz = Math.cos(h), sx = Math.cos(h), sz = -Math.sin(h);
      const V = s.constructor; const look = new V(s.x - ox * 6, s.y + 4.5, s.z - oz * 6); let cam = null;
      const see = (e, t) => game.police.canSee(e, null, 90, 0, t);
      const pts = [new V(s.x, s.y + 1.5, s.z), new V(s.x - ox * 1.5 + sx * 9, s.y + 5, s.z - oz * 1.5 + sz * 9), new V(s.x - ox * 1.5 - sx * 9, s.y + 5, s.z - oz * 1.5 - sz * 9)];
      for (const d of [13, 11, 15]) { for (const side of [0, 3, -3]) { const e = new V(s.x + ox * d + sx * side, s.y + 3.0, s.z + oz * d + sz * side); if (pts.every((t) => see(e, t)) && see(e, new V(e.x, e.y + 6, e.z + 0.01)) && see(e, new V(e.x + ox * 1.5, e.y, e.z + oz * 1.5))) { cam = e; break; } } if (cam) break; }
      cam = cam || new V(s.x + ox * 9, s.y + 1.7, s.z + oz * 9);
      game.cameraOverride = (dt, c) => { c.position.set(cam.x, cam.y, cam.z); c.lookAt(look.x, look.y, look.z); if (c.fov !== 72) { c.fov = 72; c.updateProjectionMatrix(); } return true; }; window.__h0 = game.timeOfDay; game.timeOfDay = 13; return 1; })()`);
    await wait(1500);
    await shot(name + '_day');
    await ev(`(() => { game.timeOfDay = 22; return 1; })()`);
    await wait(1800);
    await shot(name + '_night');
    await ev(
      `(() => { game.cameraOverride = null; game.timeOfDay = window.__h0; game.camera.fov = game.settings?.fov || 60; game.camera.updateProjectionMatrix(); return 1; })()`,
    );
  };
  if (part === 'respawn') {
    // GTA V respawn rules from three districts: death -> nearest hospital door, busted -> nearest station steps
    const PLACES = [
      { key: 'downtown', x: 520, z: -40 },
      { key: 'keys', x: -1155, z: 5520 },
      { key: 'everglades', x: -3300, z: 3050 },
    ];
    // the nearest site of a kind to a point, and how the spot sits (road distance, clearance, heading)
    const AUDIT = (
      kind,
    ) => `(() => { const R = game.police.respawn, C = game.gameplay.G.city, P = game.player;
      const at = window.__at; const list = ${kind === 'hospital' ? 'R.hospitals' : 'game.police.stations.list'};
      let best = null, bd = 1e9; for (const s of list) { const d = Math.hypot(s.x - at.x, s.z - at.z); if (d < bd) { bd = d; best = s; } }
      const ne = C.nearestEdge(P.position.x, P.position.z);
      return JSON.stringify({ nearest: best && best.name, spot: R.spot('${kind}', at)?.name, pos: [Math.round(P.position.x), Math.round(P.position.z)],
        fromDeath: Math.round(Math.hypot(P.position.x - at.x, P.position.z - at.z)), roadDist: ne ? +ne.dist.toFixed(1) : null,
        roadHalfW: ne ? (ne.edge?.width || 10) / 2 : null, water: !!C.isWater(P.position.x, P.position.z), heading: +P.heading.toFixed(2),
        health: P.health, level: game.wanted.level, money: P.money, m0: window.__m0, inv: P.inventory.slice(), district: C.districtAt(P.position.x, P.position.z), corner: document.querySelector('.ps-corner')?.className || '', copTagOn: !!document.querySelector('.ps-corner .hc-police.on, .ps-corner .hc-police.pop'), radioRows: document.querySelectorAll('.pl-radio .pl-r').length, civic: !!game.gameplay.G.lastRespawn?.civic, why: R.civic?.why('${kind}', best?.name), copTag: [...document.querySelectorAll('.ps-corner .on')].map(e => e.className).join('|').slice(0, 200) }); })()`;
    for (const pl of PLACES) {
      // ---- death
      log('teleport');
      await ev(
        `(async () => { await game.dev.teleportTo(${pl.x}, ${pl.z}); return 1; })()`,
        60000,
      );
      await wait(5000);
      await skipIntro();
      await ev(`(() => { const P = game.player; game.gameplay.G.weapons.give('pistol', 60); P.money = 3000; window.__m0 = P.money;
        window.__at = { x: P.position.x, z: P.position.z }; game.wanted.set(2, P.position, { visual: true }); P.health = 0; return 1; })()`);
      await wait(1800);
      await shot(`respawn_${pl.key}_wasted`);
      await ev(
        `(async () => { for (let i = 0; i < 60 && !game.gameplay.G.dead && !game.gameplay.G.lastRespawn?.fresh; i++) await new Promise(r => setTimeout(r, 100)); const t0 = performance.now(); while (performance.now() - t0 < 15000) { if (!game.ui.dead && !game.gameplay.G.dead) return 1; await new Promise(r => setTimeout(r, 100)); } return 0; })()`,
        20000,
      );
      await wait(900);
      await shot(`respawn_${pl.key}_hospital_establish`);
      const d = await J(AUDIT('hospital'));
      await wait(3200);
      await shot(`respawn_${pl.key}_hospital`);
      await eyeShots(`civic_${pl.key}_hospital`);
      report.phases[pl.key + '_death'] = d;
      console.log('  death', pl.key, JSON.stringify(d));
      ok(
        d.spot === d.nearest && d.fromDeath < 4000,
        `${pl.key}: died -> the nearest hospital (${d.spot})`,
        d,
      );
      ok(
        d.health >= 100 &&
          d.level === 0 &&
          !/wanted|evading/.test(d.corner) &&
          !d.copTagOn &&
          !d.radioRows &&
          d.civic,
        `${pl.key}: full health, wanted cleared`,
        d,
      );
      ok(
        d.inv.includes('pistol') &&
          d.money < d.m0 &&
          d.money >= Math.floor(d.m0 * 0.9) - 1,
        `${pl.key}: weapons kept, medical bill paid`,
        { inv: d.inv, money: d.money },
      );
      ok(
        !d.water && d.roadDist > d.roadHalfW - 0.5,
        `${pl.key}: respawn spot on land, off the road`,
        d,
      );

      // ---- busted (in a car of his own: impounded)
      log('teleport');
      await ev(
        `(async () => { await game.dev.teleportTo(${pl.x}, ${pl.z}); return 1; })()`,
        60000,
      );
      await wait(5000);
      await skipIntro();
      await ev(
        `(async () => { const P = game.player; game.gameplay.G.weapons.give('pistol', 60); P.money = 3000; window.__m0 = P.money;
        const r = game.gameplay.G.city.roadPoint(P.position, 0, 60);
        const v = r && game.vehicles.spawn('sedan', r.position, r.heading, {});
        if (v) { try { game.garage?.register?.(v, { how: 'bought', price: 20000 }); } catch (e) {} game.enterVehicle(v); }
        await new Promise(res => setTimeout(res, 1500));
        window.__at = { x: P.position.x, z: P.position.z }; window.__car = v;
        game.wanted.set(1, P.position, { visual: true }); game.gameplay.G.bust(); return 1; })()`,
        20000,
      );
      await ev(
        `(async () => { const t0 = performance.now(); while (performance.now() - t0 < 15000) { if (game.police.arrest.jail?.stage >= 8) return 1; await new Promise(r => setTimeout(r, 100)); } return 0; })()`,
        20000,
      );
      await wait(1500);
      await b.key('Space');
      await b.key('Space', false);
      await ev(
        `(async () => { const t0 = performance.now(); while (performance.now() - t0 < 12000) { if (game.police.arrest.jail?.stage >= 10) return 1; await new Promise(r => setTimeout(r, 100)); } return 0; })()`,
        15000,
      );
      await wait(1400);
      await shot(`respawn_${pl.key}_station_release`);
      await ev(
        `(async () => { const t0 = performance.now(); while (performance.now() - t0 < 12000) { if (!game.police.arrest.jail) return 1; await new Promise(r => setTimeout(r, 100)); } return 0; })()`,
        15000,
      );
      await wait(600);
      const s = await J(AUDIT('police'));
      const car = await J(
        `JSON.stringify({ alive: !!window.__car && game.vehicles.list.includes(window.__car), impounded: (game.garage?.records || []).filter(r => r.location?.kind === 'impound').length, card: game.gameplay.G.impounded || null })`,
      );
      await shot(`respawn_${pl.key}_station`);
      await eyeShots(`civic_${pl.key}_station`);
      report.phases[pl.key + '_busted'] = { ...s, car };
      console.log('  busted', pl.key, JSON.stringify(s), JSON.stringify(car));
      ok(
        s.spot === s.nearest,
        `${pl.key}: busted -> the nearest station (${s.spot})`,
        s,
      );
      ok(
        s.health >= 100 &&
          s.level === 0 &&
          !/wanted|evading/.test(s.corner) &&
          !s.copTagOn &&
          !s.radioRows &&
          s.civic,
        `${pl.key}: full health, wanted cleared after the arrest`,
        s,
      );
      ok(
        !s.inv.includes('pistol') && s.money < s.m0,
        `${pl.key}: weapons confiscated, bail paid`,
        {
          inv: s.inv,
          money: s.money,
        },
      );
      ok(
        !car.alive && (car.impounded >= 1 || car.card),
        `${pl.key}: the car was impounded`,
        car,
      );
      ok(
        !s.water && s.roadDist > s.roadHalfW - 0.5,
        `${pl.key}: station spot on land, off the road`,
        s,
      );
    }
  }

  const errs = [...new Set(b.errors)].filter((e) => !/favicon/.test(e));
  report.consoleErrors = errs.slice(0, 20);
  ok(errs.length === 0, '0 console errors', errs.slice(0, 6));
});
fs.writeFileSync(OUT + `report_${part}.json`, JSON.stringify(report, null, 2));
console.log(`chase ${part}: ${fails ? fails + ' FAILED' : 'ALL PASSED'}`);
