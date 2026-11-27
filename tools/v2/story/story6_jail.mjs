#!/usr/bin/env node
// The walk-in jail (src/gameplay/police/walkInJail.js): boots the game, skips the intro (Free Roam), walks Nico into
// the downtown precinct's lobby (still), then gets him busted on the street outside and plays the night two ways:
//   --way sleep    lie down on the bunk -> morning release (bail paid)
//   --way pick     pick the cell lock (the timing game), out the back to the cruiser, three stars
// Stills: docs/v2/shots/missions_nov22/jail/; report docs/v2/reports/story6-jail-<way>.json.
//   perl -e 'alarm shift; exec @ARGV' 420 node tools/v2/story/story6_jail.mjs --way pick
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
const WAY = o.way || 'pick';
const DIR = path.resolve('docs/v2/shots/missions_nov22/jail');
const REPORT = path.resolve(`docs/v2/reports/story6-jail-${WAY}.json`);
fs.mkdirSync(DIR, { recursive: true });
const report = { when: new Date().toISOString(), way: WAY, log: [], errors: [] };

await withBrowser({ width: 1280, height: 720, maxSeconds: 400 }, async (b) => {
  const T0 = Date.now();
  const lg = (m) => {
    console.log(`[${Math.round((Date.now() - T0) / 1000)}s] ${m}`);
    report.log.push(m);
  };
  const shot = (n) => b.screenshot(path.join(DIR, `${WAY}_${n}.png`));
  await b.goto(`http://127.0.0.1:${o.port || 5261}/?mute=1&intro=0`);
  await b.waitFor(GAME_READY, 600);
  await startGame(b);
  await b.eval(`(async () => {
    game.story.quitMission();
    game.story.state.reset();
    await game.story.skipIntro({ save: false });
    window.__ev = [];
    for (const e of ['jail:walkIn', 'police:released', 'police:escaped', 'arrest']) game.on(e, (d) => window.__ev.push(e));
    return 1;
  })()`);
  b.errors.length = 0;
  // the precinct store next to the HQ station (storefront 2135)
  const near = await b.eval(`(async () => {
    game.timeOfDay = 13;
    game.teleport(407, null, -110, 0);
    for (let i = 0; i < 60; i++) {
      const s = (game.interiorsV2?.list || []).find((x) => x.type === 'police' && x.sf?.id === 2135);
      if (s?.built && s.precinct) {
        const p = s.toWorld(s.precinct.lobby.x, s.precinct.lobby.z);
        game.walkInJail.place({ x: p.x, y: s.baseY, z: p.z });
        game.player.heading = s.facing + Math.PI;
        return JSON.stringify({ ok: true, name: s.precinct.name });
      }
      if (s) {
        const p = s.toWorld(0, s.D / 2 + 4);
        game.teleport(p.x, null, p.z, s.facing + Math.PI);
      }
      await new Promise((r) => setTimeout(r, 1000));
    }
    return JSON.stringify({ ok: false, n: (game.interiorsV2?.list || []).filter((x) => x.type === 'police').length });
  })()`);
  lg('precinct ' + near);
  // the interior shows once its shaders and textures are ready (slow in the software renderer)
  for (let i = 0; i < 45; i++) {
    const vis = await b.eval(`!!(game.interiorsV2?.list || []).find((x) => x.type === 'police' && x.sf?.id === 2135)?.built?.visible`);
    if (vis) break;
    await b.sleep(1000);
  }
  await b.sleep(2000);
  report.lobby = await b.eval(`(() => { const s = (game.interiorsV2?.list || []).find((x) => x.type === 'police' && x.sf?.id === 2135); return JSON.stringify({ inside: s?.isInside(game.player.position), vis: s?.built?.visible, current: game.interiorsV2?.current?.key === s?.key }); })()`);
  lg('lobby ' + report.lobby);
  await shot('a_lobby');
  // busted on the street outside
  await b.eval(`(() => { const p = game.player.position; game.teleport(p.x, null, p.z, 0); game.gameplay.G.bust(); return 1; })()`);
  let taken = false;
  for (let i = 0; i < 40 && !taken; i++) {
    await b.sleep(1000);
    taken = await b.eval(`window.__ev.includes('jail:walkIn')`);
  }
  lg('walk-in ' + taken);
  await b.sleep(2500);
  await shot('b_cell');
  if (taken && WAY === 'sleep') {
    await b.eval(`(() => {
      const r = game.walkInJail.state; const st = r.store;
      const p = st.toWorld(r.cell.bunk.x, r.cell.bunk.z);
      game.walkInJail.place({ x: p.x, y: st.baseY, z: p.z });
      setTimeout(() => dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE', key: 'e' })), 600);
      setTimeout(() => dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyE', key: 'e' })), 760);
      return 1;
    })()`);
    for (let i = 0; i < 30; i++) {
      await b.sleep(1000);
      if (await b.eval(`window.__ev.includes('police:released')`)) break;
    }
    await b.sleep(1500);
    await shot('c_morning');
  }
  if (taken && WAY === 'pick') {
    // at the cell door, E, then Space when the pin is in the gold (read from the game, as a sharp player would)
    await b.eval(`(() => {
      const r = game.walkInJail.state; const st = r.store;
      const p = st.toWorld(r.cell.lock.x, r.cell.lock.z - 0.9);
      game.walkInJail.place({ x: p.x, y: st.baseY, z: p.z });
      setTimeout(() => dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE', key: 'e' })), 600);
      setTimeout(() => dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyE', key: 'e' })), 760);
      return 1;
    })()`);
    await b.sleep(1500);
    await shot('c_pick');
    for (let i = 0; i < 60; i++) {
      const st = await b.eval(`(() => {
        const r = game.walkInJail.state;
        if (!r) return 'gone';
        if (r.stage !== 'cell') return r.stage;
        const pk = r.picking;
        if (pk && pk.k > pk.zone[0] + 0.02 && pk.k < pk.zone[1] - 0.02) {
          dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', key: ' ' }));
          setTimeout(() => dispatchEvent(new KeyboardEvent('keyup', { code: 'Space', key: ' ' })), 120);
        }
        return 'cell';
      })()`);
      if (st !== 'cell') break;
      await b.sleep(120);
    }
    await b.sleep(1500);
    await shot('d_open');
    // out of the back door to the cruiser in the lot
    const got = await b.eval(`(async () => {
      const r = game.walkInJail.state;
      if (!r?.cruiser) return 'no cruiser';
      const t = r.cruiser.body.translation();
      game.teleport(t.x + 2.2, null, t.z + 2.2, 0);
      await new Promise((res) => setTimeout(res, 800));
      game.enterVehicle(r.cruiser);
      await new Promise((res) => setTimeout(res, 2500));
      return 'wanted ' + (game.wanted?.level || 0);
    })()`);
    lg('cruiser ' + got);
    await shot('e_cruiser');
  }
  report.events = await b.eval(`JSON.stringify(window.__ev)`);
  report.errors = [...new Set(b.errors)].filter((e) => !/favicon|\[HMR\]|\[vite\]/.test(e));
});
fs.writeFileSync(REPORT, JSON.stringify(report, null, 1));
console.log('events', report.events, 'errors', report.errors.length, report.errors.slice(0, 5).join('\n'));
