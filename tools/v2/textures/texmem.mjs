#!/usr/bin/env node
// Texture memory + frame time at a few busy places (Nov 25, full-resolution texture pass).
// For each stop: unique textures drawn by the scene and their GPU size (compressed textures: the real transcoded
// mip bytes; others: RGBA8 plus a mip chain), renderer.info.memory, the janitor's GPU count, Chrome's GPU and
// renderer process footprint (vmmap), and rAF frame times over a few seconds.
//   node tools/v2/textures/texmem.mjs [--port 5217] [--set before] [--stops downtown,dock,glades,interior]
//       [--q "&ktx2drop=0"]
// Report: docs/v2/reports/texmem-<set>.json
import fs from 'node:fs';
import os from 'node:os';
import { execSync } from 'node:child_process';
import { withBrowser, GAME_READY, startGame } from '../browser.mjs';

const argv = process.argv.slice(2);
const o = {};
for (let i = 0; i < argv.length; i++) {
  if (argv[i].startsWith('--')) {
    const k = argv[i].slice(2);
    o[k] = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true;
  }
}
const PORT = o.port || 5217;
const SET = o.set || 'before';
const WAIT_S = +(o.wait || 25);
const STOPS = (o.stops || 'boot,downtown,dock,glades,interior').split(',');
const T_START = Date.now();

// this run's Chrome profile dir (the first ps-v2-chrome-* created after the script started)
let profName = null;
function myProfile() {
  if (profName) {
    return profName;
  }
  const dirs = fs
    .readdirSync(os.tmpdir())
    .filter((n) => n.startsWith('ps-v2-chrome-'))
    .map((n) => [n, fs.statSync(os.tmpdir() + '/' + n).birthtimeMs])
    .filter((x) => x[1] >= T_START - 2000)
    .sort((a, b) => a[1] - b[1]);
  profName = dirs[0] ? dirs[0][0] : null;
  return profName;
}

// physical footprint in MB of this run's GPU and renderer processes
function footprints() {
  const out = {};
  const prof = myProfile();
  if (!prof) {
    return out;
  }
  const ps = execSync('ps -axo pid,command', {
    encoding: 'utf8',
    maxBuffer: 32e6,
  });
  for (const line of ps.split('\n')) {
    if (!line.includes(prof)) {
      continue;
    }
    const ty = (line.match(/--type=(gpu-process|renderer)/) || [])[1];
    if (!ty || /--extension-process/.test(line)) {
      continue;
    }
    const pid = +line.trim().split(/\s+/)[0];
    try {
      const vm = execSync(
        `vmmap --summary ${pid} 2>/dev/null | grep -E 'Physical footprint:'`,
        { encoding: 'utf8' },
      );
      const f = vm.match(/Physical footprint:\s+([\d.]+)([GMK])/);
      if (f) {
        const scale = f[2] === 'G' ? 1024 : f[2] === 'K' ? 1 / 1024 : 1;
        const key = ty === 'gpu-process' ? 'gpu' : 'ren';
        out[key] = Math.max(out[key] || 0, Math.round(+f[1] * scale));
      }
    } catch (e) {
      /* process gone */
    }
  }
  return out;
}

