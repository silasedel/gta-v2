#!/usr/bin/env node
// Miami city missions and jobs (story6.* missions): end-to-end driver, the story2_play.mjs pattern. Boots the game once,
// skips the intro (Free Roam), then plays each mission from a fresh story and auto-completes every step (the step's
// own `auto(ctx)` hook, else a generic action per trigger); an open choice card is answered by --pick, the step's
// auto hook, or its first option. Cutscenes are watched for a few seconds, then skipped.
//
//   node tools/v2/story/story6_play.mjs                       every story6 mission in order
//   node tools/v2/story/story6_play.mjs --missions story6.velvetRope --shots
//   --next k   job givers hand out their k-th job (0 = the first)
//   --port 5261 --pick a,b --watch 3 --settle 2 --force 40 --max 900 --tag name
// Stills go to docs/v2/shots/missions_nov22/<mission>/; report docs/v2/reports/story6-play[-<tag>].json.
// macOS has no `timeout`: perl -e 'alarm shift; exec @ARGV' 600 node tools/v2/story/story6_play.mjs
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
const ALL = [
  'story6.velvetRope',
  'story6.longLens',
  'story6.calleOcho',
  'story6.armoredTruck',
  'story6.midnightTide',
  'story6.portBox',
  'story6.rosa',
  'story6.manny',
  'story6.jules',
];
const LIST = o.missions ? String(o.missions).split(',') : ALL;
// --next k (every giver) or --next story6.manny=1,story6.jules=2: which job each giver hands out
function nextFor(id) {
  if (o.next === undefined) return null;
  const s = String(o.next);
  if (!s.includes('=')) return Number(s);
  for (const part of s.split(',')) {
    const [k, v] = part.split('=');
    if (k === id) return Number(v);
  }
  return null;
}
const SHOTS = !!o.shots;
const WATCH = +(o.watch ?? (SHOTS ? 6 : 3));
const SETTLE = +(o.settle ?? 2);
const FORCE = +(o.force ?? 40);
const MAX = +(o.max ?? 900);
const PER = +(o.per ?? 240); // s one mission may take before it counts as stuck
const PICK = o.pick ? String(o.pick).split(',') : [];
const TAG = o.tag ? '-' + o.tag : '';
const SHOT_ROOT = path.resolve('docs/v2/shots/missions_nov22');
const REPORT = path.resolve(`docs/v2/reports/story6-play${TAG}.json`);
fs.mkdirSync(path.dirname(REPORT), { recursive: true });

// ---------------------------------------------------------------- the in-page driver
const DRIVER = `(() => {
  if (window.__s6) return 'ok';
  const log = [];
  const I = (window.__s6 = { log, stepT: 0, lastKey: '', acted: 0, age: 0, pick: ${JSON.stringify(PICK)} });
  for (const ev of ['mission:start', 'mission:step', 'mission:pass', 'mission:fail', 'mission:quit', 'story:chose']) {
    game.on(ev, (d) => log.push({ ev, t: Math.round(performance.now()), ...(d || {}) }));
  }
  const pos = (ctx, x) => ctx.pos(x);
  function pressE() {
    dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE', key: 'e' }));
    setTimeout(() => dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyE', key: 'e' })), 120);
  }
  function moveVehicle(v, p) {
    try {
      const t = v.body.translation();
      v.body.setTranslation({ x: p.x, y: t.y + 0.3, z: p.z }, true);
      v.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    } catch (e) {}
  }
  function generic(ctx, step) {
    const t = step.trigger;
    const P = game.player;
    if (!t || typeof t === 'function') {
      const w = step.waypoint;
      const p = w && w !== false ? pos(ctx, w) : null;
      if (p) {
        const away = Math.hypot(P.position.x - p.x, P.position.z - p.z);
        if (away > 2) {
          if (P.state.inVehicle) moveVehicle(P.state.vehicle, p);
          else game.teleport(p.x + 0.9, p.y ?? null, p.z + 0.9, P.heading);
        }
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
        if (v && !P.state.inVehicle) { game.enterVehicle(v); return 'reach:board'; }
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
    if (t.interact || t.talk) {
      const it = t.interact || t.talk;
      const p = pos(ctx, it.at ?? it);
      if (!p) return 'interact:nopos';
      if (P.state.inVehicle) game.exitVehicle?.();
      game.teleport(p.x + 0.6, p.y ?? null, p.z + 0.6, P.heading);
      setTimeout(pressE, 400);
      return 'interact';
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
      if (cs.t > watch && (!I.shots || cs.__late)) cs.skipped = true;
      return { cs: cs.id, t: +cs.t.toFixed(1), shot: cs.shot };
    }
    const r = S.active;
    if (!r) return { idle: true };
    if (r.starting || r.ending) return { m: r.def.id, starting: true };
    const step = r.def.steps[r.index] || {};
    const key = r.def.id + '#' + r.index;
    if (key !== I.lastKey) { I.lastKey = key; I.stepT = 0; I.acted = 0; I.age = 0; }
    I.stepT += dt;
    I.age += dt;
    // a choice card: a key from --pick if offered, else the step's auto hook decides, else the first option
    const open = S.choiceOpen;
    if (open && I.stepT >= settle) {
      const want = open.rows.find((x) => I.pick.includes(x.key));
      if (want) { open.pick(want.key); I.stepT = 0; return { m: r.def.id, i: r.index, did: 'pick ' + want.key }; }
      if (!step.auto) { open.pick(open.rows.find((x) => !x.off).key); I.stepT = 0; return { m: r.def.id, i: r.index, did: 'pick first' }; }
    }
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
      I.stepT = settle - 1.2;
    }
    return { m: r.def.id, i: r.index, step: step.id || null, text: step.text || null, did };
  };
  return 'installed';
})()`;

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

