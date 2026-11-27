#!/usr/bin/env node
// Before / after shots at fixed cameras (overnight 60 fps, Nov 22, Agent R). One browser session per variant (URL flags),
// the same cameras in each: downtown street with distance, the Keys road / bridge, the Everglades, downtown at night.
// Time of day is frozen; the camera is fixed (game.cameraOverride). Shots: docs/v2/shots/perf_nov22R/<cam>_<variant>.jpg,
// then a per-camera mean / p99 pixel difference between the variants (people and traffic move, so a few small spots
// always differ; a missing object or a lighting change shows as a large region).
//   node tools/v2/perf/rshots_nov22.mjs [--port 5271] [--variants "new:,old:&batchind=0&dynskip=0"] [--cams downtown,keys]
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { withBrowser, GAME_READY, startGame } from '../browser.mjs';

const argv = process.argv.slice(2);
const o = {};
for (let i = 0; i < argv.length; i++) {
  if (argv[i].startsWith('--')) {
    const next = argv[i + 1];
    o[argv[i].slice(2)] = next && !next.startsWith('--') ? argv[++i] : true;
  }
}
const port = o.port || 5271;
const OUT = o.out || 'docs/v2/shots/perf_nov22R';
fs.mkdirSync(OUT, { recursive: true });
// name, x, z, time of day, camera yaw (rad), eye height above ground, look distance
const CAMS = [
  ['downtown', 407, -110, 15, 0, 2.2, 120],
  ['downtown2', 407, -110, 15, Math.PI / 2, 2.2, 120],
  ['keys', -836, 5272, 12, 0, 3.0, 150],
  ['keys2', -836, 5272, 12, Math.PI, 3.0, 150],
  ['glades', -2300, -1000, 11, 0.6, 2.6, 120],
  ['night', 407, -110, 22, 0, 2.2, 120],
  // rooftops with distance (draw-merge job): 45 m up, looking across downtown (dishes, tanks, towers, far skyline)
  ['roofs', 407, -110, 15, 0.8, 45, 400],
  ['roofsnight', 407, -110, 22, 0.8, 45, 400],
].filter((c) => !o.cams || String(o.cams).split(',').includes(c[0]));
const VARIANTS = String(o.variants || 'new:,old:&batchind=0')
  .split(',')
  .map((v) => {
    const [name, ...q] = v.split(':');
    return { name, q: q.join(':') };
  });

for (const V of VARIANTS) {
  await withBrowser(
    { width: 1280, height: 720, maxSeconds: 900 },
    async (b) => {
      await b.goto(`http://127.0.0.1:${port}/?mute${V.q}`);
      await b.waitFor(GAME_READY, 600);
      await startGame(b);
      for (const [name, x, z, tod, yaw, eyeH, look] of CAMS) {
        await b.eval(`(() => {
        game.timeExternal = true;
        game.timeOfDay = ${tod};
        game.teleport(${x}, undefined, ${z}, ${yaw});
        return 1;
      })()`);
        await b.sleep(22000);
        await b.eval(`(() => {
        const T = game.THREE;
        const p = game.player.position;
        const fx = Math.sin(${yaw}), fz = Math.cos(${yaw});
        const gy = p.y;
        const eye = new T.Vector3(p.x - fx * 6, gy + ${eyeH}, p.z - fz * 6);
        const at = new T.Vector3(p.x + fx * ${look}, gy + 1.5, p.z + fz * ${look});
        game.player.script = { lock: true, fixed() {} };
        game.cameraOverride = (dt, cam) => {
          cam.position.copy(eye);
          cam.lookAt(at);
          if (cam.fov !== 60) { cam.fov = 60; cam.updateProjectionMatrix(); }
          return true;
        };
        game.timeOfDay = ${tod};
        return 1;
      })()`);
        await b.sleep(6000);
        await b.screenshot(`${OUT}/${name}_${V.name}.jpg`, {
          format: 'jpeg',
          quality: 92,
        });
        // draw counts at this camera (draw-merge job): main-camera draws, shadow-camera draws and the frame's total calls,
        // averaged over 30 frames
        const dc = await b.eval(`(async () => {
          const r = game.renderer;
          const orig = r.renderBufferDirect;
          let main = 0, other = 0, calls = 0, n = 0;
          r.renderBufferDirect = function (camera) {
            if (camera === game.camera) main++;
            else other++;
            return orig.apply(this, arguments);
          };
          await new Promise((res) => {
            const tick = () => { calls += r.info.render.calls; if (++n >= 30) res(); else requestAnimationFrame(tick); };
            requestAnimationFrame(tick);
          });
          r.renderBufferDirect = orig;
          return JSON.stringify({ main: +(main / n).toFixed(1), other: +(other / n).toFixed(1), calls: +(calls / n).toFixed(1), programs: r.info.programs.length });
        })()`);
        await b.eval(
          `(() => { game.cameraOverride = null; game.player.script = null; return 1; })()`,
        );
        console.log('shot', name, V.name, dc);
      }
      console.log(V.name, 'errors', b.errors.length, b.errors.slice(0, 5));
    },
  );
}
// pixel difference per camera between the first variant and each other one
if (VARIANTS.length > 1) {
  const py = `
import sys
from PIL import Image
import numpy as np
a = np.asarray(Image.open(sys.argv[1]).convert('RGB')).astype(np.int16)
b = np.asarray(Image.open(sys.argv[2]).convert('RGB')).astype(np.int16)
d = np.abs(a - b).max(axis=2)
print('mean %.2f p99 %d share>24 %.4f' % (d.mean(), np.percentile(d, 99), (d > 24).mean()))
Image.fromarray((np.clip(d * 4, 0, 255)).astype(np.uint8)).save(sys.argv[3])
`;
  for (const [name] of CAMS) {
    for (const V of VARIANTS.slice(1)) {
      const a = `${OUT}/${name}_${VARIANTS[0].name}.jpg`;
      const c = `${OUT}/${name}_${V.name}.jpg`;
      const r = execFileSync('python3', [
        '-c',
        py,
        a,
        c,
        `${OUT}/${name}_diff_${VARIANTS[0].name}_${V.name}.png`,
      ])
        .toString()
        .trim();
      console.log(name, VARIANTS[0].name, 'vs', V.name, r);
    }
  }
}
