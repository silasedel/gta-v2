// License plate audit of every library car (the "car lineup"):
//   node tools/v2/cars/plates_audit.mjs [outdir] [key,key,...] [--night] [--port 5237]
// Loads the cars in groups of 8 in src/vehicles/glb/preview.html (real game materials), shoots each one's rear and front
// from a fixed close camera (2.6 m, plate height) and writes <outdir>/<key>_rear.jpg, <key>_front.jpg and report.json:
// per car the plate mounts from the manifest and the plate-channel faces (lamp channel 14) found at the nose and the tail.
// Contact sheet: python3 tools/v2/cars/plates_sheet.py <outdir> <out.jpg>
import fs from 'node:fs';
import path from 'node:path';
import { withBrowser } from '../browser.mjs';

const args = process.argv.slice(2);
const flags = new Set(args.filter((a) => a.startsWith('--')));
const pos = args.filter((a) => !a.startsWith('--') && !/^\d+$/.test(a));
const portIdx = args.indexOf('--port');
const port = portIdx >= 0 ? args[portIdx + 1] : '5237';
const night = flags.has('--night');
const out = path.resolve(pos[0] || 'docs/v2/shots/cars_nov22/plates');
fs.mkdirSync(out, { recursive: true });

const index = JSON.parse(
  fs.readFileSync('public/assets/vehicles/cars/index.json', 'utf8'),
);
// static props without wheels (covered1, the tarp-covered car; van2) are not drivable cars
const allKeys = Object.keys(index).filter(
  (k) => (index[k].wheels || []).length === 4,
);
const keys = pos[1] ? pos[1].split(',') : allKeys;
const views = flags.has('--rear') ? ['rear'] : ['rear', 'front'];

const report = {};
await withBrowser({ width: 640, height: 400, maxSeconds: 290 }, async (b) => {
  for (let g = 0; g < keys.length; g += 8) {
    const group = keys.slice(g, g + 8);
    const q = `cars=${group.join(',')}&rot=0&pack=2.6&lod=0&nobg&platestyle=${night ? '0&night' : '0'}`;
    await b.goto(`http://127.0.0.1:${port}/src/vehicles/glb/preview.html?${q}`);
    try {
      await b.waitFor('window.ready === true', 120);
    } catch (e) {
      console.log('TIMEOUT', group.join(','));
      continue;
    }
    const info = JSON.parse(
      await b.eval(`(async () => {
        const G = await import('/src/vehicles/glb/glbCar.js');
        const FL = await import('/src/vehicles/glb/fleet.js');
        const T = window.THREE;
        const res = [];
        for (const [i, { c, k }] of window.cars.entries()) {
          const rec = G.carModelRecord(FL.fileKey(k));
          const box = new T.Box3().setFromObject(c.lod.levels[0].object);
          let front = 0;
          let rear = 0;
          let plateMeshes = 0;
          c.lod.levels[0].object.traverse((m) => {
            if (m.material?.name === 'car-plate') plateMeshes++;
            const a = m.geometry?.getAttribute?.('aLamp');
            if (!a || m.material?.name === 'car-plate') return;
            const p = m.geometry.getAttribute('position');
            for (let j = 0; j < a.count; j++) {
              if (Math.round(a.getX(j)) !== 14) continue;
              if (p.getZ(j) > 0) front++;
              else rear++;
            }
          });
          res.push({
            i,
            k,
            plates: rec?.man?.plates || null,
            ch14: { front, rear },
            plateMeshes,
            mount: rec?._plateMount || null,
            minZ: box.min.z - c.root.position.z,
            maxZ: box.max.z - c.root.position.z,
            h: box.max.y,
          });
        }
        return JSON.stringify(res);
      })()`),
    );
    for (const it of info) {
      report[it.k] = it;
      for (const v of views) {
        const pl = v === 'rear' && it.mount ? it.mount : it.plates?.[v];
        const y = pl ? pl[1] : it.h * 0.4;
        await b.eval(`(() => {
          const { c } = window.cars[${it.i}];
          const p = c.root.position;
          const f = ${v === 'front' ? 1 : -1};
          const z = p.z + (f > 0 ? ${it.maxZ} : ${it.minZ});
          window.cam.position.set(p.x, ${y} + 0.35, z + f * 2.6);
          window.cam.lookAt(p.x, ${y}, z);
          window.cam.fov = 40;
          window.cam.updateProjectionMatrix();
          window.view('__none', -1);
          return 1;
        })()`);
        await b.eval(
          'new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))',
        );
        await b.screenshot(path.join(out, `${it.k}_${v}.jpg`), {
          format: 'jpeg',
          quality: 85,
        });
      }
      console.log(
        it.k,
        'mounts',
        JSON.stringify(it.plates),
        'ch14',
        JSON.stringify(it.ch14),
        'plate meshes',
        it.plateMeshes,
        'mount',
        JSON.stringify(it.mount),
      );
    }
  }
  const errs = [...new Set(b.errors)].filter((e) => !/favicon/.test(e));
  report.__errors = errs;
  if (errs.length) console.log('CONSOLE ERRORS', errs.slice(0, 8));
});
fs.writeFileSync(
  path.join(out, night ? 'report_night.json' : 'report.json'),
  JSON.stringify(report, null, 1),
);
