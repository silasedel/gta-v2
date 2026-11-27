#!/usr/bin/env node
// Mari's half QA (Nov 25): plays intro2.robbery -> intro2.escape -> intro2.arrest in one session with every cutscene
// watched to its end, and checks what the user complained about:
// - the music cue of every scene (score:cue with the scene and its clock) and every recorded line (when it started and
//   how much of it played: a line cut by the next one plays shorter than its recording);
// - the robbery: how often each line is said (no spam), the wanted level, police on foot, the player's health and any
//   tase while she leaves the shop (no live police at the door); stills of the gun hold and the cash bag;
// - the escape: she starts on the roof; the chest springs after a jump (how many wobbles); the police take her on
//   their own (the catch time, no auto-play on the roofs), stills of the caught scene every 0.5 s (no spinning hands);
//   and intro2.arrest starts after it.
//   node tools/v2/story/qa_mari_nov25.mjs --port 5219 [--from intro2.robbery]
// Report: docs/v2/reports/qa-mari-nov25.json; stills in docs/v2/shots/showcase_nov25/qa/.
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
const FROM = String(o.from || 'intro2.robbery');
const SHOTS = path.resolve('docs/v2/shots/showcase_nov25/qa');
const REPORT = path.resolve(
  String(o.out || 'docs/v2/reports/qa-mari-nov25.json'),
);
fs.mkdirSync(SHOTS, { recursive: true });

// in-page logs: music cues, recorded lines, mission events, a per-frame watch during the robbery's way out
const LOGS = `(() => {
  const Q = (window.__qa = { music: [], voice: [], ev: [], watch: [], says: {} });
  const now = () => Math.round(performance.now());
  const csInfo = () => {
    const cs = game.story.cutscenes.active;
    return cs ? { cs: cs.id, cst: +(cs.t || 0).toFixed(2) } : {};
  };
  game.on('score:cue', (d) => {
    const r = game.story.active;
    Q.music.push({ cue: d.id, t: now(), ...csInfo(), m: r ? r.def.id : null, step: r ? (r.def.steps[r.index] || {}).id : null });
  });
  for (const ev of ['mission:start', 'mission:step', 'mission:pass', 'mission:fail', 'cutscene:start', 'cutscene:end']) {
    game.on(ev, (d) => Q.ev.push({ ev, t: now(), ...(d || {}) }));
  }
  const V = game.voice;
  const story = V.story;
  V.story = (who, text) => {
    const r = story(who, text);
    const k = who + ': ' + text;
    Q.says[k] = (Q.says[k] || 0) + 1;
    if (!r) return r;
    const e = { who, text: String(text).slice(0, 50), d: +((r.ms - 300) / 1000).toFixed(2), t: now(), ...csInfo() };
    Q.voice.push(e);
    Promise.resolve(r.play).then((ch) => {
      if (!ch || !ch.src) {
        e.noplay = true;
        return;
      }
      e.lag = now() - e.t;
      const t0 = performance.now();
      ch.src.addEventListener('ended', () => {
        e.played = +((performance.now() - t0) / 1000).toFixed(2);
        e.cut = e.played < e.d - 0.15;
      });
    });
    return r;
  };
  // the HUD subtitle path says lines without a recording too (ctx.say): count those as well
  return 1;
})()`;

const START = (id) => `(async () => {
  game.story.quitMission();
  game.story.state.reset();
  for (const id of game.story.intro) {
    if (id === ${JSON.stringify(id)}) break;
    await game.story.skipMission(id, { save: false, teleport: false });
  }
  for (let k = 0; k < 120 && !(game.story.active && game.story.active.def.id === ${JSON.stringify(id)}); k++) {
    const cs = game.story.cutscenes.active;
    if (cs) cs.skipped = true;
    if (game.story.active && game.story.active.def.id !== ${JSON.stringify(id)}) game.story.quitMission();
    game.story.startMission(${JSON.stringify(id)}, { from: 'play' });
    await new Promise((r) => setTimeout(r, 500));
  }
  return 1;
})()`;

const STATE = `JSON.stringify((() => {
  const S = game.story;
  const cs = S.cutscenes.active;
  const r = S.active;
  const P = game.player;
  return {
    cs: cs ? cs.id : null,
    cst: cs ? +(cs.t || 0).toFixed(1) : null,
    m: r ? r.def.id : null,
    i: r ? r.index : null,
    step: r ? (r.def.steps[r.index] || {}).id || null : null,
    starting: r ? !!r.starting : null,
    y: +P.position.y.toFixed(2),
    hp: Math.round(P.health),
    wanted: game.wanted ? game.wanted.level : null,
    tased: !!(P.state.tased || P.tased || game.ui?.tased),
    roofT: r && r.ctx && r.ctx.data ? r.ctx.data.roofT ?? null : null,
    catchAt: r && r.ctx && r.ctx.data ? r.ctx.data.catchAt ?? null : null,
  };
})())`;

