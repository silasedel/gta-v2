// Nov 20 metro rework: "before" shots of the old prompt-based Southline (teleport entry, E menu, cutscene ride).
//   perl -e 'alarm shift; exec @ARGV' 900 node tools/v2/metro/nov20_before.mjs
import { withBrowser, startGame } from '../browser.mjs';
import fs from 'node:fs';

const DIR = 'docs/v2/shots/metro_nov20';
fs.mkdirSync(DIR, { recursive: true });
const log = (...x) => console.log(new Date().toISOString().slice(11, 19), ...x);

await withBrowser({ width: 1280, height: 720, maxSeconds: 800 }, async (b) => {
  await b.goto('http://127.0.0.1:5200/?mute=1');
  await startGame(b);
  await b.eval(
    `try { game.weather && game.weather.set('clear', { instant: true }); } catch (e) {} game.timeOfDay = 13; 'ok'`,
  );
  const shot = async (n) => {
    await b.screenshot(`${DIR}/before_${n}.jpg`, { quality: 85 });
    log('shot', n);
  };
  const L = JSON.parse(
    await b.eval(`JSON.stringify(game.metro.landing(game.metro.stations[2]))`),
  );
  await b.eval(
    `game.teleport(${L.x}, undefined, ${L.z}, game.metro.stations[2].yaw)`,
  );
  for (let k = 0; k < 80; k++) {
    const ok = await b.eval(
      `!!game.metro.stations[2].root && game.city.streamer.readyAround(${L.x}, ${L.z}, 120)`,
    );
    if (ok) break;
    await b.sleep(500);
  }
  await b.sleep(3000);
  await shot('01_street');
  await b.eval('game.metro.enter(2)');
  for (
    let k = 0;
    k < 60 && (await b.eval('game.metro.mode')) !== 'platform';
    k++
  ) {
    await b.sleep(500);
  }
  await b.sleep(2500);
  await shot('02_platform');
  await b.eval(`(() => { const r = game.metro.root, V = r.position.constructor;
    const p = r.localToWorld(new V(-30, 2.4, 12)), t = r.localToWorld(new V(10, 1.4, 2));
    game.cameraOverride = (dt, cam) => { cam.position.copy(p); cam.lookAt(t); return true; }; })()`);
  await b.sleep(800);
  await shot('03_platform_wide');
  for (
    let k = 0;
    k < 120 && (await b.eval('game.metro.T.phase')) !== 'stopped';
    k++
  ) {
    await b.sleep(250);
  }
  await b.sleep(2000);
  await shot('04_train_doors');
  await b.eval('game.cameraOverride = null');
  await b.eval(`(() => { const r = game.metro.root, V = r.position.constructor;
    const p = r.localToWorld(new V(-3, 0.9, 2.9)); game.teleport(p.x, p.y, p.z, r.rotation.y + Math.PI); })()`);
  await b.sleep(1200);
  await b.eval('game.metro.openMenu()');
  await b.sleep(500);
  await shot('05_prompt_menu');
  await b.eval('game.metro.choose(3)');
  await b.sleep(7000);
  await shot('06_ride_inside');
  if (b.errors.length) console.log('ERRORS', b.errors.slice(0, 8));
});
