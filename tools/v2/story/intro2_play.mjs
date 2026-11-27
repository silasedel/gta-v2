#!/usr/bin/env node
// Intro v2 end-to-end driver: plays the intro missions in order in one game session and auto-completes every step
// (each step's own `auto(ctx)` hook if it has one, else a generic one per trigger type: teleport to a reach spot,
// board the vehicle, press E at an interact spot, down the targets of a killAll, touch every collect ring), skips
// cutscenes after watching a few seconds, and checks for console errors and mission fails.
//
//   node tools/v2/story/intro2_play.mjs                     the whole chain: Restart Story, then Play (14 missions)
//   node tools/v2/story/intro2_play.mjs --from intro2.switchNico [--to intro2.home]
//                                                           skip the missions before --from, play from there
//   --missions a,b    only these missions, each started fresh (earlier ones skipped)
//   --shots           screenshots per cutscene and per step into docs/v2/shots/intro2/ (<mission>_<step>.png)
//   --watch 4         seconds of each cutscene played before it is skipped (default 3; --shots uses 7)
//   --settle 2.5      seconds a step runs before the auto-play acts (default 2)
//   --force 30        seconds a step WITHOUT an auto(ctx) hook may run before the driver calls ctx.next() (reported)
//   --max 2400        hard time limit of the run in seconds
//   --hang 12         minutes the page may stop answering (a software-GL stall) before the run fails
//   --w 1280 --h 720  window size (1600 x 900 with --shots)
//   --ready           the ready gate check: a screenshot right after every scene's fade-in into
//                     docs/v2/shots/intro2/ready/ (<n>_<label>.png) and game.readyLog (waits, timeouts, what changed in
//                     the first 2 s: new shaders, textures, long frames) in the report
//   --pershot         film every cutscene shot (one still per shot, ~45 % in) with the subtitle on screen and a
//                     diagnostic (camera occluded from the actors, actors off the ground / arms in a T, props off the
//                     ground); scenes are watched to the end (game.cutsceneSlow = --slow, default 2)
//   --shotdir <dir>   where the stills go (default docs/v2/shots/intro2); --ext jpg for JPEG stills
//   --port 5219       the dev server port (default 5200)
//   --web <dir>       play a production build folder (npx vite build --outDir <dir>) on its own local port instead
//                     of the dev server: a long run on the shared dev server gets reloaded by other people's edits
// Report: docs/v2/reports/intro2-play[-<tag>].json (missions, steps, fails, console errors, pass / fail).
// macOS has no `timeout`: perl -e 'alarm shift; exec @ARGV' 2400 node tools/v2/story/intro2_play.mjs
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { withBrowser, GAME_READY, startGame } from '../browser.mjs';

const args = process.argv.slice(2);
const o = {};
for (let i = 0; i < args.length; i++) {
  if (!args[i].startsWith('--')) continue;
  const k = args[i].slice(2);
  o[k] = args[i + 1] && !args[i + 1].startsWith('--') ? args[++i] : true;
}
const SHOTS = !!o.shots;
const READY = !!o.ready;
const READY_DIR = path.resolve('docs/v2/shots/intro2/ready');
// --missions a,b,c: play only these, each from a fresh start (the ones before it skipped)
const LIST = o.missions ? String(o.missions).split(',') : null;
const PERSHOT = !!o.pershot;
const SLOW = +(o.slow ?? (PERSHOT ? 2 : 1));
const EXT = String(o.ext || 'png');
const WATCH = PERSHOT ? 1e9 : +(o.watch ?? (SHOTS ? 7 : 3));
const SETTLE = +(o.settle ?? 2);
const HANG_MAX = +(o.hang ?? 12); // ticks of 60 s without an answer before the run counts the page as hung
const FORCE = +(o.force ?? 30); // s a step without an auto hook may run before it is forced
const MAX = +(o.max ?? 2400);
const TAG = o.tag ? '-' + o.tag : '';
const SHOT_DIR = path.resolve(String(o.shotdir || 'docs/v2/shots/intro2'));
const REPORT = path.resolve(`docs/v2/reports/intro2-play${TAG}.json`);
fs.mkdirSync(SHOT_DIR, { recursive: true });
fs.mkdirSync(path.dirname(REPORT), { recursive: true });

