#!/usr/bin/env node
// Seat tips and cafe chair falls (Nov 23), one part per run (each well under 4 minutes):
//   --part tip   Café Colada: a light bump on one chair (slides), a hard hit on another (tips over, lies, sleeps)
//   --part cafe  a street cafe: someone sits on a chair, the chair is knocked over, they fall, get up and run
//   --part perf  idle cost, one session: ?seattip=0&cafefall=0 vs on (--onfirst: on first), draws and frame time over 4 s
//   node tools/v2/npcs/seattip-shots.mjs --part tip [--port 5232] [--tag r1] [--q "&extra=1"]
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
const PORT = opt.port || 5232;
const TAG = opt.tag || 'r1';
const PARTS = String(opt.part || 'tip').split(',');
const OUT = 'docs/v2/shots/falls_nov22';
fs.mkdirSync(OUT, { recursive: true });

function sheet(files, out) {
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
}

async function boot(b, q = '') {
  await b.goto(`http://127.0.0.1:${PORT}/?mute=1${opt.q || ''}${q}`);
  try {
    await b.waitFor(
      GAME_READY + " && typeof game.teleport === 'function'",
      230,
    );
  } catch (e) {
    console.log('not ready', b.errors.slice(0, 8));
    throw e;
  }
  await startGame(b);
  await b.eval('game.timeExternal = true; game.timeOfDay = 13; 1');
}

async function shots(b, name, n, every) {
  const files = [];
  for (let k = 0; k < n; k++) {
    const f = `${OUT}/${TAG}_${name}_${String(k).padStart(2, '0')}.jpg`;
    await b.screenshot(f, { format: 'jpeg', quality: 75 });
    files.push(f);
    await b.sleep(every);
  }
  sheet(files, `${OUT}/${TAG}_${name}.jpg`);
}

const COLADA = `game.interiors.list.find((x) => x.name === 'Café Colada' && !/robbery/.test(x.venue?.kind || ''))`;

