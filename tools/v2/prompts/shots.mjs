#!/usr/bin/env node
// World prompts (Nov 21, src/ui/worldPrompt.js): the key circle + action word on the thing itself. One game, a shot per
// interaction the user listed, plus the prompt layer's state (owner, rows, on-screen box) in report.json.
//   node tools/v2/prompts/shots.mjs [--scenes safe,car,hotwire,talk,shop,pickup,breakfree,dodge,seat]
// -> docs/v2/shots/prompts_nov21/*.jpg, docs/v2/shots/prompts_nov21/report.json
import fs from 'node:fs';
import { withBrowser, GAME_READY, startGame } from '../browser.mjs';
import { waitBenchLock } from '../trailer/benchlock.mjs';

const args = process.argv.slice(2);
const opt = {};
for (let i = 0; i < args.length; i++)
  if (args[i].startsWith('--'))
    opt[args[i].slice(2)] =
      args[i + 1] && !args[i + 1].startsWith('--') ? args[++i] : true;
const SCENES = String(
  opt.scenes ||
    'safe,car,hotwire,talk,shop,pickup,vending,breakfree,dodge,seat',
).split(',');
const D = 'docs/v2/shots/prompts_nov21';
fs.mkdirSync(D, { recursive: true });
// merged into an existing report, so a run of a few scenes keeps the others
const R = { scenes: {} };
try {
  Object.assign(
    R.scenes,
    JSON.parse(fs.readFileSync(`${D}/report.json`, 'utf8')).scenes,
  );
} catch (e) {
  /* first run */
}
const log = (...x) => console.log(new Date().toISOString().slice(11, 19), ...x);

// page helpers
const LIB = `(() => {
  clearInterval(window.__unpause);
  window.__unpause = setInterval(() => { if (game.ui?.paused) game.hud?.setPaused?.(false, false); }, 150);
  window.__V = game.camera.position.constructor;
  window.__cam = (eye, look, fov = 55) => {
    const e = new __V(...eye), l = new __V(...look);
    game.cameraOverride = (dt, cam) => { cam.position.copy(e); cam.lookAt(l); if (cam.fov !== fov) { cam.fov = fov; cam.updateProjectionMatrix(); } return true; };
  };
  window.__free = () => { game.cameraOverride = null; const c = game.camera; if (c.fov !== 55) { c.fov = 55; c.updateProjectionMatrix(); } };
  // the player at (x, z) facing the point (fx, fz); the game camera behind him
  window.__stand = (x, y, z, fx, fz) => {
    const h = Math.atan2(fx - x, fz - z);
    game.teleport(x, y, z, h);
    game.cameraYaw = h + Math.PI; game.cameraPitch = 0.12;
  };
  window.__state = () => {
    const P = window.__prompts; const el = document.querySelector('.wp-layer');
    const r = el ? el.getBoundingClientRect() : null;
    return JSON.stringify({ active: P?.active || null, rows: P?.rows || null,
      box: r ? [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)] : null,
      on: !!el?.classList.contains('on'), corner: document.querySelector('.ps-help.on')?.textContent || null,
      unanchored: P?.unanchored || [] });
  };
  return 1; })()`;

