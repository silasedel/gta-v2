#!/usr/bin/env node
// Falls and landings (Nov 22): the player drops 3.2 m (captured hard landing), rolls out a forced medium landing,
// then drops 9 m (ragdoll, then the captured get-up). Frames into docs/v2/shots/falls_nov22/, a contact sheet per
// sequence, the phase timeline and console errors printed.
//   node tools/v2/player/falls-shots.mjs [--port 5293] [--tag r1] [--q "&falls=old"] [--mari]
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { withBrowser, GAME_READY, startGame } from '../browser.mjs';

const argv = process.argv.slice(2);
const opt = {};
for (let i = 0; i < argv.length; i++) {
  if (argv[i].startsWith('--')) {
    const k = argv[i].slice(2);
    opt[k] = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true;
  }
}
const PORT = opt.port || 5293;
const TAG = opt.tag || 'r1';
const OUT = 'docs/v2/shots/falls_nov22';
fs.mkdirSync(OUT, { recursive: true });

function sheet(files, out) {
  // 4 columns, half size
  try {
    execFileSync('python3', [
      '-c',
      `import sys
from PIL import Image
fs=sys.argv[2:]; ims=[Image.open(f) for f in fs]; w,h=ims[0].size; w//=2; h//=2
cols=4; rows=(len(ims)+cols-1)//cols
S=Image.new('RGB',(w*cols,h*rows))
for i,im in enumerate(ims): S.paste(im.resize((w,h)),((i%cols)*w,(i//cols)*h))
S.save(sys.argv[1],quality=80)`,
      out,
      ...files,
    ]);
    for (const f of files) fs.unlinkSync(f);
  } catch (e) {
    console.log('sheet failed', e.message);
  }
}

await withBrowser({ width: 800, height: 600, maxSeconds: 290 }, async (b) => {
  await b.goto(`http://127.0.0.1:${PORT}/?mute=1${opt.q || ''}`);
  await b.waitFor(GAME_READY + " && typeof game.teleport === 'function'", 200);
  await startGame(b);
  if (opt.mari) {
    await b.eval(
      `game.characters?.switchTo?.('mari', { instant: true }).then(() => 1)`,
    );
    await b.sleep(6000);
  }
  await b.eval(`(() => { game.timeExternal = true; game.timeOfDay = 12;
    const q = game.city.randomSidewalkPoint?.({ x: 520, y: 0, z: 260 }, 60) || { x: 520, z: 260 };
    window.__q = q; game.teleport(q.x, undefined, q.z, 0); return 1; })()`);
  await b.sleep(9000);
  // side camera on the player
  await b.eval(`(() => { const P = game.player;
    game.cameraOverride = (dt, cam) => { const t = P.position; cam.position.set(t.x + 4.2, t.y + 1.6, t.z + 1.2);
      cam.lookAt(t.x, t.y + 0.7, t.z); cam.fov = 50; cam.updateProjectionMatrix(); return true; };
    window.__ph = []; const pr = game.playerRagdoll; let last = null; const t0 = performance.now();
    game.updaters.push(() => { const ph = pr.phase + ':' + (game.playerCharacter.__face || ''); if (ph !== last) { last = ph; __ph.push(((performance.now() - t0) / 1000).toFixed(2) + ' ' + ph + ' hp' + Math.round(game.player.health)); } });
    return 1; })()`);
  async function drop(h, name, n, dt) {
    await b.eval(`(() => { const P = game.player; const gy = P.position.y;
      P.health = 100; P.body.setTranslation({ x: P.position.x, y: gy + ${h} + 0.95, z: P.position.z }, true); P.position.y = gy + ${h}; return 1; })()`);
    // until the landing / ragdoll starts
    for (let i = 0; i < 60; i++) {
      if (await b.eval('!!game.playerRagdoll.phase')) break;
      await b.sleep(50);
    }
    const files = [];
    for (let k = 0; k < n; k++) {
      const f = `${OUT}/${TAG}_${name}_${String(k).padStart(2, '0')}.jpg`;
      await b.screenshot(f, { format: 'jpeg', quality: 75 });
      files.push(f);
      await b.sleep(dt);
    }
    sheet(files, `${OUT}/${TAG}_${name}.jpg`);
  }
  await drop(3.2, 'land3m', 8, 150);
  await b.sleep(1500);
  // forced roll (a medium drop with speed)
  await b.eval(`game.playerRagdoll.landing(3.0, 'landRoll')`);
  {
    const files = [];
    for (let k = 0; k < 8; k++) {
      const f = `${OUT}/${TAG}_roll_${k}.jpg`;
      await b.screenshot(f, { format: 'jpeg', quality: 75 });
      files.push(f);
      await b.sleep(150);
    }
    sheet(files, `${OUT}/${TAG}_roll.jpg`);
  }
  await b.sleep(1500);
  await drop(9, 'fall9m', 20, 280);
  await b.sleep(1500);
  console.log('phases', JSON.stringify(await b.eval('window.__ph')));
  console.log(
    'stats',
    JSON.stringify(
      await b.eval(
        '({ gore: game.gore?.stats, rag: game.ragdoll?.stats?.() })',
      ),
    ),
  );
  console.log('errors', b.errors.length, b.errors.slice(0, 5));
});
