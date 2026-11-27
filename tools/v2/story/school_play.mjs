#!/usr/bin/env node
// "Hall Pass" (story3.school) end to end, headless, on the dev server. One boot, then the mission from a fresh story
// (intro skipped, the story2 chain skipped) once per scenario:
//   clean     a stealth pass: never spotted (the route waits in cover while a watcher could see the next spot)
//   recover   walks into the guard's flashlight on purpose, is SPOTTED, breaks line of sight, he loses him, then on
//   fail      stands in the guard's view until the window runs out (Mission Failed), Retry from the checkpoint, then
//             a clean run from there
//   look      stills only (the brief, each place) for review
// The player moves by teleports between route points (the test browser cannot steer), but the watch is the real one:
// every point is held long enough for the guard and the cameras to react.
//
//   node tools/v2/story/school_play.mjs --runs clean,recover,fail --shots
// Shots: docs/v2/shots/school_nov21/<run>_<nn>_<what>.png. Report: docs/v2/reports/school-play.json.
// Exit 0 only when every run ended as expected with 0 console errors.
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
const RUNS = String(o.runs || 'clean,recover,fail').split(',');
const SHOTS = !!o.shots;
const SHOT_DIR = path.resolve('docs/v2/shots/school_nov21');
const REPORT = path.resolve(o.report || 'docs/v2/reports/school-play.json');
fs.mkdirSync(SHOT_DIR, { recursive: true });
const CHAIN = [
  'story2.hardware',
  'story2.pastDue',
  'story2.deepWater',
  'story2.tailLights',
  'story2.wheelman',
  'story2.insideWoman',
  'story2.cleanSweep',
  'story2.nightRun',
];

// the route across the courtyard (school-local), out and back
const ROUTE_IN = [
  [-19, -18.4],
  [-14, -19.6],
  [-7, -20.2],
  [0, -20.6],
  [7, -20.2],
  [14, -19.6],
  [20.5, -19.2],
  [22.6, -14],
  [22.4, -8],
  [22.4, -2],
  [22.4, 3],
  [22.6, 8],
];
const ROUTE_OUT = [...ROUTE_IN].reverse();

// ---------------------------------------------------------------- in-page helpers
const PAGE = `(() => {
  if (window.__sp) return 'ok';
  const log = [];
  const sp = (window.__sp = { log });
  for (const ev of ['mission:start', 'mission:step', 'mission:pass', 'mission:fail', 'school:spotted', 'school:lost', 'school:takedown']) {
    game.on(ev, (d) => log.push({ ev, t: Math.round(performance.now()), ...(d || {}) }));
  }
  sp.pressE = () => {
    dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE', key: 'e' }));
    setTimeout(() => dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyE', key: 'e' })), 120);
  };
  sp.step = () => {
    const r = game.story.active;
    if (!r) return null;
    return { i: r.index, id: r.def.steps[r.index]?.id, starting: !!r.starting, cs: game.story.cutscenes.active?.id || null };
  };
  // a school-local point, on the walking surface there
  sp.tp = (x, z, h) => {
    const S = sp.S;
    const p = S.schoolAt(x, z, h ?? 0);
    const y = S.floorAt(game, p.x, p.z, S.SCHOOL.y + 1.5);
    game.teleport(p.x, y + 0.05, p.z, h === undefined ? game.player.heading : p.heading);
  };
  sp.seen = (x, z, cx, cz) => {
    const S = sp.S;
    const W = window.__schoolWatch;
    if (!W) return { next: true, here: false };
    const at = (lx, lz) => {
      const p = S.schoolAt(lx, lz);
      return W.seesAt(p.x, S.floorAt(game, p.x, p.z, S.SCHOOL.y + 1.5), p.z) > 0;
    };
    return { next: at(x, z), here: at(cx, cz) };
  };
  // the unseen route point farthest from the guard: the cover he runs for
  sp.cover = (route, k) => {
    const W = window.__schoolWatch;
    if (!W) return -1;
    const G = W.guard;
    let best = -1;
    let bd = -1;
    for (let j = 0; j < route.length - 1; j++) {
      if (sp.seen(route[j][0], route[j][1], route[j][0], route[j][1]).next) continue;
      const p = sp.S.schoolAt(route[j][0], route[j][1]);
      const d = Math.hypot(p.x - G.x, p.z - G.z) - Math.abs(j - k) * 0.5;
      if (d > bd) {
        bd = d;
        best = j;
      }
    }
    return best;
  };
  sp.watch = () => {
    const W = window.__schoolWatch;
    if (!W) return null;
    const s = W.sees();
    return { ...W.state, see: s.guard, cams: s.cams, mode: W.state.mode };
  };
  return 'installed';
})()`;