// ---------------------------------------------------------------- the in-page driver
const DRIVER = `(() => {
  if (window.__i2) return 'ok';
  const log = [];
  const I = (window.__i2 = { log, stepT: 0, lastKey: '', acted: 0, shots: ${SHOTS} });
  for (const ev of ['mission:start', 'mission:step', 'mission:pass', 'mission:fail', 'mission:quit', 'cutscene:start', 'cutscene:end']) {
    game.on(ev, (d) => {
      const mem = game.renderer?.info?.memory || {};
      log.push({
        ev,
        t: Math.round(performance.now()),
        heapMB: Math.round((performance.memory?.usedJSHeapSize || 0) / 1e6),
        geo: mem.geometries,
        tex: mem.textures,
        sceneKids: game.scene?.children?.length,
        updaters: game.updaters?.length,
        ...(d || {}),
      });
    });
  }
  // ---- the score through the chain: every cue start with the scene / step it landed on
  I.music = [];
  game.on('score:cue', (d) => {
    const cs = game.story.cutscenes.active;
    const r = game.story.active;
    I.music.push({
      cue: d.id,
      cs: cs ? cs.id : null,
      cst: cs && cs.t0 ? +cs.t.toFixed(1) : null,
      m: r ? r.def.id : null,
      step: r ? (r.def.steps[r.index] || {}).id || r.index : null,
    });
  });
  // ---- recorded lines: when each one really started and how much of it played (a line cut by the next one
  // plays shorter than its recording)
  I.voice = [];
  const V = game.voice;
  if (V && V.story && !V.__i2) {
    V.__i2 = true;
    const story = V.story;
    V.story = (who, text) => {
      const r = story(who, text);
      if (!r) return r;
      const cs = game.story.cutscenes.active;
      const e = {
        cs: cs ? cs.id : null,
        cst: cs && cs.t0 ? +cs.t.toFixed(2) : null,
        who,
        text: String(text).slice(0, 48),
        d: +((r.ms - 300) / 1000).toFixed(2),
        t: Math.round(performance.now()),
      };
      I.voice.push(e);
      Promise.resolve(r.play).then((ch) => {
        if (!ch || !ch.src) {
          e.noplay = true;
          return;
        }
        e.lag = Math.round(performance.now() - e.t);
        const t0 = performance.now();
        ch.src.addEventListener('ended', () => {
          e.played = +((performance.now() - t0) / 1000).toFixed(2);
          e.cut = e.played < e.d - 0.15;
        });
      });
      return r;
    };
  }
  // ---- cutscene checks (--pershot): subtitle timing lint and a per-shot diagnostic
  I.lint = [];
  game.on('cutscene:start', () => {
    const cs = game.story.cutscenes.active;
    const def = cs && cs.def;
    if (!def) return;
    const total = (def.shots || []).reduce((a, s) => a + (s.dur || 4), 0);
    const lines = (def.lines || []).slice().sort((a, b) => (a.at || 0) - (b.at || 0));
    lines.forEach((l, i) => {
      const ms = l.ms || 3000;
      const end = (l.at || 0) + ms / 1000;
      const next = lines[i + 1];
      // on screen: at least its reading time (cutscene.js readableMs, 15 chars/s), until the next line replaces it
      const len = (l.text || '').length;
      const shown = Math.min(Math.max(ms / 1000, len / 15), next ? (next.at || 0) - (l.at || 0) : 1e9);
      const cps = len / Math.max(0.1, shown);
      const issues = [];
      if (cps > 18) issues.push(cps.toFixed(0) + ' chars/s on screen (' + shown.toFixed(1) + ' s)');
      if (total && (l.at || 0) > total - 0.3) issues.push('starts after the scene ends (' + total.toFixed(1) + ' s)');
      else if (total && end > total + 0.6) issues.push('runs ' + (end - total).toFixed(1) + ' s past the scene');
      if (issues.length) I.lint.push({ cs: def.id, at: l.at, who: l.who, text: (l.text || '').slice(0, 60), issues });
    });
  });
  I.diag = () => {
    const cs = game.story.cutscenes.active;
    const cam = game.camera;
    const out = { cam: [cam.position.x, cam.position.y, cam.position.z].map((v) => +v.toFixed(1)) };
    const sub = document.querySelector('.st-sub.on');
    out.sub = sub ? sub.textContent.slice(0, 90) : null;
    const actors = cs ? Object.entries(cs.actors) : [];
    const ray = new cam.position.constructor();
    const C3 = cam.position.constructor;
    const R = game.__diagRay || (game.__diagRay = new window.__T.Raycaster());
    out.actors = [];
    // only meshes near the camera (a bounding sphere within 30 m), at most 600 of them: the diagnostic must take
    // a moment, not minutes (the scene clock keeps running while it works)
    const t0 = performance.now();
    const meshes = [];
    const wc = new C3();
    game.scene.traverseVisible((o) => {
      if (!o.isMesh || o.isSkinnedMesh || o.isInstancedMesh || o.isBatchedMesh) return;
      if (!o.geometry || o.material?.transparent || meshes.length > 600) return;
      const bs = o.geometry.boundingSphere;
      if (!bs) return;
      wc.copy(bs.center).applyMatrix4(o.matrixWorld);
      const r = bs.radius * o.matrixWorld.getMaxScaleOnAxis();
      if (wc.distanceTo(cam.position) - r < 30) meshes.push(o);
    });
    for (const [name, h] of actors) {
      const r = h.root;
      if (!r) continue;
      const a = { name, y: +r.position.y.toFixed(2) };
      try {
        const gy = game.city.groundHeightAt(r.position.x, r.position.z, r.position.y + 1);
        a.dy = +(r.position.y - gy).toFixed(2);
      } catch (e) {}
      // arms in a T: both upper arms close to horizontal
      let horiz = 0;
      let arms = 0;
      r.traverse((b) => {
        if (!b.isBone) return;
        const n = b.name.toLowerCase();
        if (!/arm/.test(n) || /fore|lower|twist/.test(n)) return;
        const ch = b.children.find((c) => c.isBone);
        if (!ch) return;
        const p0 = b.getWorldPosition(new C3());
        const p1 = ch.getWorldPosition(new C3());
        const d = p1.sub(p0);
        const len = d.length();
        if (len < 0.05) return;
        arms++;
        if (Math.abs(d.y) / len < 0.3) horiz++;
      });
      a.tpose = arms >= 2 && horiz >= 2;
      // camera to head: anything opaque in the way?
      const head = new C3(r.position.x, r.position.y + 1.55, r.position.z);
      const dir = head.clone().sub(cam.position);
      const dist = dir.length();
      a.dist = +dist.toFixed(1);
      R.set(cam.position, dir.normalize());
      R.far = dist - 0.4;
      const hits = R.intersectObjects(meshes, false);
      const own = (o) => { for (let p = o; p; p = p.parent) if (p === r) return true; return false; };
      const hit = hits.find((x) => !own(x.object));
      if (hit) a.blocked = (hit.object.name || hit.object.parent?.name || 'mesh') + ' @' + hit.distance.toFixed(1);
      out.actors.push(a);
    }
    // camera inside something: short rays in six directions all hitting backfaces / within 0.25 m
    let close = 0;
    const dirs = [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
    for (const d of dirs) {
      R.set(cam.position, new C3(d[0], d[1], d[2]));
      R.far = 0.25;
      if (R.intersectObjects(meshes, false).length) close++;
    }
    out.camTight = close;
    out.ms = Math.round(performance.now() - t0);
    if (cs) {
      out.props = [];
      for (const [name, o] of Object.entries(cs.props)) {
        try {
          const box = new window.__T.Box3().setFromObject(o);
          const c = box.getCenter(new C3());
          const gy = game.city.groundHeightAt(c.x, c.z, box.max.y);
          out.props.push({ name, gap: +(box.min.y - gy).toFixed(2) });
        } catch (e) {}
      }
    }
    return out;
  };
  const pos = (ctx, x) => ctx.pos(x);
  function pressE() {
    dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE', key: 'e' }));
    setTimeout(() => dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyE', key: 'e' })), 120);
  }
  function moveVehicle(v, p) {
    try {
      if (v.S && v.S.pos) { v.S.pos.set(p.x, v.S.pos.y, p.z); v.S.vel.set(0, 0, 0); return; }
      const t = v.body.translation();
      v.body.setTranslation({ x: p.x, y: t.y, z: p.z }, true);
      v.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    } catch (e) {}
  }
  // one generic auto action for a step without its own auto()
  function generic(ctx, step) {
    const t = step.trigger;
    const P = game.player;
    if (!t || typeof t === 'function') {
      // no trigger object (an until / a custom check): stay with the step's waypoint (follow the guard, go to the
      // spot); a step that still does not finish is forced after a while (tick below)
      const w = step.waypoint;
      const p = w && w !== false ? pos(ctx, w) : null;
      if (p) {
        if (P.state.inVehicle) game.exitVehicle?.();
        const away = Math.hypot(P.position.x - p.x, P.position.z - p.z);
        if (away > 1.6) game.teleport(p.x + 0.9, p.y ?? null, p.z + 0.9, P.heading);
        return 'follow';
      }
      return t ? 'fn' : 'none';
    }
    if (t.reach) {
      const r = t.reach;
      const p = pos(ctx, r.at ?? r);
      if (!p) return 'reach:nopos';
      if (r.inVehicle) {
        const v = r.inVehicle === true ? P.state.vehicle : ctx.h[r.inVehicle];
        if (v && P.state.inVehicle) { moveVehicle(v, p); return 'reach:vehicle'; }
      }
      if (r.onFoot && P.state.inVehicle) game.exitVehicle?.();
      game.teleport(p.x, p.y ?? null, p.z, p.heading ?? P.heading);
      return 'reach';
    }
    if (t.enterVehicle) {
      const v = typeof t.enterVehicle === 'string' ? ctx.h[t.enterVehicle] : null;
      if (v) game.enterVehicle(v);
      return 'enter';
    }
    if (t.interact) {
      const p = pos(ctx, t.interact.at ?? t.interact);
      if (!p) return 'interact:nopos';
      if (P.state.inVehicle) game.exitVehicle?.();
      game.teleport(p.x + 0.6, p.y ?? null, p.z + 0.6, P.heading);
      setTimeout(pressE, 400);
      return 'interact';
    }
    if (t.talk) {
      // walk up to them: the conversation starts by itself within t.talk.r
      const p = pos(ctx, t.talk.at);
      if (!p) return 'talk:nopos';
      if (P.state.inVehicle) game.exitVehicle?.();
      game.teleport(p.x + 0.7, p.y ?? null, p.z - 0.6, P.heading);
      return 'talk';
    }
    if (t.killAll) {
      const v = typeof t.killAll === 'function' ? t.killAll(ctx) : ctx.h[t.killAll];
      for (const p of [].concat(v || [])) { if (p) { p.health = 0; p.dead = true; } }
      return 'kill';
    }
    if (t.collect) {
      const items = typeof t.collect.items === 'function' ? t.collect.items(ctx) : t.collect.items;
      const next = items[(I.acted++) % items.length];
      if (P.state.inVehicle) moveVehicle(P.state.vehicle, next);
      else game.teleport(next.x, null, next.z, P.heading);
      return 'collect';
    }
    return 'wait';
  }
  I.tick = (dt, settle, watch, force) => {
    const S = game.story;
    const cs = S.cutscenes.active;
    if (cs) {
      // with --shots, a scene is skipped only once its late still is taken (on a slow machine one tick can jump
      // past both marks, and the still caught the skip's fade to black)
      if (cs.t > watch && (!I.shots || cs.__late)) cs.skipped = true;
      return { cs: cs.id, t: +cs.t.toFixed(1) };
    }
    const r = S.active;
    if (!r) return { idle: true, done: S.state.has('intro.done') };
    if (r.starting || r.ending) return { m: r.def.id, starting: true };
    const step = r.def.steps[r.index] || {};
    const key = r.def.id + '#' + r.index;
    if (key !== I.lastKey) { I.lastKey = key; I.stepT = 0; I.acted = 0; I.age = 0; }
    I.stepT += dt;
    I.age += dt;
    // a step without an auto hook that the generic actions could not finish: force it (reported as forced)
    if (!step.auto && I.age > force) {
      I.age = -1e9;
      I.forced = (I.forced || []).concat(key + ' ' + (step.id || ''));
      try { r.ctx.next(); } catch (e) {}
      return { m: r.def.id, i: r.index, step: step.id || null, did: 'forced' };
    }
    let did = 'settle';
    if (I.stepT >= settle) {
      try { did = step.auto ? (step.auto(r.ctx), 'auto') : generic(r.ctx, step); }
      catch (e) { did = 'autoErr ' + e; }
      I.stepT = settle - 1.2; // act again in a little while if the step is still running
    }
    return { m: r.def.id, i: r.index, step: step.id || null, text: step.text || null, did };
  };
  return 'installed';
})()`;

