// Nico's sit-down and stand-up on the train, side-on (Nov 21, NPC agent; trimmed from tools/v2/metro/ride_nov20.mjs):
// board a train at the platform, [E] sit (a frame every 0.15 s), 3 s seated, [Space] stand (a frame every 0.15 s).
// Frames + report into docs/v2/shots/rig_nov20/ride/. '--q "&x"' for an A/B.
//   perl -e 'alarm shift; exec @ARGV' 1500 node tools/v2/npcs/ride-sit.mjs [--st 2] [--tag after]
import { withBrowser, startGame } from '../browser.mjs';
import fs from 'node:fs';

const a = process.argv.slice(2),
  o = {};
for (let i = 0; i < a.length; i++)
  if (a[i].startsWith('--')) o[a[i].slice(2)] = a[i + 1];
const ST = +(o.st ?? 2);
const TAG = o.tag ?? 'after';
const DIR = 'docs/v2/shots/rig_nov20/ride';
fs.mkdirSync(DIR, { recursive: true });
const log = (...x) => console.log(new Date().toISOString().slice(11, 19), ...x);
const rep = { st: ST, samples: [] };

await withBrowser({ width: 1280, height: 720, maxSeconds: 470 }, async (b) => {
  await b.goto('http://127.0.0.1:5200/?mute=1' + (o.q ?? ''));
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
    await b.screenshot(`${DIR}/${TAG}_${n}.jpg`, {
      format: 'jpeg',
      quality: 80,
    });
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
  // the sit-down, a frame every 0.15 s
  for (let k = 0; k < 9; k++) {
    await shot(`sit_${k}`);
    await b.sleep(150);
  }
  await b.sleep(3000);
  await shot('seated');
  rep.sat = await J(
    `({ phase: game.metro.rideSeat.phase, sits: game.metro.rideSeat.stats.sits })`,
  );
  await tap('Space');
  for (let k = 0; k < 8; k++) {
    await shot(`stand_${k}`);
    await b.sleep(150);
  }
  rep.stood = await J(
    `({ phase: game.metro.rideSeat.phase, stands: game.metro.rideSeat.stats.stands, jumping: !!game.player.state.jumping })`,
  );
  log('sat', JSON.stringify(rep.sat), 'stood', JSON.stringify(rep.stood));
  rep.errors = b.errors.slice(0, 20);
  fs.writeFileSync(`${DIR}/${TAG}_report.json`, JSON.stringify(rep, null, 1));
  log('errors', rep.errors.length);
});
