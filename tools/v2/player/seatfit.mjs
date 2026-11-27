#!/usr/bin/env node
// Seat-fit audit + contact sheet (Nov 20, user: "in some cars your head still goes through the roof or the headrest, in
// boats you sit crooked"). Every car model: Nico in the driver's seat (game.enterVehicle) with a passenger, then an NPC
// driver; every boat type: Nico at the helm, on calm water and on the swell; aircraft: Nico in the pilot seat.
// Per seated person src/npc/seatAudit.js measures crown clearance, head / back against the seat back, pelvis roll,
// spine lean and the palms' distance to the controls. Shots are CUTAWAYS (the camera's near plane slices the car at the
// seat's outer edge / in front of the dash), so the roof, headrest and the person are all visible.
//   node tools/v2/player/seatfit.mjs [--set a] [--cars k1,k2|none] [--boats k1|none] [--air k|none] [--npc 0] [--shots 0]
// -> docs/v2/shots/seating_nov20/<set>/*.jpg, <set>_report.json
import fs from 'node:fs';
import path from 'node:path';
import { withBrowser, GAME_READY, startGame } from '../browser.mjs';

const argv = process.argv.slice(2);
const o = {};
for (let i = 0; i < argv.length; i++) {
  if (!argv[i].startsWith('--')) continue;
  const n = argv[i + 1];
  o[argv[i].slice(2)] = n && !n.startsWith('--') ? argv[++i] : true;
}
const SET = o.set || 'a';
const DIR = path.resolve('docs/v2/shots/seating_nov20', SET);
fs.mkdirSync(DIR, { recursive: true });
const IDX = JSON.parse(
  fs.readFileSync('public/assets/vehicles/cars/index.json', 'utf8'),
);
const listArg = (v, all) =>
  v === 'none' ? [] : v ? String(v).split(',') : all;
const CARS = listArg(
  o.cars,
  Object.keys(IDX).filter((k) => !IDX[k].static && (IDX[k].seats || []).length),
);
const BOATS = listArg(o.boats, [
  'skiff',
  'console',
  'racer',
  'cruiser',
  'police',
  'airboat',
]);
const AIR = listArg(o.air, []);
const NPC = o.npc !== '0';
const SHOTS = o.shots !== '0';
const AT = String(o.at || '407,-110')
  .split(',')
  .map(Number);
const rep = {
  when: new Date().toISOString(),
  set: SET,
  cars: {},
  boats: {},
  air: {},
  fails: [],
};

// camera in the vehicle's frame; near > 0 slices away everything closer (the cutaway)
const camJs = (shellExpr, p, look, near, fov = 38) => `(() => {
  const T = game.THREE;
  const cam = game.camera;
  window.__near0 ??= cam.near;
  game.cameraOverride = (dt, c) => {
    const sh = ${shellExpr};
    if (!sh) return false;
    sh.updateWorldMatrix(true, false);
    c.position.copy(sh.localToWorld(new T.Vector3(${p.join(',')})));
    c.up.set(0, 1, 0).applyQuaternion(sh.getWorldQuaternion(new T.Quaternion()));
    c.lookAt(sh.localToWorld(new T.Vector3(${look.join(',')})));
    if (c.near !== ${near} || c.fov !== ${fov}) {
      c.near = ${near};
      c.fov = ${fov};
      c.updateProjectionMatrix();
    }
    return true;
  };
  return 1;
})()`;
const CAM_OFF = `(() => { const c = game.camera; game.cameraOverride = null; c.up.set(0, 1, 0);
  if (window.__near0) { c.near = window.__near0; c.updateProjectionMatrix(); } return 1; })()`;

const retry = (
  body,
) => `(async () => { for (let t = 0; t < 12; t++) { try { ${body}; return 1; }
  catch (e) { await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 40))); } } return 0; })()`;

function noteFails(group, key, recs) {
  for (const r of recs) {
    const why = r.why || [];
    if (why.length)
      rep.fails.push({ group, key, seat: r.seat, who: r.who, why });
  }
}

