// Combat range in the real game (Nov 20, user: "make sure all the hitbox stuff is well thought through and tested, so
// it feels like a skill-based game"). Boots the game, finds a clear 35 m lane, puts three people at 5 / 15 / 30 m and
// measures, shot by shot, what the crosshair was on at the instant of the shot against what the bullet hit
// (page side: tools/v2/combat/rangePage.js).
//   shooting: head and torso, targets standing / walking across / crouched, N single shots each, Nico still
//   moving shooter: Nico strafing while aiming at the 15 m torso
//   melee: one punch from 0.5 .. 1.6 m, facing the target or turned 30 / 60 degrees away
//   assist: aim pressed 1.7 / 3.4 / 5.7 deg off a standing or walking target, light and strong
//   node tools/v2/combat/range.mjs [--tag before] [--n 6] [--at x,z] [--weapon pistol] [--skip melee]
// Output: docs/v2/reports/combat-range-<tag>.json, shots in docs/v2/shots/combat_nov20/.
import fs from 'node:fs';
import { withBrowser, GAME_READY, startGame } from '../browser.mjs';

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
const N = +(o.n || 6);
// --range: the combat range page (src/gameplay/combat/range.html: the same weapons, hit zones, characters, camera and
// controller code without the city; boots in seconds instead of minutes when the machine is loaded)
const RANGE = !!o.range;
const [AX, AZ] = String(o.at || (RANGE ? '-80,0' : '-1320,3190'))
  .split(',')
  .map(Number);
const WEAPON = o.weapon || 'pistol';
const SKIP = new Set(String(o.skip || '').split(','));
const SHOTS = 'docs/v2/shots/combat_nov20';
fs.mkdirSync(SHOTS, { recursive: true });
const pageJs = fs.readFileSync(
  new URL('./rangePage.js', import.meta.url),
  'utf8',
);
const report = {
  tag: TAG,
  weapon: WEAPON,
  n: N,
  shooting: [],
  moving: [],
  melee: [],
  summary: {},
};
const outFile = `docs/v2/reports/combat-range-${TAG}.json`;
const save = () => fs.writeFileSync(outFile, JSON.stringify(report, null, 1));

function rate(list, pred) {
  const base = list.filter((r) => r.fired && r.onZone);
  if (!base.length) {
    return null;
  }
  return +(base.filter(pred).length / base.length).toFixed(3);
}

const T0 = Date.now();
const lg = (...m) =>
  console.log(`[${Math.round((Date.now() - T0) / 1000)}s]`, ...m);
