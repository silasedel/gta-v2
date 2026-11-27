// What stops Nico at a spot: every collider within a capsule-sized ball around (x, z) at knee, waist and head height
// (shape, size, where, who created it), the visible meshes there, and a screenshot from 4 m back.
//   node tools/v2/combat/probe.mjs --at x,z [--tag t]
import fs from 'node:fs';
import { withBrowser, GAME_READY, startGame } from '../browser.mjs';

const argv = process.argv.slice(2);
const o = {};
for (let i = 0; i < argv.length; i++) {
  if (argv[i].startsWith('--')) {
    const k = argv[i].slice(2);
    const next = argv[i + 1];
    if (next && !next.startsWith('--')) {
      o[k] = next;
      i++;
    } else {
      o[k] = true;
    }
  }
}
const [X, Z] = String(o.at).split(',').map(Number);
const TAG = o.tag || 'probe';

// records who created each collider (same hook as tools/v2/physics/phantoms.mjs)
const OWNER_HOOK = `(() => {
  const owners = new Map();
  window.__colOwners = owners;
  const where = () => String(new Error().stack || '').split('\\n').slice(3)
    .map((l) => l.match(/\\/(src\\/[^?:)]+)(?:\\?[^:)]*)?:(\\d+)/)).filter(Boolean)
    .slice(0, 2).map((m) => m[1].replace(/^src\\//, '') + ':' + m[2]).join(' < ');
  let value;
  Object.defineProperty(window, 'game', {
    configurable: true,
    get() { return value; },
    set(v) {
      value = v;
      const w = v && v.world;
      if (w && !w.__own) {
        w.__own = true;
        const c = w.createCollider.bind(w);
        w.createCollider = (d, p) => { const r = c(d, p); try { owners.set(r.handle, where()); } catch (e) {} return r; };
      }
    },
  });
})();`;

await withBrowser({ width: 1280, height: 720, maxSeconds: 470 }, async (b) => {
  await b.send('Page.addScriptToEvaluateOnNewDocument', { source: OWNER_HOOK });
  await b.goto('http://127.0.0.1:5200/?mute=1');
  await b.waitFor(GAME_READY + " && typeof game.teleport === 'function'", 400);
  await startGame(b);
  await b.eval(
    `(() => { game.teleport(${X - 4}, undefined, ${Z}, Math.PI / 2); return 1; })()`,
  );
  await b.sleep(6000);
  const res = await b.eval(`JSON.stringify((() => {
    const R = game.RAPIER, W = game.world, out = [];
    const y0 = game.city.groundHeightAt(${X}, ${Z});
    const seen = new Set();
    for (const up of [0.15, 0.3, 0.9, 1.5]) {
      W.intersectionsWithShape({ x: ${X}, y: y0 + up, z: ${Z} }, { x: 0, y: 0, z: 0, w: 1 }, new R.Ball(0.7), (c) => {
        if (seen.has(c.handle)) return true;
        seen.add(c.handle);
        const t = c.translation(), sh = c.shape;
        out.push({ up, type: sh.type, half: sh.halfExtents ? [sh.halfExtents.x, sh.halfExtents.y, sh.halfExtents.z].map((v) => +v.toFixed(2)) : undefined,
          radius: sh.radius, hh: sh.halfHeight, at: [+t.x.toFixed(2), +t.y.toFixed(2), +t.z.toFixed(2)], sensor: c.isSensor(),
          body: c.parent() ? (c.parent().isFixed() ? 'fixed' : c.parent().isKinematic() ? 'kinematic' : 'dynamic') : 'none',
          owner: window.__colOwners.get(c.handle) || '?' });
        return true;
      });
    }
    const T = game.THREE, rc = new T.Raycaster(), meshes = [];
    rc.camera = game.camera;
    for (let k = 0; k < 16; k++) {
      const a = k / 16 * Math.PI * 2;
      rc.set(new T.Vector3(${X} - Math.sin(a) * 2, y0 + 0.4, ${Z} - Math.cos(a) * 2), new T.Vector3(Math.sin(a), 0, Math.cos(a)));
      rc.far = 2.6;
      let h = null;
      try { h = rc.intersectObjects(game.scene.children, true).find((x) => x.object.visible && x.object.isMesh); } catch (e) { h = null; }
      if (h) meshes.push((h.object.name || '?') + '|' + (h.object.material?.name || '') + ' @' + h.distance.toFixed(2));
    }
    return { y0, colliders: out, meshes: [...new Set(meshes)] };
  })())`);
  console.log(res);
  fs.writeFileSync(`docs/v2/reports/combat-probe-${TAG}.json`, res);
  await b.eval(
    `(() => { game.cameraOverride = (dt, c) => { c.position.set(${X} - 4, game.city.groundHeightAt(${X}, ${Z}) + 1.6, ${Z} + 0.5); c.lookAt(${X}, game.city.groundHeightAt(${X}, ${Z}) + 0.4, ${Z}); return true; }; return 1; })()`,
  );
  await b.sleep(1500);
  await b.screenshot(`docs/v2/shots/combat_nov20/probe_${TAG}.png`);
});
