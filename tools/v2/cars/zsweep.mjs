// Car flicker sweep (Nov 20, user: "weird glitching and triangle stuff ... layered looking"):
//   node tools/v2/cars/zsweep.mjs --tag before [--keys sedan1,suv2 | --from 0 --n 33] [--q "&foo=0"] [--shots 1]
// Each library car is parked on a curb next to the player. Per car:
//   1. geometry audit of the processed LOD0 / LOD1 meshes (zsweep.page.js): coplanar overlapping triangles per slot pair
//   2. the in-game z-fight scanner (game.zfight: re-renders with other near planes / depth funcs) at 5 m, 14 m and 38 m;
//      only pairs that touch this car are kept
//   3. optional shots (--shots 1): close 3/4 view, day
// Writes docs/v2/reports/cars-zsweep-<tag>.json and shots to docs/v2/shots/cars_nov20/<tag>/.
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
const TAG = o.tag || 'run';
const SHOTS = path.resolve('docs/v2/shots/cars_nov20', TAG);
const REP = path.resolve(
  `docs/v2/reports/cars-zsweep-${TAG}${o.part ? '-' + o.part : ''}.json`,
);
fs.mkdirSync(SHOTS, { recursive: true });
const ALL = fs
  .readdirSync('public/assets/vehicles/cars')
  .filter((f) => f.endsWith('.glb') && f !== 'covered1.glb')
  .map((f) => f.replace('.glb', ''))
  .sort();
let keys = o.keys ? String(o.keys).split(',') : ALL;
if (o.from != null) keys = keys.slice(+o.from, +o.from + +(o.n || 99));
const at = String(o.at || '407,-110')
  .split(',')
  .map(Number);

// camera views around the parked car: [name, offset in car frame (x left, y up, z forward)]
const VIEWS = [
  ['close', [3.2, 1.3, 4.0]],
  ['side', [9.5, 2.0, 2.0]],
  ['lod1', [22, 5, 30]],
];

const rep = { tag: TAG, q: o.q || '', cars: {} };

async function parkSpot(b) {
  return JSON.parse(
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
}

async function spawnCar(b, k, spot) {
  return b.eval(`(async () => {
    if (window.__zsV) { try { game.vehicles.remove(window.__zsV, { force: true }); } catch (e) {} }
    const v = (window.__zsV = await game.vehicles.spawnParked(${JSON.stringify(k)},
      { x: ${spot.x}, z: ${spot.z}, heading: ${spot.h}, wear: 0 }));
    if (!v) return 'none';
    v.mesh.traverse((m) => {
      if (m.isMesh && !m.name) {
        const mt = Array.isArray(m.material) ? m.material[0] : m.material;
        m.name = 'ZS_${k}:' + ((mt && mt.name) || (mt && mt.map ? 'tex' : 'mat'));
      }
    });
    return v.typeKey;
  })()`);
}

function audit(b) {
  return b.eval(`(() => {
    const v = window.__zsV, lod = v?.car?.lod;
    if (!lod) return JSON.stringify({ err: 'no lod' });
    const out = {};
    lod.levels.slice(0, 2).forEach((L, i) => {
      const r = window.__carLayers(L.object);
      out['lod' + i] = { tris: r.tris, buckets: r.buckets };
    });
    return JSON.stringify(out);
  })()`);
}

async function view(b, off) {
  await b.eval(`(() => {
    const T = game.THREE, off = new T.Vector3(${off});
    game.cameraOverride = (dt, cam) => {
      const v = window.__zsV;
      if (!v) return false;
      const m = v.mesh, e = off.clone().applyQuaternion(m.quaternion).add(m.position);
      cam.position.copy(e);
      cam.lookAt(m.position.x, m.position.y + 0.1, m.position.z);
      if (cam.fov !== 45) { cam.fov = 45; cam.updateProjectionMatrix(); }
      return true;
    };
    return 1;
  })()`);
}

async function scan(b, k) {
  const r = JSON.parse(
    await b.eval(
      `game.zfight({ scale: 0.5, overlay: false, minPx: 4, top: 60 }).then((x) => JSON.stringify(x))`,
    ),
  );
  const mine = (r.pairs || []).filter(
    (p) => p.a.includes('ZS_' + k) || p.b.includes('ZS_' + k),
  );
  const near = (r.pairs || []).filter((p) => !mine.includes(p)).slice(0, 6);
  return {
    flagged: r.flagged,
    self: r.self,
    car: mine.map((p) => ({ px: p.px, a: p.a, b: p.b })),
    other: near.map((p) => ({ px: p.px, a: p.a, b: p.b })),
  };
}

await withBrowser(
  { width: 1280, height: 720, maxSeconds: +(o.max || 880) },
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
    game.teleport(${at[0]}, undefined, ${at[1]}, 0);
    return 1;
  })()`);
    await b.eval(fs.readFileSync('tools/v2/cars/zsweep.page.js', 'utf8'));
    await b.sleep(10000);
    const spot = await parkSpot(b);
    // the player stands off to the side so he never covers the car
    await b.eval(
      `game.teleport(${spot.x} + 14 * Math.cos(${spot.h}), undefined, ${spot.z} - 14 * Math.sin(${spot.h}), 0)`,
    );
    for (const k of keys) {
      const t0 = Date.now();
      const got = await spawnCar(b, k, spot);
      if (got === 'none') {
        console.log(k, 'not spawned');
        continue;
      }
      await b.sleep(1500);
      const geo = JSON.parse(await audit(b));
      const views = {};
      for (const [vn, off] of VIEWS) {
        await view(b, off);
        await b.sleep(vn === 'close' ? 900 : 500);
        if (o.shots)
          await b.screenshot(path.join(SHOTS, `${k}_${vn}.jpg`), {
            quality: 85,
          });
        if (!o.noscan) views[vn] = await scan(b, k);
      }
      rep.cars[k] = { geo, views };
      const g0 = geo.lod0?.buckets || {};
      const top = Object.entries(g0)
        .sort((p, q) => q[1].cm2 - p[1].cm2)
        .slice(0, 3)
        .map(([n, B]) => `${n} ${B.cm2}cm2`)
        .join(', ');
      const px = VIEWS.map(
        ([vn]) => views[vn]?.car.reduce((s, p) => s + p.px, 0) ?? '-',
      ).join('/');
      console.log(
        `${k.padEnd(9)} px ${px.padEnd(14)} geo: ${top}  (${Date.now() - t0} ms)`,
      );
      fs.writeFileSync(REP, JSON.stringify(rep, null, 1));
    }
    if (b.errors.length) rep.errors = [...new Set(b.errors)].slice(0, 15);
    fs.writeFileSync(REP, JSON.stringify(rep, null, 1));
  },
);