await withBrowser({ width: 1280, height: 720, maxSeconds: 470 }, async (b) => {
  lg('slot acquired');
  if (RANGE) {
    await b.goto('http://127.0.0.1:5200/src/gameplay/combat/range.html');
    await b.waitFor('window.rangeReady === true', 200);
    await b.eval(
      '(() => { window.game = window.game || window.T?.game; return 1; })()',
    );
  } else {
    await b.goto('http://127.0.0.1:5200/?mute=1');
    await b.waitFor(
      GAME_READY + " && typeof game.teleport === 'function'",
      300,
    );
    lg('game ready');
    await startGame(b);
  }
  lg('gameplay live');
  if (!RANGE) {
    await b.eval(
      `(() => { game.timeExternal = true; game.timeOfDay = 12; return 1; })()`,
    );
  }
  await b.eval(pageJs);
  const ev = async (code) =>
    JSON.parse(
      await b.eval(`(async () => JSON.stringify((await (${code})) ?? null))()`),
    );
  const setup = await ev(
    `__cr.setup({ x: ${AX}, z: ${AZ}, weapon: '${WEAPON}' })`,
  );
  console.log('setup', setup);
  report.setup = setup;
  if (setup.error) {
    save();
    return;
  }
  const dists = [5, 15, 30];
  if (!SKIP.has('shoot')) {
    for (const mode of ['stand', 'move', 'crouch']) {
      for (let i = 0; i < 3; i++) {
        await ev(`__cr.pose(${i}, '${mode}')`);
      }
      await ev('__cr.frames(30)');
      for (const zone of ['head', 'torso']) {
        for (let i = 0; i < 3; i++) {
          const cell = { mode, zone, dist: dists[i], shots: [] };
          for (let k = 0; k < N; k++) {
            const r = await ev(
              `__cr.shoot(${i}, '${zone}', { keepAim: true })`,
            );
            cell.shots.push(r);
            if (k === 0 && mode !== 'move') {
              await b.screenshot(
                `${SHOTS}/${TAG}_${mode}_${zone}_${dists[i]}m.png`,
              );
            }
            await ev('__cr.frames(36)');
          }
          const s = cell.shots;
          cell.onZone = s.filter((r) => r.onZone).length;
          cell.hitRate = rate(s, (r) => r.hitZone === zone);
          cell.anyHit = rate(s, (r) => !!r.hitZone);
          cell.spread = +(
            s.reduce((a, r) => a + (r.spread || 0), 0) / Math.max(1, s.length)
          ).toFixed(5);
          console.log(
            mode.padEnd(6),
            zone.padEnd(5),
            String(dists[i]).padStart(2) + 'm',
            'onZone',
            cell.onZone + '/' + s.length,
            'zoneHit',
            cell.hitRate,
            'anyHit',
            cell.anyHit,
            'spread',
            cell.spread,
          );
          report.shooting.push(cell);
          save();
        }
      }
    }
  }
  if (!SKIP.has('moving')) {
    // shooter strafing (D held) while aiming at the 15 m target's torso
    for (let i = 0; i < 3; i++) {
      await ev(`__cr.pose(${i}, 'stand')`);
    }
    const cell = { mode: 'shooterMoving', zone: 'torso', dist: 15, shots: [] };
    await b.eval(
      `window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyD', key: 'd' }))`,
    );
    for (let k = 0; k < N; k++) {
      cell.shots.push(
        await ev(
          `__cr.shoot(1, 'torso', { keepAim: true, tol: 0.004, settle: 6 })`,
        ),
      );
      if (k === 0) {
        await b.screenshot(`${SHOTS}/${TAG}_strafe_torso_15m.png`);
      }
    }
    await b.eval(
      `window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyD', key: 'd' }))`,
    );
    cell.hitRate = rate(cell.shots, (r) => r.hitZone === 'torso');
    cell.anyHit = rate(cell.shots, (r) => !!r.hitZone);
    cell.spread = +(
      cell.shots.reduce((a, r) => a + (r.spread || 0), 0) /
      Math.max(1, cell.shots.length)
    ).toFixed(5);
    console.log(
      'strafing torso 15m zoneHit',
      cell.hitRate,
      'anyHit',
      cell.anyHit,
      'spread',
      cell.spread,
    );
    report.moving.push(cell);
    save();
  }
  await b.eval('(() => { game.combatInput.aim = null; return 1; })()');
  if (!SKIP.has('assist')) {
    // aim assist: aim pressed with the crosshair 1.7 / 3.4 / 5.7 deg off the 15 m target's chest
    report.assist = [];
    for (const mode of ['light', 'strong']) {
      for (const tmode of ['stand', 'move']) {
        await ev(`__cr.pose(1, '${tmode}')`);
        for (const off of [0.03, 0.06, 0.1]) {
          const r = await ev(`__cr.assist(1, ${off}, '${mode}', 40)`);
          r.target = tmode;
          report.assist.push(r);
          console.log(
            'assist',
            mode,
            tmode,
            'off',
            off,
            '-> locked',
            r.locked,
            'err',
            r.err,
          );
        }
      }
    }
    await ev(`__cr.pose(1, 'stand')`);
    save();
  }
  if (!SKIP.has('melee')) {
    for (const angle of [0, 0.52, 1.05]) {
      for (const range of [0.45, 0.7, 1.0, 1.3, 1.6]) {
        const r = await ev(
          `__cr.punch(0, { range: ${range}, angle: ${angle} })`,
        );
        r.range = range;
        r.angle = angle;
        report.melee.push(r);
        console.log(
          'punch range',
          range,
          'angle',
          angle,
          '->',
          r.connected ? 'HIT ' + r.dmg : 'miss',
          'punched',
          r.punched,
          r.weapon,
          'dist',
          r.dist,
        );
        if (angle === 0 && range === 0.45) {
          await b.screenshot(`${SHOTS}/${TAG}_punch_point_blank.png`);
        }
      }
    }
    save();
  }
  const sh = report.shooting;
  const all = sh.flatMap((c) => c.shots);
  report.summary = {
    shots: all.length,
    crosshairOnZone: all.filter((r) => r.onZone).length,
    zoneHitRate: rate(all, (r) => r.hitZone && r.hitZone === r.crosshairZone),
    headHitRate: rate(
      sh.filter((c) => c.zone === 'head').flatMap((c) => c.shots),
      (r) => r.hitZone === 'head',
    ),
    torsoHitRate: rate(
      sh.filter((c) => c.zone === 'torso').flatMap((c) => c.shots),
      (r) => r.hitZone === 'torso',
    ),
    stillStandingHitRate: rate(
      sh.filter((c) => c.mode === 'stand').flatMap((c) => c.shots),
      (r) => r.hitZone === r.crosshairZone,
    ),
    crosshairOnMeshButNoZone: all.filter((r) => r.onMesh && !r.crosshairZone)
      .length,
    meleeConnected:
      report.melee.filter((r) => r.connected).length +
      '/' +
      report.melee.length,
    consoleErrors: [...new Set(b.errors)].length,
  };
  console.log('SUMMARY', JSON.stringify(report.summary));
  if (b.errors.length) {
    console.log('CONSOLE ERRORS', [...new Set(b.errors)].slice(0, 10));
  }
  save();
});
console.log('wrote', outFile);
