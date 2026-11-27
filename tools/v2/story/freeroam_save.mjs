#!/usr/bin/env node
// Free roam, autosave and Continue (src/story/freeRoam.js), end to end with the real title menu (?menu=1):
//   1. fresh profile: the menu's Continue is greyed out; Free Roam -> the "Free roam unlocked" card, the next-story
//      HUD card, the gate open.
//   2. a known state (cash, weapons and ammo, an owned car in the garage, the hour, a stat), then a real mission
//      start and pass while wanted: the autosave waits; the stars clear and it is written. Dev mode on: nothing saves.
//      A walk into Nico's yard from the street: the safehouse autosave.
//   3. reload the page: Continue is live, pick it, and the state after the load matches the save.
// -> docs/v2/shots/freeroam_nov21/save_*.jpg, docs/v2/reports/freeroam_nov21_save.json
//   perl -e 'alarm shift; exec @ARGV' 1100 node tools/v2/story/freeroam_save.mjs
import fs from 'node:fs';
import path from 'node:path';
import { withBrowser, GAME_READY } from '../browser.mjs';

const DIR = path.resolve('docs/v2/shots/freeroam_nov21');
const REPORT = path.resolve('docs/v2/reports/freeroam_nov21_save.json');
fs.mkdirSync(DIR, { recursive: true });
const URL = 'http://127.0.0.1:5200/?mute=1&menu=1';
const rep = { steps: {}, errors: [], ok: false };
const lim = (p, ms) =>
  Promise.race([
    p,
    new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms)),
  ]);

// what the save must bring back
const SNAP = `JSON.stringify((() => {
  const P = game.player;
  const st = game.story.state;
  return {
    cash: game.wallet?.cash,
    bank: game.bank?.balance,
    inventory: (P.inventory || []).slice().sort(),
    ammo: Object.fromEntries(Object.entries(P.ammo || {}).filter(([, n]) => n > 0)),
    weapon: P.weapon,
    cars: (game.garage?.records || []).map((r) => r.name + '@' + (r.location?.kind || '?')),
    pos: [Math.round(P.position.x), Math.round(P.position.z)],
    day: game.time?.day,
    hour: +(game.time?.hour ?? 0).toFixed(1),
    stat: game.stats?.get?.('tests.freeroam') ?? null,
    done: Object.keys(st.done).sort(),
    freeRoam: st.isUnlocked('freeRoam'),
    locked: game.story.roamLocked(),
  };
})())`;

