#!/usr/bin/env node
// Small fixes Nov 21, item 5a: the shoe store's name sign (types/shoes.js feature wall, Flagler St lot at 408, -15).
// Finds the built store, then films the sign wall from the middle of the shop and from the door.
//   node tools/v2/smallfix/shoesign.mjs --tag before|after [--q "shoesign=0"]
import fs from 'node:fs';
import { withBrowser, startGame } from '../browser.mjs';

const arg = (k, d) => {
  const i = process.argv.indexOf('--' + k);
  return i > 0 ? process.argv[i + 1] : d;
};
const TAG = arg('tag', 'probe');
const Q = arg('q', '');
const OUT = 'docs/v2/shots/smallfix_nov21';
fs.mkdirSync(OUT, { recursive: true });
const rep = { tag: TAG, q: Q };

await withBrowser({ width: 1280, height: 720, maxSeconds: 600 }, async (b) => {
  await b.goto('http://127.0.0.1:5200/?mute=1' + (Q ? '&' + Q : ''));
  await startGame(b);
  await b.eval(
    '(() => { game.timeExternal = true; game.timeOfDay = 20.5; return 1; })()',
  );
  await b.eval('(() => { game.teleport(404, undefined, -6, 0); return 1; })()');
  let info = null;
  for (let i = 0; i < 90 && !info; i++) {
    await b.sleep(1000);
    info = await b.eval(`(() => {
      const L = game.interiorsV2?.list || [];
      const s = L.filter((q) => (q.type || q.def?.type || q.kind) === 'shoes' || /shoe/i.test(q.type?.id || q.def?.id || ''))
        .sort((a, c) => Math.hypot(a.x - 408, a.z + 15) - Math.hypot(c.x - 408, c.z + 15))[0];
      if (!s || !s.built || (s.built.ready === false)) return null;
      // where the store stands: the entry's own x / z, else its storefront record, else its built group
      const g = s.built?.group || s.group || s.root;
      if (!Number.isFinite(s.x)) {
        s.x = s.sf?.x ?? s.sf?.pos?.x ?? g?.position?.x;
        s.z = s.sf?.z ?? s.sf?.pos?.z ?? g?.position?.z;
      }
      if (!Number.isFinite(s.facing)) s.facing = s.sf?.facing ?? s.sf?.heading ?? 0;
      window.__shoe = s;
      return JSON.stringify({ x: s.x, z: s.z, facing: s.facing, W: s.W, D: s.D, baseY: s.baseY, id: s.sf?.id,
        keys: Object.keys(s).slice(0, 30), sfKeys: Object.keys(s.sf || {}).slice(0, 30) });
    })()`);
  }
  rep.store = info ? JSON.parse(info) : null;
  console.log('store', info);
  if (!info) {
    rep.types = await b.eval(
      `JSON.stringify((game.interiorsV2?.list || []).slice(0, 12).map((q) => [q.sf?.id, q.type?.id || q.type || q.kind, Math.round(q.x), Math.round(q.z)]))`,
    );
    return;
  }
  // the neon name: the additive canvas plane with the most text, in the store's group
  const sign = await b.eval(`(async () => {
    const T = await import('/node_modules/.vite/deps/three.js');
    const s = window.__shoe; let best = null;
    game.scene.traverse((o) => {
      if (!o.isMesh || !o.material || o.material.blending !== T.AdditiveBlending || !o.material.map?.image?.width) return;
      const bb = new T.Box3().setFromObject(o); const c = bb.getCenter(new T.Vector3());
      const d = Math.hypot(c.x - s.x, c.z - s.z); if (d > 12) return;
      const sz = bb.getSize(new T.Vector3()); const w = Math.max(sz.x, sz.z);
      if (!best || w > best.w) best = { w, h: sz.y, c: [c.x, c.y, c.z] };
    });
    return JSON.stringify(best); })()`);
  rep.sign = JSON.parse(sign);
  console.log('sign', sign);
  if (!rep.sign) return;
  await b.eval(`(() => { const s = window.__shoe; const c = ${JSON.stringify(rep.sign.c)};
    game.teleport(c[0] + Math.sin(s.facing) * 3, undefined, c[2] + Math.cos(s.facing) * 3, s.facing + Math.PI); return 1; })()`);
  await b.sleep(4000);
  for (const [nm, dist, side, up] of [
    ['mid', 3.2, 0.6, -0.5],
    ['door', 6.5, -1.2, -0.7],
  ]) {
    await b.eval(`(() => { const s = window.__shoe; const c = ${JSON.stringify(rep.sign.c)};
      const fx = Math.sin(s.facing), fz = Math.cos(s.facing);
      game.cameraOverride = (dt, cam) => { cam.position.set(c[0] + fx * ${dist} + fz * ${side}, c[1] + ${up}, c[2] + fz * ${dist} - fx * ${side});
        cam.lookAt(c[0], c[1] - 0.25, c[2]); return true; }; return 1; })()`);
    await b.sleep(2000);
    await b.screenshot(`${OUT}/shoesign_${nm}_${TAG}.jpg`, { format: 'jpeg' });
  }
  rep.errors = [...new Set(b.errors)].slice(0, 20);
});
fs.writeFileSync(`${OUT}/shoesign_${TAG}.json`, JSON.stringify(rep, null, 1));
console.log(JSON.stringify(rep));
