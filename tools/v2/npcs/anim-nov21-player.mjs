#!/usr/bin/env node
// The player with the Nov 21 pm captured takes: treading water, the crawl, the breaststroke under water (C held),
// then on the sand the crouch idle and the crouch (sneak) walk. Side-on frames.
//   node tools/v2/npcs/anim-nov21-player.mjs [--tag p1] [--q '&capanim=0']
import fs from 'node:fs';
import { withBrowser, GAME_READY, startGame } from '../browser.mjs';

const argv = process.argv.slice(2);
const o = {};
for (let i = 0; i < argv.length; i++)
  if (argv[i].startsWith('--'))
    o[argv[i].slice(2)] =
      argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true;
const TAG = o.tag || 'p1';
const OUT = o.out || 'docs/v2/shots/anims_nov21/raw';
fs.mkdirSync(OUT, { recursive: true });
const report = { tag: TAG, states: [], errors: [] };
await withBrowser({ width: 1280, height: 720, maxSeconds: 600 }, async (b) => {
  await b.goto('http://127.0.0.1:5200/?mute=1' + (o.q || ''));
  await b.waitFor(GAME_READY + " && typeof game.teleport === 'function'", 400);
  await startGame(b);
  const spot = JSON.parse(
    await b.eval(`(() => {
    game.timeExternal = true; game.timeOfDay = 12;
    if (game.police) game.police.enabled = false;
    // South Beach (the swim tool's spot): the first water going east from x 2696
    const C = game.city;
    let x = 2696;
    while (!C.isWater(x, 700) && x < 2760) x += 0.5;
    const best = { shoreX: x, z: 700 };
    return JSON.stringify(best || { shoreX: 0, z: 0 });
  })()`),
  );
  const key = (code, down) =>
    b.eval(
      `(dispatchEvent(new KeyboardEvent('${down ? 'keydown' : 'keyup'}', { code: '${code}', key: '${code.slice(-1).toLowerCase()}' })), 1)`,
    );
  const cam = (side = 4.2, up = 0.7) =>
    b.eval(`(() => { const P = game.player; game.cameraOverride = (dt, cam) => {
      const ch = game.playerCharacter; const h = ch?.getBone?.('Hips')?.getWorldPosition(new game.THREE.Vector3()) || P.position;
      cam.position.set(h.x, h.y + ${up}, h.z + ${side}); cam.lookAt(h.x, h.y, h.z); cam.fov = 45; cam.updateProjectionMatrix(); return true; }; return 1; })()`);
  const state = async (label) => {
    const s = JSON.parse(
      await b.eval(
        `JSON.stringify({ swim: !!game.player.swimming, crouch: !!game.player.state.crouch, y: +game.player.position.y.toFixed(2), dep: +(game.player.waterDepth || 0).toFixed(2) })`,
      ),
    );
    report.states.push({ label, ...s });
    console.log(label, JSON.stringify(s));
  };
  const shot = async (label) => {
    await b.sleep(300);
    await b.screenshot(`${OUT}/${TAG}_${label}.jpg`, {
      format: 'jpeg',
      quality: 85,
    });
    await state(label);
  };
  // deep water, facing -x (toward the beach)
  await b.eval(
    `(game.teleport(${spot.shoreX + 30}, undefined, ${spot.z}, -Math.PI / 2), 1)`,
  );
  await b.sleep(9000);
  await cam(4.2, 0.6);
  await b.sleep(2500);
  await shot('tread');
  await key('KeyC', true);
  await b.sleep(2600);
  await cam(4.2, 0.3);
  await shot('under');
  await key('KeyC', false);
  await b.sleep(3000);
  await key('KeyW', true);
  await b.sleep(2500);
  await cam(4.2, 0.6);
  await shot('crawl');
  await key('KeyW', false);
  // on the sand behind the beach
  await b.eval(
    `(game.teleport(${spot.shoreX - 25}, undefined, ${spot.z}, -Math.PI / 2), 1)`,
  );
  await b.sleep(5000);
  await cam(3.6, 0.5);
  await shot('stand');
  await key('KeyC', true);
  await b.sleep(1500);
  await shot('crouch_idle');
  await key('KeyW', true);
  await b.sleep(1800);
  await shot('crouch_walk');
  await b.sleep(500);
  await shot('crouch_walk2');
  await key('KeyW', false);
  await key('KeyC', false);
  report.errors = b.errors.slice(0, 20);
  if (b.errors.length) console.log('CONSOLE ERRORS', b.errors.slice(0, 8));
});
fs.writeFileSync(`${OUT}/${TAG}_report.json`, JSON.stringify(report, null, 1));
console.log('done');
