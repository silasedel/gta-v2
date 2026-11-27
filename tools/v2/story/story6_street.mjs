#!/usr/bin/env node
// Street events (lib/story6Street.js, no menus): boots the game, skips the intro (Free Roam), stands Nico on a
// downtown sidewalk and starts each event kind in turn, walks him up to it (still a), then acts it out the helpful way
// (tackle the shoplifter and bring the bag back, pull the driver out, fix the car, wreck the runner; still b). Logs the
// wallet, the wanted level and the notifications.
//
//   perl -e 'alarm shift; exec @ARGV' 420 node tools/v2/story/story6_street.mjs [--port 5261] [--kinds a,b]
// Stills: docs/v2/shots/missions_nov22/street/; report docs/v2/reports/story6-street.json.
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
const KINDS = o.kinds
  ? String(o.kinds).split(',')
  : ['mugging', 'shoplifter', 'crash', 'chase', 'breakdown'];
const DIR = path.resolve('docs/v2/shots/missions_nov22/street');
const REPORT = path.resolve('docs/v2/reports/story6-street.json');
fs.mkdirSync(DIR, { recursive: true });

// where Nico stands: the sidewalk in front of the Miami Ave restaurant, downtown
const SPOT = { x: 380, z: 52 };

const report = { when: new Date().toISOString(), kinds: {}, errors: [] };

await withBrowser({ width: 1280, height: 720, maxSeconds: 400 }, async (b) => {
  const T0 = Date.now();
  const lg = (m) =>
    console.log(`[${Math.round((Date.now() - T0) / 1000)}s] ${m}`);
  await b.goto(`http://127.0.0.1:${o.port || 5261}/?mute=1&intro=0`);
  await b.waitFor(GAME_READY, 600);
  await startGame(b);
  await b.eval(`(async () => {
    game.story.quitMission();
    game.story.state.reset();
    await game.story.skipIntro({ save: false });
    window.__notes = [];
    const n = game.hud.notify.bind(game.hud);
    game.hud.notify = (t, ms) => { window.__notes.push(t); return n(t, ms); };
    return 1;
  })()`);
  await b.sleep(3000);
  b.errors.length = 0;
  lg('free roam');
  // the story6 voice clips are in the bank (the subtitle hook plays them)
  report.voice = JSON.parse(
    await b.eval(`(async () => {
      const doc = await (await fetch('/assets/audio/voice/manifest.json')).json();
      const V = globalThis.__southlineVoice;
      const probe = [
        ['Jules', 'You again. Good. I need a man who shows up.'],
        ['Clerk', 'Stop him! He took the bag! Thief!'],
        ['Rafi', 'See you at the finish, slow boy.'],
      ];
      return JSON.stringify({
        voices: Object.keys(doc.story || doc.storyVoices || {}).filter((k) => /jules|coco|manny|rafi|voss|clerk/i.test(k)),
        hits: probe.map(([w, t]) => V?.story?.(w, t)?.ms ?? null),
      });
    })()`),
  );
  lg('voice ' + JSON.stringify(report.voice));
  for (const kind of KINDS) {
    const r = (report.kinds[kind] = { started: false });
    let ok = false;
    for (let tries = 0; tries < 5 && !ok; tries++) {
      if (tries) await b.sleep(2000);
      ok = await b.eval(`(() => {
      const W = game.gameplay?.G?.props;
      game.wanted?.clear?.('test');
      game.teleport(${SPOT.x}, null, ${SPOT.z}, 0);
      window.__notes.length = 0;
      window.__cash0 = game.wallet?.cash ?? game.wallet?.balance ?? 0;
      for (const e of W.events.splice(0)) {}
      return W.startEvent(${JSON.stringify(kind)});
    })()`);
    }
    r.started = !!ok;
    lg(`${kind} started ${ok}`);
    if (!ok) continue;
    // walk up to it (no menus: Nico's actions decide), still a, then act it out, still b
    const act = (what) =>
      b.eval(`(() => {
        const e = game.gameplay.G.props.events.find((x) => x.kind === ${JSON.stringify(kind)});
        if (!e) return 'gone';
        const t = (v) => { try { return v.body.translation(); } catch (err) { return null; } };
        const go = (p, d = 0) => p && game.teleport(p.x + d, null, p.z + d, 0);
        const what = ${JSON.stringify(what)};
        if (e.kind === 'mugging') {
          if (what === 'near') go(e.mugger.pos, 5);
          else { e.mugger.health = 0; e.mugger.dead = true; e.mugger.state = 'dead'; e.mugger._gpHitByPlayer = true; }
        } else if (e.kind === 'shoplifter') {
          if (what === 'near') go(e.thief.pos, 6);
          else if (e.stage === 'run') go(e.thief.pos, 0.3);
          else if (e.stage === 'bag') go(e.bag, 0.3);
          else go(e.clerk.pos, 1);
        } else if (e.kind === 'crash') {
          if (what === 'near') { go(t(e.a), 12); const A = t(e.a), B = t(e.b); window.__crashGap = A && B ? Math.hypot(A.x - B.x, A.z - B.z) : -1; }
          else { const d = e.a.exitPosition?.(); if (d) game.teleport(d.x, null, d.z, 0); }
        } else if (e.kind === 'breakdown') {
          go(t(e.v), what === 'near' ? 6 : 1.6);
        } else if (e.kind === 'chase') {
          go(t(e.runner), 14);
          if (what !== 'near') e.runner.health = 1;
        }
        return e.stage || e.kind;
      })()`);
    await act('near');
    await b.sleep(2200);
    await b.screenshot(path.join(DIR, `${kind}_a_near.png`));
    for (let i = 0; i < 7; i++) {
      const st = await act('do');
      if (st === 'gone') break;
      await b.sleep(900);
    }
    await b.screenshot(path.join(DIR, `${kind}_b_after.png`));
    Object.assign(
      r,
      JSON.parse(
        await b.eval(`JSON.stringify({
          notes: window.__notes.slice(),
          cash: (game.wallet?.cash ?? game.wallet?.balance ?? 0) - window.__cash0,
          wanted: game.wanted?.level || 0,
          crashGap: window.__crashGap ?? null,
        })`),
      ),
    );
    lg(`${kind} ${JSON.stringify(r)}`);
  }
  report.errors = [...new Set(b.errors)].filter(
    (e) => !/favicon|\[HMR\]|\[vite\]/.test(e),
  );
});

fs.writeFileSync(REPORT, JSON.stringify(report, null, 1));
console.log(
  'errors',
  report.errors.length,
  report.errors.slice(0, 8).join('\n'),
);
