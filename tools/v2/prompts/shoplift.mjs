#!/usr/bin/env node
// Shoplifting check (Nov 21): take an item off the shelf in two store types, walk out without paying, and record what
// the store does (crime event, clerk or camera witness, the door alarm) and any page errors.
//   node tools/v2/prompts/shoplift.mjs  -> docs/v2/reports/shoplift_nov21.json
import fs from 'node:fs';
import { withBrowser, GAME_READY, startGame } from '../browser.mjs';
import { waitBenchLock } from '../trailer/benchlock.mjs';

// --noclerk: the staff are sent out of the store before the walk-out (camera only: the door alarm must ring);
// the page runs with sound so the alarm bell can start
const NOCLERK = process.argv.includes('--noclerk');
// --store <id>: only that lot (e.g. 2131, the gas station whose floor sits 1 m over the terrain)
const ONLY = (() => {
  const i = process.argv.indexOf('--store');
  return i > 0 ? Number(process.argv[i + 1]) : null;
})();
const OUT = `docs/v2/reports/shoplift_nov21${NOCLERK ? '_noclerk' : ''}${ONLY ? '_' + ONLY : ''}.json`;
const log = (...x) => console.log(new Date().toISOString().slice(11, 19), ...x);
const rep = { stores: [] };

await waitBenchLock('shoplift test');
await withBrowser({ width: 1280, height: 720, maxSeconds: 900 }, async (b) => {
  const sleep = (ms) => b.sleep(ms);
  const J = async (e) => JSON.parse(await b.eval(`JSON.stringify(${e})`));
  const tap = async (code, ms = 160) => {
    await b.key(code, true);
    await sleep(ms);
    await b.key(code, false);
  };
  await b.goto(`http://127.0.0.1:5200/${NOCLERK ? '' : '?mute=1'}`);
  await b.waitFor(GAME_READY + " && typeof game.teleport === 'function'", 480);
  await startGame(b);
  await b.eval(`(() => {
    clearInterval(window.__unpause);
    window.__unpause = setInterval(() => { if (game.ui?.paused) game.hud?.setPaused?.(false, false); }, 150);
    window.__ev = [];
    for (const n of ['crime', 'shop-evidence', 'shoplift:noticed'])
      game.on(n, (d) => __ev.push({ n, type: d?.type || d?.kind || d?.by || null, by: d?.by, witnessed: d?.witnessed, source: d?.source }));
    window.__V = game.camera.position.constructor;
    if (game.wallet && game.wallet.cash < 500) game.wallet.earn(500, { memo: 'test' });
    return 1; })()`);
  await sleep(7000);
  // stocked stores with a till, nearest first, one per type
  // the shop streets around the robbery block (gas stations, liquor, pawn, grocery within 150 m)
  const HOME = `(async () => { const B = await import('/src/story/sets/robberyBlock.js'); const s = B.spot('shopDoorOut'); game.teleport(s.x, undefined, s.z, s.heading); return 1; })()`;
  await b.eval(HOME);
  if (ONLY)
    await b.eval(
      `(() => { const s = (game.interiorsV2.list || []).find((x) => x.sf?.id === ${ONLY}); if (s) game.teleport(s.sf.x, undefined, s.sf.z, 0); return !!s; })()`,
    );
  const done = new Set();
  const tried = new Set();
  for (
    let round = 0;
    round < 8 && done.size < (NOCLERK || ONLY ? 1 : 2);
    round++
  ) {
    let st = null;
    for (let k = 0; k < 30 && !st; k++) {
      await sleep(1000);
      st =
        await J(`(() => { const pp = game.player.position; let best = null, bd = 1e9;
        for (const s of game.interiorsV2?.list || []) { const t = s.type || s.def?.type;
          if (${JSON.stringify([...done])}.includes(t) || ${JSON.stringify([...tried])}.includes(s.sf?.id)) continue;
          if (${ONLY ?? 'null'} !== null && s.sf?.id !== ${ONLY ?? 'null'}) continue;
          if (!s.built?.items?.slots?.length || !s.built.uses?.some((u) => u.kind === 'register') || !s.open) continue;
          const d = Math.hypot((s.sf?.x ?? 0) - pp.x, (s.sf?.z ?? 0) - pp.z); if (d < bd) { bd = d; best = s; } }
        if (!best) return null; window.__st = best; return { id: best.sf?.id, type: best.type || best.def?.type }; })()`);
    }
    if (!st) {
      // the next candidate lot of another type: go there and let it build
      const c = await J(`(() => { const pp = game.player.position;
        const L = (game.interiorsV2?.list || []).filter((s) => !${JSON.stringify([...done])}.includes(s.type || s.def?.type)
          && /grocery|gas|liquor|pharmacy|convenience|pawn|boutique|shoes/.test(s.type || s.def?.type || '') && Number.isFinite(s.sf?.x))
          .sort((p, q) => Math.hypot(p.sf.x - pp.x, p.sf.z - pp.z) - Math.hypot(q.sf.x - pp.x, q.sf.z - pp.z));
        return L[${round}] ? { x: L[${round}].sf.x, z: L[${round}].sf.z } : null; })()`);
      if (!c) break;
      await b.eval(`game.teleport(${c.x}, undefined, ${c.z}, 0); 1`);
      continue;
    }
    log('store', JSON.stringify(st));
    log(
      'floor',
      await b.eval(`(() => { const s = __st, sf = s.sf, f = s.facing, g = (d) => +game.city.groundHeightAt(sf.x + Math.sin(f) * d, sf.z + Math.cos(f) * d).toFixed(2);
      return JSON.stringify({ baseY: +s.baseY.toFixed(2), D: s.D, ground: [0, 4, 8, s.D / 2 + 0.5, s.D / 2 + 1.5, s.D / 2 + 4].map((d) => [+d.toFixed(1), g(d)]) }); })()`),
    );
    // in front of a shelf item away from the till, take it (E)
    await b.eval(`(() => { const s = __st; const far = (x) => s.built.uses.every((u) => Math.hypot(u.x - x.x, u.z - x.z) > 2.6);
      const sl = s.built.items.slots.find((x) => !x.taken && x.y > 0.7 && x.y < 1.5 && far(x)) || s.built.items.slots.find((x) => !x.taken);
      const n = Math.hypot(sl.x, sl.z) || 1; const w = s.toWorld(sl.x - sl.x / n * 0.9, sl.z - sl.z / n * 0.9, new __V()), t = s.toWorld(sl.x, sl.z, new __V());
      const h = Math.atan2(t.x - w.x, t.z - w.z); game.teleport(w.x, s.baseY + 0.05, w.z, h); game.cameraYaw = h + Math.PI; return 1; })()`);
    await sleep(3500);
    log(
      'placed',
      await b.eval(
        `JSON.stringify({ y: +game.player.position.y.toFixed(2), baseY: +__st.baseY.toFixed(2), vis: !!__st.built.visible, cur: game.interiorsV2.current?.sf?.id ?? null })`,
      ),
    );
    let carrying = false;
    for (let k = 0; k < 4 && !carrying; k++) {
      await tap('KeyE');
      await sleep(1500);
      carrying = await b.eval(
        '(game.interiorsV2?.hooks?.interact?.unpaid?.(__st) || []).length > 0',
      );
    }
    if (NOCLERK)
      log(
        'staff out',
        await b.eval(`(() => { const L = game.interiorsV2.hooks.people?.live?.get(__st); let n = 0;
          for (const e of L?.peds || []) if (e.role !== 'guest' && e.p?.active) n++;
          // every frame until the walk-out: the venue system refills an empty post, so keep the staff switched off
          game.updaters.push(() => { for (const e of game.interiorsV2.hooks.people?.live?.get(__st)?.peds || [])
            if (e.role !== 'guest' && e.p) { e.p.active = false; if (e.p.root) e.p.root.visible = false; } });
          return n; })()`),
      );
    const before = await b.eval('__ev.length');
    const errs0 = b.errors.length;
    // out of the door onto the sidewalk: 6 m past the storefront, street side
    await b.eval(`(() => { const s = __st, sf = s.sf; const f = sf.facing ?? s.facing ?? 0;
      game.teleport(sf.x + Math.sin(f) * 6, undefined, sf.z + Math.cos(f) * 6, f); return 1; })()`);
    await sleep(3500);
    const r = await J(
      `({ ev: __ev.slice(${before}), inside: !!game.interiorsV2?.current, unpaid: (game.interiorsV2?.hooks?.interact?.unpaid?.(__st) || []).length,
        alarm: !!game.interiorsV2?.hooks?.interact?.robbery?.alarmOn })`,
    );
    const rec = { ...st, carrying, ...r, errors: b.errors.slice(errs0) };
    rep.stores.push(rec);
    log('result', JSON.stringify(rec));
    tried.add(st.id);
    if (carrying) done.add(st.type);
    await b.eval(HOME);
    await sleep(2000);
  }
  rep.errors = b.errors;
  fs.mkdirSync('docs/v2/reports', { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(rep, null, 2));
  log('errors', b.errors.length, b.errors.slice(0, 5));
});
