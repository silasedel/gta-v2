#!/usr/bin/env node
// Seat falls (Nov 22): inside a legacy interior with physics chairs, a seated guest's chair is shoved out from under
// them (an impulse on the chair body); frames every 0.3 s while they drop, lie, get up and leave.
//   node tools/v2/npcs/seatfall-shots.mjs [--port 5293] [--tag r1] [--q "&seatfall=0"]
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
  // candidate stores: legacy interiors, open, with patrons; nearest to the start first
  const cands =
    await b.eval(`(() => { const L = game.interiors?.legacy?.list || []; const pp = game.player.position;
    return L.filter((s) => s.open !== false && (s.def?.patrons || 0) > 0)
      .map((s, i) => ({ i: L.indexOf(s), type: s.type, d: Math.hypot(s.center.x - pp.x, s.center.z - pp.z) }))
      .sort((a, c) => a.d - c.d).slice(0, 40); })()`);
  console.log(
    'candidates',
    cands.length,
    cands
      .slice(0, 8)
      .map((c) => c.type)
      .join(','),
  );
  let found = null;
  for (const c of cands
    .filter((c) =>
      /diner|rest|cafe|bar|pizza|food|bistro|grill|deli|laund|salon|barber|bank|club/.test(
        c.type,
      ),
    )
    .slice(0, 6)) {
    await b.eval(`(() => { const s = game.interiors.legacy.list[${c.i}]; const w = s.toWorld(0, 0);
      game.teleport(w.x, s.baseY + 0.05, w.z, 0); return 1; })()`);
    for (let k = 0; k < 12 && !found; k++) {
      await b.sleep(1500);
      found =
        await b.eval(`(() => { const s = game.interiors.legacy.list[${c.i}]; const B = s.built;
        if (!B?.people) return null;
        const p = B.people.find((q) => q.sitting && q.seat && q.seat.prop != null && B.props[q.seat.prop]?.body?.isDynamic?.());
        if (!p) return null; window.__s = s; window.__p = p; return { type: s.type, n: B.people.length }; })()`);
    }
    console.log('store', c.type, found ? 'seated guest found' : 'none');
    if (found) break;
  }
  if (!found) {
    console.log('errors', b.errors.length, b.errors.slice(0, 5));
    return;
  }
  // camera from the side of the guest; the player out of the way
  await b.eval(`(() => { const s = __s, p = __p; const w = s.toWorld(p.x, p.z); const yaw = s.facing + p.heading;
    const sx = Math.cos(yaw), sz = -Math.sin(yaw);
    game.teleport(w.x + sx * 3.5, s.baseY + 0.05, w.z + sz * 3.5, 0);
    game.cameraOverride = (dt, cam) => { const r = p.char.root.position; const q = p.fallen?.rd ? p.char.getBone('Hips').getWorldPosition(cam.position.clone()) : r;
      cam.position.set(w.x - Math.sin(yaw) * 2.2 + sx * 1.2, s.baseY + 2.4, w.z - Math.cos(yaw) * 2.2 + sz * 1.2);
      cam.lookAt(w.x, s.baseY + 0.6, w.z); cam.fov = 55; cam.updateProjectionMatrix(); return true; };
    return 1; })()`);
  await b.sleep(1500);
  const files = [];
  const shot = async (n) => {
    const f = `${OUT}/${TAG}_seat_${String(n).padStart(2, '0')}.jpg`;
    await b.screenshot(f, { format: 'jpeg', quality: 75 });
    files.push(f);
  };
  await shot(0);
  // shove the chair out from under them (backwards and sideways), the way a shoulder-charge would
  await b.eval(`(() => { const s = __s, p = __p; const pr = s.built.props[p.seat.prop]; const yaw = s.facing + pr.ry;
    pr.body.wakeUp(); const m = pr.body.mass();
    pr.body.applyImpulse({ x: (-Math.sin(yaw) * 2.2 + Math.cos(yaw) * 1.2) * m, y: 0.5 * m, z: (-Math.cos(yaw) * 2.2 - Math.sin(yaw) * 1.2) * m }, true);
    window.__log = []; const t0 = performance.now();
    game.updaters.push(() => { const ph = p.fallen ? p.fallen.phase + ':' + (p.fallen.face || '') : (p.flee ? 'flee' : p.sitting ? 'sit' : 'other');
      if (__log[__log.length - 1]?.endsWith(ph)) return; __log.push(((performance.now() - t0) / 1000).toFixed(2) + ' ' + ph); });
    return 1; })()`);
  for (let k = 1; k < 20; k++) {
    await b.sleep(300);
    await shot(k);
  }
  sheet(files, `${OUT}/${TAG}_seatfall.jpg`);
  // melee blood rule: a light punch and a heavy body blow draw none; a heavy blow to the head squirts once
  console.log(
    'melee squirts',
    await b.eval(`(() => { const ped = game.peds.list.find((q) => q.active && !q.dead && q.char); if (!ped) return 'no ped';
      const pt = ped.pos.clone().setY(ped.pos.y + 1.6), n = new ped.pos.constructor(0, 0, 1);
      const before = game.gore.stats.sprays;
      game.emit('hit', { target: 'ped', object: ped, point: pt, normal: n, damage: 10, kind: 'punch', zone: 'head', strength: 0.45 });
      game.emit('hit', { target: 'ped', object: ped, point: pt, normal: n, damage: 18, kind: 'punch', zone: 'torso', strength: 1 });
      const mid = game.gore.stats.sprays;
      game.emit('hit', { target: 'ped', object: ped, point: pt, normal: n, damage: 24, kind: 'punch', zone: 'head', strength: 1 });
      return { light: mid - before, heavyHead: game.gore.stats.sprays - mid, squirts: game.gore.stats.meleeSquirts }; })()`),
  );
  console.log('timeline', JSON.stringify(await b.eval('window.__log')));
  console.log('errors', b.errors.length, b.errors.slice(0, 5));
});
