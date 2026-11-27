// Nov 20 metro look pass: eye-level shots of the concourse dressing (turnstiles, ticket machine, attendant booth, dome
// cameras) and the station guards, into docs/v2/shots/metro_nov20/look/<tag>_*.jpg.
//   perl -e 'alarm shift; exec @ARGV' 600 node tools/v2/metro/look_nov20.mjs [--st 2] [--tag after]
import { withBrowser, startGame } from '../browser.mjs';
import fs from 'node:fs';

const a = process.argv.slice(2),
  o = {};
for (let i = 0; i < a.length; i++)
  if (a[i].startsWith('--')) o[a[i].slice(2)] = a[i + 1];
const ST = +(o.st ?? 2);
const TAG = o.tag || 'after';
const DIR = 'docs/v2/shots/metro_nov20/look';
fs.mkdirSync(DIR, { recursive: true });
const log = (...x) => console.log(new Date().toISOString().slice(11, 19), ...x);
const CORR_Y = 0.837 + 7.6 - 3.19;

await withBrowser({ width: 1280, height: 720, maxSeconds: 450 }, async (b) => {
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
  const L = JSON.parse(
    await b.eval(
      `JSON.stringify(game.metro.landing(game.metro.stations[${ST}]))`,
    ),
  );
  await b.eval(
    `game.teleport(${L.x}, undefined, ${L.z}, game.metro.stations[${ST}].yaw + Math.PI)`,
  );
  for (let k = 0; k < 120; k++) {
    if (await b.eval(`game.metro.built.has(${ST}) && !game.teleportHolding`))
      break;
    await b.sleep(500);
  }
  for (let k = 0, clear = 0; k < 40 && clear < 4; k++) {
    const held = await b.eval(
      '!!(game.player.script && game.player.script.lock)',
    );
    if (held) {
      clear = 0;
      await b.key('Enter', true, 'Enter');
      await b.key('Enter', false, 'Enter');
    } else clear++;
    await b.sleep(500);
  }
  // into the concourse (paid side, out of the shots)
  await b.eval(
    `(() => { const w = game.metro.W(${ST}, 78.2, ${CORR_Y} + 0.05, 13.8); game.player.body.setTranslation({ x: w.x, y: w.y + 0.9, z: w.z }, true); game.player.position.set(w.x, w.y, w.z); return 1; })()`,
  );
  await b.sleep(5000);
  const cam = async (name, from, to, fov = 55) => {
    await b.eval(`(() => { const f = game.metro.W(${ST}, ${from.join(',')}), t = game.metro.W(${ST}, ${to.join(',')});
      game.cameraOverride = (dt, c) => { c.position.copy(f); c.lookAt(t); if (c.fov !== ${fov}) { c.fov = ${fov}; c.updateProjectionMatrix(); } return true; }; return 1; })()`);
    await b.sleep(1200);
    await b.screenshot(`${DIR}/${TAG}_${name}.jpg`, { quality: 88 });
    log('shot', name);
  };
  const y = CORR_Y + 1.65;
  await cam('00_stair_top', [92.5, 9.6, 8.6], [84, 6.0, 9.2]);
  await cam('01_concourse', [84.6, y, 9.0], [77.5, CORR_Y + 0.8, 9.0]);
  await cam('02_turnstiles', [82.4, y - 0.1, 9.9], [80.4, CORR_Y + 0.7, 8.3]);
  await cam(
    '03_reader',
    [81.25, CORR_Y + 1.5, 8.3],
    [80.9, CORR_Y + 1.0, 7.95],
    45,
  );
  await cam('04_machine', [83.0, y, 12.0], [83.0, CORR_Y + 1.1, 14.6]);
  await cam('05_booth', [83.8, y, 7.6], [80.6, CORR_Y + 1.0, 4.6]);
  await cam(
    '06_dome_cam',
    [81.5, CORR_Y + 1.4, 8.6],
    [79.4, CORR_Y + 2.7, 6.4],
    40,
  );
  // the guards: front and back
  const gs = JSON.parse(
    await b.eval(
      `JSON.stringify((game.metro.guards.guards.get(${ST}) || []).map((g) => [g.x, g.z, g.yaw, !!g.kit]))`,
    ),
  );
  log('guards', JSON.stringify(gs));
  if (gs.length) {
    const [gx, gz, gyaw] = gs[0];
    const fx = Math.sin(gyaw),
      fz = Math.cos(gyaw);
    await cam(
      '07_guard_front',
      [gx + fx * 2.2, y - 0.1, gz + fz * 2.2],
      [gx, CORR_Y + 1.1, gz],
      45,
    );
    await cam(
      '08_guard_back',
      [gx - fx * 2.2, y - 0.1, gz - fz * 2.2],
      [gx, CORR_Y + 1.1, gz],
      45,
    );
  }
  log(
    'domes',
    await b.eval(
      `JSON.stringify((() => { const out = []; game.scene.traverse((o) => { if (o.name === 'metro-dome-cam') { const v = o.getWorldPosition(new o.position.constructor()); out.push([+v.x.toFixed(1), +v.y.toFixed(2), +v.z.toFixed(1), o.visible]); } }); return out; })())`,
    ),
  );
  await b.eval('game.cameraOverride = null');
  const errs = b.errors.slice(0, 20);
  fs.writeFileSync(
    `${DIR}/${TAG}_report.json`,
    JSON.stringify({ guards: gs, errors: errs }, null, 1),
  );
  log('errors', errs.length, JSON.stringify(errs).slice(0, 600));
});
