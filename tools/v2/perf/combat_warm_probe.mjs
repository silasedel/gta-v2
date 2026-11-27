#!/usr/bin/env node
// Combat first-use probe (Nov 25 crash: "renderer unresponsive" right after Nico got into the floatplane at the swamp
// camp and started shooting; QA found 2-8 s frames, mostly first-time shader compiles plus texture decodes).
// Starts intro2.swamp at its fight checkpoint, puts Nico in the floatplane (or keeps him on foot / in a car / in a boat
// with --mode), fires an automatic weapon at the camp for --fire seconds, and records, from the moment the game is
// ready:
//   - every frame time (requestAnimationFrame deltas): the longest, and counts over 50 / 100 / 250 / 1000 ms;
//   - every shader program created after the game was ready: when, its material name, its kind (shader id + a few key
//     parts) and the JS path that created it (in-frame draw = a synchronous compile, or a background compile);
//   - main-thread time inside createImageBitmap, texImage2D / texSubImage2D / compressedTexImage2D calls over 8 ms;
//   - renderer.info.programs before the fight, after boarding, and every --every seconds while firing.
//   node tools/v2/perf/combat_warm_probe.mjs --port 5220 [--fire 120] [--mode plane|foot|car|boat] [--tag before]
//   [--prod] (renderer.debug.checkShaderErrors off, as in the packaged app) [--q '&foo=1']
// Report: docs/v2/reports/combat-warm[-tag].json
import fs from 'node:fs';
import path from 'node:path';
import { withBrowser, GAME_READY, startGame } from '../browser.mjs';

const args = process.argv.slice(2);
const o = {};
for (let i = 0; i < args.length; i++) {
  if (!args[i].startsWith('--')) {
    continue;
  }
  const k = args[i].slice(2);
  o[k] = args[i + 1] && !args[i + 1].startsWith('--') ? args[++i] : true;
}
const PORT = o.port || 5220;
const FIRE = +(o.fire ?? 120);
const EVERY = +(o.every ?? 15);
const MODE = o.mode || 'plane';
const TAG = o.tag ? '-' + o.tag : '';
const REPORT = path.resolve(`docs/v2/reports/combat-warm${TAG}.json`);

// page-side recorders, installed before any game code runs
const RECORDERS = `(() => {
  const R = (window.__cw = {
    frames: { n: 0, max: 0, over50: 0, over100: 0, over250: 0, over1000: 0, long: [] },
    progs: [],
    slow: [],
    phase: 'boot',
    t0: 0,
  });
  let last = 0;
  const onFrame = (t) => {
    if (last && R.t0) {
      const d = t - last;
      const F = R.frames;
      F.n++;
      if (d > F.max) F.max = d;
      if (d > 50) F.over50++;
      if (d > 100) F.over100++;
      if (d > 250) F.over250++;
      if (d > 1000) F.over1000++;
      if (d > 100 && F.long.length < 200) {
        F.long.push({ ms: Math.round(d), t: Math.round((t - R.t0) / 100) / 10, phase: R.phase });
      }
    }
    last = t;
    requestAnimationFrame(onFrame);
  };
  requestAnimationFrame(onFrame);
  // a main-thread call that took long: where it came from
  const where = () =>
    (new Error().stack || '')
      .split('\\n')
      .slice(3, 9)
      .map((l) => l.trim().replace(/^at /, '').replace(/\\(?https?:\\/\\/[^/]+\\//, '(').replace(/\\?[^:)]*/, ''))
      .join(' < ');
  const timed = (owner, name, label) => {
    const f = owner && owner[name];
    if (typeof f !== 'function') return;
    owner[name] = function () {
      const t = performance.now();
      const r = f.apply(this, arguments);
      const ms = performance.now() - t;
      if (ms > 8 && R.t0 && R.slow.length < 300) {
        R.slow.push({ what: label, ms: Math.round(ms), t: Math.round((t - R.t0) / 100) / 10, phase: R.phase, at: where() });
      }
      return r;
    };
  };
  timed(window, 'createImageBitmap', 'createImageBitmap');
  for (const C of [window.WebGL2RenderingContext]) {
    if (!C) continue;
    for (const k of ['texImage2D', 'texSubImage2D', 'compressedTexImage2D', 'compressedTexSubImage2D', 'texImage3D', 'texSubImage3D', 'linkProgram', 'getProgramInfoLog', 'getShaderInfoLog', 'getProgramParameter', 'getUniformLocation']) {
      timed(C.prototype, k, k);
    }
  }
})();`;