// page side: every texture the scene's materials reference, with its GPU size
const CENSUS = `(() => {
  const seen = new Set();
  const big = [];
  let rgbaMB = 0;
  let compMB = 0;
  let nRgba = 0;
  let nComp = 0;
  function bytesOf(t) {
    if (t.userData && t.userData.gpuBytes) {
      return t.userData.gpuBytes;
    }
    if (t.isCompressedTexture && Array.isArray(t.mipmaps)) {
      let b = 0;
      for (const m of t.mipmaps) {
        b += m.data ? m.data.byteLength : 0;
      }
      return b;
    }
    const im = t.image;
    const w = (im && im.width) || 0;
    const h = (im && im.height) || 0;
    const d = (im && im.depth) || 1;
    if (t.isDataTexture || t.isDataArrayTexture || t.isData3DTexture) {
      return (im && im.data && im.data.byteLength) || w * h * d * 4;
    }
    return w * h * d * 4 * (t.generateMipmaps ? 4 / 3 : 1);
  }
  // only textures that are on the GPU right now (the janitor frees ones not drawn for a while)
  const props = game.renderer.properties;
  function onGpu(t) {
    return props.has(t) && !!props.get(t).__webglTexture;
  }
  let offMB = 0;
  function rootName(x) {
    let r = x;
    while (r.parent && r.parent !== game.scene) {
      r = r.parent;
    }
    return (r.name || r.type) + '/' + (x.name || x.type);
  }
  function visit(m, owner) {
    for (const k in m) {
      const t = m[k];
      if (!t || !t.isTexture || seen.has(t) || t.isRenderTargetTexture) {
        continue;
      }
      seen.add(t);
      if (!onGpu(t)) {
        offMB += bytesOf(t) / 1048576;
        continue;
      }
      const mb = bytesOf(t) / 1048576;
      if (t.isCompressedTexture) {
        compMB += mb;
        nComp++;
      } else {
        rgbaMB += mb;
        nRgba++;
      }
      if (mb >= 8) {
        const im = t.image || {};
        big.push([
          +mb.toFixed(1),
          k + ' ' + (im.width || 0) + 'x' + (im.height || 0) + ' ' + owner,
        ]);
      }
    }
  }
  // texture pixels still held on the CPU by textures on the GPU (compressed mips, bitmaps / canvases not dropped)
  function cpuTexBytes() {
    const out = { comp: 0, data: 0, bitmap: 0 };
    for (const t of seen) {
      const im = t.image;
      if (t.isCompressedTexture && Array.isArray(t.mipmaps)) {
        for (const m of t.mipmaps) {
          out.comp += m.data ? m.data.byteLength : 0;
        }
      } else if (im && im.data && im.data.byteLength) {
        out.data += im.data.byteLength;
      } else if (im && typeof ImageBitmap !== 'undefined' && im instanceof ImageBitmap) {
        out.bitmap += im.width * im.height * 4;
      }
    }
    for (const k in out) {
      out[k] = Math.round(out[k] / 1048576);
    }
    return out;
  }
  game.scene.traverse((x) => {
    const m = x.material;
    if (m) {
      const owner = rootName(x);
      (Array.isArray(m) ? m : [m]).forEach((mm) => visit(mm, owner));
    }
  });
  const ri = game.renderer.info;
  big.sort((a, b) => b[0] - a[0]);
  return JSON.stringify({
    texMB: Math.round(rgbaMB + compMB),
    rgbaMB: Math.round(rgbaMB),
    compMB: Math.round(compMB),
    nRgba,
    nComp,
    offGpuMB: Math.round(offMB),
    riTex: ri.memory.textures,
    calls: ri.render.calls,
    janitorGpu: game.texJanitor ? game.texJanitor.onGpu : null,
    ktx2Drop: game.ktx2Drop || null,
    texDrop: game.texDrop
      ? {
          droppedMB: Math.round(game.texDrop.droppedMB || 0),
          reloads: game.texDrop.reloads,
          thumbUploads: game.texDrop.thumbUploads,
        }
      : null,
    cpuTexMB: cpuTexBytes(),
    big: big.slice(0, 12),
  });
})()`;

// rAF frame times over a few seconds: average, 95th percentile, worst
const FRAMES = `new Promise((done) => {
  const dt = [];
  let last = performance.now();
  const t0 = last;
  function tick(now) {
    dt.push(now - last);
    last = now;
    if (now - t0 < 8000) {
      requestAnimationFrame(tick);
      return;
    }
    dt.sort((a, b) => a - b);
    const avg = dt.reduce((a, b) => a + b, 0) / dt.length;
    done(JSON.stringify({
      fps: +(1000 / avg).toFixed(1),
      avgMs: +avg.toFixed(1),
      p95Ms: +dt[Math.floor(dt.length * 0.95)].toFixed(1),
      maxMs: +dt[dt.length - 1].toFixed(1),
    }));
  }
  requestAnimationFrame(tick);
})`;

// keep the pause menu away (headless windows lose focus)
const UNPAUSE = `(() => {
  clearInterval(window.__unpause);
  window.__unpause = setInterval(() => {
    if (game.ui && game.ui.paused) {
      game.hud && game.hud.setPaused && game.hud.setPaused(false, false);
    }
  }, 150);
  return 1;
})()`;

