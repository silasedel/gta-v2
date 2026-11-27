// Station guards at their posts (Nov 21, NPC agent; trimmed from tools/v2/metro/stations_nov20.mjs): per station every
// guard on post from the front and the side at eye level, into docs/v2/shots/rig_nov20/stations/.
//   perl -e 'alarm shift; exec @ARGV' 1500 node tools/v2/npcs/station-guards.mjs [--only 1,3] [--tag after]
import { withBrowser, startGame } from '../browser.mjs';
import fs from 'node:fs';

const a = process.argv.slice(2),
  o = {};
for (let i = 0; i < a.length; i++)
  if (a[i].startsWith('--')) o[a[i].slice(2)] = a[i + 1];
const ONLY = (o.only || '0,1,2,3').split(',').map(Number);
const DIR = 'docs/v2/shots/rig_nov20/stations';
const TAG = o.tag || 'after';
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
    await b.screenshot(`${DIR}/${TAG}_${name}.jpg`, {
      format: 'jpeg',
      quality: 86,
    });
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
    await b.sleep(4000); // the guards' poses settle (style blend, arm fit)
    const gs = JSON.parse(
      await b.eval(
        `JSON.stringify((game.metro.guards.guards.get(${st}) || []).map((g) => [g.x, g.z, g.yaw, g.h.character && g.h.character.personMeta ? g.h.character.personMeta.id : null, g.pose]))`,
      ),
    );
    for (const [gx, gz, gyaw, pid, pose] of gs) {
      const fx = Math.sin(gyaw),
        fz = Math.cos(gyaw);
      await cam(
        st,
        `${st}_${id}_${pid}_${pose}_front`,
        [gx + fx * 1.9, y - 0.2, gz + fz * 1.9],
        [gx, CORR_Y + 1.15, gz],
        45,
      );
      await cam(
        st,
        `${st}_${id}_${pid}_${pose}_side`,
        [gx + fz * 1.9, y - 0.2, gz - fx * 1.9],
        [gx, CORR_Y + 1.15, gz],
        45,
      );
    }
    const lane = { n: 0 };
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
