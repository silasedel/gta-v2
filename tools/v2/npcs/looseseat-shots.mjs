#!/usr/bin/env node
// Loose seats in the V2 interiors (Nov 22): at a cafe (Café Colada preferred), a seated guest's chair / stool body is
// shoved out from under them; frames every 0.3 s (fall, get-up, run), the ped state timeline, loose-seat stats, draw
// calls and console errors.
//   node tools/v2/npcs/looseseat-shots.mjs [--port 5293] [--tag r1] [--q "&looseseats=0"]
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

await withBrowser({ width: 800, height: 600, maxSeconds: 290 }, async (b) => {
  await b.goto(`http://127.0.0.1:${PORT}/?mute=1${opt.q || ''}`);
  await b.waitFor(GAME_READY + " && typeof game.teleport === 'function'", 200);
  await startGame(b);
  await b.eval('game.timeExternal = true; game.timeOfDay = 13; 1');
  const cands =
    await b.eval(`(() => { const L = game.interiors?.list || []; const pp = game.player.position;
    return L.map((s, i) => ({ i, name: s.name || '', kind: s.venue?.kind || s.type || '', d: Math.hypot(s.center.x - pp.x, s.center.z - pp.z) }))
      .filter((c) => /cafe|restaurant|bar/.test(c.kind) || /Colada/.test(c.name))
      .sort((a, c) => (/Colada/.test(c.name) - /Colada/.test(a.name)) || a.d - c.d).slice(0, 5); })()`);
  console.log(
    'candidates',
    JSON.stringify(cands.map((c) => c.name + ':' + c.kind)),
  );
  let found = null;
  for (const c of cands) {
    await b.eval(`(() => { const s = game.interiors.list[${c.i}]; window.__s = s;
      game.teleport(s.center.x, s.baseY + 0.05, s.center.z, 0); return 1; })()`);
    for (let k = 0; k < 14 && !found; k++) {
      await b.sleep(1500);
      found =
        await b.eval(`(() => { const s = __s, B = s.built; if (!B?.loose?.length || !B.body) return null;
        const seats = B.loose.filter((it) => it.body);
        for (const ped of game.peds.list) {
          if (!ped.active || ped.dead || ped.state !== 'bench') continue;
          const it = seats.find((q) => Math.hypot(q.restW.x - ped.pos.x, q.restW.z - ped.pos.z) < 0.5);
          if (it) { window.__p = ped; window.__it = it; return { name: s.name, seats: seats.length, draws: game.renderer?.info?.render?.calls }; }
        }
        return null; })()`);
    }
    console.log(
      'store',
      c.name,
      found ? JSON.stringify(found) : 'no seated guest on a loose seat',
    );
    if (found) break;
  }
  if (!found) {
    console.log('errors', b.errors.length, b.errors.slice(0, 5));
    return;
  }
  await b.eval(`(() => { const p = __p, it = __it, r = it.restW; const h = p.heading || 0;
    const sx = Math.cos(h), sz = -Math.sin(h);
    game.teleport(r.x + sx * 3.2, __s.baseY + 0.05, r.z + sz * 3.2, 0);
    game.cameraOverride = (dt, cam) => { const cx = __s.center.x - r.x, cz = __s.center.z - r.z, cl = Math.hypot(cx, cz) || 1; cam.position.set(r.x + (cx / cl) * 2.3, __s.baseY + 1.9, r.z + (cz / cl) * 2.3);
      cam.lookAt(r.x, __s.baseY + 0.5, r.z); cam.fov = 60; cam.updateProjectionMatrix(); return true; };
    return 1; })()`);
  await b.sleep(1500);
  if (opt.debug)
    console.log(
      'contacts',
      await b.eval(`(() => { const W = game.world, c = __it.body.collider(0), out = [];
        W.contactPairsWith(c, (o) => { const pb = o.parent(); const t = o.translation(); out.push((pb ? ['dyn','fixed','kp','kv'][pb.bodyType()] : 'none') + ' ' + o.shape.type + ' he' + JSON.stringify(o.halfExtents?.() || {}) + ' contact' + (() => { let d = 9; W.contactPair(c, o, (m) => { for (let i = 0; i < m.numContacts(); i++) d = Math.min(d, m.contactDist(i)); }); return d.toFixed(3); })() + ' @' + t.x.toFixed(1) + ',' + t.y.toFixed(1) + ',' + t.z.toFixed(1) + (game.peds.list.some((q) => q.collider === o) ? ' PED' : '')); });
        const t = __it.body.translation(); return JSON.stringify({ seat: [t.x.toFixed(1), t.y.toFixed(2), t.z.toFixed(1)], mass: __it.body.mass(), out }); })()`),
    );
  const files = [];
  const shot = async (n) => {
    const f = `${OUT}/${TAG}_loose_${String(n).padStart(2, '0')}.jpg`;
    await b.screenshot(f, { format: 'jpeg', quality: 75 });
    files.push(f);
  };
  await shot(0);
  // shove the seat out (a shoulder-charge): the first of four directions that gets it moving
  await b.eval(`(() => { const p = __p;
    window.__log = []; const t0 = performance.now();
    game.updaters.push(() => { const ph = p.state + (p.rag ? ':rag' : '') + (p.getUp ? ':' + p.getUp : '');
      if (__log[__log.length - 1]?.endsWith(' ' + ph)) return; __log.push(((performance.now() - t0) / 1000).toFixed(2) + ' ' + ph); });
    return 1; })()`);
  if (opt.debug)
    console.log(
      'probe',
      await b.eval(`(async () => { const B = __it.body, m = B.mass(); const t0 = B.translation(); const tri = []; game.world.intersectionsWithShape(t0, B.rotation(), B.collider(0).shape, (o) => { if (!o.parent()) tri.push(o.shape.type + (o.isSensor() ? "S" : "") + " sg" + o.solverGroups().toString(16) + " cg" + o.collisionGroups().toString(16)); return true; }); B.wakeUp(); B.applyImpulse({ x: 3 * m, y: 0, z: 0 }, true);
        const v0 = B.linvel().x; const out = ["v0 " + v0.toFixed(2), "tri " + tri.join(";")];
        for (let i = 0; i < 6; i++) { await new Promise((r) => setTimeout(r, 60)); const t = B.translation(), v = B.linvel(); out.push(t.x.toFixed(3) + '/' + v.x.toFixed(2)); }
        return out.join(' '); })()`),
    );
  let k0 = 1;
  for (const [dx, dz] of [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ]) {
    await b.eval(`(() => { const body = __it.body, m = body.mass(); body.wakeUp();
      body.applyImpulse({ x: ${dx} * 4 * m, y: 1.0 * m, z: ${dz} * 4 * m }, true); return 1; })()`);
    await b.sleep(300);
    await shot(k0++);
    const d = await b.eval(
      'Math.hypot(__it.body.translation().x - __it.restW.x, __it.body.translation().z - __it.restW.z)',
    );
    console.log('shove', dx, dz, d.toFixed(2));
    if (opt.debug)
      console.log(
        await b.eval(
          `(() => { const B = __it.body; const v = B.linvel(); return JSON.stringify({ type: B.bodyType(), en: B.isEnabled(), sleep: B.isSleeping(), v: [v.x, v.y, v.z].map((a) => a.toFixed(2)), lock: B.isTranslationLocked?.(), dom: B.dominanceGroup?.(), gs: B.gravityScale(), handle: B.handle, valid: game.world.getRigidBody(B.handle) === B || !!game.world.getRigidBody(B.handle) }); })()`,
        ),
      );
    if (d > 0.3) break;
  }
  for (let k = k0; k < 20; k++) {
    await b.sleep(300);
    await shot(k);
  }
  sheet(files, `${OUT}/${TAG}_looseseat.jpg`);
  console.log('timeline', JSON.stringify(await b.eval('window.__log')));
  console.log(
    'seat moved',
    await b.eval(
      'JSON.stringify({ moved: __it.moved, d: Math.hypot(__it.body.translation().x - __it.restW.x, __it.body.translation().z - __it.restW.z).toFixed(2), sleeping: __it.body.isSleeping(), ped: __p.state })',
    ),
  );
  console.log('errors', b.errors.length, b.errors.slice(0, 5));
});
