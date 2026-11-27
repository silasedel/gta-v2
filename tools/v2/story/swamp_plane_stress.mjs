#!/usr/bin/env node
// The swamp floatplane crash repro (Nov 25, user: "I hopped in the plane, started shooting, then the frames dropped and
// it crashed"). Starts intro2.swamp at its fight checkpoint (the camp alerted, the floatplane at the far dock), puts
// Nico in the floatplane and fires an automatic weapon from it for --fire seconds while sweeping the aim over the camp,
// then (--fly) holds the throttle for a while longer and keeps firing. Every --every seconds it samples the frame time,
// the JS heap, the renderer's geometries / textures / programs / draw calls, the scene's object count, the updaters,
// the audio nodes made so far, the crew alive, and console errors; a renderer crash is reported.
//   node tools/v2/story/swamp_plane_stress.mjs --port 5219 [--fire 150] [--fly 60] [--tag a]
// Report: docs/v2/reports/swamp-plane-stress[-tag].json; stills in docs/v2/shots/showcase_nov25/qa/.
import fs from 'node:fs';
import path from 'node:path';
import { withBrowser, GAME_READY, startGame } from '../browser.mjs';

const args = process.argv.slice(2);
const o = {};
for (let i = 0; i < args.length; i++) {
  if (!args[i].startsWith('--')) continue;
  const k = args[i].slice(2);
  o[k] = args[i + 1] && !args[i + 1].startsWith('--') ? args[++i] : true;
}
const PORT = o.port || 5219;
const FIRE = +(o.fire ?? 150);
const FLY = +(o.fly ?? 60);
const EVERY = +(o.every ?? 10);
const TAG = o.tag ? '-' + o.tag : '';
const REPORT = path.resolve(`docs/v2/reports/swamp-plane-stress${TAG}.json`);
const SHOTS = path.resolve('docs/v2/shots/showcase_nov25/qa');
fs.mkdirSync(SHOTS, { recursive: true });

// audio nodes made since boot, by kind (a runaway shows as a count that keeps climbing)
const AUDIO_HOOK = `(() => {
  const gl = (window.__gl = { links: 0, linkMs: 0 });
  for (const C of [window.WebGL2RenderingContext, window.WebGLRenderingContext]) {
    if (!C) continue;
    const lp = C.prototype.linkProgram;
    C.prototype.linkProgram = function (p) {
      const t = performance.now();
      const r = lp.call(this, p);
      gl.links++;
      gl.linkMs += performance.now() - t;
      return r;
    };
  }
  const n = (window.__audioNodes = {});
  const P = (window.BaseAudioContext || window.AudioContext).prototype;
  for (const k of ['createBufferSource', 'createGain', 'createPanner', 'createBiquadFilter', 'createOscillator', 'createStereoPanner', 'createConvolver']) {
    const f = P[k];
    if (!f) continue;
    P[k] = function () {
      n[k] = (n[k] || 0) + 1;
      return f.apply(this, arguments);
    };
  }
  const EA = window.Audio;
  window.__htmlAudio = 0;
  window.Audio = function () {
    window.__htmlAudio++;
    return new EA(...arguments);
  };
  window.Audio.prototype = EA.prototype;
})();`;

const SAMPLE = `(async () => {
  const ts = [];
  let last = performance.now();
  const t0 = last;
  await new Promise((done) => {
    const f = (t) => {
      ts.push(t - last);
      last = t;
      if (t - t0 < 1500) requestAnimationFrame(f);
      else done();
    };
    requestAnimationFrame(f);
  });
  ts.sort((a, b) => a - b);
  const mean = ts.reduce((a, b) => a + b, 0) / Math.max(1, ts.length);
  let objs = 0;
  let lights = 0;
  let meshes = 0;
  game.scene.traverse((x) => {
    objs++;
    if (x.isLight) lights++;
    if (x.isMesh) meshes++;
  });
  // the lights the renderer counts (visible ones: a change in their number per type recompiles every lit material)
  const lit = {};
  const litList = [];
  game.scene.traverseVisible((x) => {
    if (!x.isLight) return;
    const k = x.type + (x.castShadow ? '+sh' : '');
    lit[k] = (lit[k] || 0) + 1;
    const par = [];
    for (let q = x.parent; q && par.length < 3; q = q.parent) par.push(q.name || q.type);
    litList.push(k + ' ' + (x.name || '-') + ' < ' + par.join(' < ') + ' @' + Math.round(x.getWorldPosition(new x.position.constructor()).x) + ',' + Math.round(x.getWorldPosition(new x.position.constructor()).z));
  });
  litList.sort();
  const R = game.renderer.info;
  // shader programs compiled since the last sample: what they are for (a count that keeps climbing is a leak)
  const seen = (window.__progSeen = window.__progSeen || new Set());
  const fresh = (R.programs || []).filter((p) => !seen.has(p.id));
  for (const p of fresh) seen.add(p.id);
  const byName = {};
  for (const p of fresh) {
    const k = String(p.name || '?').slice(0, 60);
    byName[k] = (byName[k] || 0) + 1;
  }
  const freshKeys = fresh.slice(0, 4).map((p) => String(p.name) + ' | ' + String(p.cacheKey || '').slice(0, 300));
  const r = game.story.active;
  const crew = r && r.ctx && r.ctx.data && r.ctx.data.crew;
  const P = game.player;
  const v = P.state.vehicle;
  return JSON.stringify({
    fps: +(1000 / mean).toFixed(1),
    maxms: Math.round(ts[ts.length - 1] || 0),
    heapMB: Math.round(performance.memory.usedJSHeapSize / 1e6),
    geo: R.memory.geometries,
    tex: R.memory.textures,
    programs: (R.programs || []).length,
    newPrograms: byName,
    newKeys: freshKeys,
    calls: R.render.calls,
    tris: R.render.triangles,
    objs,
    meshes,
    lights,
    lit,
    litList,
    kids: game.scene.children.length,
    upd: game.updaters.length,
    gl: { links: window.__gl.links, linkMs: Math.round(window.__gl.linkMs) },
    audio: Object.assign({ html: window.__htmlAudio }, window.__audioNodes),
    inPlane: !!(P.state.inVehicle && v && /plane|float/i.test(String(v.type || v.kind || v.def?.id || v.id || ''))),
    veh: v ? String(v.type || v.kind || v.id || '') : null,
    y: +P.position.y.toFixed(1),
    weapon: P.weapon,
    clip: game.weapons.clip(),
    m: r ? r.def.id + '#' + r.index : null,
    crewAlive: crew && crew.members ? crew.members.filter((m) => m && !m.dead && (m.health ?? 1) > 0).length : null,
  });
})()`;

