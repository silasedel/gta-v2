#!/usr/bin/env node
// FSR A/B (Nov 19): one headless session on a Retina-like viewport (1512x945 CSS at 2x = 3024x1890 canvas), standing
// downtown. A = old (internal capped at 2240x1400, bilinear upscale by the grade pass), B = new (1920x1200 internal,
// FSR 1 EASU + RCAS). Prints frame / CPU / GPU ms per mode and saves a screenshot of each.
//   node tools/v2/perf/fsrab.mjs [--url http://127.0.0.1:5200] [--secs 12] [--at 407,-110]
import fs from 'node:fs';
import { withBrowser, GAME_READY, startGame } from '../browser.mjs';

const argv = process.argv.slice(2);
const o = {};
for (let i = 0; i < argv.length; i++) {
  if (argv[i].startsWith('--')) {
    const k = argv[i].slice(2);
    o[k] = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true;
  }
}
const BASE = o.url || 'http://127.0.0.1:5200';
const SECS = +(o.secs || 12);
const [AX, AZ] = String(o.at || '407,-110')
  .split(',')
  .map(Number);
const DIR = 'docs/v2/shots/perf/fsr';
fs.mkdirSync(DIR, { recursive: true });

await withBrowser({ width: 1512, height: 945, maxSeconds: 900 }, async (b) => {
  await b.send('Emulation.setDeviceMetricsOverride', {
    width: 1512,
    height: 945,
    deviceScaleFactor: 2,
    mobile: false,
  });
  await b.goto(BASE + '/?mute&benchpreset=high');
  await b.waitFor(GAME_READY + " && typeof game.teleport === 'function'", 900);
  await startGame(b);
  await b.eval(
    `(game.quality?.set?.('high', { manual: false }), game.teleport(${AX}, undefined, ${AZ}, 0.6), 1)`,
  );
  // Nov 20: wait out any arrival camera (the first A shot was taken under a skippable fly-in), then compare at the same
  // spot: A = old 2240x1400 bilinear, B = 1920x1200 + FSR, C = 1920x1200 bilinear (same cost as B, without FSR)
  await b.sleep(40000);
  await b
    .eval(`(game.cinema?.skip?.(), game.ui && (game.ui.cutscene = false), 1)`)
    .catch(() => 0);
  const modes = [
    ['A_old', 2240 * 1400, true],
    ['B_fsr', 1920 * 1200, false],
    ['C_bilinear', 1920 * 1200, true],
  ];
  const out = {};
  for (const [name, maxPx, fsrOff] of modes) {
    await b.eval(
      `(() => { const L = game.quality.current.look; L.maxPx = ${maxPx}; L.scaleMax = ${maxPx > 2.5e6 ? 0.75 : 0.67}; L.scaleMin = ${maxPx > 2.5e6 ? 0.75 : 0.6}; game.fsrOff = ${fsrOff}; return 1; })()`,
    );
    await b.sleep(3000);
    await b.eval(`(window.__ab = { n: 0, f: 0, c: 0, g: 0, gn: 0 }, 1)`);
    await b.eval(
      `(() => { const A = window.__ab; const tick = () => { const P = game.perf; A.n++; A.f += P.frameMs; A.c += P.cpuMs; const g = game.gpuFrameMs; if (g != null) { A.g += g; A.gn++; } if (!A.stop) requestAnimationFrame(tick); }; requestAnimationFrame(tick); return 1; })()`,
    );
    await b.sleep(SECS * 1000);
    const r = JSON.parse(
      await b.eval(
        `(() => { const A = window.__ab; A.stop = true; const sz = game.post.internalSize; return JSON.stringify({ frameMs: +(A.f / A.n).toFixed(2), cpuMs: +(A.c / A.n).toFixed(2), gpuMs: A.gn ? +(A.g / A.gn).toFixed(2) : null, internal: sz, scale: game.post.renderScale, fsr: !!game.post.fsr?.enabled, frames: A.n }); })()`,
      ),
    );
    out[name] = r;
    console.log(name, JSON.stringify(r));
    await b.screenshot(`${DIR}/${name}.png`);
  }
  fs.writeFileSync('docs/v2/reports/fsrab.json', JSON.stringify(out, null, 1));
});
