#!/usr/bin/env node
// Car ownership systems in game (src/vehicles/ownership): scripted runs with checks and screenshots.
//   node tools/v2/garage/carlife-test.mjs --part garage   break into a car (alarm), hotwire, park it in the home garage,
//                                                          trunk (store a weapon), reported stolen + police recognition,
//                                                          personal-vehicle blip, then reload: the car and trunk are back
//   node tools/v2/garage/carlife-test.mjs --part security  tracker car (countdown, ping -> star), pull a tracker at the garage
//   node tools/v2/garage/carlife-test.mjs --part fuel      burn, low / empty sputter, home EV charger, gas pump (if a station
//                                                          is loaded near the test spot)
// Shots: docs/v2/shots/garage_nov20/<part>_*.png; report: docs/v2/reports/carlife-<part>.json
import fs from 'node:fs';
import path from 'node:path';
import { withBrowser, GAME_READY, startGame } from '../browser.mjs';

const args = process.argv.slice(2);
const arg = (k, d) =>
  args.includes('--' + k) ? args[args.indexOf('--' + k) + 1] : d;
const PART = arg('part', 'garage');
const OUT = arg('out', 'docs/v2/shots/garage_nov20');
fs.mkdirSync(OUT, { recursive: true });
const report = {
  part: PART,
  when: new Date().toISOString(),
  checks: {},
  shots: [],
  errors: [],
};
const log = (...m) => console.log('[carlife]', ...m);
function check(name, ok, detail = '') {
  report.checks[name] = ok ? 'ok' : 'FAIL ' + detail;
  log(ok ? 'ok  ' : 'FAIL', name, detail);
  fs.mkdirSync('docs/v2/reports', { recursive: true });
  fs.writeFileSync(
    `docs/v2/reports/carlife-${PART}.json`,
    JSON.stringify(report, null, 1),
  );
}

// shared page helpers (strings evaluated in the game page)
const LIB = `(() => {
  const T = window.THREE || game.THREE;
  const O = game.ownership;
  window.__notes = [];
  const n0 = game.hud.notify;
  game.hud.notify = (t, ...a) => {
    window.__notes.push(String(t));
    return n0(t, ...a);
  };
  window.__cl = {
    T, O,
    nh: () => game.nicoHouse,
    yard: (x, z) => game.nicoHouse.toWorld(new T.Vector3(x, 0, z)),
    car: () => game.player.state.vehicle,
    enter(v) {
      if (game.emit('enterVehicle', { vehicle: v })) game.enterVehicle(v);
    },
    async spawn(key, x, z, heading, o = {}) {
      return game.vehicles.spawnParked(key, { x, z, heading, keepSpot: true, ...o });
    },
    modelBy(fn) {
      const M = game.vehicles.models;
      for (const k of Object.keys(M)) {
        const m = M[k];
        if (m && fn(m, k) && game.vehicles.types[k]) return k;
      }
      return null;
    },
    // spawn a car of a security tier (the live model's price / year decide, not the catalog row)
    async spawnTier(tier, x, z, heading, o = {}) {
      const M = game.vehicles.models;
      const ok = (k) =>
        game.vehicles.types[k] && M[k].engine !== 'electric' && !/police|taxi|bus|ambulance|fire|truck1[23]/.test(k);
      const fits = (m) => (tier === 'tracker' ? m.price >= 85000 : m.price >= 30000 && m.price < 80000);
      const keys = Object.keys(M).filter(ok);
      const order = [...keys.filter((k) => fits(M[k])), ...keys.filter((k) => !fits(M[k]))];
      let tries = 0;
      for (const k of order) {
        if (tries++ > 12) break;
        const v = await game.vehicles.spawnParked(k, { x, z, heading, keepSpot: true, ...o });
        if (!v) continue;
        if (game.ownership.security.tierOf(v) === tier) return v;
        game.vehicles.remove(v, { force: true });
      }
      return null;
    },
    notes: () => window.__notes.join(' | '),
    help: () => document.querySelector('.ps-help.on')?.textContent || '',
    panel: () => (game.v21Panel?.open ? game.v21Panel.el.textContent : ''),
    chip: () => [...document.querySelectorAll('.sl-own-chip.on')].map((e) => e.textContent).join(' | '),
  };
  return true;
})()`;