// the JS stack of a page that stopped answering (CDP Debugger.pause), as in intro2_play.mjs
async function pausedStack(b) {
  let got = null;
  b.on((method, params) => {
    if (method === 'Debugger.paused' && !got) {
      got = (params.callFrames || []).slice(0, 16).map((f) => {
        const url = String(f.url || '')
          .split('/')
          .slice(-2)
          .join('/')
          .replace(/\?.*$/, '');
        return `${f.functionName || '(anon)'} ${url}:${f.location.lineNumber + 1}`;
      });
    }
  });
  const to = (p, ms) =>
    Promise.race([
      p,
      new Promise((_, j) => setTimeout(() => j(new Error('timeout')), ms)),
    ]);
  try {
    await to(b.send('Debugger.enable'), 20000);
    await to(b.send('Debugger.pause'), 20000);
    for (let i = 0; i < 40 && !got; i++) await b.sleep(250);
    await to(b.send('Debugger.resume'), 20000).catch(() => null);
  } catch (e) {
    return ['no stack: ' + e];
  }
  return got || ['no paused event'];
}

const report = {
  when: new Date().toISOString(),
  args: o,
  samples: [],
  errors: [],
  crashed: false,
};
await withBrowser(
  { width: 1280, height: 720, maxSeconds: FIRE + FLY + 900 },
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
      source: AUDIO_HOOK,
    });
    await b.goto(`http://127.0.0.1:${PORT}/?mute&intro=1` + (o.q || ''));
    await b.waitFor(GAME_READY, 600);
    await startGame(b);
    lg('game started');
    await b.eval(`(async () => {
    game.story.quitMission();
    game.story.state.reset();
    for (const id of game.story.intro) {
      if (id === 'intro2.swamp') break;
      await game.story.skipMission(id, { save: false, teleport: false });
    }
    // retried: a part the title hand-over started, or its scene, can still hold the runner for a moment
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
    await b.sleep(6000);
    const sample = async (phase) => {
      try {
        const s = JSON.parse(
          await Promise.race([
            b.eval(SAMPLE, 60000),
            new Promise((_, j) =>
              setTimeout(() => j(new Error('no answer in 90 s')), 90000),
            ),
          ]),
        );
        s.t = Math.round((Date.now() - T0) / 1000);
        s.phase = phase;
        report.samples.push(s);
        lg(JSON.stringify(s));
      } catch (e) {
        lg('sample failed ' + e);
        if (!report.hangStack) {
          report.hangStack = await pausedStack(b);
          lg('hang stack ' + JSON.stringify(report.hangStack));
        }
        report.samples.push({
          t: Math.round((Date.now() - T0) / 1000),
          phase,
          failed: String(e),
        });
      }
    };
    await sample('before');
    await b.screenshot(path.join(SHOTS, `swamp_plane${TAG}_0_before.jpg`));
    // into the floatplane, an automatic weapon out, aim and trigger held
    const board = await b.eval(`(() => {
    const r = game.story.active;
    const plane = r.ctx.h.plane;
    if (!plane) return 'no plane';
    const p = plane.mesh ? plane.mesh.position : plane.position;
    game.teleport(p.x + 2, null, p.z, game.player.heading);
    game.enterVehicle(plane);
    game.weapons.give('microsmg', 9999);
    game.weapons.select('microsmg');
    return 'ok ' + game.player.state.inVehicle;
  })()`);
    lg('board: ' + board);
    await b.sleep(2500);
    if (o.profile) {
      await b.send('Profiler.enable');
      await b.send('Profiler.setSamplingInterval', { interval: 2000 });
      await b.send('Profiler.start');
    }
    await b.eval(`(() => {
    game.combatInput.aim = true;
    game.combatInput.fire = true;
    // --hunt: the camera looks from just behind Nico's head at the nearest gang member still standing, so the
    // crosshair is on them and the camp goes down (the deaths are part of what the user saw)
    if (${!!o.hunt}) {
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
    }
    window.__sweep = setInterval(() => {
      if (!game.cameraOverride) game.cameraYaw = (game.cameraYaw || 0) + 0.06;
      game.cameraPitch = -0.08 + 0.06 * Math.sin(performance.now() / 900);
      if (game.weapons.clip() < 5) game.weapons.give('microsmg', 9999);
      game.combatInput.fire = true;
      game.combatInput.aim = true;
    }, 100);
    return 1;
  })()`);
    lg(
      'firing from ' +
        (await b.eval(
          `String(game.player.state.vehicle && (game.player.state.vehicle.type || game.player.state.vehicle.id))`,
        )),
    );
    const runPhase = async (phase, seconds) => {
      const end = Date.now() + seconds * 1000;
      let k = 0;
      while (Date.now() < end && !report.crashed) {
        await b.sleep(EVERY * 1000);
        await sample(phase);
        if (k++ % 4 === 1) {
          await b
            .screenshot(path.join(SHOTS, `swamp_plane${TAG}_${phase}_${k}.jpg`))
            .catch(() => null);
        }
      }
    };
    // --profile: a CPU profile of the first 40 s of the firing (where the long frames were), top functions by self
    // time and by total time
    if (o.profile) {
      await b.sleep(40000);
      const res = await Promise.race([
        b.send('Profiler.stop'),
        new Promise((r) => setTimeout(() => r(null), 180000)),
      ]);
      const prof = res && res.result && res.result.profile;
      if (prof) {
        const dt =
          (prof.endTime - prof.startTime) /
          Math.max(1, prof.samples.length) /
          1000;
        const self = new Map();
        for (const n of prof.nodes) {
          const f = n.callFrame;
          const url = String(f.url || '')
            .split('/')
            .slice(-2)
            .join('/')
            .replace(/\?.*$/, '');
          const k = `${f.functionName || '(anon)'} ${url}:${f.lineNumber + 1}`;
          self.set(k, (self.get(k) || 0) + (n.hitCount || 0) * dt);
        }
        // total time per function: every sample counted once for each distinct function on its stack
        const byId = new Map(prof.nodes.map((n) => [n.id, n]));
        const parent = new Map();
        for (const n of prof.nodes)
          for (const c of n.children || []) parent.set(c, n.id);
        const keyOf = (n) => {
          const f = n.callFrame;
          const url = String(f.url || '')
            .split('/')
            .slice(-2)
            .join('/')
            .replace(/\?.*$/, '');
          return `${f.functionName || '(anon)'} ${url}:${f.lineNumber + 1}`;
        };
        const total = new Map();
        for (const n of prof.nodes) {
          if (!n.hitCount) continue;
          const keys = new Set();
          for (let id = n.id; id != null; id = parent.get(id))
            keys.add(keyOf(byId.get(id)));
          for (const k of keys)
            total.set(k, (total.get(k) || 0) + n.hitCount * dt);
        }
        report.profileTotal = [...total.entries()]
          .sort((x, y) => y[1] - x[1])
          .slice(0, 60)
          .map(([k, v]) => [Math.round(v), k]);
        report.profile = [...self.entries()]
          .sort((x, y) => y[1] - x[1])
          .slice(0, 40)
          .map(([k, v]) => [Math.round(v), k]);
        lg('profile top: ' + JSON.stringify(report.profile.slice(0, 15)));
      } else lg('profile: no answer');
    }
    await runPhase('fire', FIRE);
    if (FLY > 0 && !report.crashed) {
      await b.key('KeyW', true, 'w');
      await b.key('ShiftLeft', true, 'Shift');
      await runPhase('fly', FLY);
      await b.key('KeyW', false, 'w');
      await b.key('ShiftLeft', false, 'Shift');
    }
    await b
      .eval(
        `(clearInterval(window.__sweep), game.combatInput.fire = null, game.combatInput.aim = null, game.cameraOverride = null, 1)`,
      )
      .catch(() => null);
    await sample('after');
    report.errors = [...new Set(b.errors)].slice(0, 40);
  },
);
fs.writeFileSync(REPORT, JSON.stringify(report, null, 1));
console.log(
  'crashed',
  report.crashed,
  'errors',
  report.errors.length,
  '->',
  path.relative(process.cwd(), REPORT),
);
