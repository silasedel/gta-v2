// Nov 20 metro variety pass: one eye-level concourse shot per station, a close-up of each station's turnstile mid-turn
// with the green light, and a guard close-up, into docs/v2/shots/metro_nov20/stations/.
//   perl -e 'alarm shift; exec @ARGV' 1500 node tools/v2/metro/stations_nov20.mjs [--only 0,1,2,3]
import { withBrowser, startGame } from '../browser.mjs';
import fs from 'node:fs';

const a = process.argv.slice(2),
  o = {};
for (let i = 0; i < a.length; i++)
  if (a[i].startsWith('--')) o[a[i].slice(2)] = a[i + 1];
const ONLY = (o.only || '0,1,2,3').split(',').map(Number);
const DIR = 'docs/v2/shots/metro_nov20/stations';
fs.mkdirSync(DIR, { recursive: true });
const log = (...x) => console.log(new Date().toISOString().slice(11, 19), ...x);
const CORR_Y = 0.837 + 7.6 - 3.19;
const report = { stations: [] };

await withBrowser({ width: 1280, height: 720, maxSeconds: 470 }, async (b) => {
  await b.goto('http://127.0.0.1:5200/?mute=1');
  await startGame(b);
  await b.eval(
    `try { game.weather && game.weather.set('clear', { instant: true }); } catch (e) {} game.timeOfDay = 13; 'ok'`,
  );
  for (
    let k = 0;
    k < 120 && !(await b.eval('!!(game.metro && game.metro.line)'));
    k++
  )
    await b.sleep(500);
  const cam = async (st, name, from, to, fov = 55) => {
    await b.eval(`(() => { const f = game.metro.W(${st}, ${from.join(',')}), t = game.metro.W(${st}, ${to.join(',')});
      game.cameraOverride = (dt, c) => { c.position.copy(f); c.lookAt(t); if (c.fov !== ${fov}) { c.fov = ${fov}; c.updateProjectionMatrix(); } return true; }; return 1; })()`);
    await b.sleep(1100);
    await b.screenshot(`${DIR}/${name}.jpg`, { quality: 86 });
    log('shot', name);
  };
  const y = CORR_Y + 1.65;
  for (const st of ONLY) {
    await b.eval('game.cameraOverride = null');
    const L = JSON.parse(
      await b.eval(
        `JSON.stringify(game.metro.landing(game.metro.stations[${st}]))`,
      ),
    );
    await b.eval(`game.teleport(${L.x}, undefined, ${L.z}, 0)`);
    for (let k = 0; k < 160; k++) {
      if (await b.eval(`game.metro.built.has(${st}) && !game.teleportHolding`))
        break;
      await b.sleep(500);
    }
    for (let k = 0, clear = 0; k < 40 && clear < 4; k++) {
      if (await b.eval('!!(game.player.script && game.player.script.lock)')) {
        clear = 0;
        await b.key('Enter', true, 'Enter');
        await b.key('Enter', false, 'Enter');
      } else clear++;
      await b.sleep(400);
    }
    // the player into the concourse corner (out of the shots), so the station counts as current and its guards come
    await b.eval(
      `(() => { const w = game.metro.W(${st}, 78.0, ${CORR_Y} + 0.05, 13.9); game.player.body.setTranslation({ x: w.x, y: w.y + 0.9, z: w.z }, true); game.player.position.set(w.x, w.y, w.z); return 1; })()`,
    );
    for (let k = 0; k < 40; k++) {
      if (await b.eval(`!!(game.metro.fare.stations.get(${st}) || {}).gates`))
        break;
      await b.sleep(400);
    }
    await b.sleep(3500);
    const id = await b.eval(`game.metro.stations[${st}].id`);
    await cam(
      st,
      `${st}_${id}_concourse`,
      [84.7, y, 9.0],
      [77.5, CORR_Y + 0.8, 9.0],
    );
    // the stair down to the trains (its lintel and sign)
    await cam(
      st,
      `${st}_${id}_stair_lintel`,
      [83.2, y, 9.0],
      [77.3, CORR_Y + 2.2, 9.0],
    );
    // the ticket machines (Little Havana: one taped up, out of order)
    if (id === 'havana')
      await cam(
        st,
        `${st}_${id}_machines`,
        [83.6, y, 12.2],
        [83.6, CORR_Y + 1.15, 14.6],
      );
    // a lane turning with the green light (as after a scan)
    const lane = JSON.parse(
      await b.eval(`(() => { const s = game.metro.fare.stations.get(${st}); const L = s.lanes[1] || s.lanes[0];
        L.target = L.ang + Math.PI * 2 / 3; L.flash = 3; s.gates.setLight(L, s.gates.GREEN);
        return JSON.stringify({ x: L.x, z: L.z, v: L.v, n: s.lanes.length }); })()`),
    );
    await b.sleep(180);
    const p = await b.eval(
      `JSON.stringify((() => { const g = game.metro.fare.lanesOf(${st}); return [g.toStation(1.5, ${lane.v} - 0.8), g.toStation(0.1, ${lane.v})]; })())`,
    );
    const [f, t] = JSON.parse(p);
    await cam(
      st,
      `${st}_${id}_turnstile_turning`,
      [f.x, CORR_Y + 1.45, f.z],
      [t.x, CORR_Y + 0.85, t.z],
      50,
    );
    // the guard on post
    const gs = JSON.parse(
      await b.eval(
        `JSON.stringify((game.metro.guards.guards.get(${st}) || []).map((g) => [g.x, g.z, g.yaw, g.h.character && g.h.character.personMeta ? g.h.character.personMeta.id : null]))`,
      ),
    );
    if (gs.length) {
      const [gx, gz, gyaw] = gs[0];
      const fx = Math.sin(gyaw),
        fz = Math.cos(gyaw);
      await cam(
        st,
        `${st}_${id}_guard`,
        [gx + fx * 2.0, y - 0.15, gz + fz * 2.0],
        [gx, CORR_Y + 1.15, gz],
        45,
      );
    }
    report.stations.push({ st, id, lanes: lane.n, guards: gs });
    log('station', st, id, JSON.stringify({ lanes: lane.n, guards: gs }));
  }
  await b.eval('game.cameraOverride = null');
  report.errors = b.errors.slice(0, 20);
  fs.writeFileSync(`${DIR}/report.json`, JSON.stringify(report, null, 1));
  log(
    'errors',
    report.errors.length,
    JSON.stringify(report.errors).slice(0, 800),
  );
});
