#!/usr/bin/env node
// Knocked down and back up (Nov 21): a near person is knocked over backwards (non-lethal ragdoll, falls face up), then
// gets up; side-on frames every 0.4 s for 7 s. Then a hit reaction: the same person is hit twice (ped.hitNow), frames
// every 0.1 s. One page load per variant ('' = LayToIdle + captured hits, '&ualgetup=0&ualhits=0' = before).
//   node tools/v2/npcs/getup-shots.mjs --tag r1 [--variants "&ualgetup=0&ualhits=0,"]
import fs from 'node:fs';
import { withBrowser, GAME_READY, startGame } from '../browser.mjs';

const argv = process.argv.slice(2);
const opt = {};
for (let i = 0; i < argv.length; i++) {
  if (argv[i].startsWith('--')) {
    const k = argv[i].slice(2);
    opt[k] = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true;
  }
}
const TAG = opt.tag || 'r1';
const VARIANTS =
  opt.variants === true
    ? ['']
    : String(opt.variants ?? '&ualgetup=0&ualhits=0&ualknock=0,').split(',');
const OUT = 'docs/v2/shots/rig_nov20/getup';
fs.mkdirSync(OUT, { recursive: true });
await withBrowser(
  { width: 960, height: 720, maxSeconds: Number(opt.max ?? 580) },
  async (b) => {
    for (const q of VARIANTS) {
      const vn = q ? 'before' : 'after';
      await b.goto('http://127.0.0.1:5200/?mute=1' + q);
      await b.waitFor(
        GAME_READY + " && typeof game.teleport === 'function'",
        480,
      );
      await startGame(b);
      await b.eval(`(() => { game.timeExternal = true; game.timeOfDay = 12;
      const q = game.city.randomSidewalkPoint?.({ x: 520, y: 0, z: 260 }, 60) || { x: 520, z: 260 };
      game.teleport(q.x, undefined, q.z, 0); return 1; })()`);
      await b.sleep(16000);
      const id = await b.eval(`(() => { const pp = game.player.position;
      const L = game.peds.list.filter((p) => p.active && !p.dead && !p.venue && (p.state === 'walk' || p.state === 'talk' || p.state === 'lean') && p.char && p.pos.distanceTo(pp) < 70)
        .sort((a, c) => a.pos.distanceTo(pp) - c.pos.distanceTo(pp));
      if (!L.length) return null;
      const p = L[0]; window.__gp = p; p.pinned = 30;
      const h = p.heading ?? 0, back = { x: Math.sin(h), z: Math.cos(h) }; // (knockDown: this way falls on the back)
      game.cameraOverride = (dt, cam) => { const t = p.pos; cam.position.set(t.x + Math.cos(h) * 3.2, t.y + 1.3, t.z - Math.sin(h) * 3.2);
        cam.lookAt(t.x, t.y + 0.6, t.z); cam.fov = 50; cam.updateProjectionMatrix(); return true; };
      game.peds.knockDown(p, back, { lethal: false, speed: 1.6, getUp: [1.2, 1.6] });
      return p.id; })()`);
      console.log(vn, 'person', id);
      if (id === null) continue;
      for (let k = 0; k < 14; k++) {
        await b.screenshot(
          `${OUT}/${TAG}_${vn}_getup_${String(k).padStart(2, '0')}.jpg`,
          {
            format: 'jpeg',
            quality: 78,
          },
        );
        await b.sleep(400);
      }
      // a face-up get-up on demand (the fall above lands either way): the clip from its lying start
      await b.eval(
        `(() => { const p = window.__gp; p.state = 'gettingUp'; p.getUp = null; p.speed = 0; return 1; })()`,
      );
      await b.sleep(300);
      await b.eval(
        `(() => { const p = window.__gp; p.getUp = 'back'; p.getUpClock = 2.5; return 1; })()`,
      );
      for (let k = 0; k < 8; k++) {
        await b.screenshot(`${OUT}/${TAG}_${vn}_back_${k}.jpg`, {
          format: 'jpeg',
          quality: 78,
        });
        await b.sleep(250);
      }
      const st = await b.eval(
        '(window.__gp.state + ":" + (window.__gp.getUp || ""))',
      );
      console.log(vn, 'state after', st);
      await b.eval(
        '(window.__gp.state = "walk", window.__gp.speed = 0, window.__gp.hitNow = true, 1)',
      );
      for (let k = 0; k < 6; k++) {
        await b.screenshot(`${OUT}/${TAG}_${vn}_hit_${k}.jpg`, {
          format: 'jpeg',
          quality: 78,
        });
        await b.sleep(100);
      }
      // a strong blow (strength 0.7): the captured knockback onto the back, then the face-up get-up
      await b.sleep(2500);
      await b.eval(`(() => { const p = window.__gp; p.state = 'walk'; p.getUp = null; p.knockT = 0; p.health = 100;
      const h = p.heading ?? 0; game.peds.damage(p, 20, { x: -Math.sin(h), z: -Math.cos(h) }, 'melee', { strength: 0.7, npc: true });
      return p.state; })()`);
      for (let k = 0; k < 12; k++) {
        await b.screenshot(
          `${OUT}/${TAG}_${vn}_knock_${String(k).padStart(2, '0')}.jpg`,
          {
            format: 'jpeg',
            quality: 78,
          },
        );
        await b.sleep(250);
      }
      await b.eval('(game.cameraOverride = null, 1)');
    }
    const errs = [...new Set(b.errors)];
    console.log('console errors', errs.length, errs.slice(0, 5).join('\n'));
  },
);