// a CDP call that never answers (a hung page) must not hang the run
function withTimeout(promise, ms, label) {
  let timer = null;
  const late = new Promise((_, reject) => {
    timer = setTimeout(
      () => reject(new Error(`${label}: no answer in ${ms / 1000} s`)),
      ms,
    );
  });
  return Promise.race([promise, late]).finally(() => clearTimeout(timer));
}

// the JS stack of a page that stopped answering (CDP Debugger.pause)
async function pausedStack(b) {
  let got = null;
  b.on((method, params) => {
    if (method === 'Debugger.paused' && !got) {
      got = (params.callFrames || []).slice(0, 14).map((f) => {
        const url = String(f.url || '')
          .split('/')
          .slice(-2)
          .join('/')
          .replace(/\?.*$/, '');
        return `${f.functionName || '(anon)'} ${url}:${f.location.lineNumber + 1}`;
      });
    }
  });
  try {
    await withTimeout(b.send('Debugger.enable'), 20000, 'debugger');
    await withTimeout(b.send('Debugger.pause'), 20000, 'pause');
    for (let i = 0; i < 40 && !got; i++) await b.sleep(250);
    await withTimeout(b.send('Debugger.resume'), 20000, 'resume').catch(
      () => null,
    );
  } catch (e) {
    return ['no stack: ' + e];
  }
  return got || ['no paused event'];
}

