#!/usr/bin/env node
// Vehicle seating check, Nov 21 (user: "some stuff sits in cars and boats, rn hes sometimes weirdly warped or just turned
// weird"). Nico boards each car the way a player does (walk up to the driver's door, F) and each boat (F beside it), then:
//   idle side + front cutaways, then driving with the wheel turned (W + A held) front cutaway;
//   cars also get an NPC passenger beside him and, afterwards, an NPC driver alone.
// Per seated person: src/npc/seatAudit.js (crown, head / back against the seat, roll, lean, palms to the wheel) plus
// three checks for this report:
//   facing   yaw of the pelvis against the seat's forward (deg; 0 = facing forward)
//   skew     worst skew of a bone's world frame (deg off square; non-uniform scale above a bent joint)
//   warp     worst bone-length change against his on-foot proportions (%, informational: the needs system changes
//            his build scales during a session)
//   shear    how far the character root's world axes are from orthogonal / equal length (%, a non-uniform parent)
//   node tools/v2/player/seats_nov21.mjs --set before [--cars a,b|none] [--boats a,b|none] [--npc 0] [--drive 0]
//     [--at x,z] [--merge 1] [--q k=v]
// -> docs/v2/shots/seats_nov21/<set>/*.jpg + report.json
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
const SET = o.set || 'before';
const DIR = path.resolve('docs/v2/shots/seats_nov21', SET);
fs.mkdirSync(DIR, { recursive: true });

// a spread of body styles plus the cars re-exported tonight (174e6227, e4584a55)
const DEFAULT_CARS = [
  'sedan1',
  'sedan2',
  'sedan3',
  'sedan8',
  'sedan10',
  'coupe2',
  'conv1',
  'super5',
  'super4',
  'suv2',
  'suv4',
  'suv7',
  'suv9',
  'suv13',
  'suv15',
  'truck10',
  'truck13',
  'truck5',
  'van6',
  'van7',
  'van1',
  'police1',
  'hatch1',
];
const DEFAULT_BOATS = [
  'console',
  'skiff',
  'racer',
  'cruiser',
  'police',
  'airboat',
  'jetski',
];
const listArg = (v, all) =>
  v === 'none' ? [] : v ? String(v).split(',') : all;
const CARS = listArg(o.cars, DEFAULT_CARS);
const BOATS = listArg(o.boats, DEFAULT_BOATS);
const NPC = o.npc !== '0';
const DRIVE = o.drive !== '0';
// open, flat ground (a runway at the international airport): the drive with the wheel turned has room and no wall in the cutaways
const AT = String(o.at || '-1424,530')
  .split(',')
  .map(Number);
const rep = { when: new Date().toISOString(), set: SET, cars: {}, boats: {} };