await withBrowser({ width: 1600, height: 900, maxSeconds: 580 }, async (b) => {
  const shot = async (name) => {
    const f = path.join(OUT, `${PART}_${name}.png`);
    await b.screenshot(f);
    report.shots.push(f);
    log('shot', f);
  };
  const ev = (js) => b.eval(js);
  const evj = async (js) => JSON.parse(await b.eval(`JSON.stringify(${js})`));
  const press = async (code, ms = 120) => {
    await b.key(code, true, code.replace(/^Key|^Digit/, '').toLowerCase());
    await b.sleep(ms);
    await b.key(code, false, code.replace(/^Key|^Digit/, '').toLowerCase());
  };
  // a camera behind and above a point, looking at it (house-yard views)
  const camAt = (eye, look) =>
    ev(
      `(() => { game.cameraOverride = (dt, cam) => { cam.position.set(${eye}); cam.lookAt(${look}); return true; }; return 1; })()`,
    );
  const camFree = () => ev('game.cameraOverride = null; true');
  const boot = async (q = '&newgame=1') => {
    await b.goto('http://127.0.0.1:5200/?mute=1' + q);
    log('boot: page loaded', q);
    await b.waitFor(GAME_READY, 360);
    log('boot: game ready');
    await startGame(b);
    log('boot: playing');
    await b.waitFor(
      'game.nicoHouse && game.nicoHouse.toWorld && game.ownership && game.ownership.garage.home',
      120,
    );
    await b.sleep(2500);
    await ev(LIB);
    await ev('game.timeOfDay = 13; true');
  };

  await boot();

  if (PART === 'garage') {
    // ------------------------------------------------------------ 1. break into a locked mid-range car: the alarm
    const key = await ev(
      `__cl.modelBy((m) => m.price >= 30000 && m.price < 60000 && (m.year || 0) >= 2008 && m.engine !== 'electric' && !/police|taxi|van|truck|bus/.test(m.class))`,
    );
    log('alarm car', key);
    await ev(`(async () => {
      const p = __cl.yard(-16.5, 13.5);
      window.__v1 = await __cl.spawnTier('alarm', p.x, p.z, game.nicoHouse.spot.heading + 2.0, { locked: true });
      game.teleport(p.x + 3, undefined, p.z + 1, 0);
      return true;
    })()`);
    await b.sleep(2500);
    const tier = await ev('game.ownership.security.tierOf(__v1)');
    check('mid-range car has an alarm', tier === 'alarm', tier);
    await ev('__cl.enter(__v1); true');
    await b.sleep(700);
    await camAt(
      '__v1.body.translation().x + 7, 3.2, __v1.body.translation().z + 6',
      '__v1.body.translation().x, 1, __v1.body.translation().z',
    );
    await b.sleep(400);
    await shot('01_alarm_breakin');
    const alarmOn = await ev('!!__v1.alarmOn');
    check('break-in sets off the alarm', alarmOn);
    check(
      'alarm notice shown',
      /alarm/i.test(await ev('__cl.notes()')),
      await ev('__cl.notes()'),
    );
    await b.sleep(1200);
    // hotwire (hold H)
    await b.key('KeyH', true, 'h');
    await b.sleep(2600);
    await b.key('KeyH', false, 'h');
    await b.sleep(500);
    check(
      'in the car, engine on after the hotwire',
      await ev('__cl.car() === __v1 && __v1.engineOn'),
    );
    await camFree();

    // ------------------------------------------------------------ 2. into the home garage
    await ev(`(() => {
      const h = game.ownership.garage.home;
      const b0 = h.bays[0];
      game.vehicles.placeVehicle(__v1, { x: b0.x - Math.sin(b0.heading) * 3, y: b0.y, z: b0.z - Math.cos(b0.heading) * 3 }, b0.heading);
      return true;
    })()`);
    await b.sleep(1500);
    const help1 = await ev('__cl.help()');
    check('garage prompt in the zone', /garage/i.test(help1), help1);
    await press('KeyE');
    await b.sleep(600);
    await shot('02_garage_menu');
    const pan = await ev('__cl.panel()');
    check('garage menu lists a bay', /bay 1/i.test(pan), pan);
    await press('Digit1');
    await b.sleep(2500);
    const rec = await evj(
      `(() => { const r = game.garage.of(__v1); return r && { id: r.id, how: r.how, loc: r.location, name: r.name }; })()`,
    );
    check(
      'stored: registered as stolen, in bay 1',
      rec &&
        rec.how === 'stolen' &&
        rec.loc.kind === 'garage' &&
        rec.loc.slot === 0,
      JSON.stringify(rec),
    );
    check('Nico is out of the car', await ev('!game.player.state.inVehicle'));
    await camAt(
      `game.ownership.garage.home.x + 9, 4.5, game.ownership.garage.home.z + 9`,
      `game.ownership.garage.home.x, 0.8, game.ownership.garage.home.z`,
    );
    await b.sleep(800);
    await shot('03_parked_in_bay');
    await camFree();

    // ------------------------------------------------------------ 3. trunk: store a shotgun
    await ev(
      `(() => { game.weapons.give('shotgun', 24, { noLimit: true }); game.weapons.give('pistol', 30, { noLimit: true }); return true; })()`,
    );
    await ev(`(() => {
      const t = __v1.body.translation();
      const r = __v1.body.rotation();
      const hd = Math.atan2(2 * (r.w * r.y + r.x * r.z), 1 - 2 * (r.y * r.y + r.x * r.x));
      const back = __v1.spec.L / 2 + 0.7;
      game.teleport(t.x - Math.sin(hd) * back, undefined, t.z - Math.cos(hd) * back, hd);
      return true;
    })()`);
    await b.sleep(1500);
    const help2 = await ev('__cl.help()');
    check('trunk prompt at the back of the car', /trunk/i.test(help2), help2);
    await press('KeyE');
    await b.sleep(600);
    const pan2 = await ev('__cl.panel()');
    check(
      'trunk panel lists the shotgun to store',
      /Store .*shotgun|Store .*Shotgun/i.test(pan2),
      pan2,
    );
    const idx = await ev(
      `game.v21Panel.actions.findIndex((a) => /shotgun/i.test(a.label) && /^Store/.test(a.label))`,
    );
    await press('Digit' + (idx + 1));
    await b.sleep(500);
    await shot('04_trunk_stored');
    const tw = await evj(
      `(game.garage.of(__v1)?.trunkWeapons || []).map((w) => w.k)`,
    );
    check(
      'shotgun in the trunk (on the garage record)',
      tw.includes('shotgun'),
      JSON.stringify(tw),
    );
    check(
      'shotgun no longer carried',
      await ev(`!game.weapons.has('shotgun')`),
    );
    await ev('game.v21Panel.hide(); true'); // (Esc also opens the pause menu)
    await b.sleep(300);

    // ------------------------------------------------------------ 4. a car taken and left in the open: reported stolen
    const key2 = await ev(
      `__cl.modelBy((m) => m.price < 24000 && !/police|taxi|bus|truck/.test(m.class))`,
    );
    await ev(`(async () => {
      const p = __cl.yard(-30, 22);
      window.__v2 = await __cl.spawn(${JSON.stringify(key2 || 'compact')}, p.x, p.z, 0, { locked: false });
      game.teleport(p.x + 2.5, undefined, p.z, 0);
      return true;
    })()`);
    await b.sleep(1500);
    await ev('__cl.enter(__v2); true');
    await b.sleep(1500);
    await ev('game.exitVehicle(); true');
    await b.sleep(1200);
    // walk off: out of sight of it for the report window
    await ev(
      `(() => { const t = __v2.body.translation(); game.teleport(t.x + 75, undefined, t.z + 10, 0); return true; })()`,
    );
    let reported = false;
    for (let i = 0; i < 40 && !reported; i++) {
      await b.sleep(1000);
      reported = await ev('!!__v2.reportedStolen');
    }
    check('left car reported stolen', reported);
    check(
      'report notice',
      /reported stolen/i.test(await ev('__cl.notes()')),
      await ev('__cl.notes()'),
    );
    await shot('05_reported_stolen');
    // back in it, a police car right there: recognized, one star
    await ev(
      `(() => { const t = __v2.body.translation(); game.teleport(t.x + 2.5, undefined, t.z, 0); return true; })()`,
    );
    await b.sleep(1500);
    await ev('__cl.enter(__v2); true');
    await b.sleep(800);
    await ev(`(() => {
      const t = __v2.body.translation();
      window.__cop = game.police.spawnPoliceCar({ x: t.x + 9, y: t.y, z: t.z + 2 }, -Math.PI / 2, true);
      return !!window.__cop;
    })()`);
    let lvl = 0;
    for (let i = 0; i < 16 && !lvl; i++) {
      await b.sleep(500);
      lvl = await ev('game.wanted.level || 0');
    }
    check(
      'police recognize the reported car: wanted star',
      lvl >= 1,
      'level ' + lvl,
    );
    await camAt(
      '__v2.body.translation().x - 6, 4, __v2.body.translation().z + 8',
      '__v2.body.translation().x + 4, 1, __v2.body.translation().z',
    );
    await b.sleep(600);
    await shot('06_police_recognized');
    await camFree();
    await ev(`(() => { game.wanted.clear('test'); return true; })()`);
    await ev('game.exitVehicle(); true');
    await b.sleep(800);

    // ------------------------------------------------------------ 5. personal vehicle marker (the stored car)
    await ev(
      `(() => { const h = game.ownership.garage.home; game.teleport(h.x + 60, undefined, h.z + 40, 0); return true; })()`,
    );
    await b.sleep(1500);
    const blips = await evj(
      `(game.mapBlips || []).filter((b) => /^car:/.test(b.kind)).map((b) => b.kind + ':' + b.label)`,
    );
    check(
      'garage + personal vehicle blips on the map',
      blips.some((s) => /garage/.test(s)) &&
        blips.some((s) => /Personal/.test(s)),
      JSON.stringify(blips),
    );
    await b.screenshot(path.join(OUT, `${PART}_07_minimap_blips.png`), {
      clip: { x: 0, y: 500, width: 420, height: 400 },
    });
    report.shots.push(path.join(OUT, `${PART}_07_minimap_blips.png`));
  }

  if (PART === 'persist') {
    // ------------------------------------------------------------ store a car with a shotgun in its trunk, save, reload
    const key = await ev(
      `__cl.modelBy((m) => m.price >= 30000 && m.price < 60000 && m.engine !== 'electric' && !/police|taxi|van|truck|bus/.test(m.class))`,
    );
    await ev(`(async () => {
      const b0 = game.ownership.garage.home.bays[0];
      window.__v1 = await __cl.spawn(${JSON.stringify(key)}, b0.x - Math.sin(b0.heading) * 3, b0.z - Math.cos(b0.heading) * 3, b0.heading, { locked: false });
      __v1.locked = false;
      const t = __v1.body.translation();
      game.teleport(t.x + 2.5, undefined, t.z, 0);
      return true;
    })()`);
    await b.sleep(1500);
    await ev('__cl.enter(__v1); __v1.needsHotwire = false; true');
    await b.sleep(1500);
    await ev(
      `(() => { game.weapons.give('shotgun', 24, { noLimit: true }); game.ownership.trunk.storeWeapon(__v1, 'shotgun'); game.ownership.garage.store(__v1); return true; })()`,
    );
    await b.sleep(2500);
    const rec = await evj(
      `(() => { const r = game.garage.of(__v1); return r && { how: r.how, loc: r.location, trunk: (r.trunkWeapons || []).map((w) => w.k) }; })()`,
    );
    check(
      'stored with the shotgun in its trunk',
      rec && rec.loc.kind === 'garage' && rec.trunk.includes('shotgun'),
      JSON.stringify(rec),
    );
    await ev(
      `(async () => { await game.save.save({ slot: 'slot1' }); return true; })()`,
    );
    await b.sleep(1000);
    const saved = await ev(
      `(async () => { const r = await game.save.save({ slot: 'slot1' }); return JSON.stringify(r && (r.ok ?? r)); })()`,
    );
    log('save', saved);
    await boot('');
    let back = null;
    for (let i = 0; i < 30 && !back; i++) {
      await b.sleep(1000);
      back = await evj(`(() => {
        const r = (game.garage.records || []).find((q) => q.how === 'stolen' && q.location.kind === 'garage');
        const v = r && game.garage.liveOf(r.id);
        if (!v) return null;
        const t = v.body.translation(), b0 = game.ownership.garage.home.bays[r.location.slot];
        return { key: v.typeKey, d: Math.hypot(t.x - b0.x, t.z - b0.z), trunk: (r.trunkWeapons || []).map((w) => w.k) };
      })()`);
    }
    check(
      'after reload: the stored car respawns in its bay',
      back && back.d < 2.5,
      JSON.stringify(back),
    );
    check(
      'after reload: the trunk still holds the shotgun',
      back && back.trunk.includes('shotgun'),
      JSON.stringify(back),
    );
    await camAt(
      `game.ownership.garage.home.x + 9, 4.5, game.ownership.garage.home.z + 9`,
      `game.ownership.garage.home.x, 0.8, game.ownership.garage.home.z`,
    );
    await b.sleep(1500);
    await shot('08_after_reload');
    await camFree();
  }

  if (PART === 'security') {
    // ------------------------------------------------------------ tracker car
    const key = await ev(
      `__cl.modelBy((m) => m.price >= 90000 && m.engine !== 'electric' && !/police/.test(m.class))`,
    );
    log('tracker car', key);
    await ev(`(async () => {
      const p = __cl.yard(-16.5, 13.5);
      window.__v = await __cl.spawnTier('tracker', p.x, p.z, game.nicoHouse.spot.heading + 2.0, { locked: false });
      window.__trackKey = __v && __v.typeKey;
      game.teleport(p.x + 3, undefined, p.z + 1, 0);
      return true;
    })()`);
    await b.sleep(2000);
    check(
      'expensive car: tracker tier, spawned locked',
      (await ev('game.ownership.security.tierOf(__v)')) === 'tracker' &&
        (await ev('__v.locked')),
      await ev('game.ownership.security.tierOf(__v) + " locked " + __v.locked'),
    );
    await ev('__cl.enter(__v); true');
    await b.sleep(3200);
    await b.key('KeyH', true, 'h');
    await b.sleep(2600);
    await b.key('KeyH', false, 'h');
    await b.sleep(1500);
    const chip = await ev('__cl.chip()');
    check(
      'tracker countdown chip while driving',
      /Tracker \d:\d\d/i.test(chip),
      chip,
    );
    await shot('01_tracker_countdown');
    // fast-forward the countdown
    await ev(
      `(() => { game.wanted.clear('test'); const k = game.ownership.security.trackers.get(__v); if (k) k.left = 1.5; return !!k; })()`,
    );
    let lvl = 0;
    for (let i = 0; i < 12 && !lvl; i++) {
      await b.sleep(500);
      lvl = (await ev('/Tracker ping/.test(__cl.notes())'))
        ? await ev('game.wanted.level || 0')
        : 0;
    }
    check('tracker ping adds a star', lvl >= 1, 'level ' + lvl);
    check(
      'ping notice',
      /Tracker ping/i.test(await ev('__cl.notes()')),
      await ev('__cl.notes()'),
    );
    await shot('02_tracker_ping_star');
    await ev(`game.wanted.clear('test'); true`);
    await ev('game.exitVehicle(); true');
    await b.sleep(1000);

    // ------------------------------------------------------------ a second tracker car, pulled at the garage
    await ev(`(async () => {
      const p = __cl.yard(-22, 16);
      window.__w = await __cl.spawn(window.__trackKey, p.x, p.z, 0, { locked: false });
      return true;
    })()`);
    await b.sleep(1500);
    await ev(
      `(() => { __w.locked = false; const t = __w.body.translation(); game.teleport(t.x + 2.5, undefined, t.z, 0); return true; })()`,
    );
    await b.sleep(800);
    await ev('__cl.enter(__w); __w.needsHotwire = false; true');
    await b.sleep(1500);
    await ev(`(() => {
      const h = game.ownership.garage.home, b0 = h.bays[1];
      game.vehicles.placeVehicle(__w, { x: b0.x - Math.sin(b0.heading) * 3, y: b0.y, z: b0.z - Math.cos(b0.heading) * 3 }, b0.heading);
      return true;
    })()`);
    await b.sleep(1500);
    await press('KeyE');
    await b.sleep(600);
    const pan = await ev('__cl.panel()');
    check('garage menu offers to pull the tracker', /tracker/i.test(pan), pan);
    await shot('03_garage_pull_tracker');
    const i = await ev(
      `game.v21Panel.actions.findIndex((a) => /tracker/i.test(a.label))`,
    );
    await press('Digit' + (i + 1));
    await b.sleep(500);
    check(
      'tracker pulled',
      await ev(
        'game.ownership.security.trackerLive(__w) === null && !!__w.trackerOff',
      ),
    );
    await ev('game.v21Panel.hide(); true'); // (Esc also opens the pause menu)

    // ------------------------------------------------------------ old car: no security at all
    const old = JSON.parse(
      await ev(`(async () => {
      const p = __cl.yard(-30, 22);
      for (const k of Object.keys(game.vehicles.models)) {
        if ((game.vehicles.models[k].year || 2020) >= 1995 || !game.vehicles.types[k]) continue;
        const v = await __cl.spawn(k, p.x, p.z, 0, { locked: true });
        if (v && (v.model.year || 2020) < 2000) return JSON.stringify({ key: v.typeKey, year: v.model.year, tier: game.ownership.security.tierOf(v) });
        if (v) game.vehicles.remove(v, { force: true });
      }
      return 'null';
    })()`),
    );
    if (old)
      check(
        'old car: no alarm or tracker',
        old.tier === 'none',
        JSON.stringify(old),
      );
    else log('no pre-2000 model in the fleet');
  }

  if (PART === 'station') {
    // ------------------------------------------------------------ the forecourt at the Key Largo fuel site, at eye level
    await ev('game.teleport(-930, undefined, 5330, 0); true');
    await b.waitFor(
      `game.ownership.stations.all().some((s) => s.id.startsWith('site:') && s.ext)`,
      90,
    );
    await b.sleep(6000);
    const st = await evj(`(() => {
      const s = game.ownership.stations.all().find((q) => q.id.startsWith('site:') && q.ext);
      return { id: s.id, x: s.x, y: s.y, z: s.z, ry: s.ry, ext: s.ext, cleared: s.cleared };
    })()`);
    log('station', JSON.stringify(st));
    // anything tall (trunks, poles) still standing inside the canopy footprint + 2 m?
    const left = await evj(`(() => {
      const T = window.THREE || game.THREE, s = ${JSON.stringify(st)};
      const c = Math.cos(s.ry), sn = Math.sin(s.ry), M = new T.Matrix4(), P = new T.Vector3(), out = {};
      const inside = (x, z) => { const dx = x - s.x, dz = z - s.z, lx = dx * c - dz * sn, lz = dx * sn + dz * c; return Math.abs(lx) < 13 && Math.abs(lz) < 10.5; };
      game.scene.traverse((o) => {
        if (!o.visible || o.name === 'fuel_station' || !/palm|tree|veg|plant|lamp|pole/i.test(o.name + ' ' + (o.parent?.name || '') + ' ' + (o.material?.name || ''))) return;
        if (o.isInstancedMesh) {
          for (let i = 0; i < o.count; i++) {
            o.getMatrixAt(i, M);
            const sc = M.elements[0] ** 2 + M.elements[1] ** 2 + M.elements[2] ** 2;
            if (sc < 1e-6) continue;
            P.setFromMatrixPosition(M).applyMatrix4(o.matrixWorld);
            if (inside(P.x, P.z)) out[o.name || o.parent?.name || '?'] = (out[o.name || o.parent?.name || '?'] || 0) + 1;
          }
        }
      });
      return out;
    })()`);
    // what else draws inside the forecourt (diagnostics: names and counts)
    log(
      'inside the pad',
      await ev(`(() => {
      const T = window.THREE || game.THREE, s = ${JSON.stringify(st)};
      const c = Math.cos(s.ry), sn = Math.sin(s.ry), M = new T.Matrix4(), P = new T.Vector3(), out = {};
      const inside = (x, z) => { const dx = x - s.x, dz = z - s.z, lx = dx * c - dz * sn, lz = dx * sn + dz * c; return Math.abs(lx) < s.ext.halfW + 2 && lz > s.ext.back - 2 && lz < s.ext.front + 2; };
      const tag = (o) => (o.isInstancedMesh ? 'I ' : 'M ') + [o.name, o.parent?.name, o.parent?.parent?.name, o.material?.name].filter(Boolean).join('/') + ' r' + Math.round(o.geometry?.boundingSphere?.radius ?? -1);
      game.scene.traverse((o) => {
        if (!o.visible || !o.isMesh) return;
        let p = o; while (p) { if (p.name === 'fuel_station') return; p = p.parent; }
        if (o.isInstancedMesh) {
          let n = 0;
          for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, M); if (M.elements[0] ** 2 + M.elements[1] ** 2 + M.elements[2] ** 2 < 1e-6) continue; P.setFromMatrixPosition(M).applyMatrix4(o.matrixWorld); if (inside(P.x, P.z)) n++; }
          if (n) out[tag(o)] = n;
        } else {
          const bs = o.geometry.boundingSphere; if (!bs || bs.radius > 30) return;
          P.copy(bs.center).applyMatrix4(o.matrixWorld);
          if (inside(P.x, P.z)) out[tag(o)] = (out[tag(o)] || 0) + 1;
        }
      });
      return JSON.stringify(out);
    })()`),
    );
    check(
      'no trees or poles left under the canopy (+2 m)',
      Object.keys(left).length === 0,
      JSON.stringify(left),
    );
    const flags = await ev(
      `[...document.querySelectorAll('body')].length && (game.scene.children.filter((o) => o.userData?.ring && Math.hypot(o.position.x - ${st.x}, o.position.z - ${st.z}) < 40).length)`,
    );
    check(
      'no stray marker at the station',
      flags === 0,
      'markers within 40 m: ' + flags,
    );
    // eye-level views: from the sidewalk across the street side, from a pump lane, from the back corner
    const view = async (name, lx, lz, tx, tz) => {
      await ev(`(() => {
        const s = ${JSON.stringify(st)}, c = Math.cos(s.ry), sn = Math.sin(s.ry);
        const w = (x, z) => [s.x + x * c + z * sn, s.z - x * sn + z * c];
        const [ex, ez] = w(${lx}, ${lz}), [ax, az] = w(${tx}, ${tz});
        game.cameraOverride = (dt, cam) => { cam.position.set(ex, s.y + 1.7, ez); cam.lookAt(ax, s.y + 1.6, az); if (cam.fov !== 55) { cam.fov = 55; cam.updateProjectionMatrix(); } return true; };
        return 1;
      })()`);
      await b.sleep(1800);
      await shot(name);
    };
    await view('01_eye_from_street', 6, st.ext.front + 9, -2, 0);
    await view('02_eye_pump_lane', -4.5, st.ext.front - 1, -4.5, -6);
    await view('03_eye_back_corner', -st.ext.halfW + 1, st.ext.back + 1, 4, 3);
    // the same forecourt at night: canopy lights on
    await ev('game.timeOfDay = 21.5; true');
    await b.sleep(2500);
    await view('04_eye_night_street', 6, st.ext.front + 9, -2, 0);
    await view('05_eye_night_lane', -4.5, st.ext.front - 1, -4.5, -6);
    await ev('game.timeOfDay = 13; true');
    await camFree();
    // the other two Key Largo fuel sites get a station too
    for (const [x, z] of [
      [-1027.0, 5361.8],
      [-1159.0, 5570.1],
    ]) {
      await ev(`game.teleport(${x + 15}, undefined, ${z + 15}, 0); true`);
      await b.sleep(7000);
    }
    const sites = await ev(
      `game.ownership.stations.all().filter((s) => s.id.startsWith('site:')).map((s) => s.id).join(',')`,
    );
    // site 13041 has no open ground between its building and the street (logged once, left as the map has it)
    check(
      'the Key Largo fuel sites with room have a station',
      sites.split(',').length >= 2,
      sites,
    );
    // Esc in a shared menu closes the menu only (jobs/kit.js), it does not open the pause menu
    await ev(
      `(() => { game.v21Panel.show('test', '<h2>Test</h2>', [{ label: 'Leave', fn() {} }]); return true; })()`,
    );
    await b.sleep(400);
    await press('Escape');
    await b.sleep(700);
    const esc = await evj(
      '{ open: game.v21Panel.open, paused: !!game.ui.paused }',
    );
    check(
      'Esc closes the menu without pausing',
      !esc.open && !esc.paused,
      JSON.stringify(esc),
    );
  }

  if (PART === 'fuel') {
    // ------------------------------------------------------------ burn and sputter in Nico's truck
    await ev(`(() => {
      const v = game.vehicles.nicoCars.find((c) => c && c.typeKey === 'truck9');
      window.__t = v;
      const t = v.body.translation();
      game.teleport(t.x + 2.5, undefined, t.z, 0);
      return true;
    })()`);
    await b.sleep(1200);
    await ev('__cl.enter(__t); true');
    await b.sleep(1500);
    const f0 = await evj('{ fuel: __t.fuel, cap: __t.fuelCap }');
    check(
      "Nico's truck starts with a full tank",
      f0.fuel === f0.cap && f0.cap > 0,
      JSON.stringify(f0),
    );
    // drive out onto Pelican Point Ln
    await ev(
      `(() => { const p = __cl.yard(-10, 30); game.vehicles.placeVehicle(__t, { x: p.x, z: p.z, y: undefined }, game.nicoHouse.spot.heading + Math.PI / 2); return true; })()`,
    );
    await b.sleep(1200);
    await b.key('KeyW', true, 'w');
    await b.sleep(3500);
    await b.key('KeyW', false, 'w');
    const f1 = await ev('__t.fuel');
    check('driving burns fuel', f1 < f0.fuel, `${f0.fuel} -> ${f1}`);
    // nearly empty, then empty: warnings and the sputter
    await ev('__t.fuel = __t.fuelCap * 0.12; true');
    await b.key('KeyW', true, 'w');
    await b.sleep(1500);
    check(
      'low fuel warning',
      /Low fuel/i.test(await ev('__cl.notes()')),
      await ev('__cl.notes()'),
    );
    await ev('__t.fuel = 0; true');
    await b.sleep(4500);
    const spd = await ev('Math.abs(__t.speed) * 3.6');
    await shot('01_out_of_fuel_hud');
    await b.key('KeyW', false, 'w');
    check(
      'empty: out-of-gas notice',
      /Out of gas/i.test(await ev('__cl.notes()')),
      await ev('__cl.notes()'),
    );
    check(
      'empty: the car only limps (< 35 km/h)',
      spd < 35,
      spd.toFixed(1) + ' km/h',
    );
    check(
      'HUD fuel ring shows empty',
      /bad/.test(await ev(`document.querySelector('.ps-vc-fuel').className`)),
    );
    await ev('game.exitVehicle(); true');
    await b.sleep(1000);

    // ------------------------------------------------------------ an EV at the home charger
    const evKey = 'sedan4'; // Halcyon Vesper E, the fleet's electric sedan (glb/fleet.js)
    log('ev', evKey);
    await ev(`(async () => {
      const h = game.ownership.garage.home, b1 = h.bays[1];
      window.__e = await __cl.spawn(${JSON.stringify(evKey)}, b1.x - Math.sin(b1.heading) * 7, b1.z - Math.cos(b1.heading) * 7, b1.heading, { locked: false });
      __e.playerOwned = true;
      const t = __e.body.translation();
      game.teleport(t.x + 2.5, undefined, t.z, 0);
      return true;
    })()`);
    await b.sleep(1500);
    await ev('__cl.enter(__e); true');
    await b.sleep(1200);
    await ev(
      `(() => { __e.fuel = __e.fuelCap * 0.2; const b1 = game.ownership.garage.home.bays[1]; game.vehicles.placeVehicle(__e, { x: b1.x, y: b1.y, z: b1.z }, b1.heading); return true; })()`,
    );
    await b.sleep(1500);
    const h1 = await ev('__cl.help()');
    check('charger prompt for the EV in bay 2', /Hold.*charge/i.test(h1), h1);
    await b.key('KeyE', true, 'e');
    await b.sleep(2500);
    await camAt(
      `game.ownership.garage.home.bays[1].x + 6, 3.2, game.ownership.garage.home.bays[1].z + 6`,
      `game.ownership.garage.home.bays[1].x, 0.9, game.ownership.garage.home.bays[1].z`,
    );
    await b.sleep(300);
    await shot('02_ev_charging');
    const chip = await ev('__cl.chip()');
    check('charging chip', /Charging \d+%/i.test(chip), chip);
    await b.sleep(10000);
    await b.key('KeyE', false, 'e');
    await camFree();
    const fe = await evj('{ fuel: __e.fuel, cap: __e.fuelCap, ev: __e.ev }');
    check(
      'EV charged to full',
      fe.ev && fe.fuel >= fe.cap - 0.1,
      JSON.stringify(fe),
    );
    await ev('game.exitVehicle(); true');

    // ------------------------------------------------------------ a gas pump, if any station is in the loaded world
    const st = await evj(
      `(() => { const a = game.ownership.stations.all().filter((s) => s.id !== 'home'); return a.length ? { id: a[0].id, x: a[0].x, z: a[0].z } : null; })()`,
    );
    log('stations loaded', JSON.stringify(st));
    if (st) {
      await ev(
        `(() => { const t = __t.body.translation(); game.teleport(t.x + 2.5, undefined, t.z, 0); return true; })()`,
      );
      await b.sleep(1000);
      await ev('__cl.enter(__t); true');
      await b.sleep(1000);
      await ev(`(() => {
        const s = game.ownership.stations.all().find((q) => q.id === ${JSON.stringify(st.id)});
        const p = s.spots.find((q) => !q.ev);
        __t.fuel = __t.fuelCap * 0.1;
        game.vehicles.placeVehicle(__t, { x: p.x, y: p.y, z: p.z }, 0);
        return true;
      })()`);
      await b.sleep(3000);
      await camAt(`${st.x + 22}, 14, ${st.z + 22}`, `${st.x}, 1, ${st.z}`);
      await b.sleep(1500);
      await shot('03a_station_overview');
      await camFree();
      const cash0 = await ev('game.wallet.cash + game.bank.balance');
      await b.key('KeyE', true, 'e');
      await b.sleep(3000);
      await shot('03_gas_pump');
      await b.sleep(8000);
      await b.key('KeyE', false, 'e');
      await b.sleep(800);
      const cash1 = await ev('game.wallet.cash + game.bank.balance');
      check('pump fills the tank', (await ev('__t.fuel / __t.fuelCap')) > 0.95);
      check('fuel paid for', cash1 < cash0, `${cash0} -> ${cash1}`);
    } else
      report.checks['gas pump'] =
        'SKIPPED: no gas station loaded in this world build';
  }

  report.errors = [...new Set(b.errors)]
    .filter((e) => !/favicon/.test(e))
    .slice(0, 30);
  if (report.errors.length)
    log('CONSOLE ERRORS', report.errors.length, report.errors.slice(0, 5));
  else log('0 console errors');
});
fs.mkdirSync('docs/v2/reports', { recursive: true });
fs.writeFileSync(
  `docs/v2/reports/carlife-${PART}.json`,
  JSON.stringify(report, null, 1),
);
const fails = Object.entries(report.checks).filter(([, v]) => /^FAIL/.test(v));
log(fails.length ? `${fails.length} FAILED` : 'all checks ok');
