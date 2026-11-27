// Nov 20 metro: fares, guards and the track bays in the running game. Frames into docs/v2/shots/metro_nov20/.
//   perl -e 'alarm shift; exec @ARGV' 900 node tools/v2/metro/fare_nov20.mjs [--st 2] [--only comply,escalate,tracks]
// comply   : no ticket -> red light at the turnstile -> vault it -> a guard walks up and grabs -> [E] comply -> buy a
//            single at the machine -> settled
// escalate : vault again -> grabbed -> break free (Space x6) -> he follows, angrier -> baton -> taser + the radio (star)
// tracks   : on the platform, [Space] jump down onto the tracks, [E] climb back up; jump down again and stay: the next
//            train sounds the horn, brakes, and hits (ragdoll, WASTED)
import { withBrowser, startGame } from '../browser.mjs';
import fs from 'node:fs';

const a = process.argv.slice(2),
  o = {};
for (let i = 0; i < a.length; i++)
  if (a[i].startsWith('--')) o[a[i].slice(2)] = a[i + 1];
const ST = +(o.st ?? 2);
const ONLY = (o.only || 'comply,escalate,tracks').split(',');
const DIR = 'docs/v2/shots/metro_nov20';
fs.mkdirSync(DIR, { recursive: true });
const log = (...x) => console.log(new Date().toISOString().slice(11, 19), ...x);
const report = { st: ST };

