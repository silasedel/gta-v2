#!/usr/bin/env node
// Engine fire -> explosion proof (src/fx/carFire.v2.js, src/fx/explosion.js).
//   node tools/v2/explosions-shots.mjs [--out docs/v2/shots/explosions_nov20] [--tod 16.5] [--fuse 4.5] [--noperf]
// 1. Three sedans in a row on the street near spawn. The first one's engine catches fire (fixed 4.5 s fuse) and
//    blows; the other two go up in the chain. Recorded in fixed 1/30 s game steps (the page's rAF is driven by
//    the script), every frame saved for the clip; named shots: fire start, growing flames, explosion at
//    0 / 0.1 / 0.3 / 0.8 / 2 s and the wreck.
// 2. Night: one explosion's flash lighting the street.
// 3. Real time: frame cost of another 3-car chain (frame gaps, carFire + explosion CPU, programs compiled).
// V2 test browser only (one slot, < 10 min).
import fs from 'node:fs';
import path from 'node:path';
import { withBrowser, GAME_READY, startGame } from './browser.mjs';

const a = process.argv.slice(2),
  o = {};
for (let i = 0; i < a.length; i++) {
  if (a[i].startsWith('--')) {
    const k = a[i].slice(2);
    o[k] = a[i + 1] && !a[i + 1].startsWith('--') ? a[++i] : true;
  }
}
const OUT = path.resolve(o.out || 'docs/v2/shots/explosions_nov20');
const SEQ = path.join(OUT, 'seq');
fs.mkdirSync(SEQ, { recursive: true });
const FUSE = Number(o.fuse || 4.5);
const FPS = 30;

const HIDE = `(() => { game.timeExternal = true; game.timeOfDay = ${o.tod || 16.5};
  try { game.weather.set('clear', { instant: true }); game.weather.hold?.(); } catch (e) {}
  if (!window.__xCss) { window.__xCss = document.createElement('style');
    window.__xCss.textContent = 'body > *:not(canvas) { visibility: hidden !important; } #title, #ps-hud, #ps-hud * { display: none !important; }';
    document.head.appendChild(window.__xCss); } return true; })()`;

// the page's frames are driven from here: fixed steps (time control) or real time (perf)
const TIME_CONTROL = `(() => {
  if (window.__tc) return true;
  const tc = (window.__tc = { fake: performance.now(), step: 1000 / ${FPS}, budget: 0, real: false, q: [], frame: 0, gaps: [] });
  const realRAF = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (cb) => { tc.q.push(cb); return 1; };
  let lastReal = performance.now();
  function pump(now) {
    realRAF(pump);
    if (!tc.real && tc.budget <= 0) return;
    const q = tc.q;
    tc.q = [];
    if (tc.real) { tc.gaps.push(now - lastReal); tc.fake = now; }
    else { tc.fake += tc.step; tc.budget--; }
    lastReal = now;
    tc.frame++;
    for (const cb of q) cb(tc.fake);
  }
  realRAF(pump);
  return true; })()`;

// three cars on a lane, 5.6 m apart; a camera on the freer side
function setupJS(along) {
  return `(() => { const T = game.THREE, p = game.player.position;
  const h0 = game.player.heading || 0;
  // later runs reuse the first spot (known street, not the beach): the old wrecks are cleared first
  for (const v of window.__cars || []) { try { game.vehicles.remove(v); } catch (e) {} }
  const sp = window.__spot;
  const base = sp
    ? game.vehicles.spawn('sedan', new T.Vector3(sp.x, sp.y, sp.z), sp.h, { snap: false })
    : game.vehicles.spawn('sedan', new T.Vector3(p.x + Math.sin(h0) * ${along}, p.y, p.z + Math.cos(h0) * ${along}), h0, { snap: true });
  if (!base) return null;
  const bt = base.body.translation(), h = base.heading;
  window.__spot ||= { x: bt.x, y: bt.y, z: bt.z, h };
  const fx = Math.sin(h), fz = Math.cos(h);
  const cars = [base];
  for (let i = 1; i < 3; i++) {
    const x = bt.x + fx * 5.6 * i, z = bt.z + fz * 5.6 * i;
    const y = (game.city.groundHeightAt?.(x, z) ?? bt.y) + 0.7;
    const v = game.vehicles.spawn('sedan', new T.Vector3(x, y, z), h, { snap: false, color: [0x8a1c1c, 0x1f3f7a, 0xc8c8c8][i] });
    if (v) cars.push(v);
  }
  for (const v of cars) { v.ai = null; v.parked = true; v.removeDriver?.(); game.vehicles.removeDriver?.(v); }
  const mid = cars[1] ? cars[1].body.translation() : bt;
  // a camera on the road behind the row, a few meters toward the road side (trees are not colliders, so no
  // side ray test: the lane itself is the clear line of sight)
  let side = 1;
  for (const sg of [1, -1]) { const s = game.surfaceAt?.(mid.x + fz * sg * 4, mid.z - fx * sg * 4);
    if (/asph|road|street/i.test(String(s))) { side = sg; break; } }
  const nx = fz * side, nz = -fx * side, free = 0, D = 0;
  window.__eye = new T.Vector3(bt.x - fx * 10 + nx * 1.8, mid.y + 4.2, bt.z - fz * 10 + nz * 1.8);
  window.__look = new T.Vector3(mid.x, mid.y + 1.5, mid.z);
  game.cameraOverride = (dt, cam) => { cam.position.copy(window.__eye); cam.lookAt(window.__look); return true; };
  window.__cars = cars;
  // the player stands well back (the chain would kill them and the death camera would take over)
  game.teleport(bt.x - fx * 45, null, bt.z - fz * 45, h);
  window.__xf = -1;
  if (!window.__xHook) { window.__xHook = true; window.__xlog = [];
    game.on('vehicle:exploded', (e) => { window.__xlog.push({ frame: window.__tc ? window.__tc.frame : -1, t: game.clock.elapsed, id: window.__cars.indexOf(e.vehicle) }); });
    game.on('vehicle:fire', (e) => { window.__xlog.push({ fire: true, frame: window.__tc ? window.__tc.frame : -1, id: window.__cars.indexOf(e.vehicle), fuse: e.fuse }); }); }
  window.__xlog.length = 0;
  return { n: cars.length, free, D, at: [bt.x, bt.z] }; })()`;
}