// lead rule (Nov 21): no headless session while the perf benchmark lock exists
await waitBenchLock('prompt shots');
await withBrowser({ width: 1280, height: 720, maxSeconds: 1500 }, async (b) => {
  const sleep = (ms) => b.sleep(ms);
  const J = async (e) => JSON.parse(await b.eval(`JSON.stringify(${e})`));
  const tap = async (code, ms = 70) => {
    await b.key(code, true, code === 'Space' ? ' ' : '');
    await sleep(ms);
    await b.key(code, false, code === 'Space' ? ' ' : '');
  };
  async function shot(name) {
    const st = JSON.parse(await b.eval('__state()'));
    await b.screenshot(`${D}/${name}.jpg`, { format: 'jpeg', quality: 88 });
    R.scenes[name] = st;
    log(
      'shot',
      name,
      JSON.stringify({
        active: st.active,
        rows: st.rows,
        on: st.on,
        corner: st.corner,
      }),
    );
    return st;
  }
  async function reset() {
    await b.eval(`(() => { __free(); game.grapple?.release?.(); game.police?.arrest?.tackle?.reset?.();
      for (const u of game.police?.units || []) if (u.active) game.police.despawnCop(u); game.wanted?.clear?.('test');
      game.player.health = 100; return 1; })()`);
    await sleep(600);
  }

  await b.goto('http://127.0.0.1:5200/?mute=1');
  await b.waitFor(GAME_READY + " && typeof game.teleport === 'function'", 480);
  if (!(await startGame(b))) log('WARN: title did not close');
  await b.eval(
    `(() => { game.timeExternal = true; game.timeOfDay = 13; game.weather?.set?.('clear', { instant: true }); return 1; })()`,
  );
  await b.eval(LIB);
  // the opening sequence holds help prompts for its first seconds
  await sleep(8000);

  // ---------------------------------------------------------------- floor safe (Nico's bedroom)
  if (SCENES.includes('safe')) {
    await b.waitFor(
      "game.nicoHouse && game.nicoHouse.house.interact.some((i) => i.id === 'floorSafe' && i.safe)",
      120,
    );
    await b.eval(`(() => {
      window.__H = () => game.nicoHouse.house.interact.find((i) => i.id === 'floorSafe');
      let g = null; game.scene.traverse((o) => { if (!g && o.name === 'r4_int_house_b') g = o; }); g.updateMatrixWorld(true);
      const p = g.localToWorld(new __V(-3.95, 3.62, -8.2)).toArray(), s = __H().safe.camPose().safe;
      __stand(p[0], p[1], p[2], s[0], s[2]); game.cameraPitch = 0.45; return 1; })()`);
    await sleep(11000);
    // the safe's own camera (over Nico's shoulder onto the boards)
    await b.eval(
      '(() => { const p = __H().safe.camPose(); __cam(p.eye, p.look, 55); return 1; })()',
    );
    await sleep(1200);
    await shot('01_safe_closed');
    await b.eval('__H().use({ game }); 1');
    await sleep(2700);
    await b.eval('__H().use({ game }); 1');
    await sleep(3400);
    await b.eval(
      `(() => { if (game.wallet && game.wallet.cash < 1200) game.wallet.earn(1200, { memo: 'prompt test' }); return 1; })()`,
    );
    await tap('KeyE');
    await sleep(900);
    await shot('02_safe_open_rows');
    await b.eval(
      "window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape' })); 1",
    );
    await sleep(3500);
    await reset();
  }

  // ---------------------------------------------------------------- car door (Nico's pickup in the yard)
  if (SCENES.includes('car') || SCENES.includes('hotwire')) {
    const car = await J(`(() => {
      const v = (game.vehicles.nicoCars || [])[0] || game.vehicles.list?.find?.((x) => !x.isBoat && x.spec);
      if (!v) return null;
      window.__car = v;
      const t = v.body.translation(), r = v.body.rotation();
      const q = new game.camera.quaternion.constructor(r.x, r.y, r.z, r.w);
      const W = v.spec?.W || 1.9;
      const side = new __V(W / 2 + 0.75, 0, 0.2).applyQuaternion(q);
      const door = new __V(W / 2, 0, 0.2).applyQuaternion(q);
      __stand(t.x + side.x, undefined, t.z + side.z, t.x + door.x, t.z + door.z);
      return { key: v.key || v.model?.key || null, W };
    })()`);
    log('car', JSON.stringify(car));
    await sleep(3500);
    // a camera over the shoulder, a little to the front of the car so the door handle shows
    await b.eval(`(() => { const v = __car, t = v.body.translation(), r = v.body.rotation();
      const q = new game.camera.quaternion.constructor(r.x, r.y, r.z, r.w); const W = v.spec?.W || 1.9;
      const eye = new __V(W / 2 + 2.6, 1.15, 2.4).applyQuaternion(q), look = new __V(W / 2, 0.4, 0).applyQuaternion(q);
      __cam([t.x + eye.x, t.y + eye.y, t.z + eye.z], [t.x + look.x, t.y + look.y, t.z + look.z], 55); return 1; })()`);
    await sleep(1200);
    if (SCENES.includes('car')) await shot('03_car_enter');
    if (SCENES.includes('hotwire')) {
      await b.eval(
        `(() => { __free(); const v = __car; v.needsHotwire = true; v.engineOn = false; return 1; })()`,
      );
      await tap('KeyF');
      await sleep(3500);
      log('in car', await b.eval('!!game.player.state.inVehicle'));
      await b.key('KeyH', true);
      await sleep(1000);
      await shot('04_hotwire_hold');
      await sleep(1400);
      await b.key('KeyH', false);
      await sleep(200);
      await tap('KeyF');
      await sleep(3000);
    }
    await reset();
  }

  // ---------------------------------------------------------------- NPC talk (Downtown sidewalk)
  if (SCENES.includes('talk')) {
    await b.eval('game.teleport(407, undefined, -110, 0); 1');
    let ped = null;
    for (let k = 0; k < 40 && !ped; k++) {
      await sleep(1000);
      ped =
        await J(`(() => { const pp = game.player.position; let best = null, bd = 60;
        for (const p of game.peds.list) { if (!p.active || p.dead || !p.identity || p.isCop || !p.char) continue;
          if (['flee','fight','down','dead','swim','cower'].includes(p.state)) continue;
          const d = Math.hypot(p.pos.x - pp.x, p.pos.z - pp.z); if (d < bd) { bd = d; best = p; } }
        if (!best) return null; window.__ped = best; return { name: best.identity.first, d: +bd.toFixed(1) }; })()`);
    }
    log('ped', JSON.stringify(ped));
    if (ped) {
      for (let k = 0; k < 3; k++) {
        await b.eval(`(() => { const p = __ped; p.speed = 0; p.target = null; p.state = 'idle'; p.stateT = 30;
          const h = (p.heading ?? 0); const x = p.pos.x + Math.sin(h) * 1.7, z = p.pos.z + Math.cos(h) * 1.7;
          __stand(x, undefined, z, p.pos.x, p.pos.z); return 1; })()`);
        await sleep(1500);
      }
      await b.eval(`(() => { const p = __ped, P = game.player.position; const dx = p.pos.x - P.x, dz = p.pos.z - P.z, d = Math.hypot(dx, dz);
        const ox = -dz / d, oz = dx / d;
        __cam([P.x - dx / d * 0.6 + ox * 2.4, P.y + 0.9, P.z - dz / d * 0.6 + oz * 2.4], [p.pos.x, p.pos.y + 1.3, p.pos.z], 50); return 1; })()`);
      await sleep(900);
      await shot('05_talk');
    }
    await reset();
  }

  // ---------------------------------------------------------------- shop clerk / till and a shelf item (robbery block)
  if (SCENES.includes('shop') || SCENES.includes('pickup')) {
    const ok = await b.eval(`(async () => {
      const B = await import('/src/story/sets/robberyBlock.js'); window.__B = B;
      const s = B.spot('shopDoorOut'); game.teleport(s.x, undefined, s.z, s.heading); return 1; })()`);
    // a built store with a till and goods on the shelves (grocery / gas station / liquor first)
    const findShop = `(() => { const pp = game.player.position; let best = null, bd = 1e9;
      for (const s of game.interiorsV2?.list || []) { const t = s.type || s.def?.type;
        if (!s.built || !s.built.uses || !s.built.items?.slots?.length) continue;
        if (!s.built.uses.some((u) => u.kind === 'register')) continue;
        const d = Math.hypot((s.sf?.x ?? s.x ?? 0) - pp.x, (s.sf?.z ?? s.z ?? 0) - pp.z); if (d < bd) { bd = d; best = s; } }
      if (!best) return null; window.__st = best;
      return { id: best.sf?.id, type: best.type || best.def?.type, slots: best.built.items.slots.length }; })()`;
    let store = null;
    for (let k = 0; k < 30 && !store; k++) {
      await sleep(1000);
      store = await J(findShop);
    }
    if (!store) {
      // walk the candidates: go to the nearest grocery-type lot and let it build
      const cands =
        await J(`(game.interiorsV2?.list || []).filter((s) => /grocery|gas_convenience|liquor|pawn/.test(s.type || s.def?.type || ''))
        .map((s) => ({ x: s.sf?.x ?? s.x, z: s.sf?.z ?? s.z, t: s.type || s.def?.type })).filter((c) => Number.isFinite(c.x) && Number.isFinite(c.z))
        .map((c) => ({ ...c, d: Math.hypot(c.x - game.player.position.x, c.z - game.player.position.z) })).sort((p, q) => p.d - q.d).slice(0, 4)`);
      log('shop candidates', JSON.stringify(cands));
      for (const c of cands) {
        if (store) break;
        await b.eval(`game.teleport(${c.x}, undefined, ${c.z}, 0); 1`);
        log('to', c.t, c.x, c.z);
        for (let k = 0; k < 25 && !store; k++) {
          await sleep(1000);
          store = await J(findShop);
        }
      }
    }
    log('store', ok, JSON.stringify(store));
    if (store && store.slots && SCENES.includes('pickup')) {
      await b.eval(`(() => { const s = __st; const far = (x) => s.built.uses.every((u) => Math.hypot(u.x - x.x, u.z - x.z) > 2.6);
        const sl = s.built.items.slots.find((x) => !x.taken && x.y > 0.7 && x.y < 1.5 && far(x)) || s.built.items.slots.find((x) => !x.taken);
        window.__slot = sl;
        const n = Math.hypot(sl.x, sl.z) || 1; const px = sl.x - sl.x / n * 0.9, pz = sl.z - sl.z / n * 0.9;
        const w = s.toWorld(px, pz, new __V()), t = s.toWorld(sl.x, sl.z, new __V());
        __stand(w.x, s.baseY + 0.05, w.z, t.x, t.z); game.cameraPitch = 0.3; return 1; })()`);
      await sleep(3500);
      await b.eval(`(() => { const s = __st, sl = __slot, P = game.player.position; const t = s.toWorld(sl.x, sl.z, new __V());
        const dx = t.x - P.x, dz = t.z - P.z, d = Math.hypot(dx, dz) || 1;
        __cam([P.x - dx / d * 1.4 - dz / d * 0.8, s.baseY + 2.0, P.z - dz / d * 1.4 + dx / d * 0.8], [t.x, s.baseY + sl.y, t.z], 55); return 1; })()`);
      await sleep(900);
      for (let k = 0; k < 30 && !(await b.eval('!!__prompts.active')); k++)
        await sleep(200);
      await sleep(200);
      await shot('07_pickup_shelf_item');
    }
    if (store && SCENES.includes('shop')) {
      if (await b.eval('!!window.__slot')) {
        await b.eval('__free(); 1');
        for (let k = 0; k < 4; k++) {
          await tap('KeyE', 160);
          await sleep(1500);
          if (
            await b.eval(
              "JSON.stringify(__prompts.rows || []).includes('Pocket')",
            )
          )
            break;
        }
        log(
          'carrying',
          await b.eval(
            '__prompts.rows ? JSON.stringify(__prompts.rows) : null',
          ),
        );
      }
      await b.eval(`(() => { const s = __st, u = s.built.uses.find((x) => x.kind === 'register') || s.built.uses[0];
        const side = [[0, -1.1], [0, 1.1], [-1.1, 0], [1.1, 0]].map(([dx, dz]) => s.toWorld(u.x + dx, u.z + dz, new __V()))
          .find((w) => !s.isInside || s.isInside(w));
        const w = side, t = s.toWorld(u.x, u.z, new __V()); window.__side = [w.x - t.x, w.z - t.z];
        __stand(w.x, s.baseY + 0.05, w.z, t.x, t.z); return 1; })()`);
      await sleep(3500);
      await b.eval(`(() => { const s = __st, u = s.built.uses.find((x) => x.kind === 'register') || s.built.uses[0];
        const t = s.toWorld(u.x, u.z, new __V()); const [sx, sz] = __side;
        __cam([t.x + sx * 2.6 - sz * 1.0, s.baseY + 1.9, t.z + sz * 2.6 + sx * 1.0], [t.x, s.baseY + 1.0, t.z], 55); return 1; })()`);
      await sleep(900);
      await shot('06_shop_counter');
    }
    await reset();
  }

  // ---------------------------------------------------------------- vending machine / ATM on the street
  // 'atm' = the same scene, ATMs only
  if (SCENES.includes('vending') || SCENES.includes('atm')) {
    const kinds = SCENES.includes('atm') ? ['atm'] : ['vending', 'atm'];
    await b.eval('game.teleport(407, undefined, -110, 0); 1');
    let vp = null;
    for (let k = 0; k < 20 && !vp; k++) {
      await sleep(1000);
      vp =
        await J(`((k) => { const L = game.gameplay?.props?.props || game.gameplay?.G?.props?.props || [];
        const pp = game.player.position; let best = null, bd = 400;
        for (const p of L) { if (!${JSON.stringify(kinds)}.includes(p.type)) continue; const d = Math.hypot(p.pos.x - pp.x, p.pos.z - pp.z); if (d < bd) { bd = d; best = p; } }
        if (!best) return k === 19 ? { none: true, n: L.length, keys: Object.keys(game.gameplay || {}) } : null; window.__vp = best; return { type: best.type, d: +bd.toFixed(1), n: L.length }; })(${k})`);
    }
    log('vending', JSON.stringify(vp));
    if (vp && !vp.none) {
      await b.eval(`(() => { const p = __vp; const x = p.pos.x + Math.sin(p.heading) * 1.0, z = p.pos.z + Math.cos(p.heading) * 1.0;
        __stand(x, undefined, z, p.pos.x, p.pos.z); return 1; })()`);
      await sleep(4000);
      await b.eval(`(() => { const p = __vp; const s = Math.sin(p.heading), c = Math.cos(p.heading);
        __cam([p.pos.x + s * 3.2 + c * 1.6, p.pos.y + 1.8, p.pos.z + c * 3.2 - s * 1.6], [p.pos.x, p.pos.y + 1.1, p.pos.z], 55); return 1; })()`);
      await sleep(900);
      await shot('11_' + vp.type);
    }
    await reset();
  }

  // ---------------------------------------------------------------- break free (tackled by an officer) and the dodge
  if (SCENES.includes('breakfree') || SCENES.includes('dodge')) {
    await b.eval(`(() => {
      const H = game.nicoHouse; const e = game.city.roadGraph.nearestEdge(H.spot.x, H.spot.z, {}, 140);
      window.__T = { x: e.point.x, z: e.point.z, dx: e.dir.x, dz: e.dir.z };
      window.__place = (behind = 2.4) => {
        const T = __T, P = game.player, pol = game.police;
        for (const u of pol.units) if (u.active) pol.despawnCop(u);
        game.wanted.clear?.('test'); P.health = 100;
        const h = Math.atan2(T.dx, T.dz);
        game.teleport(T.x, undefined, T.z, h); game.cameraYaw = h + Math.PI; game.cameraPitch = 0.18;
        const u = pol.spawnCop(new __V(T.x - T.dx * behind, P.position.y, T.z - T.dz * behind), h);
        if (!u) return 0; u.taseCd = 999; window.__cop = u;
        game.wanted.set(2, P.position, { visual: true });
        game.police.arrest.tackleGraceUntil = game.clock.elapsed + 4; return 1; };
      return 1; })()`);
    await sleep(2500);
    if (SCENES.includes('breakfree')) {
      // the dive connects (no dodge), then G mashed: the ring fills on Nico
      await sleep(2500);
      log('place', await b.eval('__place(3.0)'));
      await sleep(800);
      await b.key('KeyW', true);
      await b.key('ShiftLeft', true);
      await sleep(250);
      log(
        'force',
        await b.eval('game.police.arrest.tackle.force(window.__cop)'),
      );
      for (let i = 0; i < 60; i++) {
        if (await b.eval('!!game.grapple.tackled')) break;
        await sleep(100);
      }
      await b.key('ShiftLeft', false);
      await b.key('KeyW', false);
      log('tackled', await b.eval('!!game.grapple.tackled'));
      await sleep(900);
      for (let i = 0; i < 4; i++) {
        await tap('KeyG', 40);
        await sleep(70);
      }
      await shot('08_break_free');
      await reset();
    }
    await sleep(4000); // the tackle's cool-down before the next dive
    if (SCENES.includes('dodge')) {
      log('place', await b.eval('__place(3.0)'));
      await sleep(800);
      await b.key('KeyW', true);
      await b.key('ShiftLeft', true);
      await sleep(250);
      log(
        'force',
        await b.eval('game.police.arrest.tackle.force(window.__cop)'),
      );
      let got = false;
      for (let i = 0; i < 80 && !got; i++) {
        const hot = await b.eval(
          '!!(__prompts.rows && __prompts.rows[0] && __prompts.rows[0].hot)',
        );
        if (hot) {
          await sleep(170); // the layer's 0.15 s fade-in
          await shot('09_dodge_hot');
          got = true;
        } else if (i === 2 && (await b.eval("__prompts.active === 'dodge'")))
          await shot('09_dodge_on');
        else await sleep(25);
      }
      await tap('Space');
      await sleep(400);
      await b.key('ShiftLeft', false);
      await b.key('KeyW', false);
      await sleep(3000);
      await reset();
    }
  }

  // ---------------------------------------------------------------- metro seat (Downtown station, a stopped train)
  if (SCENES.includes('seat')) {
    const ST = 2;
    for (
      let k = 0;
      k < 120 && !(await b.eval('!!(game.metro && game.metro.line)'));
      k++
    )
      await sleep(500);
    const L = await J(`game.metro.landing(game.metro.stations[${ST}])`);
    await b.eval(`game.teleport(${L.x}, undefined, ${L.z}, 0)`);
    for (
      let k = 0;
      k < 160 &&
      !(await b.eval(`game.metro.built.has(${ST}) && !game.teleportHolding`));
      k++
    )
      await sleep(500);
    for (let k = 0, clear = 0; k < 40 && clear < 4; k++) {
      if (await b.eval('!!(game.player.script && game.player.script.lock)')) {
        clear = 0;
        await tap('Enter');
      } else clear++;
      await sleep(400);
    }
    await b.eval(
      `game.metroFare.pass = { kind: 'day', id: 'southline_day', name: 'Day Pass', until: (game.time ? game.time.now : 0) + 1440 }; 1`,
    );
    await b.eval(
      `(() => { const w = game.metro.W(${ST}, 30, 0.887, 9); game.player.body.setTranslation({ x: w.x, y: w.y + 0.9, z: w.z }, true); game.player.position.set(w.x, w.y, w.z); return 1; })()`,
    );
    let tr = null;
    for (let k = 0; k < 500 && !tr; k++) {
      tr = await J(
        `(() => { const M = game.metro; for (const t of M.trains) { const st = t.st; if (t.mesh && st.phase === 'dwell' && M.line.stops[st.stop].st === ${ST} && st.doorK > 0.9 && st.dwellLeft > 10) return { n: t.n }; } return null; })()`,
      );
      if (!tr) await sleep(400);
    }
    log('train', JSON.stringify(tr));
    if (tr) {
      await b.eval(
        `(() => { const t = game.metro.trains[${tr.n}]; const g = t.mesh.cars[0].group; const w = g.localToWorld(new __V(0, 0.05, 3.6)); game.player.body.setTranslation({ x: w.x, y: w.y + 0.9, z: w.z }, true); game.player.position.set(w.x, w.y, w.z); return 1; })()`,
      );
      await sleep(1200);
      const seat =
        await J(`(() => { const R = game.metro.rideSeat; const pc = game.metro.playerCar; if (!pc) return { car: false };
        const s = R.nearestSeat(pc.car, 0.9, 0) || R.nearestSeat(pc.car, -0.9, 0) || R.nearestSeat(pc.car, 0, 4.6); if (!s) return { seat: false };
        window.__seat = s; window.__seatCar = pc.car; const g = pc.car.group; const ax = s.x + Math.sin(s.rot) * 0.6, az = s.z + Math.cos(s.rot) * 0.6;
        const w = g.localToWorld(new __V(ax, 0.05, az)); game.player.body.setTranslation({ x: w.x, y: w.y + 0.9, z: w.z }, true); game.player.position.set(w.x, w.y, w.z);
        return { seat: [s.x, s.z] }; })()`);
      log('seat', JSON.stringify(seat));
      await sleep(700);
      await b.eval(`(() => { const s = __seat, car = __seatCar; const f = [Math.sin(s.rot), Math.cos(s.rot)], r = [Math.cos(s.rot), -Math.sin(s.rot)];
        game.cameraOverride = (dt, c) => { c.position.copy(car.group.localToWorld(new __V(s.x + f[0] * 2.2 + r[0] * 1.2, 1.7, s.z + f[1] * 2.2 + r[1] * 1.2)));
          c.lookAt(car.group.localToWorld(new __V(s.x, 0.6, s.z))); return true; }; return 1; })()`);
      await sleep(500);
      await shot('10_metro_seat');
    }
    await reset();
  }

  R.errors = b.errors.slice(0, 30);
  R.unanchored = JSON.parse(
    await b.eval('JSON.stringify(window.__prompts?.unanchored || [])'),
  );
  fs.writeFileSync(`${D}/report.json`, JSON.stringify(R, null, 2));
  log('unanchored', JSON.stringify(R.unanchored));
  log('errors', b.errors.length, b.errors.slice(0, 8));
});
