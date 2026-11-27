// Weapon grip audit on the combat range page (Nov 20, user: "every weapon must sit perfectly in the hand ... nothing
// clips through the forearm, wrist or torso"). Per weapon:
//   - clip depth of the gun's mesh inside Nico's body (torso, upper arms, forearms, head) in idle, walk, run, aim,
//     walking while aiming, turning while aiming, single shots, auto fire and reload (tools/v2/weapons/gripAuditPage.js)
//   - how far the support palm sits from the foregrip on two-handed guns
//   - a contact sheet: the aimed hold from 4 angles + a mid-recoil frame (docs/v2/shots/weapons_nov20/<key>_sheet.jpg)
//   - rifle auto-fire frame strip (docs/v2/shots/weapons_nov20/rifle_auto_strip.jpg)
//   node tools/v2/weapons/grip-audit.mjs [--tag before] [--keys pistol,rifle] [--no-shots] [--ab]
// --ab: every weapon's states twice in one session, first with globalThis.__gunHoldOpts.follow = false (W.before),
// then true (W.states): the Nov 21 chest-follows-a-fast-aim-turn change, before / after
// Output: docs/v2/reports/grip-audit-<tag>.json
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { withBrowser } from '../browser.mjs';

const argv = process.argv.slice(2);
const o = {};
for (let i = 0; i < argv.length; i++) {
  if (argv[i].startsWith('--')) {
    const k = argv[i].slice(2);
    const next = argv[i + 1];
    if (next && !next.startsWith('--')) {
      o[k] = next;
      i++;
    } else {
      o[k] = true;
    }
  }
}
const TAG = o.tag || 'run';
const ALL =
  'pistol,compactpistol,slimpistol,snspistol,chromepistol,tacpistol,heavypistol,revolver,microsmg,smg,rifle,carbine,assaultrifle,specialrifle,tacrifle,battlerifle,lmg,shotgun,sawnoff,sniper,knife,bat,nailbat,crowbar,machete,bottle';
const KEYS = String(o.keys || ALL).split(',');
const MELEE = new Set([
  'knife',
  'bat',
  'nailbat',
  'crowbar',
  'machete',
  'bottle',
]);
const AUTO = new Set([
  'microsmg',
  'smg',
  'rifle',
  'carbine',
  'assaultrifle',
  'specialrifle',
  'tacrifle',
  'lmg',
]);
const SHOTS = 'docs/v2/shots/weapons_nov20';
const TMP = `${SHOTS}/_tmp`;
fs.mkdirSync(TMP, { recursive: true });
const pageJs = fs.readFileSync(
  new URL('./gripAuditPage.js', import.meta.url),
  'utf8',
);
const report = { tag: TAG, weapons: {} };
const outFile = `docs/v2/reports/grip-audit-${TAG}.json`;
const save = () => fs.writeFileSync(outFile, JSON.stringify(report, null, 1));

// a contact sheet from a row of images with labels (python PIL)
function sheet(files, labels, out, cols) {
  const py = `
import sys, json
from PIL import Image, ImageDraw
files, labels, out, cols = json.loads(sys.argv[1])
ims = [Image.open(f).convert('RGB') for f in files]
w, h = 480, 270
ims = [i.resize((w, h)) for i in ims]
rows = (len(ims) + cols - 1) // cols
S = Image.new('RGB', (w * cols, h * rows), (20, 20, 20))
d = ImageDraw.Draw(S)
for k, (im, lb) in enumerate(zip(ims, labels)):
    x, y = (k % cols) * w, (k // cols) * h
    S.paste(im, (x, y))
    d.rectangle([x, y, x + 8 * len(lb) + 10, y + 18], fill=(0, 0, 0))
    d.text((x + 5, y + 3), lb, fill=(255, 255, 255))
S.save(out, quality=88)
`;
  execFileSync('python3', [
    '-c',
    py,
    JSON.stringify([files, labels, out, cols]),
  ]);
}

const T0 = Date.now();
const lg = (...m) =>
  console.log(`[${Math.round((Date.now() - T0) / 1000)}s]`, ...m);