await withBrowser({ width: 1280, height: 720, maxSeconds: 880 }, async (b) => {
  await b.goto('http://127.0.0.1:5200/?mute=1');
  await startGame(b);
  await b.eval(
    `try { game.weather && game.weather.set('clear', { instant: true }); } catch (e) {} game.timeOfDay = 13; 'ok'`,
  );
  const shot = async (n, q = 80) => {
    await b.screenshot(`${DIR}/${n}.jpg`, { quality: q });
    log('shot', n);
  };
  const J = async (expr) => JSON.parse(await b.eval(`JSON.stringify(${expr})`));
  const tap = async (code, ms = 110) => {
    await b.key(code, true);
    await b.sleep(ms);
    await b.key(code, false);
  };
  await b.eval(`(() => {
    const M = game.metro;
    window.__mt = { steer: null, W: (x, y, z) => M.W(${ST}, x, y, z) };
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
  const L = await J(`game.metro.landing(game.metro.stations[${ST}])`);
  await b.eval(
    `game.teleport(${L.x}, undefined, ${L.z}, game.metro.stations[${ST}].yaw + Math.PI)`,
  );
  for (let k = 0; k < 120; k++) {
    const ok = await b.eval(
      `game.metro.built.has(${ST}) && game.city.streamer.readyAround(${L.x}, ${L.z}, 120) && !game.teleportHolding`,
    );
    if (ok) break;
    await b.sleep(500);
  }
  await b.sleep(2000);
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
  // station-frame placement: put the player at (x, z) on the floor there, facing (fx, fz)
  const putAt = async (x, y, z, fx, fz) => {
    for (let k = 0; k < 4; k++) {
      await putOnce(x, y, z, fx, fz);
      const d = await J(
        `(() => { const w = window.__mt.W(${x}, ${y}, ${z}); const p = game.player.position; return Math.hypot(w.x - p.x, w.z - p.z); })()`,
      );
      if (d < 0.35) break;
    }
  };
  const putOnce = async (x, y, z, fx, fz) => {
    await b.eval(`(() => { const w = window.__mt.W(${x}, ${y} + 0.05, ${z}); const f = window.__mt.W(${fx}, 0, ${fz});
      game.player.body.setTranslation({ x: w.x, y: w.y + 0.9, z: w.z }, true); game.player.position.set(w.x, w.y, w.z); const yaw = Math.atan2(f.x - w.x, f.z - w.z); game.player.heading = yaw; game.cameraYaw = yaw + Math.PI; game.cameraPitch = 0.15; return 1; })()`);
    await b.sleep(700);
  };
  const steerTo = async (x, z, maxS, prefix, every = 0.5) => {
    const w = await J(`window.__mt.W(${x}, 0, ${z})`);
    await b.eval(`window.__mt.steer = { x: ${w.x}, z: ${w.z} }`);
    await b.key('KeyW', true);
    let n = 0,
      last = 0;
    const t0 = Date.now();
    for (;;) {
      await b.sleep(100);
      const d = await b.eval('window.__mt.steer.d || 99');
      if (prefix && Date.now() - last > every * 1000) {
        last = Date.now();
        await shot(`${prefix}_${String(n++).padStart(2, '0')}`, 76);
      }
      if (d < 0.5 || Date.now() - t0 > maxS * 1000) break;
    }
    await b.key('KeyW', false);
    await b.eval('window.__mt.steer = null');
  };
  const CORR_Y = 0.837 + 7.6 - 3.19;
  const state = () =>
    J(
      `(() => { const G = game.metro.guards; const F = game.metroFare; return { hold: G.hold.on, anger: G.inc.anger, owed: G.inc.owed, guards: (G.guards.get(${ST}) || []).map(g => [g.state, +g.x.toFixed(1), +g.z.toFixed(1)]), stats: G.stats, fare: F.stats, singles: F.singles, wanted: game.wanted && game.wanted.level, health: Math.round(game.player.health), zone: game.metro.playerZone }; })()`,
    );
  // guards are spawned once the player is in the station
  await putAt(84.2, CORR_Y, 9.2, 80, 9.2);
  await b.sleep(1500);
  log('start', JSON.stringify(await state()));

  if (ONLY.includes('comply')) {
    await b.eval(`game.metroFare.singles = 0; game.metroFare.pass = null; 1`);
    await putAt(82.4, CORR_Y, 9.2, 78, 9.2);
    await shot('fare_01_concourse');
    await putAt(81.9, CORR_Y, 9.2, 78, 9.2);
    await b.key('KeyW', true);
    await b.sleep(700);
    await b.key('KeyW', false);
    await b.sleep(300);
    await shot('fare_02_red_light');
    report.denied = await state();
    log('denied', JSON.stringify(report.denied));
    await tap('Space');
    for (let k = 0; k < 4; k++) {
      await shot(`fare_03_vault_${k}`);
      await b.sleep(220);
    }
    await b.sleep(600);
    // turn the camera to watch the guard come
    for (let k = 0; k < 30; k++) {
      const s = await state();
      if (k % 2 === 0)
        await shot(`fare_04_guard_${String(k / 2).padStart(2, '0')}`, 74);
      if (s.hold) break;
      await b.sleep(400);
    }
    report.grab1 = await state();
    log('grab1', JSON.stringify(report.grab1));
    await shot('fare_05_grabbed');
    await tap('KeyE');
    await b.sleep(900);
    await shot('fare_06_comply');
    report.comply = await state();
    log('comply', JSON.stringify(report.comply));
    // out through a lane (free) to the machine, buy a single
    await steerTo(78.8, 8.36, 3, null);
    await steerTo(82.4, 8.36, 5, null);
    await steerTo(82.3, 13.35, 6, null);
    await b.eval(
      `(() => { const w = window.__mt.W(82.3, 0, 15); const p = game.player.position; game.cameraYaw = Math.atan2(-(w.x - p.x), -(w.z - p.z)); return 1; })()`,
    );
    await tap('KeyE');
    await b.sleep(600);
    await shot('fare_07_machine');
    await tap('KeyE'); // single ride
    await b.sleep(2200);
    await shot('fare_08_bought');
    await tap('KeyQ');
    await b.sleep(1500);
    report.settled = await state();
    log('settled', JSON.stringify(report.settled));
  }

  if (ONLY.includes('escalate')) {
    await b.eval(`game.metroFare.singles = 0; game.metroFare.pass = null; 1`);
    await putAt(81.9, CORR_Y, 8.36, 78, 8.36);
    await b.key('KeyW', true);
    await b.sleep(700);
    await b.key('KeyW', false);
    await b.sleep(300);
    await tap('Space');
    await b.sleep(1300);
    report.esc = [];
    for (let round = 0; round < 4; round++) {
      // wait to be caught
      let s = null;
      for (let k = 0; k < 40; k++) {
        s = await state();
        if (s.hold || s.wanted > 0) break;
        if (k % 4 === 0)
          await shot(
            `fare_1${round}_chase_${String(k / 4).padStart(2, '0')}`,
            74,
          );
        await b.sleep(400);
      }
      report.esc.push({ round, caught: s });
      log('round', round, JSON.stringify(s));
      if (!s.hold) {
        // tasered: wait for the get-up and the hold
        for (let k = 0; k < 25 && !(await state()).hold; k++) {
          if (k % 3 === 0)
            await shot(
              `fare_1${round}_taser_${String(k / 3).padStart(2, '0')}`,
              74,
            );
          await b.sleep(400);
        }
      }
      await shot(`fare_1${round}_held`);
      for (let k = 0; k < 16; k++) await tap('Space', 50);
      await b.sleep(300);
      await shot(`fare_1${round}_broke_free`);
      // run for the stair
      await steerTo(74, 9, 3, null);
      if ((await state()).wanted > 0) break;
    }
    report.escEnd = await state();
    log('escalate end', JSON.stringify(report.escEnd));
    await b.eval(
      `try { game.wanted.clear && game.wanted.clear(); } catch (e) {} game.player.health = 100; 1`,
    );
  }

  if (ONLY.includes('tracks')) {
    // let him get up from the taser, call off the guards and the police
    for (
      let k = 0;
      k < 30 &&
      (await b.eval('!!(game.playerRagdoll && game.playerRagdoll.active)'));
      k++
    )
      await b.sleep(400);
    await b.eval(
      `(() => { game.metro.guards.reset(); try { game.wanted.clear && game.wanted.clear(); } catch (e) {} game.player.health = 100; return 1; })()`,
    );
    await b.sleep(800);
    // on the platform at the track A gate, facing the track
    await putAt(-30, 0.837, 2.75, -30, -0.25);
    await shot('track_01_edge');
    await tap('Space');
    for (let k = 0; k < 5; k++) {
      await shot(`track_02_jump_${k}`);
      await b.sleep(250);
    }
    report.onTrack = await J(
      `({ t: game.metro.tracks.onTrack, jumps: game.metro.tracks.jumps })`,
    );
    log('on track', JSON.stringify(report.onTrack));
    await b.eval(
      `(() => { const f = window.__mt.W(-30, 0, 3); const p = game.player.position; game.player.heading = Math.atan2(f.x - p.x, f.z - p.z); return 1; })()`,
    );
    await b.sleep(400);
    await tap('KeyE');
    for (let k = 0; k < 6; k++) {
      await shot(`track_03_climb_${k}`);
      await b.sleep(300);
    }
    report.climbed = await J(
      `({ t: game.metro.tracks.onTrack, climbs: game.metro.tracks.climbs, zone: game.metro.playerZone })`,
    );
    log('climbed', JSON.stringify(report.climbed));
    // down again where the trains on track A come in (they run toward -x), and look up the track at the train
    await putAt(60, 0.837, 2.75, 60, -0.25);
    await tap('Space');
    await b.sleep(1500);
    await b.eval(
      `(() => { const f = window.__mt.W(120, 0, 1); const p = game.player.position; const yaw = Math.atan2(f.x - p.x, f.z - p.z); game.player.heading = yaw; game.cameraYaw = yaw + Math.PI; game.cameraPitch = 0.05; return 1; })()`,
    );
    let hit = false;
    for (let k = 0; k < 700 && !hit; k++) {
      if (k % 25 === 0)
        log(
          'trains',
          JSON.stringify(
            await J(
              `game.metro.trains.map(t => { const p = game.player.position; let d = null; if (t.mesh) { const g = t.mesh.cars[0].group; const l = g.worldToLocal(p.clone()); d = [+l.x.toFixed(1), +l.z.toFixed(1)]; } return [t.st.phase, +t.st.v.toFixed(1), t.st.stop, !!t.mesh, d, +(t.brakeK || 0).toFixed(2), +(t.hold || 0).toFixed(1)]; })`,
            ),
          ),
        );
      const s = await J(
        `({ hits: game.metro.tracks.hits, horn: game.metro.tracks.horn, dead: game.player.health <= 0, brake: game.metro.trains.map(t => +(t.brakeK || 0).toFixed(2)) })`,
      );
      if (s.horn > 0 && k % 2 === 0)
        await shot(`track_04_train_${String(k).padStart(3, '0')}`, 74);
      if (s.hits) {
        hit = true;
        report.hit = s;
        log('hit', JSON.stringify(s));
      }
      await b.sleep(300);
    }
    for (let k = 0; k < 10; k++) {
      await shot(`track_05_hit_${k}`, 78);
      await b.sleep(400);
    }
  }
  report.errors = b.errors.slice(0, 20);
  fs.writeFileSync(`${DIR}/report_fare.json`, JSON.stringify(report, null, 1));
  if (b.errors.length) console.log('ERRORS', b.errors.slice(0, 10));
});
