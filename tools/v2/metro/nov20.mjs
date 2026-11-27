// Nov 20 metro rework: walk-in Southline end to end in the running game, with shots into docs/v2/shots/metro_nov20/.
//   perl -e 'alarm shift; exec @ARGV' 900 node tools/v2/metro/nov20.mjs [--st 2] [--only smoke|full] [--tag x]
// smoke: line + station build, platform / train beauty shots from a free camera.
// full : street -> walk down the stairs (frame sequence) -> wait for a train -> doors open (sequence) -> walk aboard ->
//        ride 30 s+ (player + riders sampled in the car frame) -> walk off at the next station.
import { withBrowser, startGame } from '../browser.mjs';
import fs from 'node:fs';

const a = process.argv.slice(2),
  o = {};
for (let i = 0; i < a.length; i++)
  if (a[i].startsWith('--')) o[a[i].slice(2)] = a[i + 1];
const ST = +(o.st ?? 2);
const ONLY = o.only || 'full';
const TAG = o.tag ? '_' + o.tag : '';
const DIR = 'docs/v2/shots/metro_nov20';
fs.mkdirSync(DIR, { recursive: true });
const log = (...x) => console.log(new Date().toISOString().slice(11, 19), ...x);
const report = { st: ST, steps: [] };

await withBrowser({ width: 1280, height: 720, maxSeconds: 860 }, async (b) => {
  await b.goto('http://127.0.0.1:5200/?mute=1');
  await startGame(b);
  await b.eval(
    `try { game.weather && game.weather.set('clear', { instant: true }); } catch (e) {} game.timeOfDay = 13; 'ok'`,
  );
  const shot = async (n, q = 85) => {
    await b.screenshot(`${DIR}/${n}${TAG}.jpg`, { quality: q });
    log('shot', n);
  };
  const J = async (expr) => JSON.parse(await b.eval(`JSON.stringify(${expr})`));
  // in-page helpers: steer the camera (so W walks toward a target), free camera, car-local samples
  await b.eval(`(() => {
    const M = game.metro;
    window.__mt = {
      steer: null,
      W: (x, y, z) => M.W(${ST}, x, y, z),
    };
    game.updaters.push(() => {
      const s = window.__mt.steer;
      if (!s) return;
      const p = game.player.position;
      const dx = s.x - p.x, dz = s.z - p.z;
      game.cameraYaw = Math.atan2(-dx, -dz);
      game.cameraPitch = 0.12;
      s.d = Math.hypot(dx, dz);
    });
    return 1;
  })()`);
  for (
    let k = 0;
    k < 120 && !(await b.eval('!!(game.metro && game.metro.line)'));
    k++
  )
    await b.sleep(500);
  const info = await J(
    `(() => { const M = game.metro; return { L: M.line.L, stops: M.line.stops.map(s => [s.st, s.track, s.dir, Math.round(s.s)]), T: M.sched.T, st: M.stations.map(s => [s.name, Math.round(s.kx), Math.round(s.kz), +s.gy.toFixed(2)]) }; })()`,
  );
  log('line', JSON.stringify(info));
  report.line = info;

  // ---- go to the entrance
  const L = await J(`game.metro.landing(game.metro.stations[${ST}])`);
  await b.eval(
    `game.teleport(${L.x}, undefined, ${L.z}, game.metro.stations[${ST}].yaw + Math.PI)`,
  );
  for (let k = 0; k < 120; k++) {
    const ok = await b.eval(
      `!!game.metro.stations[${ST}].root && game.metro.built.has(${ST}) && game.city.streamer.readyAround(${L.x}, ${L.z}, 120) && !game.teleportHolding`,
    );
    if (ok) break;
    await b.sleep(500);
  }
  await b.sleep(2500);
  // a district intro card (Enter = skip) may hold the controls right after the teleport: skip it, and make sure the
  // controls stay free for a moment
  for (let k = 0, clear = 0; k < 40 && clear < 4; k++) {
    const held = await b.eval(
      '!!(game.player.script && game.player.script.lock) || !!(game.story && game.story.cutscenes && game.story.cutscenes.active)',
    );
    if (held) {
      clear = 0;
      await b.key('Enter', true, 'Enter');
      await b.key('Enter', false, 'Enter');
    } else clear++;
    await b.sleep(500);
  }
  // street views: the kiosk, and down the stairs from the top
  const camAt = async (from, to) => {
    await b.eval(`(() => { const f = window.__mt.W(${from.join(',')}), t = window.__mt.W(${to.join(',')});
      game.cameraOverride = (dt, cam) => { cam.position.copy(f); cam.lookAt(t); if (cam.fov !== 60) { cam.fov = 60; cam.updateProjectionMatrix(); } return true; }; })()`);
    await b.sleep(900);
  };
  const street = 0.837 + 7.6;
  await camAt([102, street + 2.2, 4], [88.8, street + 0.6, 9]);
  await shot('after_01_street_kiosk');
  await camAt([95.5, street + 1.75, 9.2], [80, street - 4.5, 9]);
  await shot('after_02_down_the_stairs');
  if (ONLY === 'smoke') {
    await camAt([84.5, 6.9, 9.6], [70, 2.5, 9]);
    await shot('smoke_passage');
    await camAt([66, 2.6, 9], [-20, 1.2, 4]);
    await shot('smoke_platform');
    await camAt([30, 2.4, 13], [0, 1.0, 2.5]);
    await shot('smoke_psd');
    // wait for any train at this station
    for (let k = 0; k < 140; k++) {
      const ph = await J(
        `game.metro.trains.map(t => [t.st.phase, t.st.stop >= 0 ? game.metro.line.stops[t.st.stop].st : -1, !!t.mesh])`,
      );
      if (ph.some((p) => p[0] === 'dwell' && p[1] === ST && p[2])) break;
      await b.sleep(500);
    }
    await b.sleep(3000);
    await camAt([12, 2.4, 9], [26, 1.2, -0.25]);
    await shot('smoke_train_a');
    await camAt([12, 2.4, 9], [26, 1.2, 18.25]);
    await shot('smoke_train_b');
    report.errors = b.errors.slice(0, 20);
    fs.writeFileSync(
      `${DIR}/report_smoke${TAG}.json`,
      JSON.stringify(report, null, 1),
    );
    return;
  }
  await b.eval('game.cameraOverride = null');
  await b.sleep(600);

  // ---- 1. walk down: steer to the passage, then the platform; W held, a frame every 0.8 s
  const steerTo = async (x, z, maxS, prefix, every = 0.8) => {
    const w = await J(`window.__mt.W(${x}, 0, ${z})`);
    await b.eval(`window.__mt.steer = { x: ${w.x}, z: ${w.z} }`);
    await b.key('KeyW', true);
    let n = 0;
    const t0 = Date.now();
    let lastShot = 0;
    for (;;) {
      await b.sleep(100);
      const d = await b.eval('window.__mt.steer.d || 99');
      if (prefix && Date.now() - lastShot > every * 1000) {
        lastShot = Date.now();
        await shot(`${prefix}_${String(n++).padStart(2, '0')}`, 78);
      }
      if (d < 0.6 || Date.now() - t0 > maxS * 1000) break;
    }
    await b.key('KeyW', false);
    await b.eval('window.__mt.steer = null');
    const p = await J(
      `(() => { const p = game.player.position; const l = p.clone().applyMatrix4(game.metro.frames()[${ST}].inv); return { x: +l.x.toFixed(2), y: +l.y.toFixed(2), z: +l.z.toFixed(2), inMetro: game.metro.inMetro, car: !!game.metro.playerCar }; })()`,
    );
    log('at', JSON.stringify(p));
    return p;
  };
  const tap = async (code, ms = 120) => {
    await b.key(code, true);
    await b.sleep(ms);
    await b.key(code, false);
  };
  // down the street stair into the concourse, to a ticket machine, buy a day pass, through a turnstile, down to the platform
  report.steps.push({ walk1: await steerTo(86.2, 9, 14, 'after_03_walkdown') });
  report.steps.push({ conc: await steerTo(83.6, 9, 6, null) });
  report.steps.push({
    machine: await steerTo(82.3, 13.35, 8, 'after_03b_to_machine', 0.6),
  });
  await b.eval(
    `(() => { const w = window.__mt.W(82.3, 0, 15); const p = game.player.position; game.cameraYaw = Math.atan2(-(w.x - p.x), -(w.z - p.z)); return 1; })()`,
  );
  await b.sleep(500);
  await shot('after_03c_machine');
  await tap('KeyE');
  await b.sleep(600);
  await shot('after_03d_machine_ui');
  await tap('KeyS');
  await b.sleep(200);
  await tap('KeyE');
  await b.sleep(700);
  await shot('after_03e_printing');
  await b.sleep(1400);
  await shot('after_03f_printed');
  report.fare = await J(
    `({ fare: { singles: game.metroFare.singles, pass: game.metroFare.pass }, cash: game.wallet && game.wallet.cash, inv: game.inventory && game.inventory.count && game.inventory.count('southline_day') })`,
  );
  log('fare', JSON.stringify(report.fare));
  await tap('KeyQ');
  await b.sleep(400);
  report.steps.push({ lane: await steerTo(82.2, 9.2, 8, null) });
  report.steps.push({
    gate: await steerTo(78.6, 9.2, 8, 'after_03g_turnstile', 0.35),
  });
  report.gate = await J(
    `({ scans: game.metroFare.stats.scans, denied: game.metroFare.stats.denied })`,
  );
  log('gate', JSON.stringify(report.gate));
  report.steps.push({ walk2: await steerTo(77.2, 9, 6, null) });
  report.steps.push({ walk3: await steerTo(64, 9, 14, 'after_03_walkdown_b') });
  await shot('after_04_on_the_platform');

  // ---- 2. wait for a train heading here, walk to its screen door
  let track = -1;
  for (let k = 0; k < 160 && track < 0; k++) {
    const t =
      await J(`(() => { const M = game.metro; for (const tr of M.trains) { const st = tr.st;
      if (st.phase === 'run' && M.line.stops[st.to].st === ${ST}) { const p = M.line.at(st.s, new game.camera.position.constructor()); if (p.distanceTo(M.frames()[${ST}].origin) < 700) return M.line.stops[st.to].track; }
      if (st.phase === 'dwell' && M.line.stops[st.stop].st === ${ST} && st.dwellLeft > 14) return M.line.stops[st.stop].track; } return -1; })()`);
    track = t;
    if (track < 0) await b.sleep(500);
  }
  log('train coming on track', track);
  report.track = track;
  const doorX = 20 + 12.485 - 2.755; // a door of the front-half car
  const zPlat = track === 0 ? 3.3 : 14.7;
  // (the platform is 140 m long: start the last few metres from near the door so the dwell is not missed)
  await b.eval(
    `(() => { const w = window.__mt.W(${doorX + 5}, 0.837 + 0.05, ${zPlat}); game.player.body.setTranslation({ x: w.x, y: w.y + 0.9, z: w.z }, true); game.player.position.set(w.x, w.y, w.z); return 1; })()`,
  );
  await b.sleep(600);
  await steerTo(doorX, zPlat, 8, null);
  // face the screen door
  await b.eval(
    `(() => { const w = window.__mt.W(${doorX}, 0, ${track === 0 ? 0 : 18}); const p = game.player.position; game.cameraYaw = Math.atan2(-(w.x - p.x), -(w.z - p.z)); game.cameraPitch = 0.1; })()`,
  );
  // doors opening: a frame every 0.35 s from the stop
  for (let k = 0; k < 480; k++) {
    const d = await J(
      `(() => { const M = game.metro; for (const tr of M.trains) { const st = tr.st; if (st.phase === 'dwell' && M.line.stops[st.stop].st === ${ST} && M.line.stops[st.stop].track === ${track}) return st.dwellT; } return -1; })()`,
    );
    if (d >= 0 && d < 3) break;
    if (d > 3) break;
    await b.sleep(250);
  }
  for (let k = 0; k < 9; k++) {
    await shot(`after_05_doors_${k}`, 80);
    await b.sleep(250);
  }
  const doorState = await J(
    `(() => { const M = game.metro; for (const tr of M.trains) { if (!tr.mesh) continue; const st = tr.st; if (st.phase === 'dwell') return { doorK: st.doorK, sides: tr.mesh.cars.map(c => [c.openSide, +c.side.p.toFixed(2), +c.side.n.toFixed(2)]) }; } return null; })()`,
  );
  log('doors', JSON.stringify(doorState));
  report.doors = doorState;
  // ---- 3. walk aboard through the doorway
  const zIn = track === 0 ? -0.25 + 0.6 : 18.25 - 0.6;
  report.steps.push({
    board: await steerTo(doorX, zIn, 8, 'after_06_board', 0.5),
  });
  await b.sleep(400);
  const boarded = await b.eval('!!game.metro.playerCar');
  log('boarded', boarded);
  report.boarded = boarded;
  // a few steps along the aisle
  report.steps.push({
    aisle: await steerTo(doorX + 3, track === 0 ? -0.25 : 18.25, 3, null),
  });
  // ---- 4. ride: sample the player and the riders in the car frame
  const sample = `(() => { const M = game.metro; const pc = M.playerCar; if (!pc) return null; const g = pc.car.group; const p = game.player.position.clone(); g.worldToLocal(p);
     const rs = []; for (const r of M.riders.all) if (r.car === pc.car && !r.walk) { rs.push([+r.h.root.position.x.toFixed(3), +r.h.root.position.z.toFixed(3)]); }
     return { t: +performance.now().toFixed(0), v: +pc.tr.st.v.toFixed(2), phase: pc.tr.st.phase, px: +p.x.toFixed(3), py: +p.y.toFixed(3), pz: +p.z.toFixed(3), riders: rs }; })()`;
  // wait for departure
  for (let k = 0; k < 80; k++) {
    const s = await J(sample);
    if (s && s.phase === 'run') break;
    await b.sleep(500);
  }
  const samples = [];
  for (let k = 0; k < 70; k++) {
    const s = await J(sample);
    if (s) samples.push(s);
    if (k % 10 === 0)
      await shot(`after_07_ride_${String(k / 10).padStart(2, '0')}`, 80);
    await b.sleep(500);
  }
  report.ride = samples;
  const px = samples.map((s) => s.px),
    pz = samples.map((s) => s.pz);
  const span = (v) => (v.length ? Math.max(...v) - Math.min(...v) : -1);
  log(
    'ride: player drift in car frame x',
    span(px).toFixed(3),
    'z',
    span(pz).toFixed(3),
    'samples',
    samples.length,
  );
  report.rideDrift = {
    x: span(px),
    z: span(pz),
    vmax: Math.max(...samples.map((s) => s.v)),
  };
  // riders: compare first / last sample positions
  if (samples.length > 2) {
    const r0 = samples[0].riders,
      r1 = samples[samples.length - 1].riders;
    let dmax = 0;
    for (let i = 0; i < Math.min(r0.length, r1.length); i++)
      dmax = Math.max(
        dmax,
        Math.hypot(r0[i][0] - r1[i][0], r0[i][1] - r1[i][1]),
      );
    report.riderDrift = dmax;
    log('riders drift', dmax.toFixed(3), 'n', r0.length);
  }
  // free camera through the car while riding (interior beauty shot)
  await b.eval(`(() => { const M = game.metro; const pc = M.playerCar; if (!pc) return; const g = pc.car.group; const V = g.position.constructor;
    game.cameraOverride = (dt, cam) => { cam.position.copy(g.localToWorld(new V(0.9, 1.65, 10.4))); cam.lookAt(g.localToWorld(new V(-0.2, 1.2, -2))); return true; }; })()`);
  await b.sleep(700);
  await shot('after_08_car_interior');
  await b.eval('game.cameraOverride = null');
  // ---- 5. arrive and walk off
  let lastPh = '';
  for (let k = 0; k < 400; k++) {
    const s = await J(
      `(() => { const pc = game.metro.playerCar; if (!pc) return { none: true }; const st = pc.tr.st; return { phase: st.phase, v: +st.v.toFixed(1), stop: st.stop, to: st.to, hold: +(pc.tr.hold || 0).toFixed(1) }; })()`,
    );
    const key = s.none ? 'none' : s.phase;
    if (key !== lastPh) log('arrival watch', JSON.stringify(s));
    lastPh = key;
    if (s.phase === 'dwell') break;
    await b.sleep(500);
  }
  await b.sleep(3200);
  const exitSide = await J(
    `(() => { const pc = game.metro.playerCar; return pc ? pc.car.openSide : null; })()`,
  );
  log('arrived; open side', exitSide);
  if (exitSide) {
    await b.eval(`(() => { const pc = game.metro.playerCar; const g = pc.car.group; const V = g.position.constructor;
      const p = g.localToWorld(new V(${exitSide === 'p' ? 3.6 : -3.6}, 0, 2.755)); window.__mt.steer = { x: p.x, z: p.z }; })()`);
    await b.key('KeyW', true);
    for (let k = 0; k < 20; k++) {
      await b.sleep(300);
      if (k % 2 === 0)
        await shot(`after_09_walk_off_${String(k / 2).padStart(2, '0')}`, 78);
      const d = await b.eval('window.__mt.steer.d || 99');
      if (d < 0.6) break;
    }
    await b.key('KeyW', false);
    await b.eval('window.__mt.steer = null');
  }
  await b.sleep(800);
  const end = await J(
    `({ car: !!game.metro.playerCar, here: game.metro.here, mode: game.metro.mode, inMetro: game.metro.inMetro })`,
  );
  log('end', JSON.stringify(end));
  report.end = end;
  await shot('after_10_off_the_train');
  report.errors = b.errors.slice(0, 20);
  fs.writeFileSync(`${DIR}/report${TAG}.json`, JSON.stringify(report, null, 1));
  if (b.errors.length) console.log('ERRORS', b.errors.slice(0, 10));
});
