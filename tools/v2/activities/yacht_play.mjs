#!/usr/bin/env node
// Yacht party play-through (showcase polish, Nov 24): plays the Midnight Tide at night the way a player films it and
// reports what a viewer would notice.
//   1. the pier at night: overview stills, fps (rAF frame times), floor30 level, draw calls
//   2. the bouncer: walk up, press E, the panel; bribe through the panel (number key)
//   3. the join moment: one still per shot
//   4. on deck: a still, every staged guest's height over the deck and pose (T-pose / floating check)
//   5. a drink at the bar, pickpocketing until spotted, the guard walks him down, thrown overboard
//   6. the swim route: in the water at the stern ladder, E, aboard as a gatecrasher
//   SL_PORT=5211 node tools/v2/activities/yacht_play.mjs [--tag before] [--only pier,bouncer,...]
// Stills: docs/v2/shots/showcase_nov24/yacht/<tag>_*.jpg; report: docs/v2/reports/yacht-play-<tag>.json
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
const TAG = String(o.tag || 'before');
const DIR = path.resolve('docs/v2/shots/showcase_nov24/yacht');
const REPORT = path.resolve(`docs/v2/reports/yacht-play-${TAG}.json`);
fs.mkdirSync(DIR, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const report = { tag: TAG, steps: {}, errors: [] };

// frame times over `s` seconds, measured in the page with rAF
const FPS = (s) => `(async () => {
  const ts = [];
  let last = performance.now();
  const t0 = last;
  await new Promise((done) => {
    const f = (t) => {
      ts.push(t - last);
      last = t;
      if (t - t0 < ${s * 1000}) requestAnimationFrame(f);
      else done();
    };
    requestAnimationFrame(f);
  });
  ts.sort((a, b) => a - b);
  const mean = ts.reduce((a, b) => a + b, 0) / ts.length;
  const ri = game.renderer?.info?.render || {};
  return JSON.stringify({
    fps: +(1000 / mean).toFixed(1),
    p90ms: +ts[Math.floor(ts.length * 0.9)].toFixed(1),
    maxms: +ts[ts.length - 1].toFixed(1),
    over33: ts.filter((x) => x > 33).length,
    frames: ts.length,
    floor30: game.floor30 ? game.floor30.level : null,
    calls: ri.calls,
    tris: ri.triangles,
  });
})()`;

// every staged guest: feet over the deck they stand on, pose, whether the skeleton is animating
const GUESTS = `JSON.stringify((() => {
  const Y = game.yachtParty.state;
  return Y.guests.map((h) => {
    const r = h.root;
    const l = Y.toL(r.position);
    let bones = 0;
    let mixer = !!(h.mixer || h.character?.mixer);
    return {
      id: h.character?.personMeta?.id || h.person || '?',
      pose: h.home?.pose,
      y: +l.y.toFixed(2),
      want: +h.home?.ly?.toFixed?.(2),
      dy: +(l.y - (h.home?.ly ?? l.y)).toFixed(2),
      vis: r.visible,
      mixer,
    };
  });
})())`;

async function shot(b, name) {
  const f = path.join(DIR, `${TAG}_${name}.jpg`);
  await b.screenshot(f, { format: 'jpeg', quality: 82 });
  return path.relative(process.cwd(), f);
}

async function key(b, code, ms = 90) {
  await b.key(code, true);
  await sleep(ms);
  await b.key(code, false);
}

// film a running cutscene / moment: one still per shot at ~50 %
async function film(b, prefix, maxS = 40) {
  const seen = new Set();
  const shots = [];
  for (let k = 0; k < maxS * 4; k++) {
    const q = JSON.parse(
      await b.eval(`JSON.stringify((() => { const cs = game.story.cutscenes.active; if (!cs) return null;
        const s = (cs.def.shots || [])[cs.shot || 0] || {};
        const start = (cs.def.shots || []).slice(0, cs.shot || 0).reduce((a, x) => a + (x.dur || 4), 0);
        const sub = document.querySelector('.st-sub.on');
        return { id: cs.id, shot: cs.shot || 0, into: (cs.t - start) / (s.dur || 4), sub: sub ? sub.textContent : null }; })())`),
    );
    if (!q) {
      if (shots.length) break;
      await sleep(250);
      continue;
    }
    const k2 = q.id + q.shot;
    if (q.into > 0.45 && !seen.has(k2)) {
      seen.add(k2);
      shots.push({ f: await shot(b, `${prefix}_s${q.shot}`), ...q });
    }
    await sleep(250);
  }
  return shots;
}

// teleport the player to a point in the yacht's frame (or the pier frame) and face a heading
const TO_YACHT = (lx, ly, lz, dh = 0) => `(() => {
  const Y = game.yachtParty.state;
  const w = Y.toW(${lx}, ${ly}, ${lz});
  game.teleport(w.x, w.y + 0.05, w.z, Y.geo.heading + ${dh});
  return 1;
})()`;

await withBrowser({ width: 1600, height: 900, maxSeconds: 1200 }, async (b) => {
  const T0 = Date.now();
  const lg = (m) =>
    console.log(`[${Math.round((Date.now() - T0) / 1000)}s] ${m}`);
  await b.goto('http://127.0.0.1:5200/?mute' + (o.q || ''));
  await b.waitFor(GAME_READY, 600);
  await startGame(b);
  b.errors.length = 0;
  // night, clear, the clock held
  await b.eval(`(() => {
    game.timeExternal = true;
    game.timeOfDay = 22.5;
    game.weather?.set?.('clear', { instant: true });
    game.cutsceneSlow = 1;
    return 1;
  })()`);
  await b.eval(`(game.teleport(2090, null, 360, 0), 1)`);
  let foot = null;
  for (let k = 0; k < 90 && !foot; k++) {
    await sleep(1000);
    foot = JSON.parse(
      await b.eval(
        `JSON.stringify((() => { const Y = game.yachtParty?.state; return Y && Y.gangFoot && Y.toW ? { ...Y.gangFoot, h: Y.geo.heading } : null; })())`,
      ),
    );
  }
  if (!foot) {
    report.errors.push('the yacht site never built');
    return;
  }
  lg('site built ' + JSON.stringify(foot));
  // stand on the pier a little shoreward of the bouncer, facing the yacht
  await b.eval(`(() => {
    const Y = game.yachtParty.state;
    const G = Y.geo;
    const p = { x: Y.gangFoot.x - G.out.x * 7, z: Y.gangFoot.z - G.out.z * 7 };
    game.teleport(p.x, 0.9, p.z, G.heading);
    return 1;
  })()`);
  for (let k = 0; k < 40; k++) {
    await sleep(1000);
    const n = await b.eval(`(game.yachtParty.state.toStage || []).length`);
    if (!n && k > 4) break;
  }
  await sleep(2500);
  report.steps.pier = {
    shot: await shot(b, '01_pier'),
    perf: JSON.parse(await b.eval(FPS(6))),
    guests: JSON.parse(await b.eval(GUESTS)),
    peds: JSON.parse(
      await b.eval(`JSON.stringify((() => { const Y = game.yachtParty.state; const out = {};
        for (const k of ['bouncer', 'guard']) { const p = Y.peds[k]; out[k] = p ? { y: +p.pos.y.toFixed(2), state: p.state, act: p.act, active: p.active } : null; }
        return out; })())`),
    ),
  };
  lg('pier ' + JSON.stringify(report.steps.pier.perf));

  // the bouncer: walk up to him (W), E, the panel
  await b.eval(`(() => {
    const Y = game.yachtParty.state;
    const G = Y.geo;
    const bp = Y.peds.bouncer.pos;
    game.teleport(bp.x - G.out.x * 2.0, 0.9, bp.z - G.out.z * 2.0, G.heading);
    game.wallet?.earn?.(1000, { memo: "test" });
    return 1;
  })()`);
  await sleep(1500);
  const help1 = await b.eval(
    `(() => { const e = [...document.querySelectorAll('*')].find((x) => /talk to the bouncer/.test(x.textContent || '') && x.children.length < 3); return e ? e.textContent : null; })()`,
  );
  await key(b, 'KeyE');
  await sleep(900);
  const panel = await b.eval(
    `(() => { const p = game.v21Panel; return p && p.open ? p.el.innerText : null; })()`,
  );
  report.steps.bouncer = {
    help: help1,
    panel,
    shot: await shot(b, '02_bouncer_panel'),
  };
  lg('bouncer panel ' + JSON.stringify(panel));
  // bribe: the panel button with the price
  const idx = await b.eval(
    `(() => { const p = game.v21Panel; return p ? p.actions.findIndex((a) => /cash/i.test(a.label)) : -1; })()`,
  );
  if (idx >= 0) await key(b, 'Digit' + (idx + 1));
  else await b.eval(`(game.yachtParty.admit('bribe'), 1)`);
  await sleep(300);
  report.steps.bouncer.status = await b.eval(`game.yachtParty.status`);
  report.steps.join = { shots: await film(b, '03_join') };
  await sleep(2500);
  report.steps.deck = {
    shot: await shot(b, '04_deck_after_join'),
    status: await b.eval(`game.yachtParty.status`),
    perf: JSON.parse(await b.eval(FPS(6))),
    guests: JSON.parse(await b.eval(GUESTS)),
  };
  lg('deck ' + JSON.stringify(report.steps.deck.perf));
  // walk forward through the party a few seconds (camera follows)
  await b.key('KeyW', true);
  await sleep(1600);
  await b.key('KeyW', false);
  await sleep(600);
  report.steps.deck.walk = await shot(b, '05_deck_walk');

  // a drink at the bar
  const bar = await b.eval(`(() => {
    const Y = game.yachtParty.state;
    if (!Y.barman) return 'no barman';
    const p = Y.barman.root.position;
    const l = Y.toL(p);
    const w = Y.toW(l.x, l.y, l.z + 1.4);
    game.teleport(w.x, w.y + 0.05, w.z, Y.geo.heading + Math.PI);
    return 'ok';
  })()`);
  await sleep(1200);
  await key(b, 'KeyE');
  await sleep(700);
  report.steps.bar = {
    bar,
    drinks: await b.eval(`game.yachtParty.state.drinks`),
    shot: await shot(b, '06_bar'),
  };
  lg('bar ' + JSON.stringify(report.steps.bar));

  // pickpocket dancers from behind until spotted
  const picks = [];
  for (let i = 0; i < 6; i++) {
    const r = await b.eval(`(() => {
      const Y = game.yachtParty.state;
      const h = Y.guests.find((g) => !Y.picked.has(g) && g !== Y.barman && !/lie|sit/.test(g.home.pose) && g.home.ly < 2.5);
      if (!h) return 'none';
      const p = h.root.position;
      const r = h.root.rotation.y;
      game.teleport(p.x - Math.sin(r) * 0.8, p.y + 0.05, p.z - Math.cos(r) * 0.8, r);
      return h.home.pose;
    })()`);
    await sleep(900);
    const prompt = await b.eval(
      `(() => { const e = [...document.querySelectorAll('*')].find((x) => /to pickpocket/.test(x.textContent || '') && x.children.length < 3); return !!e; })()`,
    );
    await key(b, 'KeyE');
    await sleep(800);
    const st = JSON.parse(
      await b.eval(
        `JSON.stringify({ spotted: game.yachtParty.state.spotted, sus: +game.yachtParty.suspicion.toFixed(2), picked: game.yachtParty.state.picked.size })`,
      ),
    );
    picks.push({ pose: r, prompt, ...st });
    if (i === 0) await shot(b, '07_pickpocket');
    if (st.spotted || r === 'none') break;
  }
  report.steps.pickpocket = picks;
  lg('picks ' + JSON.stringify(picks));
  if (!picks.some((p) => p.spotted))
    await b.eval(`(game.yachtParty.spot('pickpocket'), 1)`);
  await sleep(700);
  await shot(b, '08_spotted');
  let thrown = false;
  for (let k = 0; k < 30 && !thrown; k++) {
    await sleep(500);
    thrown = (await b.eval(`game.yachtParty.status`)) === 'banned';
  }
  report.steps.throwOut = {
    byGuard: thrown,
    status: await b.eval(`game.yachtParty.status`),
    guard: JSON.parse(
      await b.eval(
        `JSON.stringify((() => { const g = game.yachtParty.state.peds.guard; const p = game.player.position; return g ? { d: +Math.hypot(g.pos.x - p.x, g.pos.z - p.z).toFixed(1), state: g.state, act: g.act } : null; })())`,
      ),
    ),
  };
  if (!thrown) await b.eval(`(game.yachtParty.throwOut(), 1)`);
  await sleep(1500);
  report.steps.throwOut.shot = await shot(b, '09_overboard');
  lg('throwOut ' + JSON.stringify(report.steps.throwOut));
  await sleep(2500);
  report.steps.throwOut.after = JSON.parse(
    await b.eval(
      `JSON.stringify({ y: +game.player.position.y.toFixed(2), swim: !!game.player.state?.swimming, status: game.yachtParty.status })`,
    ),
  );

  // the swim route: unban, into the water by the stern ladder, E
  await b.eval(`(() => {
    const Y = game.yachtParty.state;
    Y.status = 'outside';
    Y.bannedT = 0;
    Y.spotted = false;
    Y.suspicion = 0;
    // in the water off the stern, beside the swim ladder (between the transom and the pier's T-head)
    const w = Y.toW(-2.6, 0, -12.6);
    game.teleport(w.x, -0.6, w.z, Y.geo.heading);
    return 1;
  })()`);
  await sleep(2500);
  report.steps.swim = {
    near: await b.eval(
      `(() => { const Y = game.yachtParty.state; const p = game.player.position; return { d: +Math.hypot(p.x - Y.ladder.x, p.z - Y.ladder.z).toFixed(1), y: +p.y.toFixed(2), swim: !!game.player.state?.swimming }; })()`,
    ),
    shotWater: await shot(b, '10_ladder_water'),
  };
  report.steps.swim.prompt = await b.eval(
    `(() => { const e = [...document.querySelectorAll('*')].find((x) => /climb aboard/.test(x.textContent || '') && x.children.length < 3); return !!e; })()`,
  );
  await key(b, 'KeyE');
  await sleep(900);
  report.steps.swim.status = await b.eval(`game.yachtParty.status`);
  report.steps.swim.shot = await shot(b, '11_swim_aboard');
  // up the starboard steps from the swim platform to the party (they ran under the deck slab before Nov 24)
  await b.eval(`(() => {
    const Y = game.yachtParty.state;
    const w = Y.toW(-1.77, 0.5, -11.0);
    game.teleport(w.x, w.y + 0.05, w.z, Y.geo.heading);
    return 1;
  })()`);
  await sleep(400);
  await b.key('KeyW', true);
  await sleep(3600);
  await b.key('KeyW', false);
  await sleep(500);
  report.steps.swim.stepsUp = JSON.parse(
    await b.eval(
      `JSON.stringify((() => { const Y = game.yachtParty.state; const l = Y.toL(game.player.position); return { y: +l.y.toFixed(2), z: +l.z.toFixed(2), status: Y.status, sus: +Y.suspicion.toFixed(2) }; })())`,
    ),
  );
  report.steps.swim.stepsShot = await shot(b, '11b_steps_up');
  lg('swim ' + JSON.stringify(report.steps.swim));
  // sneaking: suspicion rises near the guard
  await b.eval(`(() => {
    const Y = game.yachtParty.state;
    const g = Y.peds.guard;
    const h = g.heading;
    game.teleport(g.pos.x + Math.sin(h) * 3, g.pos.y + 0.05, g.pos.z + Math.cos(h) * 3, h + Math.PI);
    return 1;
  })()`);
  await sleep(3000);
  report.steps.sneak = {
    suspicion: await b.eval(`+game.yachtParty.suspicion.toFixed(2)`),
    pill: await b.eval(
      `(() => { const e = [...document.querySelectorAll('*')].find((x) => /gatecrashing|SPOTTED/.test(x.textContent || '') && x.children.length < 6); return e ? e.textContent : null; })()`,
    ),
    shot: await shot(b, '12_sneak'),
  };
  lg('sneak ' + JSON.stringify(report.steps.sneak));
  report.errors = [...new Set(b.errors)].slice(0, 40);
});
fs.writeFileSync(REPORT, JSON.stringify(report, null, 1));
console.log('report', path.relative(process.cwd(), REPORT));
console.log('errors', report.errors.length, report.errors.slice(0, 10));
