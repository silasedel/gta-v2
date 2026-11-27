#!/usr/bin/env node
// Police tackle (src/gameplay/police/tackle.js + game.grapple.npcTackle): real key presses (CDP) on the street by
// Nico's house, two stars, one foot officer behind a running suspect.
//   dodge     Space in the window: he dives past and lands on his face
//   early     Space before the window: the dodge is burned, the dive connects
//   escape    the dive connects, mashing G fills the break-free meter: up and away
//   natural   no forcing: the officer commits on his own while the suspect runs
//   pinned    no mashing: cuffed on the ground, busted
//   perl -e 'alarm shift; exec @ARGV' 700 node tools/v2/police/tackle.mjs [--cases dodge,early,escape,natural,pinned]
// -> docs/v2/shots/freeroam_nov21/tackle_*.jpg, docs/v2/reports/freeroam_nov21_tackle.json
import fs from 'node:fs';
import path from 'node:path';
import { withBrowser, GAME_READY, startGame } from '../browser.mjs';

const args = process.argv.slice(2);
const opt = {};
for (let i = 0; i < args.length; i++)
  if (args[i].startsWith('--'))
    opt[args[i].slice(2)] =
      args[i + 1] && !args[i + 1].startsWith('--') ? args[++i] : true;
const CASES = String(opt.cases || 'dodge,early,escape,natural,pinned').split(
  ',',
);
const DIR = path.resolve('docs/v2/shots/freeroam_nov21');
const REPORT = path.resolve('docs/v2/reports/freeroam_nov21_tackle.json');
fs.mkdirSync(DIR, { recursive: true });
const rep = { cases: {}, errors: [] };
const lim = (p, ms) =>
  Promise.race([
    p,
    new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms)),
  ]);