await withBrowser(
  { width: 800, height: 500, maxSeconds: +(o.max || 560) },
  async (b) => {
    await b.goto('http://127.0.0.1:5200/?mute=1' + (o.q ? '&' + o.q : ''));
    await b.waitFor(
      GAME_READY + " && typeof game.teleport === 'function'",
      480,
    );
    if (!(await startGame(b))) console.log('WARN: title did not close');
    await b.eval(`(async () => {
    game.timeExternal = true;
    game.timeOfDay = 11;
    window.__audit = await import('/src/npc/seatAudit.js');
    window.__seatM = await import('/src/npc/seat.js');
    window.__seated = [];
    // no HUD in the sheet
    for (const el of document.body.children) {
      if (!el.contains(game.renderer.domElement)) el.style.visibility = 'hidden';
    }
    game.updaters.push((dt) => {
      for (const c of window.__seated) {
        try { c.update(dt, { driving: true, speed: 0, grounded: true }); } catch (e) {}
      }
    });
    return 1;
  })()`);
    const shot = async (name) => {
      if (!SHOTS) return;
      await b.sleep(450);
      await b.screenshot(path.join(DIR, name + '.jpg'), {
        format: 'jpeg',
        quality: 80,
      });
    };
    const audit = async (shellExpr, charsExpr) =>
      JSON.parse(
        await b.eval(`(() => {
        const recs = window.__audit.auditSeats(${shellExpr}, ${charsExpr}.filter(Boolean));
        for (const r of recs) r.why = window.__audit.seatFails(r);
        return JSON.stringify(recs);
      })()`),
      );
    const clearSeated = `for (const c of window.__seated) { try { c.root.parent?.remove(c.root); c.dispose?.(); } catch (e) {} }
    window.__seated = [];`;

    // ------------------------------------------------------------------ cars
    if (CARS.length) {
      await b.eval(retry(`game.teleport(${AT[0]}, undefined, ${AT[1]}, 0)`));
      await b.sleep(8000);
      for (let i = 0; i < 25; i++) {
        if ((await b.eval('(game.npc?.peopleStats?.()?.loaded || 0)')) >= 6)
          break;
        await b.sleep(1000);
      }
    }
    for (let ci = 0; ci < CARS.length; ci++) {
      const key = CARS[ci];
      await b.eval(
        retry(
          `if (game.player?.state?.inVehicle) game.exitVehicle(); game.teleport(${AT[0]}, undefined, ${AT[1]}, 0)`,
        ),
      );
      await b.sleep(300);
      const r = await b.eval(`(async () => {
      for (const v of window.__cars || []) { try { game.vehicles.remove(v); } catch (e) {} }
      window.__cars = [];
      ${clearSeated}
      const px = ${AT[0]} + (${ci} % 6) * 7 - 17, pz = ${AT[1]} + 10 + (((${ci} / 6) | 0) % 4) * 8;
      let v = null;
      for (let t = 0; t < 3 && !v; t++) {
        v = await game.vehicles.spawnParked('${key}', { x: px + t * 3, z: pz, heading: 0, keepSpot: true });
      }
      if (!v) return 'no car';
      window.__cars.push(v);
      window.__cv = v;
      const an = v.seatAnchor(1);
      if (an && ${NPC ? 1 : 0}) {
        let ch = null;
        for (let t = 0; t < 12 && !ch; t++) {
          ch = window.__seatM.createSeatedPerson(game, v.car.shell, an,
            { role: 'passenger', pos: v.mesh.position, vehicle: v, seed: 11, maxHeight: t > 4 ? 1.95 : undefined });
          if (!ch) await new Promise((r) => setTimeout(r, 250));
        }
        if (ch) window.__seated.push(ch);
      }
      return 'ok';
    })()`);
      if (r !== 'ok') {
        rep.cars[key] = { err: r };
        console.log(key, r);
        continue;
      }
      await b.eval(
        retry(
          `const t = window.__cv.mesh.position; game.teleport(t.x + 2.2, undefined, t.z, 0)`,
        ),
      );
      await b.sleep(600);
      await b.eval(`(() => { game.enterVehicle(window.__cv); return 1; })()`);
      await b.sleep(1400);
      const recs = await audit(
        'window.__cv.car.shell',
        '[game.playerCharacter, ...window.__seated]',
      );
      const a0 = JSON.parse(
        await b.eval(`JSON.stringify((() => { const a = window.__cv.seatAnchor(0);
        return { hip: a.hip.toArray(), roofY: a.roofY }; })())`),
      );
      const hx = a0.hip[0],
        hy = a0.hip[1],
        hz = a0.hip[2];
      // side cutaway from the driver's door side, sliced at the seat's outer edge
      await b.eval(
        camJs(
          'window.__cv.car.shell',
          [hx + 3.2, hy + 0.32, hz - 0.1],
          [hx, hy + 0.32, hz - 0.1],
          2.9,
        ),
      );
      await shot(`car_${key}_nico_side`);
      // front cutaway, sliced just behind the dash: both front seats
      await b.eval(
        camJs(
          'window.__cv.car.shell',
          [0, hy + 0.4, hz + 3.6],
          [0, hy + 0.4, hz],
          3.0,
          42,
        ),
      );
      await shot(`car_${key}_nico_front`);
      await b.eval(CAM_OFF);
      // NPC driver (Nico out)
      let npcRecs = [];
      if (NPC) {
        await b.eval(
          `(() => { try { game.playerSeat?.exit?.(); game.exitVehicle(); } catch (e) {} return 1; })()`,
        );
        await b.sleep(1300);
        await b.eval(`(async () => {
        const v = window.__cv;
        ${clearSeated}
        let ch = null;
        for (let t = 0; t < 12 && !ch; t++) {
          ch = window.__seatM.createSeatedPerson(game, v.car.shell, v.seatAnchor(0),
            { role: 'driver', pos: v.mesh.position, vehicle: v, seed: 23 + t, maxHeight: t > 4 ? 1.95 : undefined });
          if (!ch) await new Promise((r) => setTimeout(r, 250));
        }
        if (ch) window.__seated.push(ch);
        return 1;
      })()`);
        await b.sleep(500);
        npcRecs = await audit('window.__cv.car.shell', 'window.__seated');
        for (const x of npcRecs) x.who = 'npc:' + x.who;
        await b.eval(
          camJs(
            'window.__cv.car.shell',
            [hx + 3.2, hy + 0.32, hz - 0.1],
            [hx, hy + 0.32, hz - 0.1],
            2.9,
          ),
        );
        await shot(`car_${key}_npc_side`);
        await b.eval(
          camJs(
            'window.__cv.car.shell',
            [0, hy + 0.4, hz + 3.6],
            [0, hy + 0.4, hz],
            3.0,
            42,
          ),
        );
        await shot(`car_${key}_npc_front`);
        await b.eval(CAM_OFF);
      }
      rep.cars[key] = [...recs, ...npcRecs];
      noteFails('car', key, rep.cars[key]);
      console.log(
        key,
        rep.cars[key]
          .map(
            (s) =>
              `${s.seat}/${s.who.slice(0, 8)} c${s.crown} hb${s.headBack} r${s.roll} ${s.why.join(';')}`,
          )
          .join(' | '),
      );
      if (!NPC) {
        await b.eval(
          `(() => { try { game.exitVehicle(); } catch (e) {} return 1; })()`,
        );
        await b.sleep(900);
      }
    }
    await b.eval(
      `(() => { ${clearSeated} for (const v of window.__cars || []) { try { game.vehicles.remove(v); } catch (e) {} } return 1; })()`,
    );

    let airSpot = null;
    // ------------------------------------------------------------------ boats (calm, then swell)
    if (BOATS.length) {
      const spot = JSON.parse(
        await b.eval(`(() => {
        const c = game.city;
        const d = game.nicoHouse?.anchors?.dock || game.nicoHouse?.anchors?.skiff;
        if (!d) return 'null';
        for (let r = 20; r < 600; r += 15) for (let k = 0; k < 24; k++) {
          const a = (k / 24) * Math.PI * 2, x = d.pos.x + Math.cos(a) * r, z = d.pos.z + Math.sin(a) * r;
          let ok = c.isWater(x, z);
          for (let j = 0; j < 8 && ok; j++) { const q = (j / 8) * Math.PI * 2; ok = c.isWater(x + Math.cos(q) * 25, z + Math.sin(q) * 25); }
          if (ok) return JSON.stringify({ x, z });
        }
        return 'null';
      })()`),
      );
      console.log('boat spot', spot);
      airSpot = spot;
      for (const key of spot ? BOATS : []) {
        await b.eval(
          retry(`if (game.player.state.inVehicle) game.exitVehicle?.();
          if (window.__boat) game.vehicles.removeBoat?.(window.__boat);
          window.__boat = null;
          game.teleport(${spot.x} + 3, undefined, ${spot.z}, 0)`),
        );
        await b.eval(
          `(() => { window.__boat = game.vehicles.spawnBoat('${key}', { x: ${spot.x}, z: ${spot.z} }, 0.4); return 1; })()`,
        );
        await b.sleep(4500);
        await b.eval(
          '(() => { game.enterVehicle(window.__boat); return 1; })()',
        );
        await b.sleep(3000);
        const ok = await b.eval('!!game.playerCharacter?._seat');
        if (!ok) {
          rep.boats[key] = { err: 'not seated' };
          console.log(key, 'not seated');
          continue;
        }
        const recs = await audit(
          'window.__boat.mesh',
          '[game.playerCharacter]',
        );
        console.log(
          key,
          'anchor',
          await b.eval(`JSON.stringify((() => { const a = game.playerCharacter._seat.anchor;
        return { hip: a.hip, heel: a.heel, standing: !!a.standing, grips: a.grips }; })())`),
        );
        const hip = JSON.parse(
          await b.eval(
            'JSON.stringify(game.playerCharacter._seat.anchor.hip.toArray())',
          ),
        );
        const [hx, hy, hz] = hip;
        await b.eval(
          camJs(
            'window.__boat.mesh',
            [hx + 4.2, hy + 0.3, hz],
            [hx, hy + 0.3, hz],
            0.1,
          ),
        );
        await shot(`boat_${key}_side`);
        await b.eval(
          camJs(
            'window.__boat.mesh',
            [hx, hy + 0.5, hz + 4.5],
            [hx, hy + 0.4, hz],
            0.1,
            42,
          ),
        );
        await shot(`boat_${key}_front`);
        // on a wave: the hull pitched 7 deg bow up and rolled 9 deg (the swell's worst), measured right away
        await b.eval(`(() => { const v = window.__boat, T = game.THREE;
        const q = new T.Quaternion().setFromEuler(new T.Euler(-0.12, v.heading || 0, 0.16, 'YXZ'));
        window.__tiltQ = q;
        window.__tiltFn = () => { try { v.body.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }, true); v.mesh.quaternion.copy(q); } catch (e) {} };
        game.updaters.push(window.__tiltFn);
        return 1; })()`);
        await b.sleep(900);
        const wave = await audit(
          'window.__boat.mesh',
          '[game.playerCharacter]',
        );
        for (const w of wave) w.seat += '@waves';
        const tilt =
          await b.eval(`(() => { const q = window.__boat.mesh.quaternion; const e = new game.THREE.Euler().setFromQuaternion(q, 'YXZ');
        return (e.x * 57.3).toFixed(1) + '/' + (e.z * 57.3).toFixed(1); })()`);
        await b.eval(
          camJs(
            'window.__boat.mesh',
            [hx, hy + 0.5, hz + 4.5],
            [hx, hy + 0.4, hz],
            0.1,
            42,
          ),
        );
        await shot(`boat_${key}_waves_front`);
        await b.eval(CAM_OFF);
        rep.boats[key] = [...recs, ...wave];
        noteFails('boat', key, rep.boats[key]);
        console.log(
          key,
          'hull pitch/roll',
          tilt,
          rep.boats[key]
            .map(
              (s) =>
                `${s.seat} r${s.roll} l${s.lean} rc${s.recline} ${JSON.stringify(s.hands)} ${s.why.join(';')}`,
            )
            .join(' | '),
        );
        await b.eval(
          `(() => { const i = game.updaters.indexOf(window.__tiltFn); if (i >= 0) game.updaters.splice(i, 1); return 1; })()`,
        );
      }
    }
    // ------------------------------------------------------------------ aircraft and helicopters (Nico in the pilot seat)
    for (const key of AIR) {
      const at = airSpot || { x: AT[0], z: AT[1] };
      await b.eval(
        retry(
          `if (game.player.state.inVehicle) game.exitVehicle?.(); game.teleport(${at.x}, undefined, ${at.z}, 0)`,
        ),
      );
      await b.sleep(1500);
      const ok = await b.eval(`(async () => {
      if (window.__air) { try { (window.__air.heli ? game.heli.remove?.(window.__air) : game.air.remove(window.__air)); } catch (e) {} }
      // over open water, held in the air (no buildings in the shots, nothing to land on)
      const p = game.player.position.clone();
      p.x += 12;
      p.y += 40;
      const heli = /^heli/.test('${key}');
      window.__air = heli ? game.heli.spawn(p, 0, { model: '${key}'.replace(/^heli_?/, '') || undefined })
        : await game.air.spawn('${key}', p, 0);
      const A = window.__air;
      if (A) {
        const hold = () => {
          if (A.S) {
            A.S.pos.copy(p);
            A.S.vel?.set?.(0, 0, 0);
          } else if (A.pos) A.pos.copy(p);
        };
        if (window.__airHold) game.updaters.splice(game.updaters.indexOf(window.__airHold), 1);
        window.__airHold = hold;
        game.updaters.push(hold);
      }
      return A ? 1 : 0;
    })()`);
      if (!ok) {
        rep.air[key] = { err: 'no spawn' };
        continue;
      }
      await b.sleep(5000);
      await b.eval(`(() => { game.enterVehicle(window.__air); return 1; })()`);
      await b.sleep(2500);
      if (!(await b.eval('!!game.playerCharacter?._seat'))) {
        rep.air[key] = { err: 'not seated' };
        console.log(key, 'not seated');
        continue;
      }
      const recs = await audit('window.__air.mesh', '[game.playerCharacter]');
      const [hx, hy, hz] = JSON.parse(
        await b.eval(
          'JSON.stringify(game.playerCharacter._seat.anchor.hip.toArray())',
        ),
      );
      await b.eval(
        camJs(
          'window.__air.mesh',
          [hx + 3.2, hy + 0.5, hz + 0.3],
          [hx, hy + 0.35, hz],
          0.1,
        ),
      );
      await shot(`air_${key}_side`);
      await b.eval(
        camJs(
          'window.__air.mesh',
          [hx, hy + 0.8, hz + 3.0],
          [hx, hy + 0.4, hz],
          0.1,
          42,
        ),
      );
      await shot(`air_${key}_front`);
      await b.eval(CAM_OFF);
      rep.air[key] = recs;
      noteFails('air', key, recs);
      console.log(
        key,
        recs
          .map(
            (r) =>
              `c${r.crown} hb${r.headBack} ${JSON.stringify(r.hands)} ${r.why.join(';')}`,
          )
          .join(' | '),
      );
    }
    if (b.errors.length) console.log('CONSOLE ERRORS', b.errors.slice(0, 6));
  },
);
fs.writeFileSync(
  path.join(DIR, `${SET}_report.json`),
  JSON.stringify(rep, null, 1),
);
console.log('FAILS', rep.fails.length);
for (const f of rep.fails)
  console.log('FAIL', f.group, f.key, f.seat, f.who, f.why.join(', '));