await withBrowser({ width: 800, height: 600, maxSeconds: 290 }, async (b) => {
  if (PARTS.includes('perf')) {
    const order = opt.onfirst
      ? ['', '&seattip=0&cafefall=0']
      : ['&seattip=0&cafefall=0', ''];
    for (const q of order) {
      await boot(b, q);
      await b.eval(`(() => { const s = ${COLADA}; window.__s = s;
        game.teleport(s.center.x, s.baseY + 0.05, s.center.z, 0);
        game.cameraOverride = (dt, cam) => { cam.position.set(s.center.x, s.baseY + 2.0, s.center.z);
          cam.lookAt(s.center.x + 3, s.baseY + 0.5, s.center.z + 3); return true; }; return 1; })()`);
      await b.sleep(16000);
      const r =
        await b.eval(`(async () => { const dts = []; let last = performance.now(); const calls = [];
        await new Promise((res) => { const f = () => { const t = performance.now(); dts.push(t - last); last = t;
          calls.push(game.renderer.info.render.calls); if (dts.length < 240) requestAnimationFrame(f); else res(); };
          requestAnimationFrame(f); });
        dts.shift(); dts.sort((a, c) => a - c); const mean = dts.reduce((a, c) => a + c, 0) / dts.length;
        return { draws: Math.round(calls.reduce((a, c) => a + c, 0) / calls.length), ms: mean.toFixed(1),
          p95: dts[Math.floor(dts.length * 0.95)].toFixed(1), loose: __s.built?.loose?.length || 0,
          dynAwake: game.dynProps?.stats?.awake }; })()`);
      console.log(q || 'on', JSON.stringify(r));
    }
  }

  if (PARTS.includes('tip') || PARTS.includes('cafe')) await boot(b);
  if (PARTS.includes('tip')) {
    await b.eval(`(() => { const s = ${COLADA}; window.__s = s;
      game.teleport(s.center.x, s.baseY + 0.05, s.center.z, 0); return 1; })()`);
    let ok = false;
    for (let k = 0; k < 20 && !ok; k++) {
      await b.sleep(1500);
      ok = await b.eval(
        `!!(__s.built?.visible && __s.built.loose?.filter((it) => it.body).length >= 2)`,
      );
    }
    if (!ok) {
      console.log('no loose seats', b.errors.slice(0, 3));
      return;
    }
    // idle cost before anything is bumped: the Nov 22 camera, draws and frame time over 2 s, awake seat bodies
    await b.eval(`(() => { const s = __s; game.cameraOverride = (dt, cam) => { cam.position.set(s.center.x, s.baseY + 2.0, s.center.z);
      cam.lookAt(s.center.x + 3, s.baseY + 0.5, s.center.z + 3); return true; }; return 1; })()`);
    await b.sleep(6000);
    console.log(
      'idle',
      JSON.stringify(
        await b.eval(`(async () => { const dts = []; let last = performance.now(); const calls = [];
        await new Promise((res) => { const f = () => { const t = performance.now(); dts.push(t - last); last = t;
          calls.push(game.renderer.info.render.calls); if (dts.length < 120) requestAnimationFrame(f); else res(); };
          requestAnimationFrame(f); });
        dts.shift(); dts.sort((a, c) => a - c); const mean = dts.reduce((a, c) => a + c, 0) / dts.length;
        return { draws: Math.round(calls.reduce((a, c) => a + c, 0) / calls.length), ms: +mean.toFixed(1),
          awakeSeats: __s.built.loose.filter((it) => it.body && !it.body.isSleeping()).length,
          dynAwake: game.dynProps?.stats?.awake }; })()`),
      ),
    );
    // a dining chair nobody sits on with open floor ahead (the hard hit), clear to one side (the camera, side-on);
    // the light bump goes to another free seat
    const pick =
      await b.eval(`(() => { const R = game.RAPIER, W = game.world, y0 = __s.baseY + 0.5;
      const L = __s.built.loose.filter((it) => it.body);
      const sat = (it) => game.peds.list.some((p) => p.active && Math.hypot(p.pos.x - it.restW.x, p.pos.z - it.restW.z) < 0.6);
      const clear = (it, a, d) => !W.castRay(new R.Ray({ x: it.restW.x, y: y0, z: it.restW.z }, { x: Math.sin(a), y: 0, z: Math.cos(a) }),
        d, true, undefined, undefined, undefined, it.body);
      const free = L.filter((it) => !sat(it)).sort((a, c) => a.hy - c.hy);
      let best = null;
      for (const it of free) { for (let k = 0; k < 16 && !best; k++) { const a = (k / 16) * 6.283;
        if (clear(it, a, 2.0) && clear(it, a + 1.571, 2.4)) best = { it, a }; } if (best) break; }
      if (!best) return null;
      window.__hard = best.it; window.__dir = best.a; window.__light = free.find((it) => it !== best.it);
      const h = __hard.restW, a = best.a, cx = h.x + Math.sin(a) * 0.7 + Math.sin(a + 1.571) * 2.3, cz = h.z + Math.cos(a) * 0.7 + Math.cos(a + 1.571) * 2.3;
      game.teleport(h.x - Math.sin(a) * 2.5, __s.baseY + 0.05, h.z - Math.cos(a) * 2.5, 0);
      game.cameraOverride = (dt, cam) => { cam.position.set(cx, __s.baseY + 1.3, cz);
        cam.lookAt(h.x + Math.sin(a) * 0.7, __s.baseY + 0.3, h.z + Math.cos(a) * 0.7); cam.fov = 60; cam.updateProjectionMatrix(); return true; };
      return { n: L.length, hy: __hard.hy, mass: __hard.mass }; })()`);
    console.log('seats', JSON.stringify(pick));
    if (!pick) return;
    await b.sleep(1500);
    // light bump: 1.2 m/s (a walk) in a random direction; hard hit: 4.5 m/s (a run into it) onto the open floor, the
    // way the character controller shoves it
    await b.eval(`(() => { const push = (it, a, v) => { it.body.wakeUp();
        it.body.setLinvel({ x: Math.sin(a) * v, y: 0, z: Math.cos(a) * v }, true); };
      if (__light) push(__light, Math.random() * 6.28, 1.2); push(__hard, __dir, 4.5); return 1; })()`);
    await shots(b, 'tip', 12, 250);
    await b.sleep(4000);
    // frame the hard-hit chair where it came to rest, side-on
    await b.eval(`(() => { const t = __hard.body.translation(), y = __s.baseY, a = __dir + 1.571;
      game.cameraOverride = (dt, cam) => { cam.position.set(t.x + Math.sin(a) * 1.7, y + 1.2, t.z + Math.cos(a) * 1.7);
        cam.lookAt(t.x, y + 0.2, t.z); cam.fov = 60; cam.updateProjectionMatrix(); return true; }; return 1; })()`);
    await b.sleep(600);
    console.log(
      'after',
      JSON.stringify(
        await b.eval(`(() => { const up = (it) => { const r = it.body.rotation(); return +(1 - 2 * (r.x * r.x + r.z * r.z)).toFixed(2); };
        const one = (it) => ({ tipped: !!it.tipped, upY: up(it), sleeping: it.body.isSleeping(), y: +(it.body.translation().y - __s.baseY).toFixed(2),
          moved: +Math.hypot(it.body.translation().x - it.restW.x, it.body.translation().z - it.restW.z).toFixed(2) });
        return { hard: one(__hard), light: __light && one(__light), tips: game.interiors.looseStats?.tips }; })()`),
      ),
    );
    await b.screenshot(`${OUT}/${TAG}_tip_rest.jpg`, {
      format: 'jpeg',
      quality: 80,
    });
  }

  if (PARTS.includes('cafe')) {
    await b.eval('game.cameraOverride = null; 1');
    // the nearest street cafe chair with three chairs around it loaded
    const at = await b.eval(`(() => { const pp = game.player.position;
      const all = game.dynProps.near(pp.x, pp.z, 3000).filter((r) => (r.part === 'chair' || r.kind === 'chair') && r.dormant);
      all.sort((a, c) => Math.hypot(a.px - pp.x, a.pz - pp.z) - Math.hypot(c.px - pp.x, c.pz - pp.z));
      const r = all[0]; if (!r) return null; window.__rec = r;
      game.teleport(r.px + 4, r.py + 0.1, r.pz + 4, 0); return { x: r.px, z: r.pz, n: all.length }; })()`);
    console.log('chair', JSON.stringify(at));
    if (!at) {
      console.log('no cafe chair', b.errors.slice(0, 3));
      return;
    }
    await b.sleep(4000);
    const seated = await b.eval(`(() => { const r = __rec;
      const spot = game.peds._cafeChairs(game.player.position).find((s) => Math.hypot(s.pos.x - r.px, s.pos.z - r.pz) < 0.05);
      if (!spot) return 'no spot';
      const got = game.peds._seat(spot); window.__p = got && got[0]; if (!__p) return 'no ped';
      const h = spot.heading, sx = Math.cos(h), sz = -Math.sin(h);
      game.cameraOverride = (dt, cam) => { cam.position.set(r.px + sx * 2.6 + Math.sin(h) * 1.2, r.py + 1.5, r.pz + sz * 2.6 + Math.cos(h) * 1.2);
        cam.lookAt(r.px, r.py + 0.5, r.pz); cam.fov = 60; cam.updateProjectionMatrix(); return true; };
      return { state: __p.state, kind: r.kind, heading: +h.toFixed(2) }; })()`);
    console.log('seated', JSON.stringify(seated));
    if (typeof seated === 'string') return;
    await b.sleep(2500);
    // the player brushes the chair (it wakes), then it is knocked out sideways and over (a run into it)
    await b.eval(`(() => { const r = __rec, h = r.ry || 0; const sx = Math.cos(h), sz = -Math.sin(h);
      game.teleport(r.px - sx * 1.0, r.py + 0.1, r.pz - sz * 1.0, 0);
      window.__log = []; const t0 = performance.now();
      game.updaters.push(() => { const p = __p; const ph = p.rag ? 'ragdoll' : p.state;
        if (__log[__log.length - 1]?.endsWith(' ' + ph)) return; __log.push(((performance.now() - t0) / 1000).toFixed(2) + ' ' + ph); });
      return 1; })()`);
    await b.sleep(200);
    await b.eval(`(() => { const r = __rec, h = r.ry || 0; const sx = Math.cos(h), sz = -Math.sin(h);
      if (!r.body) return 'not awake'; r.body.setLinvel({ x: sx * 4, y: 0.5, z: sz * 4 }, true);
      r.body.setAngvel({ x: sz * 6, y: 0, z: -sx * 6 }, true); return 1; })()`);
    await shots(b, 'cafefall', 16, 350);
    console.log('timeline', JSON.stringify(await b.eval('window.__log')));
    console.log(
      'stats',
      JSON.stringify(await b.eval('game.dynProps.stats.seatFalls || 0')),
    );
  }
  console.log('errors', b.errors.length, b.errors.slice(0, 5));
});
