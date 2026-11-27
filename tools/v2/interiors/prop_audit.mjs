#!/usr/bin/env node
// Prop audit for the V2 shop interiors (src/world/interiors/types/*): builds every store type in the standalone preview
// (src/world/interiors/preview.html, 6 lot sizes each) and checks each fixture collider (ctx.solid after build.js
// `fixtureFrom`) against the room it stands in: how far it reaches past the walls' inner faces (party / back walls are
// outside the room, partitions are centered on the edge, the storefront's bulkhead inner face is 0.222 m inside the lot
// front). Prints the offenders and writes a JSON report.
//   node tools/v2/interiors/prop_audit.mjs [--types payday,pawn] [--out docs/v2/shots/interiors_nov21/prop_audit.json]
import fs from 'node:fs';
import { withBrowser } from '../browser.mjs';

const a = process.argv.slice(2);
const o = {};
for (let i = 0; i < a.length; i++) {
  if (a[i].startsWith('--'))
    o[a[i].slice(2)] = a[i + 1] && !a[i + 1].startsWith('--') ? a[++i] : true;
}
const OUT = o.out || 'docs/v2/shots/interiors_nov21/prop_audit.json';
const TOL = 0.015; // m

// page side: every built store's fixture colliders against its rooms
const AUDIT = `(() => {
  const TOL = ${TOL};
  const PART = 0.06; // half a partition (plan.T 0.12)
  const FRONT = 0.222; // storefront bulkhead inner face behind the lot front
  const out = [];
  for (const s of engine.list) {
    const b = s.built;
    if (!b) continue;
    const plan = b.plan;
    const lot = plan.lot;
    const cols = b.colliders.slice(b.ctx.fixtureFrom || 0);
    for (const c of cols) {
      const [cx, cy, cz, hx0, hy, hz0, yaw] = c;
      let hx = hx0;
      let hz = hz0;
      if (yaw) {
        const ca = Math.abs(Math.cos(yaw));
        const sa = Math.abs(Math.sin(yaw));
        hx = hx0 * ca + hz0 * sa;
        hz = hx0 * sa + hz0 * ca;
      }
      const y0 = cy - hy;
      const R = plan.rooms.find((r) => (r.level || 0) === 0 && cx >= r.x0 && cx <= r.x1 && cz >= r.z0 && cz <= r.z1 && y0 < 4);
      if (!R) continue;
      const shared = (edge) => (edge === 'x0' ? Math.abs(R.x0 - lot.x0) > 0.01 : edge === 'x1' ? Math.abs(R.x1 - lot.x1) > 0.01 : edge === 'z0' ? Math.abs(R.z0 - lot.z0) > 0.01 : Math.abs(R.z1 - lot.z1) > 0.01);
      const lim = {
        x0: R.x0 + (shared('x0') ? PART : 0),
        x1: R.x1 - (shared('x1') ? PART : 0),
        z0: R.z0 + (shared('z0') ? PART : 0),
        z1: R.z1 - (shared('z1') ? PART : FRONT),
      };
      // the storefront wall only counts up to the glazing's bulkhead height (stuff hung on the glass is fine)
      const pen = {
        x0: lim.x0 - (cx - hx),
        x1: cx + hx - lim.x1,
        z0: lim.z0 - (cz - hz),
        z1: !shared('z1') && y0 > 0.75 ? -1 : cz + hz - lim.z1,
      };
      for (const [k, v] of Object.entries(pen)) {
        if (v > TOL)
          out.push({ id: s.sf && s.sf.id, store: s.name, type: s.def?.type || s.type, W: +s.W.toFixed(2), D: +s.D.toFixed(2), room: R.id, side: k, pen: +v.toFixed(3),
            box: [cx - hx, y0, cz - hz, cx + hx, cy + hy, cz + hz].map((v) => +v.toFixed(2)) });
      }
    }
  }
  return JSON.stringify(out);
})()`;

const report = {};
await withBrowser({ width: 640, height: 360, maxSeconds: 900 }, async (b) => {
  await b.goto('http://127.0.0.1:5200/src/world/interiors/preview.html?hud=0');
  await b.waitFor('window.engine && window.game', 120);
  const all = JSON.parse(
    await b
      .eval(
        `(async () => { const R = await import('/src/world/interiors/registry.js'); return JSON.stringify(R.storeTypes().map((t) => t.type)); })()`,
      )
      .catch(() => '[]'),
  );
  const types = o.types ? o.types.split(',') : all;
  console.log('types', types.join(' '));
  for (const t of types) {
    await b.goto(
      `http://127.0.0.1:5200/src/world/interiors/preview.html?hud=0&type=${t}&n=6&view=top`,
    );
    await b.waitFor('window.engine && game.city', 60);
    // at most three interiors are active at once: stand at each lot in turn and audit it once it is built
    let ok = true;
    const res = [];
    for (let i = 0; i < 6; i++) {
      let built = false;
      for (let k = 0; k < 40 && !built; k++) {
        built = await b.eval(
          `(() => { const l = game.city.storefronts[${i}]; camera.position.set(l.x, 12, l.z + 2); const s = engine.list.find((q) => q.sf && q.sf.id === l.id); return !!(s && s.built && s.built.ready); })()`,
        );
        if (!built) await b.sleep(700);
      }
      if (!built) {
        ok = false;
        continue;
      }
      const id = await b.eval(`game.city.storefronts[${i}].id`);
      res.push(...JSON.parse(await b.eval(AUDIT)).filter((r) => r.id === id));
    }
    report[t] = { built: ok, hits: res };
    console.log(
      t,
      ok ? '' : '(not all built)',
      res.length
        ? res
            .map(
              (r) => `${r.W}x${r.D} ${r.room}.${r.side} +${r.pen} [${r.box}]`,
            )
            .join('\n   ')
        : 'clean',
    );
  }
  if (b.errors.length) console.log('CONSOLE ERRORS', b.errors.slice(0, 6));
});
fs.writeFileSync(OUT, JSON.stringify(report, null, 1));
console.log('report', OUT);