// camera fixed in the vehicle's frame; near > 0 slices away everything closer (cutaway)
const camJs = (shellExpr, p, look, near, fov = 38) => `(() => {
  const T = game.THREE;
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
const CAM_OFF = `(() => {
  const c = game.camera;
  game.cameraOverride = null;
  c.up.set(0, 1, 0);
  c.near = 0.1;
  c.updateProjectionMatrix();
  return 1;
})()`;
const retry = (body) => `(async () => {
  for (let t = 0; t < 12; t++) {
    try { ${body}; return 1; }
    catch (e) { await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 40))); }
  }
  return 0;
})()`;

// page-side measures added to the seat audit (see the header)
const EXTRA_JS = `window.__ratios = (ch) => {
  const T = game.THREE;
  const V = () => new T.Vector3();
  let sk = null;
  ch.root.traverse((x) => { if (!sk && x.isSkinnedMesh) sk = x.skeleton; });
  if (!sk) return null;
  const idx = new Map(sk.bones.map((b, i) => [b, i]));
  const restP = (i) => V().setFromMatrixPosition(new T.Matrix4().copy(sk.boneInverses[i]).invert());
  const out = {};
  ch.root.updateWorldMatrix(true, true);
  for (let i = 0; i < sk.bones.length; i++) {
    const b = sk.bones[i];
    const pi = idx.get(b.parent);
    if (pi === undefined) continue;
    const rest = restP(i).distanceTo(restP(pi));
    if (rest < 0.03) continue;
    out[b.name] = b.getWorldPosition(V()).distanceTo(b.parent.getWorldPosition(V())) / rest;
  }
  return out;
};
// the player's own proportions on foot (his rig carries girth scales on some bones): warp is measured against these
window.__base = new Map();
window.__base.set(game.playerCharacter, window.__ratios(game.playerCharacter));
window.__extra = (ch, shell) => {
  const T = game.THREE;
  const V = () => new T.Vector3();
  let sk = null;
  ch.root.traverse((x) => { if (!sk && x.isSkinnedMesh) sk = x.skeleton; });
  const out = {};
  if (sk) {
    const cur = window.__ratios(ch);
    const base = window.__base.get(ch) || {};
    const rel = Object.entries(cur).map(([n, r]) => [r / (base[n] || 1), n]);
    const sorted = rel.map((r) => r[0]).sort((a, b) => a - b);
    const med = sorted[sorted.length >> 1] || 1;
    let worst = 0;
    let wn = '';
    for (const [r, n] of rel) {
      const d = Math.abs(r / med - 1);
      if (d > worst) { worst = d; wn = n; }
    }
    out.warp = +(worst * 100).toFixed(1);
    // skew of each bone's world frame (deg off square): a non-uniform scale on a parent bone (Nico's build scales)
    // turns into skew once the child bends, and the dual-quaternion skinning then smears the skin
    let skew = 0;
    let skewBone = '';
    const m = new T.Matrix4();
    const ax = [V(), V(), V()];
    for (const b of sk.bones) {
      m.copy(b.matrixWorld);
      m.extractBasis(ax[0], ax[1], ax[2]);
      ax.forEach((a) => a.normalize());
      const d = Math.max(
        Math.abs(ax[0].dot(ax[1])),
        Math.abs(ax[1].dot(ax[2])),
        Math.abs(ax[2].dot(ax[0])),
      );
      const deg = Math.asin(Math.min(1, d)) * 57.2958;
      if (deg > skew) { skew = deg; skewBone = b.name; }
    }
    out.skew = +skew.toFixed(2);
    out.skewBone = skewBone;
    out.warpBone = wn;
    // bone scale changes against the on-foot scales (the girth scales are part of his rig)
    const s0 = (window.__scale0 ||= new Map());
    if (!s0.has(ch)) s0.set(ch, sk.bones.map((b) => b.scale.clone()));
    let badScale = 0;
    sk.bones.forEach((b, i) => {
      const r = s0.get(ch)[i];
      badScale = Math.max(badScale, Math.abs(b.scale.x - r.x), Math.abs(b.scale.y - r.y), Math.abs(b.scale.z - r.z));
    });
    out.boneScale = +(badScale * 100).toFixed(1);
  }
  ch.root.updateWorldMatrix(true, false);
  const e = ch.root.matrixWorld.elements;
  const cx = V().set(e[0], e[1], e[2]);
  const cy = V().set(e[4], e[5], e[6]);
  const cz = V().set(e[8], e[9], e[10]);
  const lens = [cx.length(), cy.length(), cz.length()];
  const ortho = Math.max(
    Math.abs(cx.clone().normalize().dot(cy.clone().normalize())),
    Math.abs(cy.clone().normalize().dot(cz.clone().normalize())),
    Math.abs(cz.clone().normalize().dot(cx.clone().normalize())),
  );
  out.shear = +((Math.max(...lens) / Math.min(...lens) - 1 + ortho) * 100).toFixed(1);
  out.parentScale = shell.getWorldScale(V()).toArray().map((x) => +x.toFixed(3));
  out.parentIsShell = ch.root.parent === shell;
  const lu = ch.getBone('LeftUpLeg').getWorldPosition(V());
  const ru = ch.getBone('RightUpLeg').getWorldPosition(V());
  const inv = new T.Matrix4().copy(shell.matrixWorld).invert();
  const left = lu.applyMatrix4(inv).sub(ru.applyMatrix4(inv)).setY(0).normalize();
  const fwd = V().crossVectors(left, V().set(0, 1, 0));
  const yaw = ch._seat?.anchor?.yaw || 0;
  let f = Math.atan2(fwd.x, fwd.z) - yaw;
  f = Math.atan2(Math.sin(f), Math.cos(f));
  out.facing = +(f * 57.2958).toFixed(1);
  const rq = ch.root.getWorldQuaternion(new T.Quaternion());
  const sq = shell.getWorldQuaternion(new T.Quaternion()).invert().multiply(rq);
  const re = new T.Euler().setFromQuaternion(sq, 'YXZ');
  out.rootYaw = +((re.y - yaw) * 57.2958).toFixed(1);
  out.rootTilt = +(Math.hypot(re.x, re.z) * 57.2958).toFixed(1);
  return out;
};
1`;

function extraFails(x) {
  const why = [];
  if (!x) return why;
  if (Math.abs(x.facing) > 20) why.push('facing ' + x.facing);
  if (x.skew > 1.5) why.push('skew ' + x.skew + ' deg ' + x.skewBone);
  if (x.shear > 2) why.push('shear ' + x.shear + '%');
  if (x.parentIsShell === false) why.push('not parented to the vehicle');
  return why;
}

await withBrowser(
  { width: 900, height: 560, maxSeconds: +(o.max || 900) },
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
    await b.eval(EXTRA_JS);
    await b.eval(
      `(() => { window.__extra(game.playerCharacter, game.scene); return 1; })()`,
    );
    const shot = async (name) => {
      await b.sleep(450);
      await b.screenshot(path.join(DIR, name + '.jpg'), {
        format: 'jpeg',
        quality: 82,
      });
    };
    const audit = async (shellExpr, charsExpr, tag) => {
      const recs = JSON.parse(
        await b.eval(`(() => {
          const sh = ${shellExpr};
          const chars = ${charsExpr}.filter(Boolean);
          const recs = window.__audit.auditSeats(sh, chars);
          const seated = chars.filter((c) => c._seat);
          recs.forEach((r, i) => {
            r.why = window.__audit.seatFails(r);
            try { r.x = window.__extra(seated[i], sh); } catch (e) { r.x = { err: String(e) }; }
          });
          return JSON.stringify(recs);
        })()`),
      );
      for (const r of recs) {
        r.tag = tag;
        r.why.push(...extraFails(r.x));
      }
      return recs;
    };
    const line = (r) =>
      `${r.tag}:${r.seat}/${r.who.slice(0, 10)} face${r.x?.facing} skew${r.x?.skew}(${r.x?.skewBone}) ` +
      `shear${r.x?.shear} hands${JSON.stringify(r.hands)} ${r.why.join(';')}`;
    const clearSeated = `for (const c of window.__seated) { try { c.root.parent?.remove(c.root); c.dispose?.(); } catch (e) {} }
      window.__seated = [];`;
    const holdKeys = async (codes, ms, during) => {
      for (const c of codes) await b.key(c, true);
      const t0 = Date.now();
      if (during) await during();
      const left = ms - (Date.now() - t0);
      if (left > 0) await b.sleep(left);
      for (const c of codes) await b.key(c, false);
    };
    // the player way in: stand at the door (+x = the vehicle's left), face it, press F
    const boardByKey = async (vExpr, sideX, z) => {
      await b.eval(
        retry(`const v = ${vExpr};
          const sh = v.car?.shell || v.mesh;
          sh.updateWorldMatrix(true, false);
          const p = sh.localToWorld(new game.THREE.Vector3(${sideX}, 0, ${z}));
          const c = v.mesh.position;
          game.teleport(p.x, undefined, p.z, Math.atan2(c.x - p.x, c.z - p.z))`),
      );
      await b.sleep(700);
      await b.key('KeyF', true);
      await b.sleep(120);
      await b.key('KeyF', false);
      for (let i = 0; i < 20; i++) {
        await b.sleep(300);
        if (await b.eval('!!game.player?.state?.inVehicle')) return 'key';
      }
      await b.eval(`(() => { game.enterVehicle(${vExpr}); return 1; })()`);
      return 'api';
    };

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
        retry(`if (game.player?.state?.inVehicle) game.exitVehicle();
          game.playerSeat?.exit?.();
          game.teleport(${AT[0]}, undefined, ${AT[1]}, 0)`),
      );
      await b.sleep(400);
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
        return 'ok';
      })()`);
      if (r !== 'ok') {
        rep.cars[key] = { err: r };
        console.log(key, r);
        continue;
      }
      await b.sleep(500);
      const a0 = JSON.parse(
        await b.eval(`JSON.stringify((() => { const a = window.__cv.seatAnchor(0);
          return { hip: a.hip.toArray(), doorX: a.doorX }; })())`),
      );
      const [hx, hy, hz] = a0.hip;
      const how = await boardByKey('window.__cv', (a0.doorX || 0.9) + 0.75, hz);
      await b.sleep(1500);
      if (NPC) {
        await b.eval(`(async () => {
          const v = window.__cv;
          const an = v.seatAnchor(1);
          if (!an) return 0;
          let ch = null;
          for (let t = 0; t < 12 && !ch; t++) {
            ch = window.__seatM.createSeatedPerson(game, v.car.shell, an,
              { role: 'passenger', pos: v.mesh.position, vehicle: v, seed: 11, maxHeight: t > 4 ? 1.95 : undefined });
            if (!ch) await new Promise((r) => setTimeout(r, 250));
          }
          if (ch) window.__seated.push(ch);
          return 1;
        })()`);
        await b.sleep(400);
      }
      const recs = await audit(
        'window.__cv.car.shell',
        '[game.playerCharacter, ...window.__seated]',
        'idle',
      );
      const side = [
        [hx + 3.2, hy + 0.32, hz - 0.1],
        [hx, hy + 0.32, hz - 0.1],
        2.9,
      ];
      const front = [[0, hy + 0.4, hz + 3.6], [0, hy + 0.4, hz], 3.0, 42];
      await b.eval(camJs('window.__cv.car.shell', ...side));
      await shot(`car_${key}_nico_side`);
      await b.eval(camJs('window.__cv.car.shell', ...front));
      await shot(`car_${key}_nico_front`);
      if (DRIVE) {
        // wheel turned while driving: W + A
        let drv = [];
        await holdKeys(['KeyW', 'KeyA'], 1600, async () => {
          await b.sleep(1100);
          drv = await audit(
            'window.__cv.car.shell',
            '[game.playerCharacter]',
            'drive',
          );
          await b.screenshot(
            path.join(DIR, `car_${key}_nico_drive_front.jpg`),
            {
              format: 'jpeg',
              quality: 82,
            },
          );
        });
        recs.push(...drv);
        await b.eval(
          `(() => { window.__cv.setControls?.({ throttle: 0, steer: 0, brake: 1, handbrake: true }); return 1; })()`,
        );
      }
      await b.eval(CAM_OFF);
      let npcRecs = [];
      if (NPC) {
        await b.eval(
          `(() => { try { game.exitVehicle(); game.playerSeat?.exit?.(); } catch (e) {} return 1; })()`,
        );
        await b.sleep(1500);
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
        npcRecs = await audit(
          'window.__cv.car.shell',
          'window.__seated',
          'npc',
        );
        await b.eval(camJs('window.__cv.car.shell', ...side));
        await shot(`car_${key}_npc_side`);
        await b.eval(CAM_OFF);
      }
      rep.cars[key] = { how, recs: [...recs, ...npcRecs] };
      console.log(key, how);
      for (const x of rep.cars[key].recs) console.log('  ', line(x));
    }
    await b.eval(`(() => { ${clearSeated}
      if (game.player.state.inVehicle) game.exitVehicle();
      for (const v of window.__cars || []) { try { game.vehicles.remove(v); } catch (e) {} }
      return 1; })()`);

    // ------------------------------------------------------------------ boats
    if (BOATS.length) {
      const spot = JSON.parse(
        await b.eval(`(() => {
          const c = game.city;
          const d = game.nicoHouse?.anchors?.dock || game.nicoHouse?.anchors?.skiff;
          if (!d) return 'null';
          for (let r = 20; r < 600; r += 15) for (let k = 0; k < 24; k++) {
            const a = (k / 24) * Math.PI * 2, x = d.pos.x + Math.cos(a) * r, z = d.pos.z + Math.sin(a) * r;
            let ok = c.isWater(x, z);
            for (let j = 0; j < 8 && ok; j++) {
              const q = (j / 8) * Math.PI * 2;
              ok = c.isWater(x + Math.cos(q) * 25, z + Math.sin(q) * 25);
            }
            if (ok) return JSON.stringify({ x, z });
          }
          return 'null';
        })()`),
      );
      console.log('boat spot', spot);
      for (const [bi, key] of (spot ? BOATS : []).entries()) {
        // each boat on its own patch of water (a fresh spawn next to the last hull can fail)
        const bx = spot.x + (bi % 2 ? -1 : 1) * Math.ceil(bi / 2) * 12;
        await b.eval(
          retry(`if (game.player.state.inVehicle) game.exitVehicle?.();
            game.playerSeat?.exit?.();
            if (window.__boat) game.vehicles.removeBoat?.(window.__boat);
            window.__boat = null;
            game.teleport(${bx} + 6, undefined, ${spot.z}, 0)`),
        );
        await b.sleep(800);
        // spawned between physics steps (a spawn inside a step hits Rapier's aliasing guard)
        await b.eval(
          retry(
            `window.__boat = game.vehicles.spawnBoat('${key}', { x: ${bx}, z: ${spot.z} }, 0.4)`,
          ),
        );
        await b.sleep(4500);
        if (!(await b.eval('!!window.__boat'))) {
          rep.boats[key] = { err: 'no spawn' };
          console.log(key, 'no spawn');
          continue;
        }
        const how = await boardByKey('window.__boat', 2.2, 0);
        await b.sleep(3500);
        if (!(await b.eval('!!game.playerCharacter?._seat'))) {
          rep.boats[key] = { how, err: 'not seated (hidden at the helm)' };
          console.log(key, how, 'not seated');
          continue;
        }
        const recs = await audit(
          'window.__boat.mesh',
          '[game.playerCharacter]',
          'idle',
        );
        const [hx, hy, hz] = JSON.parse(
          await b.eval(
            'JSON.stringify(game.playerCharacter._seat.anchor.hip.toArray())',
          ),
        );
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
        if (DRIVE) {
          await holdKeys(['KeyW', 'KeyA'], 2600, async () => {
            await b.sleep(2000);
            recs.push(
              ...(await audit(
                'window.__boat.mesh',
                '[game.playerCharacter]',
                'drive',
              )),
            );
            await b.screenshot(path.join(DIR, `boat_${key}_drive_front.jpg`), {
              format: 'jpeg',
              quality: 82,
            });
          });
        }
        await b.eval(CAM_OFF);
        rep.boats[key] = { how, recs };
        console.log(key, how);
        for (const x of recs) console.log('  ', line(x));
      }
    }
    if (b.errors.length) console.log('CONSOLE ERRORS', b.errors.slice(0, 8));
    rep.consoleErrors = b.errors.length;
  },
);
// --merge 1: a re-run of a few vehicles updates their entries in the set's existing report
if (o.merge && fs.existsSync(path.join(DIR, 'report.json'))) {
  const old = JSON.parse(fs.readFileSync(path.join(DIR, 'report.json'), 'utf8'));
  rep.cars = { ...old.cars, ...rep.cars };
  rep.boats = { ...old.boats, ...rep.boats };
}
fs.writeFileSync(path.join(DIR, 'report.json'), JSON.stringify(rep, null, 1));
let fails = 0;
for (const g of ['cars', 'boats'])
  for (const [k, v] of Object.entries(rep[g]))
    for (const r of v.recs || []) if (r.why.length) fails++;
console.log('FAILS', fails);
