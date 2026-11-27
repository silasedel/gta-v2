// Nov 20 metro: a seated ride between two stations in real time. On the Downtown platform with a day pass, wait for a
// train, walk aboard, [E] sit on a free seat, ride to the next station (a frame every 10 s, inside and through the
// window), [Space] stand up, walk off. Frames + report into docs/v2/shots/metro_nov20/ride/.
//   perl -e 'alarm shift; exec @ARGV' 1500 node tools/v2/metro/ride_nov20.mjs [--st 2]
import { withBrowser, startGame } from '../browser.mjs';
import fs from 'node:fs';

const a = process.argv.slice(2),
  o = {};
for (let i = 0; i < a.length; i++)
  if (a[i].startsWith('--')) o[a[i].slice(2)] = a[i + 1];
const ST = +(o.st ?? 2);
const DIR = 'docs/v2/shots/metro_nov20/ride';
fs.mkdirSync(DIR, { recursive: true });
const log = (...x) => console.log(new Date().toISOString().slice(11, 19), ...x);
const rep = { st: ST, samples: [] };

await withBrowser({ width: 1280, height: 720, maxSeconds: 470 }, async (b) => {
  await b.goto('http://127.0.0.1:5200/?mute=1');
  await startGame(b);
  for (
    let k = 0;
    k < 120 && !(await b.eval('!!(game.metro && game.metro.line)'));
    k++
  )
    await b.sleep(500);
  const J = async (e) => JSON.parse(await b.eval(`JSON.stringify(${e})`));
  const tap = async (code) => {
    await b.key(code, true);
    await b.sleep(110);
    await b.key(code, false);
  };
  const shot = async (n) => {
    await b.screenshot(`${DIR}/${n}.jpg`, { quality: 82 });
    log('shot', n);
  };
  const L = await J(`game.metro.landing(game.metro.stations[${ST}])`);
  await b.eval(`game.teleport(${L.x}, undefined, ${L.z}, 0)`);
  for (
    let k = 0;
    k < 160 &&
    !(await b.eval(`game.metro.built.has(${ST}) && !game.teleportHolding`));
    k++
  )
    await b.sleep(500);
  for (let k = 0, clear = 0; k < 40 && clear < 4; k++) {
    if (await b.eval('!!(game.player.script && game.player.script.lock)')) {
      clear = 0;
      await b.key('Enter', true, 'Enter');
      await b.key('Enter', false, 'Enter');
    } else clear++;
    await b.sleep(400);
  }
  await b.eval(
    `game.metroFare.pass = { kind: 'day', id: 'southline_day', name: 'Day Pass', until: (game.time ? game.time.now : 0) + 1440 }; 1`,
  );
  // on the platform (track A side), waiting for a train that stops here
  const put = (x, z) =>
    b.eval(
      `(() => { const w = game.metro.W(${ST}, ${x}, 0.837 + 0.05, ${z}); game.player.body.setTranslation({ x: w.x, y: w.y + 0.9, z: w.z }, true); game.player.position.set(w.x, w.y, w.z); return 1; })()`,
    );
  await put(30, 9);
  await b.sleep(1500);
  let tr = null;
  for (let k = 0; k < 500 && !tr; k++) {
    tr = await J(
      `(() => { const M = game.metro; for (const t of M.trains) { const st = t.st; if (t.mesh && st.phase === 'dwell' && M.line.stops[st.stop].st === ${ST} && st.doorK > 0.9 && st.dwellLeft > 10) return { n: t.n, track: M.line.stops[st.stop].track }; } return null; })()`,
    );
    if (!tr) await b.sleep(400);
  }
  log('train at the platform', JSON.stringify(tr));
  if (!tr) return;
  // aboard: into the aisle of the front car, then a few steps toward the seats
  await b.eval(
    `(() => { const t = game.metro.trains[${tr.n}]; const g = t.mesh.cars[0].group; const w = g.localToWorld(new g.position.constructor(0, 0.05, 3.6)); game.player.body.setTranslation({ x: w.x, y: w.y + 0.9, z: w.z }, true); game.player.position.set(w.x, w.y, w.z); return 1; })()`,
  );
  await b.sleep(1200);
  // next to a free seat, then E
  const seatOk = await J(
    `(() => { const R = game.metro.rideSeat; const pc = game.metro.playerCar; if (!pc) return { car: false }; const s = R.nearestSeat(pc.car, 0.9, 0) || R.nearestSeat(pc.car, -0.9, 0) || R.nearestSeat(pc.car, 0, 4.6); if (!s) return { car: true, seat: false }; const g = pc.car.group; const ax = s.x + Math.sin(s.rot) * 0.45, az = s.z + Math.cos(s.rot) * 0.45; const w = g.localToWorld(new g.position.constructor(ax, 0.05, az)); game.player.body.setTranslation({ x: w.x, y: w.y + 0.9, z: w.z }, true); game.player.position.set(w.x, w.y, w.z); return { car: true, seat: [s.x, s.z, +s.rot.toFixed(2)] }; })()`,
  );
  log('seat', JSON.stringify(seatOk));
  await b.sleep(600);
  // a side-on camera on the seat (car frame, follows the moving car): hips on the cushion, thighs, feet, no clipping
  const sideCam = (on) =>
    b.eval(
      on
        ? `(() => { const R = game.metro.rideSeat, pc = game.metro.playerCar; const car = R.car || (pc && pc.car); const s = R.seat || window.__seat; if (!car || !s) return 0; window.__seat = s;
      const f = [Math.sin(s.rot), Math.cos(s.rot)], r = [Math.cos(s.rot), -Math.sin(s.rot)]; const V = car.group.position.constructor;
      game.playerCharacter.root.visible = true; game.cameraOverride = (dt, c) => { c.position.copy(car.group.localToWorld(new V(s.x + r[0] * 1.7 + f[0] * 0.7, 0.85, s.z + r[1] * 1.7 + f[1] * 0.7))); c.lookAt(car.group.localToWorld(new V(s.x + f[0] * 0.25, 0.5, s.z + f[1] * 0.25))); return true; }; return 1; })()`
        : 'game.cameraOverride = null; 1',
    );
  await b.eval(
    `(() => { const R = game.metro.rideSeat, pc = game.metro.playerCar; window.__seat = R.nearestSeat(pc.car, 0.9, 0) || R.nearestSeat(pc.car, -0.9, 0); return 1; })()`,
  );
  await sideCam(true);
  await b.sleep(400);
  await tap('KeyE');
  // the sit-down, a frame every 0.12 s (no pop)
  for (let k = 0; k < 8; k++) {
    await shot(`01_sit_side_${k}`);
    await b.sleep(120);
  }
  await b.sleep(600);
  await shot('01_seated_side');
  await sideCam(false);
  await b.sleep(300);
  for (let k = 0; k < 2; k++) {
    await shot(`01_sit_${k}`);
    await b.sleep(250);
  }
  rep.sat = await J(
    `({ phase: game.metro.rideSeat.phase, sits: game.metro.rideSeat.stats.sits })`,
  );
  log('sat', JSON.stringify(rep.sat));
  // the ride: a sample and a frame every 10 s until the next stop's doors are open
  const t0 = Date.now();
  let k = 0,
    left = false;
  for (;;) {
    const s = await J(
      `(() => { const M = game.metro; const t = M.trains[${tr.n}]; const st = t.st; const pc = M.playerCar; return { t: Math.round((Date.now() - ${t0}) / 1000), phase: st.phase, v: +(st.v * 3.6).toFixed(0), stop: st.stop, seat: M.rideSeat.phase, anim: game.player.script && game.player.script.anim ? game.player.script.anim.idleStyle : null, act: game.playerCharacter.mixer._actions.filter((a) => a.getEffectiveWeight() > 0.05).map((a) => a._clip.name + ':' + a.getEffectiveWeight().toFixed(2)).join(','), inCar: !!pc, door: +(st.doorK || 0).toFixed(2) }; })()`,
    );
    rep.samples.push(s);
    if (s.phase === 'run') left = true;
    if (k % 10 === 0) {
      log('ride', JSON.stringify(s));
      // alternate: the cabin view behind Nico, and a view out of the window
      const win = (k / 10) % 2 === 1;
      if (win)
        await b.eval(`(() => { const car = game.metro.rideSeat.car; if (!car) return 0; const V = car.group.position.constructor; const sd = window.__seat && window.__seat.x > 0 ? -1 : 1;
          game.cameraOverride = (dt, c) => { c.position.copy(car.group.localToWorld(new V(-sd * 0.6, 1.5, -1.6))); c.lookAt(car.group.localToWorld(new V(sd * 3.5, 1.2, 0.9))); return true; }; return 1; })()`);
      await b.sleep(300);
      await shot(
        `02_ride_${String(k / 10).padStart(2, '0')}${win ? '_window' : ''}`,
      );
      if (win) await b.eval('game.cameraOverride = null; 1');
    }
    if (left && s.phase === 'dwell' && s.door > 0.9) break;
    if (Date.now() - t0 > 330000) break;
    await b.sleep(1000);
    k++;
  }
  rep.arrived = rep.samples[rep.samples.length - 1];
  await shot('03_arrived');
  await sideCam(true);
  await b.sleep(400);
  await shot('03_seated_side_arrival');
  rep.hipsAtArrival = await J(
    `(() => { const R = game.metro.rideSeat; const h = game.playerCharacter.getBone('Hips').getWorldPosition(new game.camera.position.constructor()); R.car.group.worldToLocal(h); return { hips: [+h.x.toFixed(2), +h.y.toFixed(2), +h.z.toFixed(2)], seat: [R.seat.x, R.seat.z], visible: game.playerCharacter.root.visible }; })()`,
  );
  log('hips at arrival', JSON.stringify(rep.hipsAtArrival));
  await tap('Space');
  for (let k = 0; k < 6; k++) {
    await shot(`04_stand_side_${k}`);
    await b.sleep(110);
  }
  await sideCam(false);
  for (let k = 0; k < 2; k++) {
    await shot(`04_stand_${k}`);
    await b.sleep(220);
  }
  rep.stood = await J(
    `({ phase: game.metro.rideSeat.phase, stands: game.metro.rideSeat.stats.stands, jumping: !!game.player.state.jumping })`,
  );
  log('stood', JSON.stringify(rep.stood));
  const segs = rep.samples.filter((s) => s.phase === 'run');
  rep.segmentSeconds = segs.length;
  rep.vmax = Math.max(...rep.samples.map((s) => s.v));
  rep.errors = b.errors.slice(0, 20);
  fs.writeFileSync(`${DIR}/report.json`, JSON.stringify(rep, null, 1));
  log(
    'segment',
    rep.segmentSeconds,
    's, top',
    rep.vmax,
    'km/h; errors',
    rep.errors.length,
  );
});
