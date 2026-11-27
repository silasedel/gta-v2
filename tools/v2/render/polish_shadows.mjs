#!/usr/bin/env node
// Polish Nov 21 (user: "realistic shadows for everyone", stable palm shadows), one game session, A/B at run time:
//   1. Palm shadow stability: a camera on the ground shadow of a palm crown; the static sun shadow maps are forced to
//      re-render N times (as walking does every 0.3 - 0.4 s) and the frame-to-frame change inside the view is
//      measured, with swaying shadow casters (old: vegetation uVegShadowStill = 0) and with the crown at its mean sway
//      (new). Strong wind so the sway is large.
//   2. Contact shadows under the player's feet (src/render/contactShadows.v2.js): off / on, in the palm shade and at
//      dusk (no sun shadow at all).
//   node tools/v2/render/polish_shadows.mjs [--at 2560,640] [--out docs/v2/shots/polish_nov21] [--n 6]
// Report: <out>/shadows_report.json
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { withBrowser, GAME_READY, startGame } from '../browser.mjs';

const a = process.argv.slice(2);
const o = {};
for (let i = 0; i < a.length; i++) {
  if (!a[i].startsWith('--')) continue;
  const k = a[i].slice(2);
  o[k] = a[i + 1] && !a[i + 1].startsWith('--') ? a[++i] : true;
}
const OUT = o.out || 'docs/v2/shots/polish_nov21';
const [AX, AZ] = String(o.at || '2690,700')
  .split(',')
  .map(Number);
const N = +(o.n || 6);
fs.mkdirSync(OUT, { recursive: true });
const TMP = path.join(OUT, '_tmp');
fs.mkdirSync(TMP, { recursive: true });
const log = (...m) => console.log('[shadows]', ...m);
const report = {
  at: [AX, AZ],
  palm: null,
  stability: {},
  shots: [],
  errors: [],
};

// mean absolute pixel change between consecutive frames (0..255), and the share of pixels that changed by > 12
function frameDiff(files) {
  const py = `
import sys, json
from PIL import Image, ImageChops, ImageStat
fs = json.loads(sys.argv[1])
out = []
for a, b in zip(fs, fs[1:]):
    A = Image.open(a).convert('L'); B = Image.open(b).convert('L')
    d = ImageChops.difference(A, B)
    m = ImageStat.Stat(d).mean[0]
    h = d.histogram(); n = sum(h); big = sum(h[13:]) / n
    out.append([round(m, 3), round(big * 100, 3)])
print(json.dumps(out))
`;
  return JSON.parse(
    execFileSync('python3', ['-c', py, JSON.stringify(files)]).toString(),
  );
}
function sheet(files, labels, out, cols) {
  const py = `
import sys, json
from PIL import Image, ImageDraw
files, labels, out, cols = json.loads(sys.argv[1])
ims = [Image.open(f).convert('RGB') for f in files]
w, h = 800, 450
ims = [i.resize((w, h)) for i in ims]
rows = (len(ims) + cols - 1) // cols
S = Image.new('RGB', (w * cols, h * rows), (20, 20, 20))
d = ImageDraw.Draw(S)
for k, (im, lb) in enumerate(zip(ims, labels)):
    x, y = (k % cols) * w, (k // cols) * h
    S.paste(im, (x, y))
    d.rectangle([x, y, x + 7 * len(lb) + 12, y + 18], fill=(0, 0, 0))
    d.text((x + 6, y + 3), lb, fill=(255, 255, 255))
S.save(out, quality=90)
`;
  execFileSync('python3', [
    '-c',
    py,
    JSON.stringify([files, labels, out, cols]),
  ]);
}

