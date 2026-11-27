#!/usr/bin/env node
// Story score check (src/audio/score.v2.js, music_nov20): plays the real opening cutscene, then every other cue's
// scene id as a short stand-in cutscene, a briefing and a chase step of a later mission, the car radio under the
// score, the fail / busted / hospital stings with the real arrest and death, and measures the score bus (RMS and
// peak), the limiter output (clipping) and the radio bus. Report: docs/v2/reports/music_nov20.json.
//   node tools/v2/music/score_test.mjs [--skip-opening]
import fs from 'node:fs';
import path from 'node:path';
import { withBrowser, GAME_READY, startGame } from '../browser.mjs';

const BASE = 'http://127.0.0.1:5200/';
const SKIP_OPENING = process.argv.includes('--skip-opening');
const SHOTS = path.resolve('docs/v2/shots/music_nov20');
const REPORT = path.resolve(
  process.argv.includes('--duck')
    ? 'docs/v2/reports/music_nov20_duck.json'
    : process.argv.includes('--nov21')
      ? 'docs/v2/reports/music_nov21.json'
      : 'docs/v2/reports/music_nov20.json',
);
fs.mkdirSync(SHOTS, { recursive: true });
const report = {
  opening: [],
  scenes: {},
  radio: null,
  stings: {},
  bust: [],
  death: [],
  fail: [],
  errors: [],
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const PROBE = `(() => {
  const A = game.audio, ctx = A.ctx;
  const an = ctx.createAnalyser(); an.fftSize = 4096; A.scoreBus.connect(an);
  const buf = new Float32Array(4096);
  window.__sp = () => { an.getFloatTimeDomainData(buf); let s = 0, p = 0;
    for (const x of buf) { s += x * x; const a = Math.abs(x); if (a > p) p = a; }
    return { rms: +(10 * Math.log10(s / buf.length + 1e-12)).toFixed(1), pk: +(20 * Math.log10(p + 1e-9)).toFixed(1) }; };
  window.__sample = () => { const m = A.meter(); const st = game.score.state(); const cs = game.story.cutscenes.active;
    return { score: __sp(), cue: st.cue, ct: st.t, fading: st.fading, duck: st.duck, radioHeld: st.radioHeld,
      speaking: A.dialogueOn, radio: m.radio, mix_pk: m.mix_pk, cs: cs ? cs.id : null, cst: cs && cs.t0 ? +cs.t.toFixed(1) : null }; };
  return ctx.state;
})()`;

const fake = (id, dur) => `(async () => {
  const P = game.player.position;
  const r = await game.story.playCutscene({ id: ${JSON.stringify(id)}, fadeIn: false, readyMaxMs: 800,
    shots: [{ dur: ${dur}, mm: 35, from: { pos: [P.x + 4, P.y + 2.2, P.z + 4], look: [P.x, P.y + 1.4, P.z] } }] });
  return r && !r.busy;
})()`;

await withBrowser({ width: 1280, height: 720, maxSeconds: 900 }, async (b) => {
  const lg = (...a) =>
    console.log(new Date().toISOString().slice(11, 19), ...a);
  await b.goto(BASE + '?mute&intro=1');
  await b.waitFor(GAME_READY, 600);
  await startGame(b);
  await b.eval('game.audio.ctx && game.audio.ctx.resume()');
  lg('game started, audio', await b.eval(PROBE));
  b.errors.length = 0;
  const sample = () => b.eval('__sample()');

  // --nov21: the user's own picks: each starts at its planned point on the scene clock, the swamp clip hands over to
  // Wrath, the casino steps and the yacht scene start the big moments, the busted night plays the user's jail song
  if (process.argv.includes('--nov21')) {
    const out = {};
    const watch = async (label, id, dur, secs) => {
      const p = b.eval(fake(id, dur));
      const rows = [];
      for (let i = 0; i < secs * 2; i++) {
        await sleep(500);
        const s = await sample();
        rows.push({
          cst: s.cst,
          cue: s.cue,
          ct: s.ct,
          rms: s.score.rms,
          pk: s.score.pk,
          mix_pk: s.mix_pk,
        });
      }
      await p.catch(() => null);
      out[label] = rows;
      const starts = {};
      for (const r of rows) {
        if (r.cue && r.ct != null && r.cst != null && !(r.cue in starts))
          starts[r.cue] = +(r.cst - r.ct).toFixed(2);
      }
      lg(
        label,
        'cue starts on the scene clock',
        JSON.stringify(starts),
        '| pk max',
        Math.max(...rows.map((r) => r.pk)),
        'mix pk max',
        Math.max(...rows.map((r) => r.mix_pk)),
      );
    };
    await watch('counselor1', 'counselor1.interview', 20, 24);
    await watch('robbery', 'robbery.cafe', 12, 22);
    await b.eval('game.score.stop(0.3), 1');
    await watch('dock', 'intro2.switchNico.dock', 8, 30);
    await watch('rescue', 'intro2.swamp.rescue', 12, 32);
    await b.eval('game.score.stop(0.3), 1');
    await sleep(1000);
    await watch('yacht', 'yachtParty.arrival', 6, 8);
    await b.eval(
      `game.emit('mission:start', { id: 'story3.casino' }), game.emit('mission:step', { id: 'story3.casino', step: 9, name: 'dock' }), 1`,
    );
    const r = [];
    for (let i = 0; i < 6; i++) {
      await sleep(1000);
      r.push((await sample()).cue);
    }
    await b.eval(
      `game.emit('mission:step', { id: 'story3.casino', step: 11, name: 'lose' }), 1`,
    );
    for (let i = 0; i < 3; i++) {
      await sleep(1000);
      r.push((await sample()).cue);
    }
    await b.eval(
      `game.emit('mission:step', { id: 'story3.casino', step: 12, name: 'lockup' }), 1`,
    );
    for (let i = 0; i < 4; i++) {
      await sleep(1000);
      r.push((await sample()).cue);
    }
    out.casino = r;
    lg('casino dock / lose / lockup ->', r.join(' '));
    await b.eval(`game.emit('mission:quit', { id: 'story3.casino' }), 1`);
    await sleep(2000);
    await b.eval(
      `(() => { const P = game.player; game.wanted.set(1, P.position, { visual: true }); game.gameplay.G.bust(); return 1; })()`,
    );
    const j = [];
    for (let i = 0; i < 14; i++) {
      await sleep(1000);
      j.push((await sample()).cue || '-');
    }
    out.jail = j;
    lg('busted ->', j.join(' '));
    out.loaded = await b.eval(
      `performance.getEntriesByType('resource').map((e) => e.name).filter((n) => /\\.(ogg|mp3)$/.test(n) && /music/.test(n)).map((n) => new URL(n).pathname)`,
    );
    lg('music files loaded', JSON.stringify(out.loaded));
    out.errors = b.errors.slice();
    report.nov21 = out;
    lg('console errors', b.errors.length, b.errors.slice(0, 5));
    return;
  }
  // --duck: a scene with subtitles only (no recordings): the score sits 6 dB under each line
  if (process.argv.includes('--duck')) {
    const P = 'game.player.position';
    const p =
      b.eval(`(async () => { const P = ${P}; await game.story.playCutscene({ id: 'counselor1.interview', fadeIn: false, readyMaxMs: 800,
      shots: [{ dur: 20, mm: 35, from: { pos: [P.x + 4, P.y + 2.2, P.z + 4], look: [P.x, P.y + 1.4, P.z] } }],
      lines: [{ at: 2, who: 'Test', text: 'A line.', ms: 2000 }, { at: 6, who: 'Test', text: 'Another.', ms: 1500 }] }); return 1; })()`);
    const rows = [];
    for (let i = 0; i < 46; i++) {
      await sleep(500);
      rows.push(await sample());
    }
    await p.catch(() => null);
    report.duck = rows.map((r) => ({
      cst: r.cst,
      cue: r.cue,
      duck: r.duck,
      rms: r.score.rms,
    }));
    lg('duck ->', rows.map((r) => `${r.cst}:${r.cue}:${r.duck}`).join(' '));
    report.errors = b.errors.slice();
    lg('console errors', b.errors.length, b.errors.slice(0, 5));
    return;
  }
  // ---- 1. the real opening (Restart Story + Play)
  if (!SKIP_OPENING) {
    await b.eval(
      `(async () => { await game.story.restartStory({ save: false }); game.story.beginPlay(); return 1; })()`,
    );
    let seen = false;
    const t0 = Date.now();
    let shot1 = false,
      shot2 = false;
    while ((Date.now() - t0) / 1000 < 150) {
      const s = await sample();
      report.opening.push(s);
      if (s.cs === 'opening.meet') seen = true;
      if (s.cst != null)
        lg(
          'opening',
          s.cst,
          s.cue,
          s.ct,
          'score',
          s.score.rms,
          'pk',
          s.score.pk,
          'speak',
          s.speaking,
          'mix_pk',
          s.mix_pk,
        );
      if (!shot1 && s.cst > 20) {
        shot1 = true;
        await b.screenshot(path.join(SHOTS, 'opening_street.jpg'));
      }
      if (!shot2 && s.cst > 46) {
        shot2 = true;
        await b.screenshot(path.join(SHOTS, 'opening_prison.jpg'));
      }
      if (seen && !s.cs) {
        // 6 s into the cell: the prison cue fades out on its own
        for (let i = 0; i < 6; i++) {
          await sleep(1000);
          report.opening.push(await sample());
        }
        break;
      }
      await sleep(1000);
    }
    await b.eval('game.story.quitMission(), 1');
    await sleep(2500);
  }

  // ---- 2. every other scene as a stand-in cutscene with the real id
  const SCENES = [
    ['counselor1.interview', 6],
    ['robbery.cafe', 5],
    ['robbery.police', 5],
    ['arrest.cafe', 9],
    ['counselor2.aftermath', 6],
    ['intro2.switchNico.dock', 5],
    ['intro2.smuggling.chase', 5],
    ['intro2.packages.radio', 5],
    ['intro2.swamp.arrival', 5],
    ['intro2.swamp.rescue', 5],
    ['intro2.seaplane.liftoff', 5],
    ['intro2.seaplane.paid', 5],
    ['intro2.home.night', 9],
  ];
  for (const [id, dur] of SCENES) {
    const p = b.eval(fake(id, dur));
    const rows = [];
    for (let i = 0; i < dur + 3; i++) {
      await sleep(1000);
      rows.push(await sample());
    }
    await p.catch(() => null);
    const last = rows[rows.length - 1];
    report.scenes[id] = rows;
    lg(
      id,
      '->',
      rows.map((r) => r.cue || '-').join(' '),
      '| last rms',
      last.score.rms,
      'pk',
      Math.max(...rows.map((r) => r.score.pk)),
    );
  }
  await b.eval('game.score.stop(0.5), 1');
  await sleep(1500);
  // a later mission: the briefing bed, then the chase and a calm step
  await b.eval(`game.emit('mission:start', { id: 'story2.musictest' }), 1`);
  {
    const p = b.eval(fake('s2.musictest.brief', 5));
    const rows = [];
    for (let i = 0; i < 8; i++) {
      await sleep(1000);
      rows.push(await sample());
    }
    await p.catch(() => null);
    report.scenes['s2.musictest.brief'] = rows;
    lg('brief ->', rows.map((r) => r.cue || '-').join(' '));
    await b.eval(
      `game.emit('mission:step', { id: 'story2.musictest', step: 1, name: 'chase' }), 1`,
    );
    const r2 = [];
    for (let i = 0; i < 4; i++) {
      await sleep(1000);
      r2.push(await sample());
    }
    await b.eval(
      `game.emit('mission:step', { id: 'story2.musictest', step: 2, name: 'drop' }), 1`,
    );
    for (let i = 0; i < 6; i++) {
      await sleep(1000);
      r2.push(await sample());
    }
    report.scenes['story2.musictest.chase'] = r2;
    lg('chase/drop ->', r2.map((r) => r.cue || '-').join(' '));
    await b.eval(`game.emit('mission:quit', { id: 'story2.musictest' }), 1`);
  }

  // ---- 3. the car radio under the score
  {
    const R = {};
    lg(
      'car',
      await b.eval(`(() => { game.teleport(-1003, undefined, 5190, 0); const P = game.player;
      const v = game.vehicles.spawn('sedan', P.position.clone(), P.heading || 0, {}); if (!v) return 'no car';
      game.enterVehicle(v); return 1; })()`),
    );
    await sleep(3000);
    await b.eval(
      `(() => { const A = game.audio; const i = A.stations.findIndex((s) => s.id === 'pulse'); A.setStation(i >= 0 ? i : 0); return 1; })()`,
    );
    await sleep(7000);
    const avg = async (n) => {
      const v = [];
      for (let i = 0; i < n; i++) {
        v.push(await sample());
        await sleep(500);
      }
      const ok = v.map((x) => x.radio).filter((x) => x > -100);
      return {
        radio: +(
          ok.reduce((a, x) => a + x, 0) / Math.max(1, ok.length)
        ).toFixed(1),
        score: v.map((x) => x.score.rms),
        held: v.map((x) => x.radioHeld),
      };
    };
    R.before = await avg(6);
    await b.eval(`game.score.play('smuggle'), 1`);
    await sleep(2500);
    R.during = await avg(6);
    await b.eval(`game.score.stop(1), 1`);
    await sleep(4500);
    R.after = await avg(6);
    report.radio = R;
    lg(
      'radio before',
      R.before.radio,
      'during',
      R.during.radio,
      'after',
      R.after.radio,
    );
    await b.eval(
      `(() => { game.audio.setStation(-1); if (game.player.state.inVehicle) game.exitVehicle(); return 1; })()`,
    );
    await sleep(2000);
  }

  // ---- 4. stings over a loud cue: peaks at the limiter
  for (const id of ['sting_fail', 'sting_busted', 'sting_hospital']) {
    await b.eval(`game.score.play('chase'), 1`);
    await sleep(2000);
    await b.eval(`game.score.sting('${id}'), 1`);
    const v = [];
    for (let i = 0; i < 16; i++) {
      v.push(await sample());
      await sleep(400);
    }
    report.stings[id] = v;
    lg(
      id,
      'score pk max',
      Math.max(...v.map((x) => x.score.pk)),
      'mix pk max',
      Math.max(...v.map((x) => x.mix_pk)),
      'duck',
      v.map((x) => x.duck).join(','),
    );
    await b.eval(`game.score.stop(0.3), 1`);
    await sleep(1200);
  }

  // ---- 5. busted: the sting, the booking with the jail cue, the release
  await b.eval(`game.score.play('keys'), 1`);
  await sleep(1500);
  await b.eval(
    `(() => { const P = game.player; game.wanted.set(1, P.position, { visual: true }); game.gameplay.G.bust(); return 1; })()`,
  );
  for (let i = 0; i < 34; i++) {
    const s = await sample();
    s.jail = await b.eval(`document.body.classList.contains('pl-jail-on')`);
    s.log = (await b.eval('game.score.state().log')).slice(-2);
    report.bust.push(s);
    if (i === 12) await b.screenshot(path.join(SHOTS, 'busted_jail.jpg'));
    await sleep(1000);
  }
  lg(
    'bust ->',
    report.bust.map((r) => (r.jail ? '*' : '') + (r.cue || '-')).join(' '),
  );

  // ---- 6. wasted: the score stops, the hospital phrase after the respawn
  await b.eval(`game.score.play('rescue'), 1`);
  await sleep(2000);
  await b.eval(`(() => { game.player.health = 0; return 1; })()`);
  for (let i = 0; i < 12; i++) {
    const s = await sample();
    s.dead = await b.eval('!!game.ui.dead');
    s.log = (await b.eval('game.score.state().log')).slice(-2);
    report.death.push(s);
    await sleep(1000);
  }
  lg(
    'death ->',
    report.death.map((r) => (r.dead ? '+' : '') + (r.cue || '-')).join(' '),
    report.death.at(-1).log,
  );

  // ---- 7. a mission fail (no death): the fail sting once the screen is up
  await b.eval(`game.score.play('robbery'), 1`);
  await sleep(1500);
  await b.eval(
    `game.emit('mission:fail', { id: 'story2.musictest', reason: 'test' }), 1`,
  );
  for (let i = 0; i < 5; i++) {
    const s = await sample();
    s.log = (await b.eval('game.score.state().log')).slice(-2);
    report.fail.push(s);
    await sleep(700);
  }
  lg('fail ->', report.fail.at(-1).log);

  report.errors = b.errors.slice();
  lg('console errors', b.errors.length, b.errors.slice(0, 5));
});
fs.writeFileSync(REPORT, JSON.stringify(report, null, 1));
console.log('report', REPORT);