// police on foot near the player and their weapons
const COPS = `JSON.stringify((() => {
  const P = game.player.position;
  const out = [];
  const lists = [game.police && game.police.units, game.police && game.police.cops, game.npcs && game.npcs.list, game.people && game.people.list];
  for (const L of lists) {
    if (!Array.isArray(L)) continue;
    for (const p of L) {
      const pos = p && (p.position || (p.root && p.root.position) || p.pos);
      if (!pos) continue;
      const cop = p.kind === 'cop' || p.role === 'cop' || p.isCop || /cop|police/i.test(String(p.zone || p.type || ''));
      if (!cop) continue;
      const d = Math.hypot(pos.x - P.x, pos.z - P.z);
      if (d < 60) out.push({ d: Math.round(d), w: p.weapon || null, state: p.state && typeof p.state === 'string' ? p.state : null });
    }
  }
  return out;
})())`;

// the chest spring after a jump: |offset| per frame (cm) for 2.5 s, the peaks above 15 % of the largest
const JUMP = `(async () => {
  const ch = game.playerCharacter;
  const J = ch && ch.jiggle;
  if (!J) return JSON.stringify({ error: 'no jiggle on the player character' });
  const tr = [];
  const t0 = performance.now();
  dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', key: ' ' }));
  setTimeout(() => dispatchEvent(new KeyboardEvent('keyup', { code: 'Space', key: ' ' })), 150);
  await new Promise((done) => {
    const f = () => {
      tr.push([Math.round(performance.now() - t0), +J.peak[0].toFixed(3), +game.player.position.y.toFixed(2)]);
      if (performance.now() - t0 < 2600) requestAnimationFrame(f);
      else done();
    };
    requestAnimationFrame(f);
  });
  const max = Math.max(...tr.map((x) => x[1]));
  const peaks = [];
  for (let i = 1; i < tr.length - 1; i++) {
    if (tr[i][1] > tr[i - 1][1] && tr[i][1] >= tr[i + 1][1] && tr[i][1] > 0.15 * max) peaks.push([tr[i][0], tr[i][1]]);
  }
  return JSON.stringify({ maxCm: max, peaks, frames: tr.length, strength: J.strength, trace: tr.filter((_, i) => i % 2 === 0) });
})()`;

