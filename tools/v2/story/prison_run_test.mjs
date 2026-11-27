#!/usr/bin/env node
// The prison walk gone wrong (src/story/missions/lib/intro2Breakout.js): starts intro2.prisonWalk, tries a cell door (E),
// keeps Mari away from the officers until the buzzer and the backup come, then lets them catch her; follows the escort
// cutscene into intro2.counselor1. Also checks that a long subtitle stays on one line. Screenshots to --out.
//   node tools/v2/story/prison_run_test.mjs [--port 5261] [--out docs/v2/shots/prison_run_nov22] [--normal]
// --normal: the plain path instead (dev auto-follow behind the officer, no straying).
import fs from 'node:fs';
import { withBrowser, startGame } from '../browser.mjs';

const a = process.argv.slice(2);
const o = {};
for (let i = 0; i < a.length; i++) {
  if (a[i].startsWith('--'))
    o[a[i].slice(2)] = a[i + 1] && !a[i + 1].startsWith('--') ? a[++i] : true;
}
const PORT = o.port || 5261;
const OUT = o.out || 'docs/v2/shots/prison_run_nov22';
fs.mkdirSync(OUT, { recursive: true });

const STATE = `JSON.stringify((() => {
  const s = game.story.active;
  const B = s?.ctx?.data?.breakout;
  const sub = document.querySelector('.st-sub');
  return {
    id: s?.def?.id, step: s?.def?.steps?.[s?.index ?? -1]?.id ?? s?.index,
    cs: game.story.cutscenes?.active?.id || null,
    run: B ? { active: B.active, backup: B.backup, caught: B.caught, done: B.done, t: +B.t.toFixed(1) } : null,
    sub: sub && sub.classList.contains('on') ? sub.textContent : '',
    subH: sub ? sub.getBoundingClientRect().height : 0,
    rag: !!game.player.ragdoll,
    px: +game.player.position.x.toFixed(2),
    vx: game.playerCharacter?.root ? +game.playerCharacter.root.position.x.toFixed(2) : null,
    gx: s?.ctx?.h?.guard ? +s.ctx.h.guard.root.position.x.toFixed(2) : null,
    cx: s?.ctx?.h?.co1 ? +s.ctx.h.co1.root.position.x.toFixed(2) : null,
  };
})())`;