await withBrowser({ width: 1280, height: 720, maxSeconds: 600 }, async (b) => {
  await b.goto('http://127.0.0.1:5200/?mute=1');
  await b.waitFor(GAME_READY + " && typeof game.teleport === 'function'", 400);
  await startGame(b);
  const ev = async (code) =>
    JSON.parse(
      await b.eval(
        `(async () => JSON.stringify((await (${code})) ?? null))()`,
        120000,
      ),
    );
  await ev(`(async () => {
      game.timeExternal = true; game.timeOfDay = 16.5;
      try { game.weather?.set?.('clear', { instant: true }); game.weather?.hold?.(true); } catch (e) {}
      game.wanted?.clear?.(); if (game.police) game.police.enabled = false;
      game.teleport(${AX}, undefined, ${AZ}, 0);
      return 1;
    })()`);
  await b.sleep(5000);
  for (let i = 0; i < 40; i++) {
    const q = await b.eval('(game.city?.streamer?.pending?.() ?? 0)');
    if (q < 3) break;
    await b.sleep(1000);
  }
  // the nearest street / beach palm to the spot (tile props), the player 2.5 m beside its trunk
  const palm = await ev(`(async () => {
      const P = [];
      game.scene.traverse((g) => {
        const t = g.userData?.tile;
        if (t?.props?.palm) for (const p of t.props.palm) P.push(p);
      });
      let best = null, bd = 1e9;
      const sd = game.env?.sunDir || { x: 0.5, y: 0.6, z: 0.3 };
      const hh = Math.sqrt(sd.x * sd.x + sd.z * sd.z) || 1;
      const inB = (x, z) => !!game.peds?._nav?.inBuilding?.(x, z);
      for (const p of P) {
        const d = (p.x - ${AX}) ** 2 + (p.z - ${AZ}) ** 2;
        if (d >= bd || game.city.isWater(p.x, p.z) || inB(p.x, p.z)) continue;
        // its crown shadow must land on open ground (not in a building, not on water)
        let open = true;
        for (let k = 2; k <= 22 && open; k += 4) {
          const x = p.x - (sd.x / hh) * k, z = p.z - (sd.z / hh) * k;
          if (inB(x, z) || game.city.isWater(x, z)) open = false;
        }
        if (open) { bd = d; best = p; }
      }
      if (!best) return null;
      return { x: best.x, z: best.z, s: best.s || 1, n: P.length, d: Math.sqrt(bd) };
    })()`);
  report.palm = palm;
  log('palm', palm);
  if (!palm) return;
  // sun direction -> where the crown's shadow lands (about 10 m up)
  const view = await ev(`(async () => {
      const sd = game.env?.sunDir || { x: 0.5, y: 0.6, z: 0.3 };
      const h = Math.sqrt(sd.x * sd.x + sd.z * sd.z) || 1;
      const L = Math.min(22, 10 * h / Math.max(0.15, sd.y));
      const sx = ${palm.x} - sd.x / h * L, sz = ${palm.z} - sd.z / h * L;
      // the player stands in the crown's shade
      game.teleport(sx + 0.6, undefined, sz + 0.6, Math.atan2(-sd.x, -sd.z));
      document.body.classList.add('st-cutscene');
      if (game.wind) { try { game.wind.speed = 9; } catch (e) {} }
      return { sx, sz, gy: game.city.groundHeightAt(sx, sz), sun: [sd.x, sd.y, sd.z], L };
    })()`);
  report.view = view;
  await b.sleep(4000);
  const V = await ev(`(async () => {
      const M = await import('/src/world/vegetation/materials.js');
      window.__vegU = M.vegUniforms;
      // strong wind for the sway
      const W = M.vegUniforms;
      window.__windHold = () => { W.uVegWindSpeed.value = 9; };
      game.updaters.push(function windHold() { window.__windHold && window.__windHold(); });
      return !!W.uVegShadowStill;
    })()`);
  log('veg uniforms', V);
  // ground camera over the shadow: 7 m up, 5 m back, looking down at the shadow center
  const camGround = `game.cameraOverride = (dt, cam) => {
        cam.position.set(${view.sx} + 3, ${view.gy} + 11, ${view.sz} + 3);
        cam.lookAt(${view.sx}, ${view.gy}, ${view.sz});
        cam.fov = 50; cam.updateProjectionMatrix();
        return true;
      }; game.playerCharacter?.setVisible?.(false); 1`;
  await b.eval(camGround);
  await b.sleep(1500);
  const forceStatic = `(() => {
      let n = 0;
      game.scene.traverse((l) => {
        if (l.isDirectionalLight && l.castShadow && l.shadow && l.shadow.autoUpdate === false) {
          l.shadow.needsUpdate = true; n++;
        }
      });
      if (game.renderer?.shadowMap) game.renderer.shadowMap.needsUpdate = true;
      return n;
    })()`;
  {
    const files = [];
    for (let i = 0; i < 4; i++) {
      await b.sleep(650);
      const f = path.join(TMP, `palm_noise_${i}.png`);
      await b.screenshot(f);
      files.push(f);
    }
    const d = frameDiff(files);
    report.stability.noiseNoRerender = {
      diffs: d,
      meanAbs: +(d.reduce((s, x) => s + x[0], 0) / d.length).toFixed(3),
      changedPct: +(d.reduce((s, x) => s + x[1], 0) / d.length).toFixed(3),
    };
    log('noise', JSON.stringify(report.stability.noiseNoRerender));
  }
  for (const [mode, still] of [
    ['old', 0],
    ['new', 1],
  ]) {
    await b.eval(`(window.__vegU.uVegShadowStill.value = ${still}, 1)`);
    const files = [];
    for (let i = 0; i < N; i++) {
      const lights = await b.eval(forceStatic);
      if (i === 0) log('static maps forced', lights);
      await b.sleep(650); // a different sway phase each time (old), TAA settles
      const f = path.join(TMP, `palm_${mode}_${i}.png`);
      await b.screenshot(f);
      files.push(f);
    }
    const d = frameDiff(files);
    report.stability[mode] = {
      diffs: d,
      meanAbs: +(d.reduce((s, x) => s + x[0], 0) / d.length).toFixed(3),
      changedPct: +(d.reduce((s, x) => s + x[1], 0) / d.length).toFixed(3),
    };
    log(mode, JSON.stringify(report.stability[mode]));
    const keep = path.join(
      OUT,
      `palm_shadow_${mode === 'old' ? 'before' : 'after'}.png`,
    );
    fs.copyFileSync(files[1], keep);
    report.shots.push(keep);
  }
  // a wider view of the palm and its shadow (after)
  await b.eval(`game.cameraOverride = (dt, cam) => {
        cam.position.set(${view.sx} + 9, ${view.gy} + 3.2, ${view.sz} + 11);
        cam.lookAt(${(palm.x + view.sx) / 2}, ${view.gy} + 2.5, ${(palm.z + view.sz) / 2});
        cam.fov = 55; cam.updateProjectionMatrix();
        return true;
      }; game.playerCharacter?.setVisible?.(true); 1`);
  await b.sleep(1500);
  const wide = path.join(OUT, 'palm_shadow_wide_after.png');
  await b.screenshot(wide);
  report.shots.push(wide);

  // contact shadows: the player's feet, in the shade and at dusk, off / on
  const feetCam = `game.cameraOverride = (dt, cam) => {
        const p = game.player.position;
        cam.position.set(p.x + 1.7, p.y + 0.75, p.z + 1.7);
        cam.lookAt(p.x, p.y + 0.35, p.z);
        cam.fov = 45; cam.updateProjectionMatrix();
        return true;
      }; 1`;
  await b.eval(feetCam);
  const cfiles = [];
  const clabels = [];
  for (const [when, hour] of [
    ['shade', 16.5],
    ['dusk', 19.9],
  ]) {
    await b.eval(`(game.timeOfDay = ${hour}, 1)`);
    await b.eval(forceStatic);
    await b.sleep(1200);
    for (const on of [false, true]) {
      await b.eval(
        `(game.contactShadows && (game.contactShadows.mesh.visible = ${on}), 1)`,
      );
      await b.sleep(900);
      const f = path.join(
        OUT,
        `contact_${when}_${on ? 'after' : 'before'}.png`,
      );
      await b.screenshot(f);
      cfiles.push(f);
      clabels.push(`contact shadow ${on ? 'on' : 'off'}, ${when} (${hour}h)`);
      report.shots.push(f);
    }
  }
  report.contact = await ev(
    'game.contactShadows ? game.contactShadows.stats : null',
  );
  sheet(cfiles, clabels, path.join(OUT, 'contact_sheet.jpg'), 2);
  sheet(
    [
      path.join(OUT, 'palm_shadow_before.png'),
      path.join(OUT, 'palm_shadow_after.png'),
    ],
    [
      `palm shadow, swaying casters (old): mean change ${report.stability.old.meanAbs} per re-render`,
      `palm shadow, crown at mean sway (new): mean change ${report.stability.new.meanAbs}`,
    ],
    path.join(OUT, 'palm_shadow_sheet.jpg'),
    2,
  );
  report.errors = [...new Set(b.errors)].slice(0, 8);
});
fs.writeFileSync(
  path.join(OUT, 'shadows_report.json'),
  JSON.stringify(report, null, 1),
);
console.log(
  JSON.stringify({
    stability: report.stability,
    contact: report.contact,
    errors: report.errors,
  }),
);
