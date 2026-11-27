#!/usr/bin/env node
// QA sweep (Nov 22): the real game. Around the robbery block, walk into the nearest built store of each type through its
// street door (W held), shoot the entry framing and a view from inside, count the staff, then walk back out and check the
// player is outside again. Muted, one browser, under 4 minutes.
//   PORT=5263 node tools/v2/interiors/qa_walkin.mjs [--set before] [--max 5]
import fs from 'node:fs';
import { withBrowser, GAME_READY, startGame } from '../browser.mjs';

const args = process.argv.slice(2);
const opt = {};
for (let i = 0; i < args.length; i++) {
  if (args[i].startsWith('--')) {
    opt[args[i].slice(2)] =
      args[i + 1] && !args[i + 1].startsWith('--') ? args[++i] : true;
  }
}
const PORT = process.env.PORT || '5263';
const SET = opt.set || 'before';
const MAX = Number(opt.max || 5);
const DIR = 'docs/v2/shots/qa_nov22/stores';
fs.mkdirSync(DIR, { recursive: true });
const log = (...x) => console.log(new Date().toISOString().slice(11, 19), ...x);
const rep = { stores: [] };

await withBrowser({ width: 1280, height: 720, maxSeconds: 235 }, async (b) => {
  const sleep = (ms) => b.sleep(ms);
  const J = async (e) => JSON.parse(await b.eval(`JSON.stringify(${e})`));
  await b.goto(`http://127.0.0.1:${PORT}/?mute=1`);
  await b.waitFor(GAME_READY + " && typeof game.teleport === 'function'", 150);
  await startGame(b);
  // warm-up walk: the first key press after the start is eaten (the first store of a run never got walked into)
  await b.sleep(3000);
  await b.key('KeyW', true);
  await b.sleep(1200);
  await b.key('KeyW', false);
  await b.eval(`(() => {
    clearInterval(window.__unpause);
    window.__unpause = setInterval(() => { if (game.ui?.paused) game.hud?.setPaused?.(false, false); }, 150);
    return 1; })()`);
  await b.eval(
    `(async () => { const B = await import('/src/story/sets/robberyBlock.js'); const s = B.spot('shopDoorOut'); game.teleport(s.x, undefined, s.z, s.heading); return 1; })()`,
  );
  await sleep(9000);
  const list =
    await J(`(() => { const pp = game.player.position; const seen = new Set(); const out = [];
    const L = (game.interiorsV2?.list || []).filter((s) => Number.isFinite(s.sf?.x) && !s.failed)
      .sort((p, q) => Math.hypot(p.sf.x - pp.x, p.sf.z - pp.z) - Math.hypot(q.sf.x - pp.x, q.sf.z - pp.z));
    for (const s of L) { const t = s.type || s.def?.type; if (seen.has(t)) continue; seen.add(t); out.push({ id: s.sf.id, type: t, name: s.name, d: Math.round(Math.hypot(s.sf.x - pp.x, s.sf.z - pp.z)) }); }
    return out; })()`);
  log('stores', JSON.stringify(list));
  for (const st of list.slice(0, MAX)) {
    const errs0 = b.errors.length;
    // 5 m out on the sidewalk, facing the door, then walk in
    await b.eval(`(() => { const s = game.interiorsV2.list.find((x) => x.sf?.id === ${st.id}); window.__st = s; const sf = s.sf, f = s.facing;
      const dx = s.doorX ?? 0; const w = s.toWorld(dx, s.D / 2 + 4, new game.camera.position.constructor());
      game.teleport(w.x, undefined, w.z, f + Math.PI); game.cameraYaw = f; return 1; })()`);
    for (let k = 0; k < 20; k++) {
      await sleep(1000);
      if (await b.eval('!!(__st.built?.ready && __st.built?.visible)')) break;
    }
    await sleep(1000);
    await b.key('KeyW', true);
    await sleep(4800);
    await b.key('KeyW', false);
    await sleep(900);
    const shotIn = `${DIR}/${SET}_game_${st.type}_entry.jpg`;
    await b.screenshot(shotIn, { format: 'jpeg', quality: 70 });
    const inside =
      await J(`({ cur: game.interiorsV2.current?.sf?.id ?? null, y: +game.player.position.y.toFixed(2), baseY: +__st.baseY.toFixed(2),
      story: game.story?.active?.def?.id ?? null, staff: (game.interiorsV2.hooks.people?.live?.get(__st)?.peds || []).filter((e) => e.p?.active).length,
      prompt: document.querySelector('#prompt, .prompt, .hud-prompt')?.textContent?.trim()?.slice(0, 60) || null })`);
    // turn around and walk out
    await b.eval(
      `(() => { game.player.heading = __st.facing; game.cameraYaw = __st.facing + Math.PI; return 1; })()`,
    );
    await sleep(600);
    const shotBack = `${DIR}/${SET}_game_${st.type}_lookout.jpg`;
    await b.screenshot(shotBack, { format: 'jpeg', quality: 70 });
    await b.key('KeyW', true);
    await sleep(3600);
    await b.key('KeyW', false);
    await sleep(900);
    const out = await J(
      `({ cur: game.interiorsV2.current?.sf?.id ?? null, y: +game.player.position.y.toFixed(2) })`,
    );
    const rec = {
      ...st,
      inside,
      out,
      shots: [shotIn, shotBack],
      errors: b.errors.slice(errs0),
    };
    rep.stores.push(rec);
    log('result', JSON.stringify(rec));
  }
  rep.errors = b.errors;
  fs.writeFileSync(`${DIR}/${SET}_walkin.json`, JSON.stringify(rep, null, 2));
  log('errors', b.errors.length, b.errors.slice(0, 5));
});