const report = {
  when: new Date().toISOString(),
  args: o,
  missions: {},
  fails: [],
  errors: [],
  shots: [],
  memory: [],
  ok: false,
};

// A tiny static file server for --web (a build folder never hot-reloads under the run)
const MIME = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.wasm': 'application/wasm',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.glb': 'model/gltf-binary',
  '.ktx2': 'image/ktx2',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.aac': 'audio/aac',
  '.flac': 'audio/flac',
  '.woff2': 'font/woff2',
};

function serveStatic(root) {
  const server = http.createServer((req, res) => {
    const url = decodeURIComponent(String(req.url).split('?')[0]);
    let file = path.join(root, url);
    if (!file.startsWith(root)) {
      res.writeHead(403);
      res.end();
      return;
    }
    if (url.endsWith('/')) file = path.join(file, 'index.html');
    fs.stat(file, (err, st) => {
      if (err || !st.isFile()) {
        res.writeHead(404);
        res.end();
        return;
      }
      const type =
        MIME[path.extname(file).toLowerCase()] || 'application/octet-stream';
      res.writeHead(200, { 'Content-Type': type, 'Content-Length': st.size });
      fs.createReadStream(file).pipe(res);
    });
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve(server));
  });
}

const webServer = o.web ? await serveStatic(path.resolve(String(o.web))) : null;
const BASE = webServer
  ? `http://127.0.0.1:${webServer.address().port}/`
  : `http://127.0.0.1:${o.port || 5200}/`;