await withBrowser({ width: 1280, height: 720, maxSeconds: 660 }, async (b) => {
  const ev = (e) => lim(b.eval(e), 60000);
  const sleep = (ms) => b.sleep(ms);
  const shot = async (name) => {
    try {
      await lim(
        b.screenshot(path.join(DIR, `${name}.jpg`), {
          format: 'jpeg',
          quality: 86,
        }),
        40000,
      );
    } catch (e) {
      console.log('shot failed', name);
    }
  };
  const tap = async (code, ms = 50) => {
    await b.key(code, true, code === 'Space' ? ' ' : '');
    await sleep(ms);
    await b.key(code, false, code === 'Space' ? ' ' : '');
  };
  await b.goto('http://127.0.0.1:5200/?mute=1');
  await b.waitFor(GAME_READY + ' && !!game.grapple && !!game.police', 420);
  await startGame(b);
  const setup = await ev(`(() => {
    game.timeExternal = true; game.timeOfDay = 10.5;
    const H = game.nicoHouse;
    const e = game.city.roadGraph.nearestEdge(H.spot.x, H.spot.z, {}, 140);
    window.__T = { x: e.point.x, z: e.point.z, dx: e.dir.x, dz: e.dir.z };
    // the suspect on the road, an officer behind him; two stars (no shooting at an unarmed runner)
    // clear the street first (a frame apart from the new officer: a unit on the ground needs a tick to let go)
    window.__clear = () => {
      for (const u of game.police.units) if (u.active) game.police.despawnCop(u);
      game.wanted.clear?.('test');
      return true;
    };
    window.__place = (behind = 2.4, side = 0) => {
      const T = window.__T, P = game.player, pol = game.police;
      for (const u of pol.units) if (u.active) pol.despawnCop(u);
      game.wanted.clear?.('test');
      P.health = 100;
      const h = Math.atan2(T.dx, T.dz);
      game.teleport(T.x, undefined, T.z, h);
      game.cameraYaw = h + Math.PI; game.cameraPitch = 0.18;
      const cx = T.x - T.dx * behind - T.dz * side, cz = T.z - T.dz * behind + T.dx * side;
      const u = pol.spawnCop(new P.position.constructor(cx, P.position.y, cz), h);
      if (!u) return null;
      u.taseCd = 999; // no taser in this test: the tackle alone
      window.__cop = u;
      game.wanted.set(2, P.position, { visual: true });
      // the test's own setup pause is not giving up (arrest.js cuffs a suspect standing still by an officer)
      game.police.arrest.tackleGraceUntil = game.clock.elapsed + 4;
      return { cop: !!u, d: +Math.hypot(u.pos.x - P.position.x, u.pos.z - P.position.z).toFixed(2) };
    };
    window.__st = () => JSON.stringify({
      g: game.grapple.state, phase: game.police.arrest.tackle.phase,
      rag: game.playerRagdoll?.phase || null, speed: +(game.player.state.speed || 0).toFixed(2),
      busted: !!game.ui.arrested, cuff: !!game.police.arrest.cuff,
      d: window.__cop ? +Math.hypot(window.__cop.pos.x - game.player.position.x, window.__cop.pos.z - game.player.position.z).toFixed(2) : null,
      copRag: !!window.__cop?.rag, why: game.police.arrest.tackle.why(), script: game.player.script ? (game.player.script._owner || Object.keys(game.player.script).join('|')) : null, stars: game.wanted.level, stats: game.police.arrest.tackle.stats,
      log: game.police.arrest.tackle.log.slice(-5).map((l) => l.kind + (l.why ? ':' + l.why : '')),
      glog: game.grapple.log.slice(-3).map((l) => l.kind) });
    // break-free to control back, timed in the page (the hurried get-up)
    window.__esc = null; window.__up = null;
    game.on('grapple:tackleEscape', () => { window.__esc = performance.now(); window.__up = null; });
    game.updaters.push(() => {
      if (window.__esc && !window.__up && !game.player.ragdoll) window.__up = performance.now();
    });
    return JSON.stringify({ road: e.edge?.name || null });
  })()`);
  console.log('setup', setup);
  await sleep(2500);

  // run along the road, the officer behind; with force: he commits now
  async function runAndForce(force = true) {
    await b.key('KeyW', true);
    await b.key('ShiftLeft', true);
    await sleep(force ? 200 : 500);
    if (force) {
      const ok = await ev('game.police.arrest.tackle.force(window.__cop)');
      if (!ok) console.log('force refused', await ev('window.__st()'));
    }
  }
  async function stopRun() {
    await b.key('ShiftLeft', false);
    await b.key('KeyW', false);
  }
  async function waitCalm(sec = 12) {
    for (let i = 0; i < sec * 4; i++) {
      const calm = await ev(
        '!game.player.ragdoll && !game.grapple.tackled && !game.police.arrest.tackle.busy && !game.player.script',
      );
      if (calm) return true;
      await sleep(250);
    }
    return false;
  }

  if (CASES.includes('dodge')) {
    await ev('window.__clear()');
    await sleep(1200);
    console.log('place', await ev('JSON.stringify(window.__place(3.0))'));
    await sleep(700);
    await runAndForce();
    // tap the moment the window opens (screenshots are too slow to time against)
    for (let i = 0; i < 40; i++) {
      const t = await ev('game.police.arrest.tackle.cur?.t ?? -1');
      if (t >= 0.24 || t < 0) break;
      await sleep(20);
    }
    await tap('Space');
    await sleep(60);
    await shot('tackle_02_dodge_sidestep');
    await sleep(700);
    await stopRun();
    await shot('tackle_03_dodge_cop_missed');
    const st = JSON.parse(await ev('window.__st()'));
    rep.cases.dodge = {
      st,
      ok: st.stats.dodges >= 1 && !st.rag && st.stats.hits === 0,
    };
    console.log('dodge', JSON.stringify(rep.cases.dodge));
    // a dodge that failed: break free so the next case starts clean
    for (let i = 0; i < 40 && (await ev('!!game.grapple.tackled')); i++) {
      await tap('KeyG', 30);
      await sleep(40);
    }
    await waitCalm();
  }

  if (CASES.includes('early')) {
    await ev('window.__clear()');
    await sleep(1200);
    console.log('place', await ev('JSON.stringify(window.__place(3.0))'));
    await sleep(700);
    await runAndForce();
    await sleep(30);
    await tap('Space'); // far too early: burned
    await sleep(900);
    await stopRun();
    const st = JSON.parse(await ev('window.__st()'));
    rep.cases.early = { st, ok: st.log.includes('dodgeEarly') };
    console.log('early', JSON.stringify(rep.cases.early));
    // let it play out with mashing so the next case starts clean
    for (let i = 0; i < 30; i++) {
      await tap('KeyG', 30);
      await sleep(40);
    }
    await waitCalm(15);
  }

  if (CASES.includes('escape')) {
    await ev('window.__clear()');
    await sleep(1200);
    console.log('place', await ev('JSON.stringify(window.__place(2.8))'));
    await sleep(700);
    await runAndForce();
    await sleep(150);
    await shot('tackle_01_windup_tell');
    // mash from the moment he is down; the shot comes between taps (both on the ground, the meter up)
    for (let i = 0; i < 40; i++) {
      if (await ev('!!game.grapple.tackled')) break;
      await sleep(50);
    }
    await stopRun();
    for (let i = 0; i < 6; i++) {
      await tap('KeyG', 30);
      await sleep(45);
    }
    await shot('tackle_04_tackled_down');
    const hit = JSON.parse(await ev('window.__st()'));
    for (let i = 0; i < 8; i++) {
      await tap('KeyG', 30);
      await sleep(45);
    }
    await shot('tackle_05_break_free_meter');
    for (let i = 0; i < 24; i++) {
      await tap('KeyG', 30);
      await sleep(45);
    }
    await sleep(500);
    await shot('tackle_06_broke_free');
    const st = JSON.parse(await ev('window.__st()'));
    // how long from breaking free until he has control again (hurried get-up)
    for (let i = 0; i < 60 && !(await ev('window.__up')); i++) await sleep(100);
    const getUpMs = await ev(
      'window.__up && window.__esc ? Math.round(window.__up - window.__esc) : null',
    );
    // up, and away (a player who stays put next to the officer is giving up)
    for (let i = 0; i < 20 && (await ev('!!game.player.ragdoll')); i++)
      await sleep(250);
    await b.key('KeyW', true);
    await b.key('ShiftLeft', true);
    await sleep(1600);
    await shot('tackle_07_up_and_away');
    await sleep(1400);
    const after = JSON.parse(await ev('window.__st()'));
    await ev('window.__clear()'); // the officer leaves before he stops (standing by him = giving up)
    await stopRun();
    rep.cases.escape = {
      hit,
      st,
      after,
      getUpMs,
      ok: st.stats.escapes >= 1 && !after.busted && !after.cuff,
    };
    console.log('escape', JSON.stringify(rep.cases.escape));
    await waitCalm(15);
  }

  const REPEAT = +(opt.repeat || 1);
  for (let rep_i = 0; rep_i < REPEAT && CASES.includes('natural'); rep_i++) {
    await ev('window.__clear()');
    await sleep(1200);
    console.log('place', await ev('JSON.stringify(window.__place(3.4))'));
    // run at once: standing still by an officer at two stars counts as giving up (arrest.js)
    await sleep(400);
    await runAndForce(false);
    let saw = null;
    const trace = [];
    for (let i = 0; i < 40 && !saw; i++) {
      await sleep(150);
      const st = JSON.parse(await ev('window.__st()'));
      if (st.phase) saw = st;
      if (i % 3 === 0)
        trace.push(
          await ev(
            `(() => { const u = window.__cop; return [u.sees ? 'S' : '-', +(u.speed || 0).toFixed(1), +Math.hypot(u.pos.x - game.player.position.x, u.pos.z - game.player.position.z).toFixed(1), +(game.player.state.speed || 0).toFixed(1), u.mode, game.police.arrest.tackle.why()].join(' '); })()`,
          ),
        );
    }
    console.log('trace', trace.join(' | '));
    await sleep(1200);
    await stopRun();
    for (
      let i = 0;
      i < 80 &&
      (await ev('!!game.grapple.tackled || game.police.arrest.tackle.busy'));
      i++
    ) {
      await tap('KeyG', 30);
      await sleep(40);
    }
    const st = JSON.parse(await ev('window.__st()'));
    // clear the street before standing still (standing by an officer at two stars = giving up)
    await ev('window.__clear()');
    const key = REPEAT > 1 ? 'natural_' + (rep_i + 1) : 'natural';
    rep.cases[key] = { saw, st, ok: !!saw };
    console.log(key, JSON.stringify(rep.cases[key]));
    await waitCalm(15);
  }

  if (CASES.includes('pinned')) {
    await ev('window.__clear()');
    await sleep(1200);
    console.log('place', await ev('JSON.stringify(window.__place(2.8))'));
    await sleep(700);
    await runAndForce();
    await sleep(800);
    await stopRun();
    await sleep(2600);
    await shot('tackle_08_pinned_cuffed');
    let st = null;
    for (let i = 0; i < 20; i++) {
      st = JSON.parse(await ev('window.__st()'));
      if (st.busted) break;
      await sleep(250);
    }
    await sleep(600);
    await shot('tackle_09_busted');
    rep.cases.pinned = { st, ok: !!st.busted && st.stats.pinned >= 1 };
    console.log('pinned', JSON.stringify(rep.cases.pinned));
  }
  rep.errors = b.errors.slice(0, 30);
  console.log('console errors', b.errors.length, b.errors.slice(0, 5));
});
rep.ok = Object.values(rep.cases).every((c) => c.ok);
fs.writeFileSync(REPORT, JSON.stringify(rep, null, 2));
console.log(rep.ok ? 'PASS' : 'FAIL', REPORT);
process.exit(rep.ok ? 0 : 1);