await withBrowser({ width: 1280, height: 720, maxSeconds: 1050 }, async (b) => {
  const ev = (e, ms = 60000) => lim(b.eval(e), ms);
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
  const openMenu = async () => {
    await b.waitFor(GAME_READY + ' && !!game.frontEnd?.quick', 480);
    await sleep(1500);
    await ev('game.frontEnd.quick.openMenu()');
    await sleep(1800);
  };
  const waitLive = async (sec = 240) => {
    await b.waitFor(
      '!game.ui.title && !game.frontEnd.active && document.getElementById("ps-hud")?.classList.contains("live")',
      sec,
    );
  };
  const menuState = () =>
    ev(`JSON.stringify([...document.querySelectorAll('.pm-item')].map((b) => ({
      id: b.dataset.id, disabled: b.disabled, hero: b.classList.contains('pm-hero'),
      desc: b.querySelector('.pm-desc')?.textContent })))`);

  // ---------------------------------------------------------------- 1. fresh: Continue greyed out, Free Roam
  await b.goto(URL);
  await openMenu();
  rep.steps.menuFresh = JSON.parse(await menuState());
  await shot('save_01_menu_no_autosave');
  console.log('menu (fresh)', JSON.stringify(rep.steps.menuFresh));
  await ev(`game.frontEnd.quick.choose('freeroam')`);
  await waitLive();
  await sleep(4500);
  await shot('save_02_freeroam_unlocked');
  rep.steps.unlock = JSON.parse(
    await ev(`JSON.stringify({ locked: game.story.roamLocked(),
      card: document.querySelector('.sl-unlock')?.classList.contains('on'),
      next: game.story.nextMarker()?.id || null,
      waypoint: !!game.waypoint,
      log: game.story.freeRoam.log.slice(-6) })`),
  );
  console.log('unlock', JSON.stringify(rep.steps.unlock));
  await sleep(4000);
  await shot('save_03_next_story_card');

  // ---------------------------------------------------------------- 2. a known state
  await ev(`(() => {
    game.wallet.setCashDirect(4321);
    game.weapons?.give?.('pistol', 60, { noLimit: true });
    game.weapons?.give?.('shotgun', 14, { noLimit: true, select: false });
    game.garage.register({ modelKey: 'pickup', name: 'Test Pickup', location: { kind: 'garage', propertyId: 'nico_house', slot: 1 } });
    game.stats?.set?.('tests.freeroam', 7);
    game.time.set({ day: game.time.day, hour: 15.5 });
    return true;
  })()`);
  await sleep(800);

  // a real mission start and pass, with two stars on at the pass: the autosave has to wait
  rep.steps.mission = JSON.parse(
    await ev(
      `(async () => {
      const S = game.story;
      const id = S.nextMarker()?.id || 'story2.hardware';
      S.startMission(id, { from: 'test' });
      for (let i = 0; i < 120 && !(S.active && !S.active.starting); i++) await new Promise((r) => setTimeout(r, 250));
      // past the opening phone call (a pass never comes in the middle of a cutscene)
      for (let i = 0; i < 160 && S.cutscenes.active; i++) await new Promise((r) => setTimeout(r, 250));
      await new Promise((r) => setTimeout(r, 1500));
      const running = !!S.active;
      game.wanted.level = 2;
      S.active?.ctx?.pass?.();
      for (let i = 0; i < 40 && S.active; i++) await new Promise((r) => setTimeout(r, 250));
      await new Promise((r) => setTimeout(r, 2500));
      const whileWanted = { pending: S.freeRoam.pendingSave, why: S.freeRoam.lastWhy, lastSave: game.save.lastSavedAt };
      game.wanted.clear?.('test');
      game.wanted.level = 0;
      for (let i = 0; i < 40 && S.freeRoam.pendingSave; i++) await new Promise((r) => setTimeout(r, 250));
      await new Promise((r) => setTimeout(r, 800));
      return JSON.stringify({ id, running, done: S.state.isDone(id), whileWanted,
        after: { pending: S.freeRoam.pendingSave, lastSave: game.save.lastSavedAt, kind: game.save.lastSaveKind },
        log: S.freeRoam.log.slice(-6) });
    })()`,
      120000,
    ),
  );
  console.log('mission', JSON.stringify(rep.steps.mission));
  await shot('save_04_mission_passed_autosaved');

  // dev mode on: nothing is written
  rep.steps.dev = JSON.parse(
    await ev(`(async () => {
      if (!game.dev) return JSON.stringify({ skipped: 'no dev mode' });
      const before = game.save.lastSavedAt;
      game.dev.setOn(true);
      const r = await game.save.save({ kind: 'auto', reason: 'test:dev' });
      const exit = game.save.saveExitSync();
      game.dev.setOn(false);
      return JSON.stringify({ refused: r, exit, unchanged: game.save.lastSavedAt === before });
    })()`),
  );
  console.log('dev', JSON.stringify(rep.steps.dev));

  // walk into Nico's yard from the street: the safehouse autosave
  rep.steps.safehouse = JSON.parse(
    await ev(
      `(async () => {
      const h = game.story.safehouses().find((s) => s.id === 'nicoHouse');
      const before = game.save.lastSavedAt;
      game.teleport(h.x + 60, null, h.z + 10, 0);
      await new Promise((r) => setTimeout(r, 2500));
      const sp = game.nicoHouse?.anchors?.spawnYard;
      if (sp?.pos) game.teleport(sp.pos.x, sp.pos.y, sp.pos.z, sp.heading);
      else game.teleport(h.x, null, h.z, 0);
      for (let i = 0; i < 30 && game.save.lastSavedAt === before; i++) await new Promise((r) => setTimeout(r, 250));
      await new Promise((r) => setTimeout(r, 600));
      return JSON.stringify({ saved: game.save.lastSavedAt !== before, log: game.story.freeRoam.log.slice(-3) });
    })()`,
      60000,
    ),
  );
  console.log('safehouse', JSON.stringify(rep.steps.safehouse));
  await sleep(1500);
  await shot('save_05_safehouse_autosave');
  rep.steps.saved = JSON.parse(await ev(SNAP));
  console.log('saved state', JSON.stringify(rep.steps.saved));

  // ---------------------------------------------------------------- 3. reload, Continue
  await b.goto(URL);
  await openMenu();
  rep.steps.menuAfter = JSON.parse(await menuState());
  console.log('menu (after)', JSON.stringify(rep.steps.menuAfter));
  await shot('save_06_menu_continue');
  await ev(`game.frontEnd.quick.choose('continue')`);
  await waitLive();
  await sleep(5000);
  rep.steps.loaded = JSON.parse(await ev(SNAP));
  console.log('loaded state', JSON.stringify(rep.steps.loaded));
  await shot('save_07_continued');

  const a = rep.steps.saved;
  const l = rep.steps.loaded;
  const same = (k) => JSON.stringify(a[k]) === JSON.stringify(l[k]);
  rep.compare = {};
  for (const k of Object.keys(a)) rep.compare[k] = same(k);
  // the clock runs on while the game plays: within a few game minutes is the same save
  rep.compare.hour = Math.abs(a.hour - l.hour) < 0.75; // ~6 game minutes per real second
  rep.compare.pos = Math.hypot(a.pos[0] - l.pos[0], a.pos[1] - l.pos[1]) < 3;
  const cont = rep.steps.menuFresh.find((x) => x.id === 'continue');
  const cont2 = rep.steps.menuAfter.find((x) => x.id === 'continue');
  rep.checks = {
    continueGreyedWhenNone: !!cont?.disabled,
    continueLiveAfterSave: !!cont2 && !cont2.disabled,
    freeRoamOpen: rep.steps.unlock.locked === false,
    deferredWhileWanted: rep.steps.mission.whileWanted?.why === 'wanted',
    savedOnceClear: !rep.steps.mission.after?.pending,
    devRefused:
      !!rep.steps.dev.skipped ||
      (rep.steps.dev.refused?.reason === 'dev' && rep.steps.dev.unchanged),
    safehouse: !!rep.steps.safehouse.saved,
    stateMatches: Object.values(rep.compare).every(Boolean),
  };
  rep.errors = b.errors.slice(0, 30);
  rep.ok = Object.values(rep.checks).every(Boolean);
  console.log('compare', JSON.stringify(rep.compare));
  console.log('checks', JSON.stringify(rep.checks));
  console.log('console errors', b.errors.length);
});
fs.writeFileSync(REPORT, JSON.stringify(rep, null, 2));
console.log(rep.ok ? 'PASS' : 'FAIL', REPORT);
process.exit(rep.ok ? 0 : 1);
