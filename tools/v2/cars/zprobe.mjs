// Car layer probe (Nov 20): what is under a screen pixel of a parked car, every layer.
//   node tools/v2/cars/zprobe.mjs --tag p1 --spec '[{"k":"truck9","off":[3.2,1.3,4.0],"px":[[480,267]],"fov":45}]'
//   [--q "&flag=0"] [--tod 12]
// For each entry: parks the car, puts the camera at `off` (car frame: x left, y up, z forward) looking at the car,
// screenshots it (docs/v2/shots/cars_nov20/<tag>/<k>_<i>.jpg) and ray-casts each pixel through every layer:
// mesh name / material / face normal / distance / triangle index, plus the slot geometry's attribute values there.
import fs from 'node:fs';
import path from 'node:path';
import { withBrowser, GAME_READY, startGame } from '../browser.mjs';

const a = process.argv.slice(2),
  o = {};
for (let i = 0; i < a.length; i++) {
  if (a[i].startsWith('--')) {
    const k = a[i].slice(2);
    o[k] = a[i + 1] && !a[i + 1].startsWith('--') ? a[++i] : true;
  }
}
const TAG = o.tag || 'probe';
const DIR = path.resolve('docs/v2/shots/cars_nov20', TAG);
fs.mkdirSync(DIR, { recursive: true });
const spec = JSON.parse(o.spec || fs.readFileSync(o.specFile, 'utf8'));
const W = +(o.w || 1280),
  H = +(o.h || 720);

