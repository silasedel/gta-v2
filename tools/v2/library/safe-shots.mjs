#!/usr/bin/env node
// Floor safe in Nico's bedroom (Nov 21): the proof shots and the stash tests, in one fresh game.
//   node tools/v2/library/safe-shots.mjs
// Shots (docs/v2/shots/safe_nov21/): 01 floor closed (prompt), 02 boards lifted (the reveal camera), 03 safe open with
// the stack prompt and the Safe line in the HUD corner, 04 closed again, 05 Nico kneeling at the open safe (side), 06 the poured box seen from under the house.
// Tests (report.json): deposit $500 -> die -> respawn: the cash on hand pays the bill, the stash is intact -> withdraw at
// the safe; then a manual save, a page reload and Continue: the stash comes back. Dev mode: the stash cannot change.
import fs from 'node:fs';
import { withBrowser, GAME_READY, startGame } from '../browser.mjs';

const D = 'docs/v2/shots/safe_nov21';
fs.mkdirSync(D, { recursive: true });
const URL0 = 'http://127.0.0.1:5200/?mute=1';
const R = { steps: [] };
const log = (k, v) => {
  R.steps.push({ k, v });
  console.log(k, JSON.stringify(v));
};

// page helpers (installed after every load)
const LIB = `(() => {
  window.__H = () => game.nicoHouse.house.interact.find((i) => i.id === 'floorSafe');
  window.__S = () => __H().safe;
  window.__cam = (eye, look, fov = 55) => {
    const V = game.camera.position.constructor;
    const e = new V(...eye), l = new V(...look);
    game.cameraOverride = (dt, cam) => { cam.position.copy(e); cam.lookAt(l); if (cam.fov !== fov) { cam.fov = fov; cam.updateProjectionMatrix(); } return true; };
  };
  // stand in front of the bedroom door (house frame -3.95, -8.2), facing the hatch
  window.__goSafe = () => {
    const s = __S().camPose().safe, p = __B(-3.95, 3.62, -8.2);
    game.teleport(p[0], p[1], p[2], Math.atan2(s[0] - p[0], s[2] - p[2]));
  };
  // a point in the house frame (r4/plan4.js B: the frame the bedroom is built in) -> world
  window.__B = (x, y, z) => { let g = null; game.scene.traverse((o) => { if (!g && o.name === 'r4_int_house_b') g = o; });
    g.updateMatrixWorld(true); return g.localToWorld(new game.camera.position.constructor(x, y, z)).toArray(); };
  // a headless window can lose focus and the HUD pauses on that: keep the game running for the test
  clearInterval(window.__unpause);
  window.__unpause = setInterval(() => { if (game.ui?.paused) game.hud?.setPaused?.(false, false); }, 150);
  // a key press the way the game reads it (src/core/input.js listens on window)
  window.__key = (code) => { dispatchEvent(new KeyboardEvent('keydown', { code, key: code })); setTimeout(() => dispatchEvent(new KeyboardEvent('keyup', { code, key: code })), 60); };
  window.__money = () => ({ cash: game.wallet?.cash ?? null, stash: game.stash?.cash ?? null, bank: game.bank?.balance ?? null });
  return 1; })()`;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function boot(b) {
  await b.goto(URL0);
  await b.waitFor(GAME_READY + " && typeof game.teleport === 'function'", 480);
  if (!(await startGame(b))) console.log('WARN: title did not close');
  await b.eval(
    `(() => { const t = document.getElementById('title'); if (t) t.style.display = 'none'; game.timeExternal = true; game.timeOfDay = 13; game.weather?.set?.('clear', { instant: true }); return 1; })()`,
  );
  await b.waitFor(
    "game.nicoHouse && game.nicoHouse.house.interact.some((i) => i.id === 'floorSafe' && i.safe)",
    120,
  );
  await b.eval(LIB);
}
async function toSafe(b) {
  await b.eval('game.cameraOverride = null; __goSafe(); 1');
  await sleep(12000);
}
async function shotAtPose(b, file, extra = '') {
  await b.eval(
    `(() => { const p = __S().camPose(); ${extra} __cam(p.eye, p.look, 55); return 1; })()`,
  );
  await sleep(1500);
  await b.screenshot(`${D}/${file}`);
}

