#!/usr/bin/env node
// QA sweep (Nov 22): every V2 store type in the interiors preview, two cameras each (from the door looking in, and from
// the back looking toward the street), with console errors per type. No game boot.
//   PORT=5263 node tools/v2/interiors/qa_sweep.mjs [--types bar,pawn] [--set before] [--v 0]
import fs from 'node:fs';
import { withBrowser } from '../browser.mjs';

const args = process.argv.slice(2);
const opt = {};
for (let i = 0; i < args.length; i++) {
  if (args[i].startsWith('--')) {
    opt[args[i].slice(2)] =
      args[i + 1] && !args[i + 1].startsWith('--') ? args[++i] : true;
  }
}
const PORT = process.env.PORT || '5263';
const SET = opt.set || 'before';
const DIR = 'docs/v2/shots/qa_nov22/stores';
fs.mkdirSync(DIR, { recursive: true });

const ALL = [
  'gas-convenience',
  'grocery',
  'liquor',
  'gunshop',
  'boutique',
  'shoes',
  'barber',
  'pawn',
  'payday',
  'bar',
  'nightclub',
  'restaurant',
  'fastfood',
  'cafe',
  'lobby',
  'police',
];
const TYPES = opt.types ? String(opt.types).split(',') : ALL;
const report = {};

await withBrowser({ width: 1280, height: 720, maxSeconds: 235 }, async (b) => {
  for (const type of TYPES) {
    const errStart = b.errors.length;
    const [tname, kind] = type.split(':');
    const base = `http://127.0.0.1:${PORT}/src/world/interiors/preview.html?type=${tname}&n=1&t=14&hud=0&v=${opt.v || 0}${kind ? '&kind=' + kind : ''}`;
    const entry = { shots: [] };
    try {
      await b.goto(base);
      await b.waitFor('window.ready', 60);
      await new Promise((r) => setTimeout(r, 800));
      const out = `${DIR}/${SET}_${type.replace(':', '-')}_door.jpg`;
      await b.screenshot(out, { format: 'jpeg', quality: 70 });
      entry.shots.push(out);
      // reverse view: from the back of the sales room toward the street
      const info = await b.eval(
        `(() => { const s = engine.list[0]; const P = s.built.plan; const r = P.front?.room || P.rooms[0]; return { W: s.W, D: s.D, name: s.name, variant: s.profile.variant, verts: s.built.verts, lights: s.built.lights, room: [r.x0, r.z0, r.x1, r.z1], ox: s.lot?.x ?? 0 }; })()`,
      );
      entry.info = info;
      const [x0, z0, x1, z1] = info.room;
      const cx = (x0 + x1) / 2;
      await b.goto(
        `${base}&cam=${(cx + 0.6).toFixed(2)},1.65,${(z0 + 0.7).toFixed(2)}&look=${cx.toFixed(2)},1.2,${z1.toFixed(2)}`,
      );
      await b.waitFor('window.ready', 60);
      await new Promise((r) => setTimeout(r, 800));
      const out2 = `${DIR}/${SET}_${type.replace(':', '-')}_back.jpg`;
      await b.screenshot(out2, { format: 'jpeg', quality: 70 });
      entry.shots.push(out2);
    } catch (e) {
      entry.fail = String(e.message || e);
    }
    entry.errors = b.errors.slice(errStart);
    report[type] = entry;
    console.log(
      type,
      JSON.stringify(entry.info || entry.fail),
      'errors',
      entry.errors.length,
    );
  }
});
fs.writeFileSync(`${DIR}/${SET}_report.json`, JSON.stringify(report, null, 2));