const report = {
  when: new Date().toISOString(),
  args: o,
  missions: {},
  fails: [],
  errors: [],
  shots: [],
  ok: false,
};

await withBrowser(
  {
    width: SHOTS ? 1600 : 1280,
    height: SHOTS ? 900 : 720,
    maxSeconds: MAX + 240,
  },
  async (b) => {
    const T0 = Date.now();
    const lg = (m) =>
      console.log(`[${Math.round((Date.now() - T0) / 1000)}s] ${m}`);
    await b.goto(`http://127.0.0.1:${o.port || 5261}/?mute=1&intro=0` + (o.q || ''));
    await b.waitFor(GAME_READY, 600);
    await startGame(b);
    lg('game started');
    b.errors.length = 0;
    await b.eval(DRIVER);
    if (SHOTS) await b.eval('(window.__s6.shots = true)');
    // one mission from a fresh story: the intro skipped (Free Roam), no other missions needed
    const startAt = (id) =>
      b.eval(`(async () => {
      for (let i = 0; i < 3 && game.ui?.shopOpen; i++) dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape' }));
      game.story.quitMission();
      // after a death or an arrest the respawn runs first: a mission cannot start before it is done
      for (let i = 0; i < 90 && (game.gameplay?.G?.dead || game.gameplay?.G?.busted || game.player?.script?.jail); i++) await new Promise((r) => setTimeout(r, 500));
      game.story.state.reset();
      await game.story.skipIntro({ save: false });
      game.wanted?.clear?.('test');
      const nextJob = ${JSON.stringify(nextFor(id))};
      if (nextJob !== null) game.story.state.set(${JSON.stringify(id)} + '.next', nextJob - 1);
      game.story.startMission(${JSON.stringify(id)}, { from: 'test' });
      return 1;
    })()`);
    let k = 0;
    let mT0 = Date.now();
    let errAt = 0;
    await startAt(LIST[0]);
    lg('start ' + LIST[0]);
    // the next mission after a pass or a failure (a failed one is quit from its fail screen first)
    const nextMission = async (why) => {
      const id = LIST[k];
      const m = (report.missions[id] ||= {
        steps: [],
        passed: false,
        fails: 0,
        choices: [],
      });
      m.errors = b.errors
        .slice(errAt)
        .filter((e) => !/favicon|\[HMR\]|\[vite\]/.test(e));
      errAt = b.errors.length;
      if (why) {
        m.result = why;
        await b
          .eval(
            `(() => { const q = [...document.querySelectorAll('.st-fail button')].pop(); q?.click(); game.story.quitMission(); return 1; })()`,
          )
          .catch(() => null);
        await b.sleep(1500);
      }
      if (++k >= LIST.length) return false;
      // the last mission's end (Mission Failed screen, a cutscene, the respawn) must be over before the next start
      for (let i = 0; i < 40; i++) {
        const busy = await b
          .eval(
            `!!(game.story.active || game.story.cutscenes.active || document.querySelector('.st-fail') || game.gameplay?.G?.dead || game.gameplay?.G?.busted || game.player?.script)`,
          )
          .catch(() => false);
        if (!busy) break;
        await b.eval(`(() => { const q = [...document.querySelectorAll('.st-fail button')].pop(); q?.click(); return 1; })()`).catch(() => null);
        await b.sleep(1000);
      }
      await b.sleep(2500);
      seen.clear();
      mT0 = Date.now();
      await startAt(LIST[k]);
      lg('start ' + LIST[k]);
      return true;
    };
    const seen = new Set();
    let last = '';
    let idleT = 0;
    for (;;) {
      if ((Date.now() - T0) / 1000 > MAX) {
        lg('time limit');
        report.fails.push({ id: LIST[k], reason: 'time limit', handled: true });
        break;
      }
      await b.sleep(700);
      let st;
      try {
        st = JSON.parse(
          await withTimeout(
            b.eval(
              `JSON.stringify(window.__s6.tick(0.7, ${SETTLE}, ${WATCH}, ${FORCE}))`,
              30000,
            ),
            60000,
            'tick',
          ),
        );
      } catch (e) {
        lg('tick failed ' + e);
        continue;
      }
      const line = JSON.stringify(st);
      if (line !== last) {
        lg(line);
        last = line;
      }
      const mdir = path.join(SHOT_ROOT, LIST[k].replace(/^story\d\./, ''));
      if (SHOTS) {
        fs.mkdirSync(mdir, { recursive: true });
        const snap = async (name) => {
          const f = path.join(mdir, name + '.png');
          await withTimeout(b.screenshot(f), 60000, 'shot').catch((e) =>
            lg(String(e)),
          );
          report.shots.push(path.relative(process.cwd(), f));
        };
        if (st.cs && st.t > 2.0 && !seen.has(st.cs)) {
          seen.add(st.cs);
          await snap(st.cs.replace(/[^\w.-]/g, '_') + '_a');
        }
        if (st.cs && st.t > WATCH - 1.4 && !seen.has(st.cs + ':late')) {
          seen.add(st.cs + ':late');
          await snap(st.cs.replace(/[^\w.-]/g, '_') + '_b');
          await b
            .eval(
              `(game.story.cutscenes.active && (game.story.cutscenes.active.__late = true), 1)`,
            )
            .catch(() => null);
        }
        if (st.m && st.step && st.did === 'settle' && !seen.has(st.m + st.i)) {
          seen.add(st.m + st.i);
          await b.sleep(900);
          await snap(`${String(st.i).padStart(2, '0')}_${st.step}`);
        }
      }
      if (st.idle) idleT += 0.7;
      else idleT = 0;
      let evs = [];
      try {
        evs = JSON.parse(
          await withTimeout(
            b.eval(`JSON.stringify(window.__s6.log.splice(0))`),
            60000,
            'log',
          ),
        );
      } catch (e) {
        lg(String(e));
      }
      let next = false;
      for (const e of evs) {
        const m = (report.missions[e.id || e.mission] ||= {
          steps: [],
          passed: false,
          fails: 0,
          choices: [],
        });
        if (e.ev === 'mission:start') m.start = e.t;
        if (e.ev === 'mission:step') m.steps.push(e.name ?? e.step);
        if (e.ev === 'story:chose') m.choices.push(e.key);
        if (e.ev === 'mission:pass') {
          m.passed = true;
          m.seconds = Math.round((e.t - (m.start || e.t)) / 1000);
          lg(`PASS ${e.id} money ${e.money}`);
          if (SHOTS) {
            await b.sleep(1800);
            await withTimeout(
              b.screenshot(path.join(mdir, 'zz_passed.png')),
              60000,
              'shot',
            ).catch(() => null);
          }
          next = true;
        }
        if (e.ev === 'mission:fail') {
          m.fails++;
          report.fails.push({ id: e.id, reason: e.reason });
          lg('FAIL ' + e.id + ' ' + e.reason);
        }
      }
      const failed = report.fails.find((f) => f.id === LIST[k] && !f.handled);
      let why = null;
      if (failed) {
        failed.handled = true;
        why = 'fail: ' + failed.reason;
      } else if ((Date.now() - mT0) / 1000 > PER) {
        lg('mission time limit');
        report.fails.push({
          id: LIST[k],
          reason: 'mission time limit',
          handled: true,
        });
        why = 'stuck';
      } else if (idleT > 30) {
        lg('nothing running for 30 s');
        report.fails.push({ id: LIST[k], reason: 'idle', handled: true });
        why = 'idle';
      }
      if (next || why) {
        idleT = 0;
        if (!(await nextMission(why))) break;
      }
    }
    report.autoCleared = await b.eval('globalThis.__s6AutoCleared || 0').catch(() => null);
    report.autoAssist = await b.eval('globalThis.__s6AutoAssist || 0').catch(() => null);
    report.rushedGate = await b.eval('!!globalThis.__s6Rushed').catch(() => null);
    report.forced = JSON.parse(
      await b
        .eval(`JSON.stringify(window.__s6.forced || [])`)
        .catch(() => '[]'),
    );
    report.errors = [...new Set(b.errors)]
      .filter((e) => !/favicon|\[HMR\]|\[vite\]/.test(e))
      .slice(0, 80);
    const all = LIST.every((id) => report.missions[id]?.passed);
    report.ok = !report.fails.length && !report.errors.length && all;
    report.seconds = Math.round((Date.now() - T0) / 1000);
  },
);

fs.writeFileSync(REPORT, JSON.stringify(report, null, 1));
console.log(
  `${report.ok ? 'OK' : 'NOT OK'}: ${LIST.map((id) => `${id} ${report.missions[id]?.passed ? 'pass' : 'no'}`).join(', ')}`,
);
console.log(
  'fails',
  report.fails,
  'forced',
  report.forced,
  'errors',
  report.errors.length,
  '->',
  path.relative(process.cwd(), REPORT),
);
if (report.errors.length) console.log(report.errors.slice(0, 10).join('\n'));
process.exit(report.ok ? 0 : 1);