await withBrowser({ width: 1280, height: 800, maxSeconds: 1500 }, async (b) => {
  await boot(b);
  // a clean wallet for the numbers: $1,000 on hand, an empty safe
  await b.eval(
    `(() => { game.stash.withdraw('all'); const c = game.wallet.cash; if (c < 1000) game.wallet.earn(1000 - c, { memo: 'safe test' }); else game.wallet.moveCash(1000 - c, 'safe test'); return 1; })()`,
  );
  log('start', JSON.parse(await b.eval('JSON.stringify(__money())')));
  await toSafe(b);

  // 01 closed: the prompt shows, the boards look like the floor
  await shotAtPose(b, '01_floor_closed.jpg');
  log(
    'prompt',
    await b.eval(
      `document.querySelector('.ps-help, #help, .hud-help')?.textContent || __H().label()`,
    ),
  );

  // 02 lift the boards (E): the reveal camera, Nico at the hatch, the top of the safe
  await b.eval('game.cameraOverride = null; __H().use({ game }); 1');
  await sleep(2700);
  await b.screenshot(`${D}/02_boards_lifted.jpg`);
  log('afterLift', await b.eval('__H().label()'));

  // 03 open (E): keypad, bolts, the door swings; E puts one $500 stack in
  await b.eval('__H().use({ game }); 1');
  await sleep(3300);
  await b.eval("__key('KeyE'); 1"); // one stack in
  await sleep(700);
  await b.screenshot(`${D}/03_safe_open_stack.jpg`);
  log('deposit500', JSON.parse(await b.eval('JSON.stringify(__money())')));

  // 05 the same moment from the doorway: Nico kneeling, the boards against the wall (prompt and HUD as they are);
  // house frame: the safe at (-3.577, -8.252), floor 3.6
  await b.eval(
    `(() => {
      __cam(__B(-4.5, 4.8, -9.4), __B(-3.4, 4.0, -8.2), 60); return 1; })()`,
  );
  await sleep(1500);
  await b.screenshot(`${D}/05_kneeling_side.jpg`);
  await b.eval(
    `(() => { const p = __S().camPose(); __cam(p.eye, p.look, 55); return 1; })()`,
  );

  // close with Esc (no pause menu): door shuts, boards go back
  await b.eval(
    `(() => { window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape' })); return 1; })()`,
  );
  await sleep(3200);
  log(
    'closed',
    JSON.parse(
      await b.eval(
        `JSON.stringify({ label: __H().label(), paused: !!game.ui.paused, hud: !!document.querySelector('.fs-safe-line'), script: !!game.player.script })`,
      ),
    ),
  );
  await shotAtPose(b, '04_closed_again.jpg');

  // death: the hospital takes its bill from the cash on hand; the stash is untouched
  const before = JSON.parse(await b.eval('JSON.stringify(__money())'));
  await b.eval('game.cameraOverride = null; game.player.health = 0; 1');
  await sleep(8500);
  const after = JSON.parse(
    await b.eval(
      `JSON.stringify({ ...__money(), dead: !!game.ui.dead, hp: Math.round(game.player.health) })`,
    ),
  );
  log('death', { before, after });
  R.death = {
    before,
    after,
    cashReduced: after.cash < before.cash,
    stashIntact: after.stash === before.stash,
  };

  // back home: withdraw the $500 at the safe ("Withdraw $500")
  await toSafe(b);
  await b.eval('__H().use({ game }); 1');
  await sleep(2700);
  await b.eval('__H().use({ game }); 1');
  await sleep(3300);
  await b.eval("__key('KeyR'); 1"); // one stack out
  await sleep(500);
  const wd = JSON.parse(await b.eval('JSON.stringify(__money())'));
  log('withdraw500', wd);
  R.withdraw = wd;
  await b.eval("__key('Escape'); 1");
  await sleep(3200);

  // crime money stays crime money through the safe (the police seize hot cash on an arrest)
  const hot = JSON.parse(
    await b.eval(`(() => { game.wallet.earn(200, { hot: true, memo: 'safe test' }); const a = game.wallet.hot;
      game.stash.deposit('all'); const b = game.wallet.hot; game.stash.withdraw('all'); const c = game.wallet.hot;
      return JSON.stringify({ hotBefore: a, hotWhileStored: b, hotAfter: c, ...__money() }); })()`),
  );
  log('hotCash', hot);
  R.hot = hot;

  // dev mode: read-only stash, no saves
  const dev = JSON.parse(
    await b.eval(`(async () => { game.dev.setOn(true); const d = game.stash.deposit(100); const s = await game.save.save({ kind: 'manual' });
      const out = { deposit: d, save: { ok: !!s?.ok, reason: s?.reason }, stash: game.stash.cash }; game.dev.setOn(false); return JSON.stringify(out); })()`),
  );
  log('devMode', dev);
  R.dev = dev;

  // save with $350 in the safe, reload, Continue
  const saved = JSON.parse(
    await b.eval(`(async () => { game.stash.deposit(350); const s = await game.save.save({ kind: 'manual' });
      return JSON.stringify({ ok: !!s?.ok, reason: s?.reason, ...__money() }); })()`),
  );
  log('saved', saved);
  // 06 from under the house while we are here
  await b.eval(
    `(() => { const p = __S().camPose(), s = p.safe, k = p.kneel; const dx = s[0] - k[0], dz = s[2] - k[2];
      __cam([s[0] - dx * 2.4 + dz * 1.2, s[1] - 2.0, s[2] - dz * 2.4 - dx * 1.2], [s[0], s[1] - 0.3, s[2]], 65); return 1; })()`,
  );
  await sleep(1500);
  await b.screenshot(`${D}/06_from_under_the_house.jpg`);

  await boot(b);
  const reloaded = JSON.parse(await b.eval('JSON.stringify(__money())'));
  const cont = JSON.parse(
    await b.eval(
      `(async () => { const r = await game.story.continueSave(); await new Promise((q) => setTimeout(q, 2500)); return JSON.stringify({ ok: !!r?.ok, reason: r?.reason, ...__money() }); })()`,
    ),
  );
  log('reload', { reloaded, cont });
  R.persist = { saved, reloaded, cont, ok: cont.stash === saved.stash };
  R.errors = [...new Set(b.errors)].slice(0, 20);
  fs.writeFileSync(`${D}/report.json`, JSON.stringify(R, null, 1));
  console.log(
    'CONSOLE ERRORS',
    R.errors.length,
    R.errors.slice(0, 6).join('\n'),
  );
});