const W = +(o.w ?? (SHOTS ? 1600 : 1280));
const H = +(o.h ?? (SHOTS ? 900 : 720));
await withBrowser({ width: W, height: H, maxSeconds: MAX + 300 }, async (b) => {
  const T0 = Date.now();
  const lg = (m) =>
    console.log(`[${Math.round((Date.now() - T0) / 1000)}s] ${m}`);
  await b.goto(BASE + '?mute&intro=1' + (o.q || ''));
  await b.waitFor(GAME_READY, 600);
  await startGame(b);
  lg('game started');
  b.errors.length = 0;
  await b.eval(DRIVER);
  if (PERSHOT) {
    await b.eval(`(game.cutsceneSlow = ${SLOW}, 1)`);
    await b.eval(
      `(async () => { window.__T = await import('/node_modules/three/build/three.module.js'); return 1; })()`,
    );
  }
  // a renderer that dies (out of memory) never answers again: notice it
  let crashed = false;
  b.on((method) => {
    if (method === 'Inspector.targetCrashed') {
      crashed = true;
      lg('RENDERER CRASHED');
    }
  });
  await b.send('Inspector.enable').catch(() => null);
  // the start: a fresh story (Restart Story + Play) or the missions before --from skipped
  // start one mission with everything before it skipped
  const startAt = (id) =>
    b.eval(`(async () => {
      game.story.quitMission();
      game.story.state.reset();
      const ids = game.story.intro;
      for (const id of ids) { if (id === ${JSON.stringify(id)}) break; await game.story.skipMission(id, { save: false, teleport: false }); }
      game.story.startMission(${JSON.stringify(id)}, { from: 'play' });
      return 1;
    })()`);
  if (LIST) await startAt(LIST[0]);
  else if (o.from) await startAt(o.from);
  else {
    await b.eval(
      `(async () => { await game.story.restartStory({ save: false }); game.story.beginPlay(); return 1; })()`,
    );
  }
  lg('story started from ' + (o.from || 'the beginning'));
  const seen = new Set();
  let last = '';
  let idleT = 0;
  let hung = 0;
  let listDone = false;
  let memTick = 0;
  let finished = false;
  let finishedTicks = 0;
  let readySeen = 0;
  for (;;) {
    if ((Date.now() - T0) / 1000 > MAX) {
      lg('time limit');
      break;
    }
    await b.sleep(700);
    let st;
    try {
      st = await withTimeout(
        b.eval(
          `JSON.stringify(window.__i2.tick(0.7, ${SETTLE}, ${WATCH}, ${FORCE}))`,
          30000,
        ),
        60000,
        'tick',
      );
      st = JSON.parse(st);
      hung = 0;
    } catch (e) {
      lg('tick failed ' + e);
      // where is the page stuck? pause the debugger and keep the JS stack
      if (hung === 0) {
        const stack = await pausedStack(b);
        report.hang = stack;
        lg('hang stack: ' + JSON.stringify(stack).slice(0, 1500));
      }
      // a software-GL test browser can stall for minutes on a big teleport (shader compiles for a whole new area):
      // wait it out, fail only when it never comes back
      if (crashed) {
        report.fails.push({
          id: 'page',
          reason: 'the renderer crashed (out of memory?)',
        });
        break;
      }
      if (++hung >= HANG_MAX) {
        report.fails.push({ id: 'page', reason: 'the page stopped answering' });
        break;
      }
      continue;
    }
    // the memory curve: every ~30 s (a page that grows toward a freeze shows it here first)
    if (++memTick % 40 === 0) {
      try {
        const mem = JSON.parse(
          await withTimeout(
            b.eval(
              `JSON.stringify({ heapMB: Math.round(performance.memory.usedJSHeapSize / 1e6), geo: game.renderer.info.memory.geometries, tex: game.renderer.info.memory.textures, calls: game.renderer.info.render.calls, kids: game.scene.children.length, upd: game.updaters.length })`,
            ),
            30000,
            'mem',
          ),
        );
        report.memory.push({
          s: Math.round((Date.now() - T0) / 1000),
          m: st.m || st.cs,
          ...mem,
        });
        lg('MEM ' + JSON.stringify(mem));
      } catch (e) {
        lg('mem failed ' + e);
      }
    }
    const line = JSON.stringify(st);
    if (line !== last) {
      lg(line);
      last = line;
    }
    // the ready gate: a still right after each fade-in (the first frame must be complete)
    if (READY) {
      try {
        const g = JSON.parse(
          await withTimeout(
            b.eval(
              `JSON.stringify((game.readyLog || []).filter((e) => e.n > ${readySeen}).map((e) => ({ n: e.n, label: e.label })))`,
            ),
            30000,
            'ready',
          ),
        );
        for (const e of g) {
          readySeen = Math.max(readySeen, e.n);
          fs.mkdirSync(READY_DIR, { recursive: true });
          const f = path.join(
            READY_DIR,
            `${String(e.n).padStart(2, '0')}_${e.label.replace(/[^\w.-]/g, '_')}.png`,
          );
          await withTimeout(b.screenshot(f), 60000, 'screenshot').catch((x) =>
            lg(String(x)),
          );
          report.shots.push(path.relative(process.cwd(), f));
        }
      } catch (x) {
        lg('ready ' + x);
      }
    }
    // --pershot: one still per cutscene shot, ~45 % into it, with the diagnostic
    if (PERSHOT && st.cs) {
      try {
        const q = JSON.parse(
          await withTimeout(
            b.eval(`(() => { const cs = game.story.cutscenes.active; if (!cs) return 'null';
              const s = (cs.def.shots || [])[cs.shot || 0] || {}; const start = (cs.def.shots || []).slice(0, cs.shot || 0).reduce((a, x) => a + (x.dur || 4), 0);
              return JSON.stringify({ id: cs.id, shot: cs.shot || 0, into: (cs.t - start) / (s.dur || 4) }); })()`),
            30000,
            'pershot',
          ),
        );
        const k = q && q.id + '#' + q.shot;
        if (q && q.into > 0.4 && !seen.has(k)) {
          seen.add(k);
          const f = path.join(
            SHOT_DIR,
            `${q.id.replace(/[^\w.-]/g, '_')}_s${q.shot}.${EXT}`,
          );
          await withTimeout(b.screenshot(f), 60000, 'screenshot').catch((e) =>
            lg(String(e)),
          );
          const d = JSON.parse(
            await withTimeout(
              b.eval(`JSON.stringify(window.__i2.diag())`),
              60000,
              'diag',
            ),
          );
          report.shots.push({ f: path.relative(process.cwd(), f), ...d });
          lg(`SHOT ${k} diag ${d.ms} ms sub ${JSON.stringify(d.sub)}`);
          const bad = (d.actors || []).filter(
            (a) => a.tpose || a.blocked || Math.abs(a.dy ?? 0) > 0.25,
          );
          if (
            bad.length ||
            d.camTight > 1 ||
            (d.props || []).some((p) => Math.abs(p.gap) > 0.15)
          )
            lg(
              'DIAG ' +
                k +
                ' ' +
                JSON.stringify({ bad, camTight: d.camTight, props: d.props }),
            );
        }
      } catch (e) {
        lg('pershot ' + e);
      }
    }
    // screenshots: each cutscene once (a couple of seconds in), each step once (after it settled)
    if (SHOTS || PERSHOT) {
      if (
        PERSHOT &&
        st.m &&
        st.step &&
        st.did === 'settle' &&
        !seen.has(st.m + st.i)
      ) {
        seen.add(st.m + st.i);
        await b.sleep(900);
        const f = path.join(SHOT_DIR, `${st.m}_${st.i}_${st.step}.${EXT}`);
        await withTimeout(b.screenshot(f), 60000, 'screenshot').catch((e) =>
          lg(String(e)),
        );
        report.shots.push(path.relative(process.cwd(), f));
      }
    }
    if (SHOTS) {
      if (st.cs && st.t > 2.2 && !seen.has(st.cs)) {
        seen.add(st.cs);
        const f = path.join(SHOT_DIR, `${st.cs.replace(/[^\w.-]/g, '_')}.png`);
        await withTimeout(b.screenshot(f), 60000, 'screenshot').catch((e) =>
          lg(String(e)),
        );
        report.shots.push(path.relative(process.cwd(), f));
      }
      if (st.cs && st.t > WATCH - 1.2 && !seen.has(st.cs + ':late')) {
        seen.add(st.cs + ':late');
        const f = path.join(
          SHOT_DIR,
          `${st.cs.replace(/[^\w.-]/g, '_')}_b.png`,
        );
        await withTimeout(b.screenshot(f), 60000, 'screenshot').catch((e) =>
          lg(String(e)),
        );
        report.shots.push(path.relative(process.cwd(), f));
        await b
          .eval(
            `(game.story.cutscenes.active && (game.story.cutscenes.active.__late = true), 1)`,
          )
          .catch(() => null);
      }
      if (st.m && st.step && st.did === 'settle' && !seen.has(st.m + st.i)) {
        seen.add(st.m + st.i);
        await b.sleep(900);
        const f = path.join(SHOT_DIR, `${st.m}_${st.i}_${st.step}.png`);
        await withTimeout(b.screenshot(f), 60000, 'screenshot').catch((e) =>
          lg(String(e)),
        );
        report.shots.push(path.relative(process.cwd(), f));
      }
    }
    if (st.idle && !LIST) {
      idleT += 0.7;
      if (st.done && !finished) {
        // read the last mission events (intro2.home's pass) before leaving the loop
        lg('intro done');
        finished = true;
      }
      if (idleT > 25) {
        lg('nothing running for 25 s');
        break;
      }
    } else idleT = 0;
    if (o.to && st.m && report.missions[o.to]?.passed) break;
    if (listDone) break;
    // mission log
    let evs = [];
    try {
      evs = JSON.parse(
        await withTimeout(
          b.eval(`JSON.stringify(window.__i2.log.splice(0))`),
          60000,
          'log',
        ),
      );
    } catch (e) {
      lg(String(e));
    }
    for (const e of evs) {
      const m = (report.missions[e.id] ||= {
        steps: [],
        passed: false,
        fails: 0,
      });
      if (e.ev === 'mission:start') {
        m.start = e.t;
        m.heapMB = e.heapMB;
        m.atStart = {
          heapMB: e.heapMB,
          geo: e.geo,
          tex: e.tex,
          sceneKids: e.sceneKids,
          updaters: e.updaters,
        };
        lg(
          `START ${e.id} heap ${e.heapMB} MB geo ${e.geo} tex ${e.tex} kids ${e.sceneKids} upd ${e.updaters}`,
        );
      }
      if (e.ev === 'mission:step') m.steps.push(e.name ?? e.step);
      if (e.ev === 'mission:pass') {
        m.passed = true;
        if (LIST) {
          const k = LIST.indexOf(e.id);
          if (k >= 0 && k < LIST.length - 1) {
            await b.sleep(1500);
            await startAt(LIST[k + 1]);
          } else if (k === LIST.length - 1) listDone = true;
        }
        m.ms = e.t - (m.start || e.t);
        m.atPass = {
          heapMB: e.heapMB,
          geo: e.geo,
          tex: e.tex,
          sceneKids: e.sceneKids,
          updaters: e.updaters,
        };
        lg(
          `PASS ${e.id} heap ${e.heapMB} MB geo ${e.geo} tex ${e.tex} kids ${e.sceneKids} upd ${e.updaters}`,
        );
      }
      if (e.ev === 'mission:fail') {
        m.fails++;
        report.fails.push({ id: e.id, reason: e.reason });
        lg('FAIL ' + e.id + ' ' + e.reason);
      }
    }
    // a few more ticks after the intro is done: the last pass event is emitted a moment after the done flag
    if (report.fails.length || (finished && ++finishedTicks > 4)) break;
  }
  const state = JSON.parse(
    await b.eval(
      `JSON.stringify({ forced: window.__i2.forced || [], done: game.story.state.has('intro.done'), freeRoam: game.story.state.isUnlocked('freeRoam'), finished: Object.keys(game.story.state.done), locked: game.characters?.locked, active: game.characters?.active?.id })`,
    ),
  );
  report.state = state;
  report.music = JSON.parse(
    await b.eval(`JSON.stringify(window.__i2.music || [])`).catch(() => '[]'),
  );
  report.voice = JSON.parse(
    await b.eval(`JSON.stringify(window.__i2.voice || [])`).catch(() => '[]'),
  );
  report.lint = JSON.parse(
    await b.eval(`JSON.stringify(window.__i2.lint || [])`).catch(() => '[]'),
  );
  report.ready = JSON.parse(
    await b.eval(`JSON.stringify(game.readyLog || [])`).catch(() => '[]'),
  );
  report.errors = [...new Set(b.errors)]
    .filter((e) => !/favicon|\[HMR\]|\[vite\]/.test(e))
    .slice(0, 80);
  const expected = LIST
    ? LIST
    : o.to
      ? null
      : JSON.parse(await b.eval(`JSON.stringify(game.story.intro)`));
  const all = expected
    ? expected.every((id) => report.missions[id]?.passed)
    : true;
  report.ok =
    !report.fails.length &&
    !report.errors.some((e) => e.startsWith('ERR')) &&
    all &&
    (LIST ? true : o.to ? report.missions[o.to]?.passed : state.done);
  report.seconds = Math.round((Date.now() - T0) / 1000);
});

webServer?.close();
fs.writeFileSync(REPORT, JSON.stringify(report, null, 1));
console.log(
  `${report.ok ? 'OK' : 'NOT OK'}: ${Object.entries(report.missions)
    .map(([id, m]) => `${id} ${m.passed ? 'pass' : 'no'}`)
    .join(', ')}`,
);
console.log(
  'fails',
  report.fails,
  'errors',
  report.errors.length,
  '->',
  path.relative(process.cwd(), REPORT),
);
process.exit(report.ok ? 0 : 1);
