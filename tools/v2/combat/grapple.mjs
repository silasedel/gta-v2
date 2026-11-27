#!/usr/bin/env node
// Grapple test (game.grapple): grab in and out of reach, shove, throw, sprint tackle, an NPC grabbing the player,
// break-free by mashing and the timeout takedown. Real key presses (CDP) on a street next to Nico's house.
//   perl -e 'alarm shift; exec @ARGV' 900 node tools/v2/combat/grapple.mjs [--cases grab,far,throw,shove,tackle,npc]
// -> docs/v2/shots/grapple_nov20/<case>_<n>.jpg, docs/v2/reports/grapple-nov20.json
import fs from 'node:fs';
import path from 'node:path';
import { withBrowser, GAME_READY, startGame } from '../browser.mjs';

const args = process.argv.slice(2);
const opt = {};
for (let i = 0; i < args.length; i++)
  if (args[i].startsWith('--'))
    opt[args[i].slice(2)] =
      args[i + 1] && !args[i + 1].startsWith('--') ? args[++i] : true;
const CASES = String(
  opt.cases || 'grab,far,shove,throw,tackle,npc,npcfar,timeout',
).split(',');
const DIR = path.resolve('docs/v2/shots/grapple_nov20');
fs.mkdirSync(DIR, { recursive: true });
const rep = { cases: {}, errors: [] };
const lim = (p, ms) =>
  Promise.race([
    p,
    new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms)),
  ]);