await withBrowser({ width: 1280, height: 720, maxSeconds: 570 }, async (b) => {
  const t0 = Date.now();
  const log = (...m) =>
    console.log(((Date.now() - t0) / 1000).toFixed(0) + 's', ...m);
  await b.goto('http://127.0.0.1:5200/?mute=1');
  await b.waitFor(GAME_READY + ' && !!game.carFire', 420);
  await startGame(b);
  await b.eval(HIDE);
  log('ready', await b.eval('JSON.stringify(game.carFire.stats)'));
  for (let i = 0; i < 30; i++) {
    if ((await b.eval('(game.city?.streamer?.pending?.() ?? 0)')) < 3) break;
    await b.sleep(1000);
  }
  const progs0 = await b.eval('game.renderer.info.programs.length');

  let progs1 = progs0;
  if (!o.perfonly) {
    // ---------------------------------------------------------------- 1. the sequence (fixed steps)
    const s1 = await b.eval(setupJS(14));
    log('setup', JSON.stringify(s1));
    if (!s1) return;
    await b.sleep(3000);
    await b.eval(TIME_CONTROL);
    const advance = async (n) => {
      await b.eval(`(() => { window.__tc.budget = ${n}; return 1; })()`);
      for (let i = 0; i < 200; i++) {
        if ((await b.eval('window.__tc.budget')) <= 0) break;
        await b.sleep(15);
      }
    };
    await advance(4);
    await b.screenshot(path.join(OUT, 'x00_before.jpg'));
    await b.eval(
      `(() => { game.carFire.ignite(window.__cars[0], { fuse: ${FUSE} }); return 1; })()`,
    );
    const total = Math.round((FUSE + 6.5) * FPS);
    for (let i = 0; i < total; i++) {
      await advance(1);
      await b.screenshot(path.join(SEQ, `f${String(i).padStart(4, '0')}.jpg`), {
        quality: 88,
      });
      if (i % 60 === 0) log('frame', i, '/', total);
    }
    const xlog = JSON.parse(await b.eval('JSON.stringify(window.__xlog)'));
    log('events', JSON.stringify(xlog));
    progs1 = await b.eval('game.renderer.info.programs.length');
    const startFrame = xlog.find((e) => e.fire && e.id === 0)?.frame ?? 0;
    const boom = xlog.find((e) => !e.fire && e.id === 0)?.frame;
    // frame numbers are page frames; the sequence's file index = page frame - startFrame
    const pick = (name, idx) => {
      const src = path.join(
        SEQ,
        `f${String(Math.max(0, idx)).padStart(4, '0')}.jpg`,
      );
      if (fs.existsSync(src)) fs.copyFileSync(src, path.join(OUT, name));
    };
    const f0 = startFrame;
    pick('x01_fire_start_0.5s.jpg', Math.round(0.5 * FPS));
    pick('x02_flames_growing_2.5s.jpg', Math.round(2.5 * FPS));
    pick(
      'x03_flames_big_4.2s.jpg',
      Math.round(Math.min(FUSE - 0.2, 4.2) * FPS),
    );
    if (boom != null) {
      const e = boom - f0 - 1;
      pick('x10_explosion_0.0s.jpg', e);
      pick('x11_explosion_0.1s.jpg', e + 3);
      pick('x12_explosion_0.3s.jpg', e + 9);
      pick('x13_explosion_0.8s.jpg', e + 24);
      pick('x14_explosion_2.0s.jpg', e + 60);
      pick('x20_wreck_6s.jpg', total - 1);
    }
    log(
      'programs',
      progs0,
      '->',
      progs1,
      'stats',
      await b.eval('JSON.stringify(game.carFire.stats)'),
    );

    // ---------------------------------------------------------------- 2. night flash
    await b.eval(`(() => { game.timeOfDay = 21.5; return 1; })()`);
    await b.eval(`(() => { window.__tc.real = true; return 1; })()`);
    const s2 = await b.eval(setupJS(60));
    log('night setup', JSON.stringify(s2));
    await b.sleep(2500);
    await b.eval(
      `(() => { window.__tc.real = false; window.__tc.budget = 0; return 1; })()`,
    );
    await advance(2);
    await b.screenshot(path.join(OUT, 'x30_night_before.jpg'));
    await b.eval(
      `(() => { game.carFire.ignite(window.__cars[1], { fuse: 1.0 }); return 1; })()`,
    );
    for (let i = 0; i < 2.2 * FPS; i++) {
      await advance(1);
      const e = await b.eval(
        `(() => { const x = window.__xlog.find((q) => !q.fire); return x ? window.__tc.frame - x.frame : -1; })()`,
      );
      if (e === 0)
        await b.screenshot(path.join(OUT, 'x31_night_flash_0.0s.jpg'));
      if (e === 3) await b.screenshot(path.join(OUT, 'x32_night_0.1s.jpg'));
      if (e === 24) await b.screenshot(path.join(OUT, 'x33_night_0.8s.jpg'));
    }
  }
  // ---------------------------------------------------------------- 3. real-time cost of a 3-car chain
  if (!o.noperf && (Date.now() - t0) / 1000 < 430) {
    if (o.perfonly) {
      await b.eval(TIME_CONTROL);
    }
    await b.eval(
      `(() => { game.timeOfDay = ${o.tod || 16.5}; window.__tc.real = true; return 1; })()`,
    );
    const s3 = await b.eval(setupJS(o.perfonly ? 14 : 110));
    log('perf setup', JSON.stringify(s3));
    await b.sleep(3000);
    const sample = (secs) =>
      b.eval(
        `(async () => { const tc = window.__tc; tc.gaps.length = 0; let cf = 0, cfMax = 0, xs = 0, xMax = 0, n = 0, peak = 0;
        const end = performance.now() + ${secs} * 1000;
        while (performance.now() < end) { await new Promise((r) => setTimeout(r, 16));
          const c = game.carFire.stats.cpuMs, x = game.explosionFx.stats.cpuMs; cf += c; cfMax = Math.max(cfMax, c); xs += x; xMax = Math.max(xMax, x); n++;
          peak = Math.max(peak, game.explosionFx.stats.puffs); }
        const g = tc.gaps.slice(2).sort((a, b) => a - b), mean = g.reduce((a, b) => a + b, 0) / Math.max(1, g.length);
        return JSON.stringify({ frames: g.length, meanMs: +mean.toFixed(2), p95Ms: +(g[Math.floor(g.length * 0.95)] || 0).toFixed(2), maxMs: +(g[g.length - 1] || 0).toFixed(2),
          carFireCpuMeanMs: +(cf / Math.max(1, n)).toFixed(3), carFireCpuMaxMs: +cfMax.toFixed(3), fxCpuMeanMs: +(xs / Math.max(1, n)).toFixed(3), fxCpuMaxMs: +xMax.toFixed(3), puffPeak: peak }); })()`,
        60000,
      );
    const base = await sample(3);
    log('baseline', base);
    await b.eval(
      `(() => { window.__xlog.length = 0; game.carFire.ignite(window.__cars[0], { fuse: 1.5 }); return 1; })()`,
    );
    const chain = await sample(9);
    log(
      'lastExplodeMs',
      await b.eval(
        'JSON.stringify([game.carFire.stats.lastExplodeMs, game.carFire.stats.lastExplodeParts])',
      ),
    );
    log('chain', chain);
    const ev = await b.eval('JSON.stringify(window.__xlog)');
    log('chain events', ev);
    fs.writeFileSync(
      path.join(OUT, 'perf.json'),
      JSON.stringify(
        {
          baseline: JSON.parse(base),
          chain3: JSON.parse(chain),
          events: JSON.parse(ev),
          programsBeforeFirstExplosion: progs0,
          programsAfterSequence: progs1,
          note: 'headless test Chrome (SwiftShader-capable, nice 15): frame gaps are relative, CPU ms are the systems themselves',
        },
        null,
        2,
      ),
    );
  }
  if (b.errors.length) {
    console.log(
      'ERRORS',
      [...new Set(b.errors)]
        .filter((e) => !/favicon/.test(e))
        .slice(0, 10)
        .join('\n'),
    );
  }
});