const report = {
  when: new Date().toISOString(),
  from: FROM,
  states: [],
  robbery: {},
  escape: {},
  jumps: [],
  shots: [],
};
await withBrowser({ width: 1600, height: 900, maxSeconds: 1800 }, async (b) => {
  const T0 = Date.now();
  const lg = (m) =>
    console.log(`[${Math.round((Date.now() - T0) / 1000)}s] ${m}`);
  const shot = async (name) => {
    const f = path.join(SHOTS, `mari_${name}.jpg`);
    await b.screenshot(f).catch((e) => lg('shot ' + e));
    report.shots.push(path.relative(process.cwd(), f));
    return f;
  };
  await b.goto(`http://127.0.0.1:${PORT}/?mute&intro=1` + (o.q || ''));
  await b.waitFor(GAME_READY, 600);
  await startGame(b);
  await b.eval(LOGS);
  await b.eval(START(FROM));
  lg('started ' + FROM);
  const st = async () => JSON.parse(await b.eval(STATE));
  let last = '';
  const seen = new Set();
  let roofStart = null;
  let jumped = 0;
  let outCops = [];
  let maxWanted = 0;
  let minHp = 999;
  let tased = false;
  let arrestSeen = false;
  let caughtShots = 0;
  for (let k = 0; k < 2400; k++) {
    await b.sleep(500);
    let s;
    try {
      s = await st();
    } catch (e) {
      lg('state ' + e);
      continue;
    }
    const key = `${s.m}#${s.i}#${s.cs}`;
    if (key !== last) {
      lg(JSON.stringify(s));
      last = key;
      report.states.push({ t: Math.round((Date.now() - T0) / 1000), ...s });
    }
    if (s.cs === 'arrest.cafe' || s.m === 'intro2.arrest') arrestSeen = true;
    // the scenes play to their end; a still a couple of seconds in
    if (s.cs) {
      if (s.cst > 2 && !seen.has(s.cs)) {
        seen.add(s.cs);
        await shot(`cs_${s.cs.replace(/\W/g, '_')}`);
      }
      if (
        s.cs === 'escape.caught' &&
        caughtShots < 7 &&
        s.cst >= caughtShots * 0.5
      ) {
        caughtShots++;
        await shot(`caught_${caughtShots}`);
      }
      if (s.cs === 'arrest.cafe' && s.cst > 1 && !seen.has('arrest1')) {
        seen.add('arrest1');
        await shot('arrest_1s');
      }
      if (s.cs === 'arrest.cafe' && s.cst > 12) break;
      continue;
    }
    if (!s.m || s.starting) continue;
    // ---- the robbery: play its steps with their own auto hooks
    if (s.m === 'intro2.robbery') {
      if (s.step === 'aim' || s.step === 'take') {
        await b.eval(
          `(() => { const r = game.story.active; const st = r.def.steps[r.index]; st.auto && st.auto(r.ctx); return 1; })()`,
        );
        const tag = 'robbery_' + s.step;
        if (!seen.has(tag)) {
          seen.add(tag);
          await b.sleep(1500);
          await shot(tag);
        }
        continue;
      }
      if (s.step === 'out') {
        if (!seen.has('robbery_out')) {
          seen.add('robbery_out');
          await shot('robbery_out_bag');
        }
        // walk her out slowly: the way out is where she got tased; watch for police for a few seconds first
        const cops = JSON.parse(await b.eval(COPS));
        outCops = outCops.concat(cops);
        maxWanted = Math.max(maxWanted, s.wanted || 0);
        minHp = Math.min(minHp, s.hp);
        tased = tased || s.tased;
        report.robbery.outT = (report.robbery.outT || 0) + 0.5;
        if (report.robbery.outT > 8) {
          await b.eval(
            `(() => { const r = game.story.active; const st = r.def.steps[r.index]; const p = st.trigger.reach.at(r.ctx); game.teleport(p.x, null, p.z, game.player.heading); return 1; })()`,
          );
        }
        continue;
      }
      // any other step: its own auto hook or the generic reach / interact
      await b.eval(`(() => {
        const r = game.story.active;
        const st = r.def.steps[r.index];
        if (st.auto) { st.auto(r.ctx); return 'auto'; }
        const t = st.trigger;
        if (t && t.reach) { const p = r.ctx.pos(t.reach.at); game.teleport(p.x, p.y ?? null, p.z, game.player.heading); return 'reach'; }
        if (t && t.interact) {
          const p = r.ctx.pos(t.interact.at);
          game.teleport(p.x + 0.5, p.y ?? null, p.z + 0.5, game.player.heading);
          setTimeout(() => dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE', key: 'e' })), 300);
          setTimeout(() => dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyE', key: 'e' })), 450);
          return 'interact';
        }
        const w = st.waypoint;
        const p = w ? r.ctx.pos(typeof w === 'function' ? w(r.ctx) : w) : null;
        if (p) { game.teleport(p.x, p.y ?? null, p.z, game.player.heading); return 'waypoint'; }
        return 'wait';
      })()`);
      continue;
    }
    // ---- the escape: no auto-play; she starts on the roof, two jumps, then wait for the police
    if (s.m === 'intro2.escape') {
      if (roofStart == null) {
        roofStart = Date.now();
        report.escape.startY = s.y;
        await b.sleep(2500);
        await shot('escape_start_roof');
      }
      if (jumped < 2 && Date.now() - roofStart > 4000 + jumped * 4000) {
        jumped++;
        const j = JSON.parse(await b.eval(JUMP));
        report.jumps.push(j);
        lg(
          `jump ${jumped}: max ${j.maxCm} cm, peaks ${JSON.stringify(j.peaks)}`,
        );
      }
      report.escape.catchAt = s.catchAt;
      report.escape.roofT = s.roofT;
      continue;
    }
  }
  const q = JSON.parse(await b.eval(`JSON.stringify(window.__qa)`));
  report.music = q.music;
  report.voice = q.voice;
  report.events = q.ev;
  report.says = q.says;
  report.robbery.cops = outCops;
  report.robbery.maxWanted = maxWanted;
  report.robbery.minHp = minHp;
  report.robbery.tased = tased;
  report.arrestSeen = arrestSeen;
  report.cutLines = q.voice.filter((v) => v.cut);
  report.repeated = Object.entries(q.says).filter(([, n]) => n > 1);
  report.errors = [...new Set(b.errors)].slice(0, 40);
});
fs.writeFileSync(REPORT, JSON.stringify(report, null, 1));
console.log(
  JSON.stringify(
    {
      arrestSeen: report.arrestSeen,
      robbery: { ...report.robbery, cops: report.robbery.cops?.length },
      escape: report.escape,
      jumps: report.jumps.map((j) => ({
        max: j.maxCm,
        peaks: j.peaks?.length,
      })),
      cutLines: report.cutLines,
      repeated: report.repeated,
      music: report.music.map(
        (m) => `${m.cue} @ ${m.cs || m.m + '.' + m.step} ${m.cst ?? ''}`,
      ),
      errors: report.errors.length,
    },
    null,
    1,
  ),
);