// walk into the robbery block's grocery: outside its door, then forward through it
async function goInterior(b) {
  await b.eval(`(async () => {
    const B = await import('/src/story/sets/robberyBlock.js');
    const s = B.spot('shopDoorOut');
    game.teleport(s.x, undefined, s.z, s.heading);
    return 1;
  })()`);
  await b.sleep(9000);
  await b.eval(`(() => {
    const pp = game.player.position;
    const L = (game.interiorsV2 && game.interiorsV2.list || [])
      .filter((s) => s.sf && Number.isFinite(s.sf.x) && !s.failed)
      .sort((p, q) => Math.hypot(p.sf.x - pp.x, p.sf.z - pp.z) - Math.hypot(q.sf.x - pp.x, q.sf.z - pp.z));
    const s = L[0];
    window.__st = s;
    const w = s.toWorld(s.doorX ?? 0, s.D / 2 + 3, new game.camera.position.constructor());
    game.teleport(w.x, undefined, w.z, s.facing + Math.PI);
    game.cameraYaw = s.facing;
    return 1;
  })()`);
  for (let k = 0; k < 20; k++) {
    await b.sleep(1000);
    if (
      await b.eval('!!(__st.built && __st.built.ready && __st.built.visible)')
    ) {
      break;
    }
  }
  await b.key('KeyW', true);
  await b.sleep(4500);
  await b.key('KeyW', false);
}

// start the Key Largo dock mission (cast, boat and set) and wait for its first cutscene shot
async function goDock(b) {
  await b.eval('game.story.quitMission(); true');
  await b.eval("game.story.startMission('intro2.switchNico').then(() => true)");
  await b.waitFor('game.story.cutscenes.active', 240);
  await b.waitFor('(game.story.cutscenes.active?.shot ?? -1) >= 1', 400);
}

async function goStop(b, name) {
  if (name === 'boot') {
    return;
  }
  if (name === 'interior') {
    return goInterior(b);
  }
  if (name === 'dock') {
    return goDock(b);
  }
  const at = {
    downtown: [407, -110, 15],
    glades: [-2386, 2660, 11],
    keys: [-836, 5272, 11],
  }[name];
  await b.eval(
    `(game.setHour && game.setHour(${at[2]}), game.teleport(${at[0]}, undefined, ${at[1]}), 1)`,
  );
}

const rep = { set: SET, when: new Date().toISOString(), samples: [] };

await withBrowser({ width: 1280, height: 720, maxSeconds: 1500 }, async (b) => {
  await b.goto(`http://127.0.0.1:${PORT}/?mute${o.q || ''}`);
  await b.waitFor(GAME_READY + " && typeof game.teleport === 'function'", 600);
  await startGame(b);
  await b.eval(UNPAUSE);
  for (const name of STOPS) {
    await goStop(b, name);
    await b.sleep(WAIT_S * 1000);
    try {
      await b.send('HeapProfiler.collectGarbage');
    } catch (e) {
      /* optional */
    }
    const s = JSON.parse(await b.eval(CENSUS, 60000));
    const hu = (await b.send('Runtime.getHeapUsage')).result;
    s.v8MB = Math.round(hu.usedSize / 1048576);
    s.abMB = Math.round((hu.backingStorageSize || 0) / 1048576);
    s.frames = JSON.parse(await b.eval(FRAMES, 30000));
    s.fp = footprints();
    s.stop = name;
    rep.samples.push(s);
    console.log(
      `${name.padEnd(9)} tex ${s.texMB} MB (rgba ${s.rgbaMB} / comp ${s.compMB}, n ${s.nRgba}+${s.nComp}) ` +
        `riTex ${s.riTex} calls ${s.calls} jan ${s.janitorGpu} v8 ${s.v8MB} ab ${s.abMB} fp ${JSON.stringify(s.fp)} ` +
        `frames ${JSON.stringify(s.frames)}`,
    );
    console.log('   big', JSON.stringify(s.big.slice(0, 6)));
    console.log(
      '   heap (v8 + ArrayBuffers) MB',
      s.v8MB + s.abMB,
      'cpu texture MB',
      s.cpuTexMB,
    );
    console.log(
      '   ktx2Drop',
      JSON.stringify(s.ktx2Drop),
      'texDrop',
      JSON.stringify(s.texDrop),
    );
    if (o.shots) {
      await b.screenshot(`${o.shots}/${SET}_${name}.jpg`, {
        format: 'jpeg',
        quality: 80,
      });
    }
  }
  console.log('errors', b.errors.slice(0, 10));
});

fs.mkdirSync('docs/v2/reports', { recursive: true });
fs.writeFileSync(
  `docs/v2/reports/texmem-${SET}.json`,
  JSON.stringify(rep, null, 1),
);