// after the game is ready: every new shader program is logged with the path that created it
const PROG_HOOK = `(() => {
  const R = window.__cw;
  const progs = game.renderer.info.programs;
  const push0 = progs.push;
  // what is being drawn right now (outermost wrapper): names the owner of a program built inside a frame
  const rbd0 = game.renderer.renderBufferDirect;
  let cur = null;
  game.renderer.renderBufferDirect = function (camera, scene, geometry, material, object) {
    cur = { scene, material, object };
    try {
      return rbd0.apply(this, arguments);
    } finally {
      cur = null;
    }
  };
  const ownerOf = () => {
    if (!cur) return null;
    const m = cur.material;
    const o = cur.object;
    const chain = [];
    for (let q = o; q && chain.length < 5; q = q.parent) chain.push(q.name || q.type);
    return {
      mat: (m && (m.type + ' ' + (m.name || ''))) || '?',
      obj: chain.join(' < '),
      mainScene: cur.scene === game.scene,
      shadow: !cur.scene,
      frag: m && m.fragmentShader ? String(m.fragmentShader).replace(/\s+/g, ' ').slice(0, 160) : null,
    };
  };
  progs.push = function (...ps) {
    for (const p of ps) {
      if (!R.t0 || R.progs.length >= 600) continue;
      const stack = (new Error().stack || '').split('\\n');
      const path = stack
        .filter((l) => /src\\//.test(l))
        .slice(0, 4)
        .map((l) => l.trim().replace(/^at /, '').replace(/\\(?https?:\\/\\/[^/]+\\/src\\//, '(').replace(/\\?[^:)]*/, ''))
        .join(' < ');
      const inFrame = stack.some((l) => /renderBufferDirect|renderObject/.test(l));
      const key = String(p.cacheKey || '');
      // an in-frame program of a material that already had one: which program key parts changed
      let diff = null;
      if (inFrame) {
        const parts = key.split(',');
        let best = null;
        let bestN = 1e9;
        for (const q of progs) {
          if (q.name !== p.name || !q.cacheKey || q.cacheKey === key) continue;
          const qp = String(q.cacheKey).split(',');
          if (qp.length !== parts.length) continue;
          const d = [];
          for (let i = 0; i < parts.length; i++) {
            if (qp[i] !== parts[i]) d.push([i, qp[i].slice(0, 20), parts[i].slice(0, 20)]);
          }
          if (d.length < bestN) {
            bestN = d.length;
            best = d;
          }
        }
        diff = best ? best.slice(0, 6) : null;
      }
      R.progs.push({
        owner: inFrame ? ownerOf() : null,
        diff,
        t: Math.round((performance.now() - R.t0) / 100) / 10,
        phase: R.phase,
        name: String(p.name || '?').slice(0, 50),
        kind: key.split(',').slice(0, 2).join(',').slice(0, 40),
        tail: key.slice(-60),
        inFrame,
        at: path,
      });
    }
    return push0.apply(this, ps);
  };
  return progs.length;
})()`;

const COUNTS = `JSON.stringify({
  programs: game.renderer.info.programs.length,
  textures: game.renderer.info.memory.textures,
  geometries: game.renderer.info.memory.geometries,
  heapMB: Math.round(performance.memory.usedJSHeapSize / 1e6),
  maxms: Math.round(window.__cw.frames.max),
  over100: window.__cw.frames.over100,
  newProgs: window.__cw.progs.length,
  inPlane: !!(game.player.state.inVehicle),
  weapon: game.player.weapon,
  crewAlive: (() => {
    const crew = game.story.active && game.story.active.ctx.data.crew;
    return crew && crew.alive ? crew.alive().length : null;
  })(),
  gore: game.gore && game.gore.stats
    ? { wounds: game.gore.stats.wounds, patched: game.gore.stats.patched, warmed: game.gore.stats.warmed || 0 }
    : null,
  gate: game.shaderGate
    ? { queued: game.shaderGate.queued, variants: game.shaderGate.variants }
    : null,
  texDrop: game.texDrop
    ? { drops: game.texDrop.drops, reloads: game.texDrop.reloads, canvasDrops: game.texDrop.canvasDrops, combatSkips: game.texDrop.combatSkips || 0 }
    : null,
})`;