await withBrowser({ width: 1280, height: 720, maxSeconds: 290 }, async (b) => {
  const log = (...m) => console.log(...m);
  const state = async () => JSON.parse(await b.eval(STATE));
  await b.goto(`http://127.0.0.1:${PORT}/?mute`);
  await startGame(b);
  await b.eval(`(game.story.startMission('intro2.prisonWalk'), true)`);
  await b.waitFor(
    'game.story.active && game.story.active.ctx && game.story.active.ctx.h.guard && !game.story.cutscenes?.active && !document.querySelector(".pm-cine-black[style*=\\"opacity: 1\\"]")',
    180,
  );
  await b.sleep(2500);
  log('start', JSON.stringify(await state()));

  // one line, always: a long subtitle splits into consecutive one-line parts
  const parts = await b.eval(`(async () => {
    const ui = await import('/src/story/ui.js');
    const long = 'I don’t want the report. I want it from you, in your own words, the whole thing. Start with that morning and do not skip the part where you walked in.';
    ui.subtitle('Counselor Hale', long, 9000);
    const el = document.querySelector('.st-sub');
    const seen = [];
    for (let i = 0; i < 18; i++) {
      seen.push([el.textContent, Math.round(el.getBoundingClientRect().height), el.style.fontSize]);
      await new Promise((r) => setTimeout(r, 500));
    }
    return JSON.stringify(seen.filter((s, i) => i === 0 || s[0] !== seen[i - 1][0]));
  })()`);
  log('subtitle parts', parts);
  await b.eval(`(async () => { const ui = await import('/src/story/ui.js'); ui.subtitle('Counselor Hale', 'I don’t want the report. I want it from you, in your own words, the whole thing. Start with that morning.', 6000); return 1; })()`);
  await b.sleep(400);
  await b.screenshot(`${OUT}/sub_one_line.jpg`);

  if (o.normal) {
    // the plain path: 2 m behind the officer until the door scene, then the counselor
    for (let i = 0; i < 90; i++) {
      const s = await state();
      if (i % 10 === 0) log('normal', JSON.stringify(s));
      if (s.cs || s.id !== 'intro2.prisonWalk') break;
      await b.eval(`(() => { const c = game.story.active.ctx; const st = game.story.active.def.steps[0]; st.auto(c); return 1; })()`);
      await b.sleep(400);
    }
    log('normal end', JSON.stringify(await state()));
    await b.sleep(9000);
    log('after door', JSON.stringify(await state()));
  } else {
    // try a cell door down the corridor
    await b.eval(`(async () => {
      const m = await import('/src/story/sets/prison.js');
      const p = m.prisonSpot({ x: 8.8, z: 1.15, heading: 0 });
      game.teleport(p.x, p.y, p.z, 0);
      return 1;
    })()`);
    await b.sleep(1200);
    await b.screenshot(`${OUT}/run_01_door_prompt.jpg`);
    await b.key('KeyE', true, 'e');
    await b.sleep(80);
    await b.key('KeyE', false, 'e');
    await b.sleep(700);
    log('door', JSON.stringify(await state()));
    await b.screenshot(`${OUT}/run_02_door_tried.jpg`);
    // keep away from them (a hop every 0.5 s to the far side of the corridor from the nearest officer)
    let shotBackup = false;
    for (let i = 0; i < 40; i++) {
      await b.eval(`(async () => {
        const m = await import('/src/story/sets/prison.js');
        const c = game.story.active.ctx;
        const S = m.PRISON.site;
        const offs = ['guard', 'co1', 'co2'].map((k) => c.h[k]?.root?.position).filter(Boolean);
        const P = game.player.position;
        let best = null, bestD = -1;
        for (let x = -2; x <= 28; x += 2) {
          const w = { x: S.x + x, z: S.z };
          const d = Math.min(...offs.map((q) => Math.hypot(q.x - w.x, q.z - w.z)));
          if (d > bestD && Math.abs(w.x - P.x) < 8) { bestD = d; best = w; }
        }
        if (best) game.teleport(best.x, S.y, best.z, Math.PI / 2);
        return 1;
      })()`);
      await b.sleep(500);
      const s = await state();
      if (i % 4 === 0) log('chase', JSON.stringify(s));
      if (s.run?.backup && !shotBackup && s.run.t > 11) {
        shotBackup = true;
        await b.screenshot(`${OUT}/run_03_backup.jpg`);
      }
      if (s.run?.caught) break;
    }
    // stop running: they get her
    for (let i = 0; i < 30; i++) {
      const s = await state();
      if (s.run?.caught) break;
      await b.sleep(500);
    }
    await b.sleep(700);
    log('caught', JSON.stringify(await state()));
    await b.screenshot(`${OUT}/run_04_caught.jpg`);
    for (let i = 0; i < 30; i++) {
      const s = await state();
      if (s.cs) break;
      await b.sleep(500);
    }
    await b.sleep(2600);
    log('escort', JSON.stringify(await state()));
    await b.screenshot(`${OUT}/run_05_escort.jpg`);
    await b.sleep(1400);
    log('escort2', JSON.stringify(await state()));
    await b.sleep(2800);
    log('escort3', JSON.stringify(await state()));
    await b.screenshot(`${OUT}/run_06_escort_door.jpg`);
    await b.sleep(5000);
    log('after', JSON.stringify(await state()));
  }
  await b.sleep(3000);
  log('end', JSON.stringify(await state()));
  await b.screenshot(`${OUT}/run_07_next.jpg`);
  log('ERRORS', JSON.stringify(b.errors));
});