const report = {
  when: new Date().toISOString(),
  runs: {},
  errors: [],
  shots: [],
  ok: false,
};

await withBrowser(
  { width: 1280, height: 720, maxSeconds: +(o.max || 1500) },
  async (b) => {
    const T0 = Date.now();
    const lg = (m) =>
      console.log(`[${Math.round((Date.now() - T0) / 1000)}s] ${m}`);
    await b.goto('http://127.0.0.1:5200/?mute=1&intro=0');
    await b.waitFor(GAME_READY, 600);
    await startGame(b);
    lg('game started');
    b.errors.length = 0;
    await b.eval(PAGE);
    await b.eval(
      `(async () => { window.__sp.S = await import('/src/story/sets/schoolExterior.js'); return 1; })()`,
    );
    const E = (js, ms = 30000) => b.eval(js, ms);
    const J = async (js) => JSON.parse(await E(`JSON.stringify(${js})`));
    let shotN = 0;
    const shot = async (run, what) => {
      if (!SHOTS) return;
      const f = path.join(
        SHOT_DIR,
        `${run}_${String(++shotN).padStart(2, '0')}_${what}.png`,
      );
      await b.screenshot(f).catch(() => null);
      report.shots.push(path.relative(process.cwd(), f));
    };
    const stepId = async () => (await J('window.__sp.step()'))?.id || null;
    const waitStep = async (id, s = 60) => {
      for (let i = 0; i < s * 4; i++) {
        const st = await J('window.__sp.step()');
        if (st?.id === id && !st.starting && !st.cs) return true;
        if (!st && i > 8) return false;
        await b.sleep(250);
      }
      return false;
    };
    const failed = () => E(`!!document.querySelector('.st-fail.on')`);
    // move along the route only when nobody would see the next spot (the watch's own perception, asked for that
    // point); if the spot he waits on comes into view (a camera sweeping over), back off one point
    async function sneak(route, run, opts = {}) {
      let k = 0;
      let waited = 0;
      await E(`window.__sp.tp(${route[0][0]}, ${route[0][1]})`);
      while (k < route.length - 1) {
        if (await failed()) return false;
        const [x, z] = route[k + 1];
        const [cx, cz] = route[k];
        const r = await J(`window.__sp.seen(${x}, ${z}, ${cx}, ${cz})`);
        const w = await J('window.__sp.watch()');
        if (w?.spotted) {
          // seen: back the way he came until nobody sees him (the window pauses while he is hidden)
          if (r.here) {
            // the nearest route point nobody sees: the cover he runs for
            const j = await J(
              `window.__sp.cover(${JSON.stringify(route)}, ${k})`,
            );
            if (j >= 0) {
              k = j;
              await E(`window.__sp.tp(${route[k][0]}, ${route[k][1]})`);
            }
          }
        } else if (!r.next) {
          k++;
          await E(`window.__sp.tp(${x}, ${z})`);
          if (opts.shotAt === k) await shot(run, opts.shotName || 'sneak');
          waited = 0;
        } else if (r.here && k > 0) {
          k--;
          await E(`window.__sp.tp(${route[k][0]}, ${route[k][1]})`);
        }
        await b.sleep(200);
        if (++waited > 400) {
          lg(`  stuck at point ${k}`);
          return false;
        }
      }
      return !(await failed());
    }
    async function interact() {
      await E('window.__sp.pressE()');
      await b.sleep(2200);
    }
    async function playRun(run) {
      const R = (report.runs[run] = {
        events: [],
        result: null,
        spotted: 0,
        lost: 0,
        maxSus: 0,
      });
      shotN = 0;
      await E(`(async () => {
      game.story.quitMission();
      game.story.state.reset();
      await game.story.skipIntro({ save: false });
      for (const id of ${JSON.stringify(CHAIN)}) await game.story.skipMission(id, { save: false, teleport: false });
      game.wanted?.clear?.('test');
      game.story.startMission('story3.school', { from: 'test' });
      return 1;
    })()`);
      lg(`${run}: started`);
      // the brief
      for (let i = 0; i < 160; i++) {
        const st = await J('window.__sp.step()');
        if (st?.cs) {
          const t = await E('game.story.cutscenes.active?.t || 0');
          if (t > 2.5 && !R.briefA) {
            R.briefA = true;
            await shot(run, 'brief_wide');
          }
          if (t > 9.5 && !R.briefB) {
            R.briefB = true;
            await shot(run, 'brief_phone');
          }
          if (t > (run === 'look' ? 17 : 10.5)) {
            if (run === 'look') await shot(run, 'brief_window');
            await E(
              '(game.story.cutscenes.active && (game.story.cutscenes.active.skipped = true), 1)',
            );
          }
        } else if (st?.id === 'approach') break;
        await b.sleep(400);
      }
      await waitStep('approach');
      await E('window.__sp.tp(-24, -36)');
      await b.sleep(1500);
      await shot(run, 'alley');
      await E('window.__sp.tp(-19.5, -33.4, 0)');
      await waitStep('window', 10);
      await b.sleep(800);
      await shot(run, 'window');
      if (run === 'guard') {
        // the window seen from across the street: the dumpster, bins and shrubs in front of it
        await E(`(() => { const S = window.__sp.S; const T = game.player.position.constructor;
          const a = S.schoolAt(-19.5, -44), l = S.schoolAt(-19.5, -32);
          const eye = new T(a.x, S.SCHOOL.y + 1.7, a.z), look = new T(l.x, S.SCHOOL.y + 1.3, l.z);
          game.cameraOverride = (dt, cam) => { cam.position.copy(eye); cam.lookAt(look); return true; };
          return 1; })()`);
        await b.sleep(1200);
        await shot(run, 'window_from_street');
        await E('(game.cameraOverride = null, 1)');
      }
      await interact();
      await waitStep('classroom', 15);
      await b.sleep(1500);
      await shot(run, 'abandoned_room');
      // to the door and out
      await E(
        `(() => { const p = window.__schoolWatch && game.story.active.ctx.data.R.spot('abandonedDoor'); game.teleport(p.x, p.y + 0.05, p.z - 0.4, 0); return 1; })()`,
      );
      await interact();
      await waitStep('cross', 15);
      await b.sleep(1200);
      await shot(run, 'courtyard');
      R.guardAtStart = await J(
        '(() => { const W = window.__schoolWatch; return W ? { actor: !!W.guard.a?.root, person: W.guard.a?.character?.personMeta?.id || W.guard.a?.character?.meta?.id || W.guard.a?.wantPerson || null, mode: W.state.mode, cams: W.cams.length } : null; })()',
      );
      if (run === 'guard') {
        // the guard on his beat with his torch, from the side; then the choke-out from behind
        // a still camera out in the courtyard: `dist` m from him toward the courtyard's middle, `along` m ahead of him
        const view = (dist, along, up, ahead = 1.5) =>
          E(`(() => {
          const W = window.__schoolWatch; const G = W.guard; const T = game.player.position.constructor;
          const S = window.__sp.S; const c = S.schoolAt(0, 0);
          let cx = c.x - G.x, cz = c.z - G.z; const n = Math.hypot(cx, cz) || 1; cx /= n; cz /= n;
          const fx = Math.sin(G.h), fz = Math.cos(G.h);
          const eye = new T(G.x + cx * ${dist} + fx * ${along}, G.y + ${up}, G.z + cz * ${dist} + fz * ${along});
          const look = new T(G.x + fx * ${ahead}, G.y + 1.0, G.z + fz * ${ahead});
          game.cameraOverride = (dt, cam) => { cam.position.copy(eye); cam.lookAt(look); return true; };
          return 1; })()`);
        // wait until he is walking
        for (let i = 0; i < 40; i++) {
          const st = await J(
            '(() => { const G = window.__schoolWatch.guard; return { s: G.a?.speed || 0 }; })()',
          );
          if (st.s > 0.5) break;
          await b.sleep(300);
        }
        await view(6.5, 3.5, 1.8);
        await b.sleep(1600);
        await shot(run, 'guard_patrol');
        await view(3.0, 6.0, 1.5, 3.5);
        await b.sleep(900);
        await shot(run, 'guard_beam');
        // a step behind him while he walks away, standing still (he hears footsteps, not a man standing still), then G
        for (let i = 0; i < 30 && !R.canTakedown; i++) {
          R.canTakedown = await E(`new Promise((done) => {
            const W = window.__schoolWatch; const G = W.guard;
            if (G.pause > 0 || W.state.mode !== 'patrol') return done(false);
            game.teleport(G.x - Math.sin(G.h) * 1.0, G.y + 0.05, G.z - Math.cos(G.h) * 1.0, G.h);
            setTimeout(() => {
              const ok = W.canTakedown();
              if (ok) {
                dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyG', key: 'g' }));
                setTimeout(() => dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyG', key: 'g' })), 150);
              }
              done(ok);
            }, 120);
          })`);
          if (!R.canTakedown) await b.sleep(500);
        }
        await view(3.2, 0.2, 1.6, 0);
        await b.sleep(350);
        await shot(run, 'takedown_moment');
        await b.sleep(1500);
        await shot(run, 'takedown');
        R.guardOut = await E('window.__schoolWatch.state.guardOut');
        await E('(game.cameraOverride = null, 1)');
      }
      if (run === 'recover') {
        // walk into his light on purpose
        const g = await J(
          `(() => { const G = window.__schoolWatch.guard; return { x: G.x, z: G.z, h: G.h }; })()`,
        );
        const inFront = {
          x: g.x + Math.sin(g.h) * 6,
          z: g.z + Math.cos(g.h) * 6,
        };
        await E(
          `game.teleport(${inFront.x}, null, ${inFront.z}, ${g.h + Math.PI})`,
        );
        for (
          let i = 0;
          i < 30 && !(await J('window.__sp.watch()'))?.spotted;
          i++
        )
          await b.sleep(150);
        await b.sleep(400);
        await shot(run, 'spotted');
        R.spottedSeen = !!(await J('window.__sp.watch()'))?.spotted;
        // break line of sight: back round the corner of the back block
        await E('window.__sp.tp(-19, -18.4)');
        await b.sleep(300);
        await E('window.__sp.tp(-24.5, -24)');
        for (
          let i = 0;
          i < 30 && (await J('window.__sp.watch()'))?.spotted;
          i++
        )
          await b.sleep(200);
        await b.sleep(800);
        await shot(run, 'hidden');
        R.lostSeen = !(await J('window.__sp.watch()'))?.spotted;
        // let him search and go back to his beat
        for (
          let i = 0;
          i < 40 && (await J('window.__sp.watch()'))?.mode !== 'patrol';
          i++
        )
          await b.sleep(500);
      }
      if (run === 'fail') {
        const g = await J(
          `(() => { const G = window.__schoolWatch.guard; return { x: G.x, z: G.z, h: G.h }; })()`,
        );
        await E(
          `game.teleport(${g.x + Math.sin(g.h) * 5}, null, ${g.z + Math.cos(g.h) * 5}, ${g.h + Math.PI})`,
        );
        for (let i = 0; i < 60 && !(await failed()); i++) {
          await b.sleep(200);
          if (i === 6) await shot(run, 'spotted');
        }
        await b.sleep(1500);
        await shot(run, 'failed_screen');
        R.failText = await E(
          `document.querySelector('.st-fail p')?.textContent || ''`,
        );
        R.failedFirst = await failed();
        await E(
          `(document.querySelector('.st-fail.on button[data-act=retry]')?.click(), 1)`,
        );
        lg(`${run}: retry (${R.failText})`);
        await b.sleep(2500);
        // the retry starts at the checkpoint inside the abandoned room
        await waitStep('classroom', 40);
        await b.sleep(1500);
        await shot(run, 'retry_room');
        await E(
          `(() => { const p = game.story.active.ctx.data.R.spot('abandonedDoor'); game.teleport(p.x, p.y + 0.05, p.z - 0.4, 0); return 1; })()`,
        );
        await interact();
        await waitStep('cross', 15);
      }
      const okIn = await sneak(ROUTE_IN, run, {
        shotAt: 5,
        shotName: 'sneak_courtyard',
      });
      if (!okIn) {
        await shot(run, 'failed_in');
        R.failText = await E(
          `document.querySelector('.st-fail.on p')?.textContent || ''`,
        );
        R.result = 'failed crossing';
        return R;
      }
      await E('window.__sp.tp(23.3, 8, Math.PI / 2)');
      await b.sleep(400);
      await shot(run, 'door114');
      await interact();
      await waitStep('drive', 15);
      await b.sleep(1200);
      await shot(run, 'room114');
      await E(
        `(() => { const p = game.story.active.ctx.data.R.spot('cabinet'); game.teleport(p.x - 0.4, p.y + 0.05, p.z, Math.PI / 2); return 1; })()`,
      );
      await interact();
      await waitStep('leave', 10);
      await shot(run, 'drive');
      await E(
        `(() => { const p = game.story.active.ctx.data.R.spot('classroomDoor'); game.teleport(p.x, p.y + 0.05, p.z - 0.4, 0); return 1; })()`,
      );
      await interact();
      await waitStep('sneakBack', 15);
      const okOut = await sneak(ROUTE_OUT, run);
      if (!okOut) {
        await shot(run, 'failed_back');
        R.failText = await E(
          `document.querySelector('.st-fail.on p')?.textContent || ''`,
        );
        R.result = 'failed on the way back';
        return R;
      }
      await interact();
      await waitStep('windowOut', 15);
      await E(
        `(() => { const p = game.story.active.ctx.data.R.spot('abandonedWindow'); game.teleport(p.x, p.y + 0.05, p.z + 0.3, Math.PI); return 1; })()`,
      );
      await interact();
      await waitStep('clear', 15);
      await b.sleep(1000);
      await shot(run, 'out');
      await E('window.__sp.tp(-40.5, -44)');
      for (let i = 0; i < 40; i++) {
        await b.sleep(500);
        const passed = await E(
          `window.__sp.log.some((e) => e.ev === 'mission:pass' && e.id === 'story3.school')`,
        );
        if (passed) {
          R.result = 'passed';
          await b.sleep(1800);
          await shot(run, 'passed');
          break;
        }
      }
      R.result ||= 'no pass';
      return R;
    }

    for (const run of RUNS) {
      const errAt = b.errors.length;
      await E('(window.__sp.log.length = 0, 1)');
      let R;
      try {
        R = await playRun(run);
      } catch (e) {
        R = report.runs[run] || {};
        R.result = 'driver error ' + e;
      }
      const log = await J('window.__sp.log');
      R.events = log.map((e) =>
        `${e.ev} ${e.name || e.by || e.id || ''}`.trim(),
      );
      R.spotted = log.filter((e) => e.ev === 'school:spotted').length;
      R.lost = log.filter((e) => e.ev === 'school:lost').length;
      R.fails = log.filter((e) => e.ev === 'mission:fail').length;
      R.guard = await J(
        '(() => { const W = window.__schoolWatch; return W ? { actor: !!W.guard.a?.root, mode: W.state.mode, out: W.state.guardOut } : null; })()',
      );
      R.maxSus =
        (await J('window.__schoolWatch?.state?.maxSus ?? null')) ?? R.maxSus;
      R.errors = b.errors
        .slice(errAt)
        .filter((e) => !/favicon|\[HMR\]|\[vite\]/.test(e));
      lg(
        `${run}: ${R.result} spotted ${R.spotted} lost ${R.lost} fails ${R.fails} errors ${R.errors.length}`,
      );
      await E(
        `(document.querySelectorAll('.st-fail.on button[data-act=quit]').forEach((q) => q.click()), game.story.quitMission(), 1)`,
      );
      await b.sleep(2000);
    }
    report.errors = b.errors.filter((e) => !/favicon|\[HMR\]|\[vite\]/.test(e));
    const want = {
      clean: (r) => r.result === 'passed' && r.spotted === 0,
      recover: (r) =>
        r.result === 'passed' && r.spotted >= 1 && r.lost >= 1 && r.fails === 0,
      fail: (r) => r.result === 'passed' && r.fails >= 1,
      look: () => true,
      guard: (r) => r.result === 'passed' && r.guardOut === true,
    };
    report.ok =
      report.errors.length === 0 &&
      RUNS.every((r) => want[r]?.(report.runs[r] || {}));
    fs.mkdirSync(path.dirname(REPORT), { recursive: true });
    fs.writeFileSync(REPORT, JSON.stringify(report, null, 2));
    lg(`report ${path.relative(process.cwd(), REPORT)} ok ${report.ok}`);
  },
);
process.exit(report.ok ? 0 : 1);
