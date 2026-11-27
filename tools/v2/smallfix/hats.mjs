#!/usr/bin/env node
// Small fixes Nov 21, item 5b: caps and beanies on Mari (and Nico for reference). Wears each hat, takes front / side /
// back close-ups of the head and measures the worn hat in the head frame against the skull (half width, crown height,
// front-back depth), so "too big" is a number as well as a picture.
//   node tools/v2/smallfix/hats.mjs --tag before|after [--q "hatfit=0"] [--heroes mari,nico]
import fs from 'node:fs';
import { withBrowser, startGame } from '../browser.mjs';

const arg = (k, d) => {
  const i = process.argv.indexOf('--' + k);
  return i > 0 ? process.argv[i + 1] : d;
};
const TAG = arg('tag', 'probe');
const Q = arg('q', '');
const HEROES = arg('heroes', 'mari,nico').split(',');
const HATS = arg('hats', 'cap_navy_southline,beanie_gray').split(',');
const OUT = 'docs/v2/shots/smallfix_nov21';
fs.mkdirSync(OUT, { recursive: true });

// the worn hat's extents in the head frame (bone space, around the fit center) vs the skull's
const MEASURE = `(() => {
  const c = game.playerCharacter;
  const fit = game.headwear.fitOf(c);
  let hat = null;
  fit.bone.traverse((o) => { if (!hat && o.name === 'headwear-hat') hat = o; });
  if (!hat) return JSON.stringify({ error: 'no hat' });
  const ext = { r0: Infinity, r1: -Infinity, u0: Infinity, u1: -Infinity, f0: Infinity, f1: -Infinity };
  const v = { x: 0, y: 0, z: 0 };
  hat.traverse((o) => {
    if (!o.isMesh || !o.geometry?.attributes?.position) return;
    if (o.geometry.parameters && o.geometry.type === 'PlaneGeometry') return; // badge
    const p = o.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      v.x = p.getX(i) - fit.C.x; v.y = p.getY(i) - fit.C.y; v.z = p.getZ(i) - fit.C.z;
      // fit.C is in frame coords; the mesh is in bone space: project bone-space points on the frame axes
      const bx = p.getX(i), by = p.getY(i), bz = p.getZ(i);
      const r = bx * fit.R.x + by * fit.R.y + bz * fit.R.z - fit.C.x;
      const u = bx * fit.U.x + by * fit.U.y + bz * fit.U.z - fit.C.y;
      const f = bx * fit.F.x + by * fit.F.y + bz * fit.F.z - fit.C.z;
      ext.r0 = Math.min(ext.r0, r); ext.r1 = Math.max(ext.r1, r);
      ext.u0 = Math.min(ext.u0, u); ext.u1 = Math.max(ext.u1, u);
      if (u > 0) { ext.f0 = Math.min(ext.f0, f); ext.f1 = Math.max(ext.f1, f); }
    }
  });
  const s = fit.skull || null;
  const skull = s ? { half: s(Math.PI / 2, 0), top: s(0, Math.PI / 2 - 0.01), front: s(0, 0), back: s(Math.PI, 0) } : null;
  const hull = { half: fit.radius(Math.PI / 2, 0.2), top: fit.radius(0, Math.PI / 2 - 0.01), back: fit.radius(Math.PI, 0.4) };
  const k = 0.25 / fit.height; // -> "head meters"
  const n = (x) => +(x * k * 100).toFixed(1); // cm on a 25 cm head
  return JSON.stringify({
    hatHalfW: n((ext.r1 - ext.r0) / 2), hatTop: n(ext.u1), hatDepth: n(ext.f1 - ext.f0),
    skullHalfW: skull && n(skull.half), skullTop: skull && n(skull.top), skullDepth: skull && n(skull.front + skull.back),
    hullHalfW: n(hull.half), hullTop: n(hull.top), hullBack: n(hull.back),
    widthRatio: skull ? +(((ext.r1 - ext.r0) / 2) / skull.half).toFixed(3) : null,
    topRatio: skull ? +(ext.u1 / skull.top).toFixed(3) : null,
  });
})()`;

const rep = { tag: TAG, q: Q, heroes: {} };
await withBrowser({ width: 1280, height: 720, maxSeconds: 1200 }, async (b) => {
  await b.goto('http://127.0.0.1:5200/?mute=1' + (Q ? '&' + Q : ''));
  await startGame(b);
  await b.eval(
    '(() => { game.timeExternal = true; game.timeOfDay = 12; return 1; })()',
  );
  for (const hero of HEROES) {
    const R = (rep.heroes[hero] = {});
    const ok = await b.eval(
      `(async () => { const cur = game.playerCharacter?.hero || (game.playerCharacter?.isNico ? 'nico' : '');
        if (cur !== '${hero}') { try { return await game.characters.switchTo('${hero}', { instant: true }); } catch (e) { return String(e); } } return true; })()`,
      120000,
    );
    R.switched = ok;
    await b.sleep(5000);
    for (const id of HATS) {
      await b.eval(
        `(async () => { game.headwear.give('${id}'); game.headwear.wear('${id}'); return 1; })()`,
      );
      await b.sleep(2500);
      R[id] = JSON.parse(await b.eval(MEASURE));
      console.log(hero, id, JSON.stringify(R[id]));
      for (const [nm, az] of [
        ['front', 0.35],
        ['side', 1.57],
        ['back', 2.6],
      ]) {
        await b.eval(`(() => { const c = game.playerCharacter; const fit = game.headwear.fitOf(c);
          game.cameraOverride = (dt, cam) => {
            const head = new cam.position.constructor(); fit.bone.getWorldPosition(head);
            const fw = new cam.position.constructor(); c.root.getWorldDirection(fw); fw.y = 0; fw.normalize();
            const a = ${az}; const dx = fw.x * Math.cos(a) - fw.z * Math.sin(a), dz = fw.x * Math.sin(a) + fw.z * Math.cos(a);
            cam.position.set(head.x + dx * 0.95, head.y + 0.12, head.z + dz * 0.95); cam.lookAt(head.x, head.y + 0.08, head.z);
            return true; }; return 1; })()`);
        await b.sleep(1300);
        await b.screenshot(`${OUT}/hat_${hero}_${id}_${nm}_${TAG}.jpg`, {
          format: 'jpeg',
        });
      }
    }
    await b.eval('(() => { game.headwear.remove("hat"); return 1; })()');
  }
  rep.errors = [...new Set(b.errors)].slice(0, 20);
});
fs.writeFileSync(`${OUT}/hats_${TAG}.json`, JSON.stringify(rep, null, 1));
console.log('errors', rep.errors?.length);