await withBrowser({ width: 1280, height: 720, maxSeconds: 560 }, async (b) => {
  const ev = (e) => lim(b.eval(e), 60000);
  const sleep = (ms) => b.sleep(ms);
  const shot = async (name) => {
    try {
      await lim(
        b.screenshot(path.join(DIR, `${name}.jpg`), {
          format: 'jpeg',
          quality: 85,
        }),
        40000,
      );
    } catch (e) {
      console.log('shot failed', name);
    }
  };
  const tap = async (code, ms = 60) => {
    await b.key(code, true);
    await sleep(ms);
    await b.key(code, false);
  };
  await b.goto('http://127.0.0.1:5200/?mute=1');
  await b.waitFor(GAME_READY + ' && !!game.grapple', 420);
  await startGame(b);
  // a quiet stretch of street by the house; helpers on window
  const setup = await ev(`(() => {
    game.timeExternal = true; game.timeOfDay = 11;
    const H = game.nicoHouse;
    const e = game.city.roadGraph.nearestEdge(H.spot.x, H.spot.z, {}, 120);
    const d = e.dir;
    window.__T = { x: e.point.x + d.x * 10, z: e.point.z + d.z * 10, dx: d.x, dz: d.z };
    window.__place = (dist, faceAway = false, side = 0) => {
      const T = window.__T, P = game.player;
      const h = Math.atan2(T.dx, T.dz);
      game.teleport(T.x, undefined, T.z, h);
      P.health = 100;
      for (const q of game.peds.list) if (q.__test) { q.__test = false; q.reserved = false; q.despawnNow = true; }
      const px = T.x + T.dx * dist + -T.dz * side, pz = T.z + T.dz * dist + T.dx * side;
      const ped = game.peds.spawnAt({ x: px, z: pz }, { force: true });
      if (!ped) return null;
      ped.__test = true; ped.reserved = true; ped.pinned = 999;
      ped.state = 'talk'; ped.stateT = 1e9; ped.speed = 0; ped.nav = null;
      ped.heading = faceAway ? h : h + Math.PI;
      window.__ped = ped;
      game.cameraYaw = h + Math.PI * 0.62; game.cameraPitch = 0.12;
      return { ped: ped.id, d: +Math.hypot(ped.pos.x - P.position.x, ped.pos.z - P.position.z).toFixed(2) };
    };
    window.__st = () => JSON.stringify({ state: game.grapple.state, ped: window.__ped?.state, rag: !!window.__ped?.rag,
      reach: game.grapple.lastReach, gap: game.grapple.lastGap, prag: game.playerRagdoll?.phase || null,
      log: game.grapple.log.slice(-4).map((l) => l.kind + (l.reason ? ':' + l.reason : '') + (l.hit !== undefined ? ':' + l.hit : '')) });
    return JSON.stringify({ road: e.edge?.name || null });
  })()`);
  console.log('setup', setup);
  await sleep(2500);

  // ---- grab at 1 m, five times: always connects
  if (CASES.includes('grab')) {
    const out = [];
    for (let i = 0; i < 5; i++) {
      const pl = await ev(
        `JSON.stringify(window.__place(1.0, ${i % 2 === 1}))`,
      );
      await sleep(900);
      await b.key('KeyG', true);
      await sleep(120);
      if (i > 0)
        for (
          let k = 0;
          k < 20 && (await ev('game.grapple.state')) === 'reach';
          k++
        )
          await sleep(60);
      if (i === 0) {
        await shot('grab_0_reach');
        await sleep(300);
      }
      const st = JSON.parse(await ev('window.__st()'));
      if (i === 0) {
        await sleep(300);
        await shot('grab_1_hold');
        await ev(`game.cameraYaw = game.player.heading + Math.PI * 0.5`);
        await sleep(500);
        await shot('grab_2_hold_side');
      }
      if (i === 1) await shot('grab_3_hold_from_behind');
      st.gapAfter = await ev('game.grapple.lastGap');
      await b.key('KeyG', false);
      out.push({ pl: JSON.parse(pl), st });
      await ev('game.grapple.release()');
      await sleep(300);
    }
    rep.cases.grab = {
      trials: out,
      connected: out.filter((o) => o.st.state === 'hold').length,
    };
    console.log('grab', rep.cases.grab.connected, '/ 5');
  }

  // ---- grab at 3 m (and 1.8 m): never connects
  if (CASES.includes('far')) {
    const out = [];
    for (const dist of [3.0, 3.0, 3.0, 1.8, 1.8]) {
      await ev(`JSON.stringify(window.__place(${dist}))`);
      await sleep(800);
      await b.key('KeyG', true);
      await sleep(420);
      const st = JSON.parse(await ev('window.__st()'));
      await b.key('KeyG', false);
      out.push({ dist, st });
      await ev('game.grapple.release()');
      await sleep(400);
    }
    rep.cases.far = {
      trials: out,
      connected: out.filter((o) => o.st.state === 'hold').length,
    };
    console.log('far', rep.cases.far.connected, 'connected (want 0)');
  }

  // ---- shove (tap)
  if (CASES.includes('shove')) {
    await ev(`JSON.stringify(window.__place(1.0))`);
    await sleep(800);
    await tap('KeyG', 50);
    await sleep(160);
    await shot('shove_0');
    await sleep(500);
    await shot('shove_1');
    rep.cases.shove = JSON.parse(await ev('window.__st()'));
    console.log('shove', JSON.stringify(rep.cases.shove.log));
  }

  // ---- throw from a hold
  if (CASES.includes('throw')) {
    await ev(`JSON.stringify(window.__place(1.0))`);
    await sleep(800);
    await b.key('KeyG', true);
    await sleep(500);
    await b.key('KeyG', false);
    const held = JSON.parse(await ev('window.__st()')).state;
    await ev(`game.cameraYaw = game.player.heading + Math.PI * 0.5`);
    await sleep(400);
    await shot('throw_0_hold');
    await tap('KeyG');
    await sleep(120);
    await shot('throw_1_release');
    await sleep(250);
    await shot('throw_2_air');
    await sleep(600);
    await shot('throw_3_ground');
    const mid = JSON.parse(await ev('window.__st()'));
    mid.body = JSON.parse(
      await ev(`(() => { const p = window.__ped, P = game.player.position, h = p.char.getBone?.('Hips');
        const hp = h ? h.getWorldPosition(new game.THREE.Vector3()) : null;
        return JSON.stringify({ d: +Math.hypot(p.pos.x - P.x, p.pos.z - P.z).toFixed(2), vis: p.root.visible,
          hipsY: hp ? +(hp.y - P.y).toFixed(2) : null, hipsD: hp ? +Math.hypot(hp.x - P.x, hp.z - P.z).toFixed(2) : null }); })()`),
    );
    let upT = null;
    const t0 = Date.now();
    for (let i = 0; i < 60; i++) {
      const s = await ev('window.__ped?.state');
      if (s === 'gettingUp' && upT === null) {
        upT = (Date.now() - t0) / 1000;
        await sleep(700);
        await shot('throw_4_getup');
      }
      if (upT !== null && s !== 'gettingUp' && s !== 'down') break;
      await sleep(200);
    }
    rep.cases.throw = {
      held,
      mid,
      getUpAfter: upT,
      end: JSON.parse(await ev('window.__st()')),
    };
    console.log('throw', JSON.stringify(rep.cases.throw));
  }

  // ---- sprint tackle
  if (CASES.includes('tackle')) {
    await ev(`JSON.stringify(window.__place(9.0))`);
    await ev(`game.cameraYaw = game.player.heading + Math.PI; 1`);
    await sleep(900);
    await b.key('ShiftLeft', true, 'Shift');
    await b.key('KeyW', true);
    let d = 9;
    for (let i = 0; i < 200 && d > 2.3; i++) {
      await sleep(20);
      d = await ev(
        'Math.hypot(window.__ped.pos.x - game.player.position.x, window.__ped.pos.z - game.player.position.z)',
      );
    }
    const speed = await ev('game.player.state.speed');
    await tap('KeyG', 40);
    await b.key('KeyW', false);
    await b.key('ShiftLeft', false, 'Shift');
    await ev(`game.cameraYaw = game.player.heading + Math.PI * 0.5; 1`);
    await sleep(150);
    await shot('tackle_0_dive');
    await sleep(250);
    await shot('tackle_1_contact');
    await sleep(700);
    await shot('tackle_2_down');
    const t0 = Date.now();
    let playerUp = null;
    let pedUp = null;
    for (let i = 0; i < 80 && (playerUp === null || pedUp === null); i++) {
      const s = JSON.parse(
        await ev(
          `JSON.stringify({ p: game.playerRagdoll?.phase || null, ped: window.__ped.state })`,
        ),
      );
      const t = (Date.now() - t0) / 1000;
      if (playerUp === null && i > 3 && !s.p) {
        playerUp = t;
        await shot('tackle_3_player_up');
      }
      if (pedUp === null && i > 3 && s.ped !== 'down' && s.ped !== 'gettingUp')
        pedUp = t;
      await sleep(150);
    }
    await shot('tackle_4_both_up');
    rep.cases.tackle = {
      speedAtPress: +speed.toFixed(2),
      distAtPress: +d.toFixed(2),
      playerUp,
      pedUp,
      log: JSON.parse(await ev('window.__st()')).log,
    };
    console.log('tackle', JSON.stringify(rep.cases.tackle));
  }

  // ---- an NPC grabs the player, the player mashes free
  if (CASES.includes('npc')) {
    await ev(`JSON.stringify(window.__place(0.95))`);
    await sleep(800);
    const ok = await ev(
      `(() => { window.__h = game.grapple.npcGrab(window.__ped, game.player, { line: 'Hey! You can\\'t be down here!', timeout: 8 }); return !!window.__h; })()`,
    );
    await sleep(500);
    await ev(`game.cameraYaw = game.player.heading + Math.PI * 0.55; 1`);
    await sleep(200);
    await shot('npc_0_held');
    const st0 = await ev('window.__h?.state');
    const t0 = Date.now();
    let presses = 0;
    while (Date.now() - t0 < 6000) {
      const s = await ev('window.__h.state');
      if (s !== 'hold') break;
      // about 7 presses a second, the way a player mashes
      for (let k = 0; k < 3; k++) {
        await tap('KeyG', 25);
        presses++;
        await sleep(90);
      }
      if (presses === 3) await shot('npc_1_struggle');
    }
    const esc = (Date.now() - t0) / 1000;
    await sleep(150);
    await shot('npc_2_escaped');
    rep.cases.npc = {
      ok,
      stateAfterLunge: st0,
      final: await ev('window.__h.state'),
      presses,
      seconds: +esc.toFixed(2),
    };
    console.log('npc', JSON.stringify(rep.cases.npc));
  }

  // ---- an NPC 3 m away cannot grab
  if (CASES.includes('npcfar')) {
    await ev('game.grapple.release(); 1');
    await ev(`JSON.stringify(window.__place(3.0))`);
    await sleep(600);
    rep.cases.npcfar = {
      handle: await ev(`!!game.grapple.npcGrab(window.__ped, game.player, {})`),
    };
    console.log('npcfar', JSON.stringify(rep.cases.npcfar));
  }

  // ---- no mashing: timeout -> takedown
  if (CASES.includes('timeout')) {
    await ev('game.grapple.release(); game.playerRagdoll?.release?.(); 1');
    await sleep(1500);
    await ev(`JSON.stringify(window.__place(0.9, false, 0.3))`);
    await sleep(800);
    await ev(
      `(() => { window.__h = game.grapple.npcGrab(window.__ped, game.player, { timeout: 2.5 }); return !!window.__h; })()`,
    );
    const t0 = Date.now();
    let s = null;
    while (Date.now() - t0 < 6000) {
      s = await ev('window.__h?.state');
      if (s !== 'hold' && s !== 'reach') break;
      await sleep(100);
    }
    const t = (Date.now() - t0) / 1000;
    await sleep(400);
    await shot('timeout_0_takedown');
    rep.cases.timeout = {
      state: s,
      seconds: +t.toFixed(2),
      prag: await ev('game.playerRagdoll?.phase || null'),
    };
    console.log('timeout', JSON.stringify(rep.cases.timeout));
  }

  rep.stats = JSON.parse(await ev('JSON.stringify(game.grapple.stats)'));
  rep.errors = b.errors;
  console.log('console errors', b.errors.length, b.errors.slice(0, 5));
});
fs.mkdirSync('docs/v2/reports', { recursive: true });
// cases merge into the report across runs (run a subset with --cases)
const REPORT = 'docs/v2/reports/grapple-nov20.json';
let prev = {};
try {
  prev = JSON.parse(fs.readFileSync(REPORT, 'utf8'));
} catch (e) {
  prev = {};
}
const merged = {
  ...prev,
  ...rep,
  cases: { ...(prev.cases || {}), ...rep.cases },
};
fs.writeFileSync(REPORT, JSON.stringify(merged, null, 2));