const report = {
  when: new Date().toISOString(),
  args: o,
  counts: [],
  crashed: false,
};
await withBrowser(
  { width: 1280, height: 720, maxSeconds: FIRE + 1100 },
  async (b) => {
    const T0 = Date.now();
    const lg = (m) =>
      console.log(`[${Math.round((Date.now() - T0) / 1000)}s] ${m}`);
    b.on((method) => {
      if (method === 'Inspector.targetCrashed') {
        report.crashed = true;
        lg('RENDERER CRASHED');
      }
    });
    await b.send('Inspector.enable').catch(() => null);
    await b.send('Page.addScriptToEvaluateOnNewDocument', {
      source: RECORDERS,
    });
    await b.goto(`http://127.0.0.1:${PORT}/?mute&intro=1` + (o.q || ''));
    await b.waitFor(GAME_READY, 900);
    report.bootPrograms = await b.eval('game.renderer.info.programs.length');
    report.warmup = await b.eval('JSON.stringify(game.warmup || null)');
    report.combatWarm = await b.eval('JSON.stringify(game.combatWarm || null)');
    if (o.prod) {
      await b.eval('(game.renderer.debug.checkShaderErrors = false, 1)');
    }
    await b.eval(PROG_HOOK);
    await b.eval(
      '(window.__cw.t0 = performance.now(), window.__cw.phase = "title", 1)',
    );
    await startGame(b);
    lg('game started, programs ' + report.bootPrograms);
    await b.eval('(window.__cw.phase = "story", 1)');
    await b.eval(`(async () => {
    game.story.quitMission();
    game.story.state.reset();
    for (const id of game.story.intro) {
      if (id === 'intro2.swamp') break;
      await game.story.skipMission(id, { save: false, teleport: false });
    }
    for (let k = 0; k < 120; k++) {
      const r = game.story.active;
      if (r && r.def.id === 'intro2.swamp') break;
      const cs = game.story.cutscenes.active;
      if (cs) cs.skipped = true;
      if (r) game.story.quitMission();
      game.story.runner.start('intro2.swamp', { checkpoint: 4, from: 'play' });
      await new Promise((res) => setTimeout(res, 500));
    }
    return 1;
  })()`);
    await b.waitFor(
      `game.story.active && game.story.active.index === 4 && !game.story.active.starting && !game.story.cutscenes.active`,
      600,
    );
    lg('at the fight checkpoint');
    // the camp is alerted at this checkpoint and opens fire at once: Nico is kept alive (health refilled) so the fight
    // goes on, and everything from here on counts as the fight
    await b.eval(`(window.__god = setInterval(() => {
      game.player.health = 100;
    }, 50), 1)`);
    const count = async (phase) => {
      try {
        const c = JSON.parse(await b.eval(COUNTS, 90000));
        c.phase = phase;
        c.t = Math.round((Date.now() - T0) / 1000);
        report.counts.push(c);
        lg(JSON.stringify(c));
        return c;
      } catch (e) {
        lg('count failed ' + e);
        report.counts.push({ phase, failed: String(e) });
        return null;
      }
    };
    await count('settled');
    // reset the long-frame stats: from here on is what the fight costs
    await b.eval(`(() => {
    const F = window.__cw.frames;
    window.__cw.settleFrames = JSON.parse(JSON.stringify(F));
    F.n = F.max = F.over50 = F.over100 = F.over250 = F.over1000 = 0;
    F.long.length = 0;
    window.__cw.phase = 'board';
    return 1;
  })()`);
    // the user ran for the plane while the camp shot at him
    await b.sleep(5000);
    const board = await b.eval(`(() => {
    const r = game.story.active;
    const P = game.player;
    const mode = ${JSON.stringify(MODE)};
    if (mode === 'plane') {
      const plane = r.ctx.h.plane;
      if (!plane) return 'no plane';
      const p = plane.mesh ? plane.mesh.position : plane.position;
      game.teleport(p.x + 2, null, p.z, P.heading);
      game.enterVehicle(plane);
    } else if (mode === 'car' || mode === 'boat') {
      let best = null;
      let bd = 1e9;
      for (const v of game.vehicles.list || []) {
        if (!v || v.disabled || !!v.isBoat !== (mode === 'boat')) continue;
        const t = v.body && v.body.translation();
        if (!t) continue;
        const d = Math.hypot(t.x - P.position.x, t.z - P.position.z);
        if (d < bd) { bd = d; best = v; }
      }
      if (!best) return 'no ' + mode;
      const t = best.body.translation();
      game.teleport(t.x + 2, null, t.z, P.heading);
      game.enterVehicle(best);
    }
    game.weapons.give('microsmg', 9999);
    game.weapons.select('microsmg');
    return 'ok ' + mode + ' ' + P.state.inVehicle;
  })()`);
    lg('board: ' + board);
    report.board = board;
    await b.sleep(3000);
    await count('boarded');
    await b.eval(`(() => {
    window.__cw.phase = 'fire';
    game.combatInput.aim = true;
    game.combatInput.fire = true;
    // the camera looks from just behind Nico at the nearest gang member still standing (the camp fights back and dies)
    const crew = game.story.active.ctx.data.crew;
    game.cameraOverride = (dt, cam) => {
      const alive = crew ? crew.alive() : [];
      const P = game.player.position;
      let t = null;
      let best = 1e9;
      for (const a of alive) {
        const q = a.pos || a.position || (a.root && a.root.position);
        if (!q) continue;
        const d = Math.hypot(q.x - P.x, q.z - P.z);
        if (d < best) { best = d; t = q; }
      }
      if (!t) return false;
      const dx = t.x - P.x;
      const dz = t.z - P.z;
      const l = Math.hypot(dx, dz) || 1;
      cam.position.set(P.x - (dx / l) * 2.2, P.y + 2.1, P.z - (dz / l) * 2.2);
      cam.lookAt(t.x, (t.y || 0) + 1.2, t.z);
      return true;
    };
    window.__sweep = setInterval(() => {
      if (!game.cameraOverride) game.cameraYaw = (game.cameraYaw || 0) + 0.06;
      if (game.weapons.clip() < 5) game.weapons.give('microsmg', 9999);
      game.combatInput.fire = true;
      game.combatInput.aim = true;
    }, 100);
    return 1;
  })()`);
    const end = Date.now() + FIRE * 1000;
    while (Date.now() < end && !report.crashed) {
      await b.sleep(EVERY * 1000);
      await count('fire');
    }
    await b
      .eval(
        `(clearInterval(window.__sweep), game.combatInput.fire = null, game.combatInput.aim = null, game.cameraOverride = null, 1)`,
      )
      .catch(() => null);
    const rec = JSON.parse(await b.eval('JSON.stringify(window.__cw)', 120000));
    report.settleFrames = rec.settleFrames;
    report.fightFrames = rec.frames;
    report.progs = rec.progs;
    report.slow = rec.slow;
    const fightProgs = rec.progs.filter(
      (p) => p.phase === 'board' || p.phase === 'fire',
    );
    report.summary = {
      bootPrograms: report.bootPrograms,
      fightLongestMs: Math.round(rec.frames.max),
      fightOver100: rec.frames.over100,
      fightOver250: rec.frames.over250,
      fightOver1000: rec.frames.over1000,
      fightNewPrograms: fightProgs.length,
      fightNewProgramsInFrame: fightProgs.filter((p) => p.inFrame).length,
      programsSettled: report.counts.find((c) => c.phase === 'settled')
        ?.programs,
      programsEnd: report.counts[report.counts.length - 1]?.programs,
      slowFight: rec.slow.filter(
        (s) => s.phase === 'fire' || s.phase === 'board',
      ).length,
    };
    report.errors = [...new Set(b.errors)].slice(0, 40);
  },
);
fs.writeFileSync(REPORT, JSON.stringify(report, null, 1));
console.log(JSON.stringify(report.summary));
console.log(
  'crashed',
  report.crashed,
  '->',
  path.relative(process.cwd(), REPORT),
);