await withBrowser({ width: 960, height: 540, maxSeconds: 470 }, async (b) => {
  await b.goto(
    'http://127.0.0.1:5200/src/gameplay/combat/range.html' +
      (o.q ? '?' + String(o.q).replace(/^[&?]/, '') : ''),
  );
  await b.waitFor('window.rangeReady === true', 200);
  lg('range live');
  await b.eval(pageJs);
  const ev = async (code) =>
    JSON.parse(
      await b.eval(
        `(async () => JSON.stringify((await (${code})) ?? null))()`,
        90000,
      ),
    );
  // an open spot, facing away from the arena
  await ev(
    '(async () => { game.teleport(-60, 0, -40, Math.PI); await __ga.frames(30); return 1; })()',
  );
  for (const key of KEYS) {
    const info = await ev(`__ga.weapon('${key}')`);
    const W = { info, states: {} };
    report.weapons[key] = W;
    const states = MELEE.has(key)
      ? ['idle', 'walk', 'run']
      : [
          'idle',
          'walk',
          'run',
          'aim',
          'walkAim',
          'aimTurn',
          'fire',
          ...(AUTO.has(key) ? ['auto'] : []),
          'reload',
        ];
    if (o.ab) {
      W.before = {};
      await ev(
        '(Object.assign(globalThis.__gunHoldOpts, { follow: false }), 1)',
      );
      for (const st of states) {
        W.before[st] = await ev(
          `__ga.state('${st}', ${st === 'reload' ? 2.2 : 1.1})`,
        );
      }
      await ev(
        '(Object.assign(globalThis.__gunHoldOpts, { follow: true }), 1)',
      );
    }
    for (const st of states) {
      W.states[st] = await ev(
        `__ga.state('${st}', ${st === 'reload' ? 2.2 : 1.1})`,
      );
    }
    const worst = {};
    for (const s of Object.values(W.states)) {
      for (const [k, v] of Object.entries(s.clip)) {
        worst[k] = Math.max(worst[k] || 0, v);
      }
    }
    W.worstClip = worst;
    W.worstSupport = Math.max(
      0,
      ...Object.values(W.states).map((s) => s.supportErr || 0),
    );
    lg(
      key,
      JSON.stringify(info),
      'clip',
      JSON.stringify(worst),
      'support',
      W.worstSupport,
    );
    if (!o['no-shots']) {
      // the sheet: aimed hold from 4 angles (melee: held at rest), then a mid-recoil frame from the right
      const files = [];
      const labels = [];
      if (!MELEE.has(key)) {
        // a long reload (LMG) can still be running from the reload state: let it finish first
        await ev(
          `(async () => { for (let i = 0; i < 400 && game.weapons.reloading; i++) await __ga.frames(1); return 1; })()`,
        );
        // walking (W held), from the right
        await ev(
          `(async () => { __ga.aim(false); __ga.cam('right'); game.testKeys.add('KeyW'); await __ga.frames(45); return 1; })()`,
        );
        await b.screenshot(`${TMP}/${key}_walk.png`);
        files.push(`${TMP}/${key}_walk.png`);
        labels.push(`${key} walking right`);
        await ev(
          `(async () => { game.testKeys.clear(); await __ga.frames(30); return 1; })()`,
        );
        // at rest first (low ready / hip), from the right and the front
        for (const view of ['right', 'front']) {
          await ev(
            `(async () => { __ga.aim(false); __ga.cam('${view}'); await __ga.frames(30); return 1; })()`,
          );
          const f = `${TMP}/${key}_rest_${view}.png`;
          await b.screenshot(f);
          files.push(f);
          labels.push(`${key} at rest ${view}`);
        }
      }
      await ev(
        `(async () => { __ga.aim(${!MELEE.has(key)}); await __ga.frames(40); return 1; })()`,
      );
      for (const view of ['right', 'left', 'front', 'top', 'handR', 'handL']) {
        await ev(
          `(async () => { __ga.cam('${view}'); await __ga.frames(4); return 1; })()`,
        );
        const f = `${TMP}/${key}_${view}.png`;
        await b.screenshot(f);
        files.push(f);
        labels.push(`${key} ${MELEE.has(key) ? 'held' : 'aim'} ${view}`);
      }
      if (!MELEE.has(key)) {
        // manual stepping: fire, then two 60 Hz frames later (peak of the snap), render and freeze
        await ev(`(async () => {
          __ga.cam('right');
          await __ga.frames(10);
          game.manual = true;
          game.combatInput.fireOnce = true;
          game.step(3, 1 / 60);
          return 1;
        })()`);
        const f = `${TMP}/${key}_recoil.png`;
        await b.screenshot(f);
        files.push(f);
        labels.push(`${key} mid-recoil (3 frames after the shot)`);
        await ev('(() => { game.manual = false; return 1; })()');
      }
      await ev('(() => { __ga.camOff(); __ga.aim(false); return 1; })()');
      sheet(
        files,
        labels,
        `${SHOTS}/${TAG}_${key}_sheet.jpg`,
        files.length > 4 ? 4 : 2,
      );
    }
    save();
  }
  if (!o['no-shots'] && KEYS.includes('rifle')) {
    // rifle auto fire: 10 frames, 2 frames (33 ms) apart, from the right
    await ev(`__ga.weapon('rifle')`);
    await ev(
      `(async () => { __ga.aim(true); __ga.cam('right'); await __ga.frames(40); game.manual = true; game.combatInput.fire = true; return 1; })()`,
    );
    const files = [];
    const labels = [];
    for (let i = 0; i < 10; i++) {
      await ev('(() => { game.step(2, 1 / 60); return 1; })()');
      const f = `${TMP}/rifle_auto_${i}.png`;
      await b.screenshot(f);
      files.push(f);
      labels.push(`rifle auto t=${((i + 1) * 33).toFixed(0)} ms`);
    }
    await ev(
      '(() => { game.combatInput.fire = null; game.manual = false; __ga.camOff(); return 1; })()',
    );
    sheet(files, labels, `${SHOTS}/${TAG}_rifle_auto_strip.jpg`, 5);
  }
  report.consoleErrors = [...new Set(b.errors)];
  lg(
    'console errors',
    report.consoleErrors.length,
    report.consoleErrors.slice(0, 5),
  );
  save();
});
console.log('wrote', outFile);
