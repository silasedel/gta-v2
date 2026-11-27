#!/usr/bin/env node
// Settings > Game > Characters: renames the leads to Tony / Rosa through the pause menu's text fields, then checks the
// on-screen text (story subtitles and speaker labels, objective, notification, the switch wheel, a story2 mission start),
// that Marisol / Maria stay as written, that the voice hook still gets the original line, and that Reset brings back
// Nico and Mari.   node tools/v2/settings/names-test.mjs [--out docs/v2/shots/settings_nov20]
import fs from 'node:fs';
import path from 'node:path';
import { withBrowser, GAME_READY, startGame } from '../browser.mjs';

const args = process.argv.slice(2);
const outArg = args.indexOf('--out');
const OUT = outArg >= 0 ? args[outArg + 1] : 'docs/v2/shots/settings_nov20';
fs.mkdirSync(OUT, { recursive: true });
const log = (...m) => console.log('[names]', ...m);
const report = { checks: {}, shots: [], errors: [] };

function check(name, ok, detail = '') {
  report.checks[name] = ok ? 'ok' : 'FAIL ' + detail;
  log(ok ? 'ok  ' : 'FAIL', name, detail);
}

await withBrowser({ width: 1600, height: 900, maxSeconds: 560 }, async (b) => {
  const shot = async (name) => {
    const f = path.join(OUT, name + '.png');
    await b.screenshot(f);
    report.shots.push(f);
    log('shot', f);
  };
  // quit the mission and skip a running cutscene (its timeline would keep writing subtitles)
  const stopStory = async () => {
    await b.eval(`(() => {
      const cs = game.story.cutscenes && game.story.cutscenes.active;
      if (cs) cs.skipped = true;
      return true;
    })()`);
    await b.waitFor(
      '!(game.story.cutscenes && game.story.cutscenes.active)',
      30,
    );
    await b.sleep(800);
    await b.eval('game.story.quitMission(); true');
    await b.sleep(1500);
  };
  // the game's own instance of src/story/ui.js (the URL Vite served it under)
  const storyUI = `(await import(performance.getEntriesByType('resource').map((e) => e.name).find((n) => /\\/src\\/story\\/ui\\.js/.test(n)) || '/src/story/ui.js'))`;
  const text = (sel) =>
    b.eval(
      `(() => { const e = document.querySelector(${JSON.stringify(sel)}); return e ? e.textContent : null; })()`,
    );

  await b.goto('http://127.0.0.1:5200/?mute=1');
  await b.waitFor(GAME_READY, 300);
  await startGame(b);
  await b.sleep(2000);
  await b.eval(
    'game.story?.quitMission?.(); game.uiSettings.resetNames(); true',
  );

  // voice hook spy: the recorded-line lookup must still get the original speaker and line
  await b.eval(`(() => {
    window.__voiceCalls = [];
    const V = globalThis.__southlineVoice;
    if (V && !V.__spied) {
      const orig = V.story.bind(V);
      V.story = (who, line) => { window.__voiceCalls.push([who, line]); return orig(who, line); };
      V.__spied = true;
    }
    return true;
  })()`);

  // ---------------------------------------------------------------- 1. type the names in the pause menu
  await b.eval(`(() => {
    game.hud.setPaused(true, false);
    document.querySelectorAll('.ps-tab')[1].click();
    return true;
  })()`);
  await b.sleep(600);
  await b.eval(`(() => {
    const sec = document.querySelector('section[data-sec="game"]');
    sec.scrollIntoView({ block: 'start' });
    const type = (key, value) => {
      const inp = document.querySelector('[data-key="' + key + '"] input');
      inp.focus();
      inp.value = value;
      inp.dispatchEvent(new Event('input', { bubbles: true }));
      inp.dispatchEvent(new Event('change', { bubbles: true }));
      inp.blur();
    };
    type('maleName', 'Tony');
    type('femaleName', 'Ro5sa!');
    return true;
  })()`);
  await b.sleep(400);
  const typed = await b.eval('JSON.stringify(game.names)');
  check(
    'typed names stored (Ro5sa! cleaned to Rosa)',
    typed === '{"male":"Tony","female":"Rosa"}',
    typed,
  );
  const saved = await b.eval(
    `JSON.parse(localStorage.getItem('portsolana.v2.settings')).maleName + '/' + JSON.parse(localStorage.getItem('portsolana.v2.settings')).femaleName`,
  );
  check('names persisted', saved === 'Tony/Rosa', saved);
  await b.eval(
    `document.querySelector('[data-key="maleName"]').scrollIntoView({ block: 'center' }); true`,
  );
  await b.sleep(300);
  await shot('n1_pause_settings_characters');
  // the empty field falls back to the default, and a bad value is stripped
  const fallback = await b.eval(`(() => {
    const S = game.uiSettings;
    S.set('maleName', '   ');
    const a = S.get('maleName');
    S.set('maleName', 'Tony');
    return a;
  })()`);
  check('empty name falls back to Nico', fallback === 'Nico', fallback);
  await b.eval('game.hud.setPaused(false, false); true');
  await b.sleep(800);

  // ---------------------------------------------------------------- 2. intro opening: subtitles + speaker labels
  await b.eval('game.cutsceneSlow = 3; true');
  await b.eval(`game.story.startMission('intro2.opening'); true`);
  let sub = '';
  for (let i = 0; i < 160; i++) {
    sub = (await text('.st-sub.on')) || '';
    if (/Tony/i.test(sub)) break;
    await b.sleep(250);
  }
  await shot('n2_intro_subtitle_tony');
  check('intro subtitle speaker shows Tony', /^Tony/i.test(sub), sub);
  for (let i = 0; i < 120; i++) {
    sub = (await text('.st-sub.on')) || '';
    if (/^Rosa/i.test(sub)) break;
    await b.sleep(250);
  }
  await shot('n3_intro_subtitle_rosa');
  check('intro subtitle speaker shows Rosa', /^Rosa/i.test(sub), sub);
  const calls = await b.eval('JSON.stringify(window.__voiceCalls.slice(0, 4))');
  check(
    'voice hook got the original names',
    /"Nico"|"Mari"/.test(calls) && !/Tony|Rosa/.test(calls),
    calls,
  );
  await b.eval('game.cutsceneSlow = 1; true');
  await stopStory();

  // ---------------------------------------------------------------- 3. objective, notification, Marisol untouched
  await b.eval(`(async () => {
    const ui = ${storyUI};
    ui.subtitle('Marisol', "Mari's late. Maria says Nico has the keys.", 20000);
    game.hud.setMission("Drive Mari to Nico's house");
    game.hud.notify('NICO: Meet MARI at the pier.', 20000);
    return true;
  })()`);
  await b.sleep(1500);
  await shot('n4_objective_notify_marisol');
  const subM = (await text('.st-sub')) || '';
  check(
    'Marisol / Maria untouched, Mari renamed',
    subM === "MarisolRosa's late. Maria says Tony has the keys.",
    subM,
  );
  const obj = (await text('.ps-mission')) || '';
  check('objective renamed', /Drive Rosa to Tony's house/.test(obj), obj);
  const notif = await b.eval(
    `[...document.querySelectorAll('.ps-notif')].map((e) => e.textContent).join('|')`,
  );
  check(
    'notification renamed (uppercase kept)',
    /TONY/.test(notif) && /ROSA/.test(notif),
    notif,
  );

  // ---------------------------------------------------------------- 4. the switch wheel (hold O)
  await b.key('KeyO', true, 'o');
  let wheel = '';
  for (let i = 0; i < 20; i++) {
    await b.sleep(150);
    wheel = (await text('#sl-char-wheel')) || '';
    if (wheel) break;
  }
  await shot('n5_switch_wheel');
  await b.key('KeyO', false, 'o');
  check(
    'switch wheel shows Tony and Rosa',
    /Tony/.test(wheel) && /Rosa/.test(wheel),
    wheel.replace(/\s+/g, ' '),
  );
  await b.sleep(1500);

  // ---------------------------------------------------------------- 5. a story2 mission start (Lou's call)
  await b.eval(`(async () => {
    const ui = ${storyUI};
    ui.subtitle(null, null);
    game.hud.setMission(null);
    return true;
  })()`);
  await b.eval(`game.story.startMission('story2.hardware'); true`);
  let s2 = '';
  for (let i = 0; i < 120; i++) {
    await b.sleep(500);
    s2 = (await text('.st-sub.on')) || '';
    if (/^Tony/.test(s2)) break;
  }
  await b.sleep(300);
  await shot('n6_story2_hardware_start');
  check('story2 Lou call: Nico line shows as Tony', /^Tony/.test(s2), s2);
  await stopStory();

  // ---------------------------------------------------------------- 6. reset to defaults
  await b.eval(`(async () => {
    game.uiSettings.resetNames();
    const ui = ${storyUI};
    ui.subtitle('Mari', 'Nico, you ready? Marisol is waiting.', 20000);
    game.hud.setMission("Drive Mari to Nico's house");
    return true;
  })()`);
  await b.sleep(1200);
  await shot('n7_reset_defaults');
  const back = await b.eval('JSON.stringify(game.names)');
  const subR = (await text('.st-sub')) || '';
  check(
    'reset brings back Nico and Mari',
    back === '{"male":"Nico","female":"Mari"}' && /^MariNico,/.test(subR),
    back + ' ' + subR,
  );
  const leftover = await b.eval(`(() => {
    const out = [];
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode())
      if (/\\b(Tony|Rosa)\\b/i.test(n.data)) out.push((n.parentElement && n.parentElement.className) + ': ' + n.data.slice(0, 80));
    return out.join(' | ');
  })()`);
  check('no renamed text left on screen after reset', !leftover, leftover);

  report.errors = b.errors.slice();
  check(
    '0 console errors',
    b.errors.length === 0,
    JSON.stringify(b.errors.slice(0, 5)),
  );
});

fs.writeFileSync(
  path.join(OUT, 'names_report.json'),
  JSON.stringify(report, null, 2),
);
const failed = Object.values(report.checks).filter((v) => v !== 'ok').length;
log(failed ? failed + ' check(s) FAILED' : 'all checks ok');