await withBrowser(
  { width: W, height: H, maxSeconds: +(o.max || 600) },
  async (b) => {
    await b.goto('http://127.0.0.1:5200/?mute=1' + (o.q || ''));
    await b.waitFor(
      GAME_READY + " && typeof game.teleport === 'function'",
      480,
    );
    await startGame(b);
    await b.eval(`(() => {
    game.timeExternal = true;
    game.timeOfDay = ${+(o.tod || 12)};
    const st = document.createElement('style');
    st.textContent = 'body > *:not(canvas) { visibility: hidden !important; }';
    document.head.appendChild(st);
    game.teleport(${o.at || '407, undefined, -110'}, 0);
    return 1;
  })()`);
    await b.sleep(9000);
    const spot = JSON.parse(
      await b.eval(`(() => {
      const g = game.city.roadGraph, p = game.player.position;
      const r = g.nearestEdge ? g.nearestEdge(p.x, p.z) : null, e = r?.edge || r;
      if (!e || !e.pts) return JSON.stringify({ x: p.x + 4, z: p.z, h: 0 });
      const pts = e.pts, n = pts.length, i = Math.max(1, Math.min(n - 1, Math.floor(n / 2)));
      const A = pts[i - 1], B = pts[i];
      const ax = A.x ?? A[0], az = A.z ?? A[1], bx = B.x ?? B[0], bz = B.z ?? B[1];
      const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz) || 1, off = (e.width || 10) / 2 - 1.3;
      return JSON.stringify({ x: (ax + bx) / 2 - (dz / L) * off, z: (az + bz) / 2 + (dx / L) * off,
        h: Math.atan2(dx, dz) });
    })()`),
    );
    await b.eval(
      `game.teleport(${spot.x} + 14 * Math.cos(${spot.h}), undefined, ${spot.z} - 14 * Math.sin(${spot.h}), 0)`,
    );
    let last = null;
    for (let i = 0; i < spec.length; i++) {
      const s = spec[i];
      if (s.k !== last) {
        await b.eval(`(async () => {
        if (window.__zpV) { try { game.vehicles.remove(window.__zpV, { force: true }); } catch (e) {} }
        window.__zpV = await game.vehicles.spawnParked(${JSON.stringify(s.k)},
          { x: ${spot.x}, z: ${spot.z}, heading: ${spot.h}, wear: 0, color: ${s.color ?? 'undefined'} });
        return 1;
      })()`);
        last = s.k;
        await b.sleep(1500);
      }
      if (s.tod != null) await b.eval(`game.timeOfDay = ${s.tod}`);
      // optional page code before the shot (A/B a material setting): window.__zpV is the car
      if (s.js) await b.eval(`(() => { ${s.js}; return 1; })()`);
      await b.eval(`(() => {
      const T = game.THREE, off = new T.Vector3(${s.off}), look = new T.Vector3(${s.look || [0, 0.4, 0]});
      game.cameraOverride = (dt, cam) => {
        const m = window.__zpV.mesh;
        const e = off.clone().applyQuaternion(m.quaternion).add(m.position);
        const l = look.clone().applyQuaternion(m.quaternion).add(m.position);
        cam.position.copy(e);
        cam.lookAt(l);
        if (cam.fov !== ${s.fov || 45}) { cam.fov = ${s.fov || 45}; cam.updateProjectionMatrix(); }
        return true;
      };
      return 1;
    })()`);
      await b.sleep(s.wait || 1500);
      const file = path.join(DIR, `${s.k}_${s.name || i}.jpg`);
      await b.screenshot(file, { quality: 88 });
      // repeat shots of the same pose (TAA jitter / shadow shimmer show as differences between them)
      for (let r = 1; r < (s.rep || 1); r++) {
        await b.sleep(s.repMs || 120);
        await b.screenshot(file.replace('.jpg', `_r${r}.png`));
      }
      if (s.rep) await b.screenshot(file.replace('.jpg', '_r0.png'));
      // depth-precision flicker map: the same frame with other near planes (only depth quantization changes)
      if (s.nears) {
        for (const k of s.nears) {
          await b.eval(`(() => {
          const c = game.camera;
          c.userData.zpNear ??= c.near;
          c.near = c.userData.zpNear * ${k};
          c.updateProjectionMatrix();
          return 1;
        })()`);
          await b.sleep(400);
          await b.screenshot(file.replace('.jpg', `_n${k}.png`));
        }
        await b.eval(`(() => {
        const c = game.camera;
        c.near = c.userData.zpNear;
        delete c.userData.zpNear;
        c.updateProjectionMatrix();
        return 1;
      })()`);
      }
      const hits = JSON.parse(
        await b.eval(`(() => {
        const T = game.THREE, cam = game.camera, rc = new T.Raycaster(), out = [];
        cam.updateMatrixWorld(true);
        for (const [x, y] of ${JSON.stringify(s.px || [])}) {
          rc.setFromCamera(new T.Vector2((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1), cam);
          const hs = rc.intersectObject(window.__zpV.mesh, true).slice(0, 8);
          out.push({ px: [x, y], hits: hs.map((h) => {
            const m = Array.isArray(h.object.material) ? h.object.material[0] : h.object.material;
            const g = h.object.geometry, f = h.face, at = {};
            for (const nm of ['aWin', 'aLamp', 'aRM', 'color']) {
              const A = g.getAttribute(nm);
              if (A && f) at[nm] = [A.getX(f.a), A.itemSize > 1 ? A.getY(f.a) : null].map((v) => v == null ? v : +v.toFixed(3));
            }
            let lv = '', p = h.object;
            for (let k = 0; k < 3 && p; k++, p = p.parent) if (p.parent?.isLOD) lv = 'L' + p.parent.levels.findIndex((l) => l.object === p);
            return { d: +h.distance.toFixed(4), mat: (m && m.name) || m?.type, side: m?.side, lv,
              tri: h.faceIndex, n: f ? [f.normal.x, f.normal.y, f.normal.z].map((v) => +v.toFixed(2)) : null, at,
              ro: h.object.renderOrder, inst: !!h.object.isInstancedMesh };
          }) });
        }
        return JSON.stringify(out);
      })()`),
      );
      console.log(
        `== ${s.k} ${s.name || i} -> ${path.relative(process.cwd(), file)}`,
      );
      for (const h of hits) {
        console.log('  px', h.px.join(','));
        for (const x of h.hits) console.log('    ', JSON.stringify(x));
      }
    }
    const gs = await b.eval('JSON.stringify(globalThis.__carGlbStats || null)');
    if (gs !== 'null') fs.writeFileSync(path.join(DIR, 'glb_stats.json'), gs);
    const ls = await b.eval(
      'JSON.stringify(globalThis.__carLayerStats || null)',
    );
    if (ls !== 'null') fs.writeFileSync(path.join(DIR, 'layer_stats.json'), ls);
    if (b.errors.length)
      console.log('ERRORS', [...new Set(b.errors)].slice(0, 8));
  },
);
