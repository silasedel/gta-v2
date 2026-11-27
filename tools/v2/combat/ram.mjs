// Vehicle hit consistency (Nov 20 combat feel pass): the same crash, repeated, should end the same way. Nico drives a
// sedan (throttle held to a set speed, straight, off the throttle 3 m out) into (a) a parked sedan from behind, (b) a solid test wall (fixed collider built for the
// test), at 30 / 60 / 90 km/h, three times each. Per run: damage to each car (vehicle:damage events), crash events,
// the highest upward speed (a launch), the highest spin rate, and whether a car ended on its side or roof.
//   node tools/v2/combat/ram.mjs [--tag before] [--reps 3] [--speeds 30,60,90]
// Output: docs/v2/reports/combat-ram-<tag>.json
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
const REPS = +(o.reps || 3);
const SPEEDS = String(o.speeds || '30,60,90')
  .split(',')
  .map(Number);
const AT = String(o.at || '-1210,1045')
  .split(',')
  .map(Number);
const report = { tag: TAG, runs: [], summary: {} };
const outFile = `docs/v2/reports/combat-ram-${TAG}.json`;
const save = () => fs.writeFileSync(outFile, JSON.stringify(report, null, 1));

const PAGE = `(() => {
  const g = window.game, T = g.THREE, R = g.RAPIER, W = g.world, P = g.player;
  const frame = () => new Promise((res) => requestAnimationFrame(() => res()));
  const rm = window.__ram = { dmg: new Map(), crashes: new Map(), built: [] };
  g.on('vehicle:damage', (e) => { if (e?.vehicle) rm.dmg.set(e.vehicle, (rm.dmg.get(e.vehicle) || 0) + (e.amount || 0)); });
  g.on('crash', (e) => { if (e?.vehicle) rm.crashes.set(e.vehicle, (rm.crashes.get(e.vehicle) || 0) + 1); });
  rm.lane = (cx, cz) => {
    const C = g.city;
    for (let r = 0; r < 400; r += 15) for (let k = 0; k < 12; k++) {
      const a = k / 12 * Math.PI * 2, x = cx + Math.sin(a) * r, z = cz + Math.cos(a) * r;
      for (let hk = 0; hk < 8; hk++) {
        const h = hk / 8 * Math.PI * 2, dx = Math.sin(h), dz = Math.cos(h);
        let ok = true;
        const y0 = C.groundHeightAt(x, z);
        for (let s = -6; s <= 150 && ok; s += 3) {
          for (const lat of [-3, 0, 3]) {
            const px = x + dx * s + dz * lat, pz = z + dz * s - dx * lat, y = C.groundHeightAt(px, pz);
            if (Math.abs(y - y0) > 0.25 || C.isWater(px, pz)) { ok = false; break; }
            if (W.intersectionWithShape({ x: px, y: y + 1.2, z: pz }, { x: 0, y: 0, z: 0, w: 1 }, new R.Ball(1.0), R.QueryFilterFlags.EXCLUDE_SENSORS, undefined, P.collider)) { ok = false; break; }
          }
        }
        if (ok) return { x, z, h };
      }
    }
    return null;
  };
  rm.wall = (x, z, h) => {
    const y = g.city.groundHeightAt(x, z);
    const body = W.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(x, y + 1.0, z).setRotation({ x: 0, y: Math.sin(h / 2), z: 0, w: Math.cos(h / 2) }));
    W.createCollider(R.ColliderDesc.cuboid(2.5, 1.0, 0.3), body);
    const mesh = new T.Mesh(new T.BoxGeometry(5, 2, 0.6), new T.MeshStandardMaterial({ color: 0x8c8c8c }));
    mesh.position.set(x, y + 1.0, z); mesh.rotation.y = h; g.scene.add(mesh);
    rm.built.push({ body, mesh });
  };
  rm.clear = () => { for (const b of rm.built) { W.removeRigidBody(b.body); g.scene.remove(b.mesh); } rm.built.length = 0; };
  const key = (code, down) => dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, key: code }));
  rm.run = async (lane, kmh, kind) => {
    const dx = Math.sin(lane.h), dz = Math.cos(lane.h);
    const D = Math.round(kmh * 1.3 + 25);
    const at = (s) => ({ x: lane.x + dx * s, y: g.city.groundHeightAt(lane.x + dx * s, lane.z + dz * s) + 0.3, z: lane.z + dz * s });
    g.teleport(lane.x + dz * 4, undefined, lane.z - dx * 4, lane.h);
    for (let i = 0; i < 40; i++) await frame();
    const A = g.vehicles.spawn('sedan', at(0), lane.h, { snap: false });
    let B = null;
    if (kind === 'car') B = g.vehicles.spawn('sedan', at(D), lane.h, { snap: false });
    else rm.wall(lane.x + dx * D, lane.z + dz * D, lane.h);
    for (let i = 0; i < 40; i++) await frame();
    g.enterVehicle(A);
    for (let i = 0; i < 90 && !P.state.inVehicle; i++) await frame();
    for (let i = 0; i < 30; i++) await frame();
    const frontGap = () => {
      const t = A.body.translation();
      const tx = lane.x + dx * D, tz = lane.z + dz * D;
      return (tx - t.x) * dx + (tz - t.z) * dz - (kind === 'car' ? (A.spec.L + B.spec.L) / 2 : A.spec.L / 2 + 0.3);
    };
    // Nico drives it: throttle up to the test speed and hold it (cruise), straight; off the throttle 3 m before contact
    const S = { vyMax: 0, spinMax: 0 };
    const t0 = performance.now();
    let contactAt = null, impactKmh = null;
    while (performance.now() - t0 < 30000) {
      await frame();
      const sp = A.speedKmh || 0;
      const gap = frontGap();
      if (!contactAt) {
        key('KeyW', sp < kmh);
        // keep it on the line: steer back toward the lane center and heading
        const t = A.body.translation();
        const q = A.body.rotation();
        const fx = 2 * (q.x * q.z + q.w * q.y);
        const fz = 1 - 2 * (q.x * q.x + q.y * q.y);
        const lat = (t.x - lane.x) * dz - (t.z - lane.z) * dx;
        const err = lat * 0.25 + (fx * dz - fz * dx) * 2;
        key('KeyD', err > 0.03);
        key('KeyA', err < -0.03);
        g.cameraYaw = lane.h + Math.PI;
        // 2 m out: off the throttle, straight, start counting (the hit lands within the next few frames)
        if (gap < 2) {
          key('KeyA', false);
          key('KeyD', false);
          key('KeyW', false);
          contactAt = performance.now();
          impactKmh = sp;
          rm.dmg.clear();
          rm.crashes.clear();
        }
      } else {
        for (const car of [A, B]) {
          if (!car) continue;
          const lv = car.body.linvel(), av = car.body.angvel();
          S.vyMax = Math.max(S.vyMax, lv.y);
          S.spinMax = Math.max(S.spinMax, Math.hypot(av.x, av.y, av.z));
        }
        if (performance.now() - contactAt > 2500) break;
      }
    }
    key('KeyW', false);
    key('KeyA', false);
    key('KeyD', false);
    const upright = (car) => { const q = car.body.rotation(); return 1 - 2 * (q.x * q.x + q.z * q.z); };
    const aEnd = A.body.linvel();
    const res = {
      kind, kmh,
      contact: !!contactAt,
      impactKmh: impactKmh === null ? null : +impactKmh.toFixed(1),
      dmgA: +(rm.dmg.get(A) || 0).toFixed(1),
      dmgB: B ? +(rm.dmg.get(B) || 0).toFixed(1) : null,
      crashesA: rm.crashes.get(A) || 0,
      vyMax: +S.vyMax.toFixed(2),
      spinMax: +S.spinMax.toFixed(2),
      aEndKmh: +(Math.hypot(aEnd.x, aEnd.z) * 3.6).toFixed(1),
      bMoved: B ? +Math.hypot(B.body.translation().x - (lane.x + dx * D), B.body.translation().z - (lane.z + dz * D)).toFixed(2) : null,
      uprightA: +upright(A).toFixed(2),
      uprightB: B ? +upright(B).toFixed(2) : null,
    };
    try { g.exitVehicle(); } catch (e) {}
    for (let i = 0; i < 40; i++) await frame();
    try { g.vehicles.remove?.(A); } catch (e) {}
    try { if (B) g.vehicles.remove?.(B); } catch (e) {}
    rm.clear();
    for (let i = 0; i < 20; i++) await frame();
    return res;
  };
  return 1;
})()`;

await withBrowser({ width: 960, height: 540, maxSeconds: 470 }, async (b) => {
  await b.goto('http://127.0.0.1:5200/?mute=1');
  await b.waitFor(GAME_READY + " && typeof game.teleport === 'function'", 300);
  await startGame(b);
  await b.eval(PAGE);
  const ev = async (code) =>
    JSON.parse(
      await b.eval(
        `(async () => JSON.stringify((await (${code})) ?? null))()`,
        60000,
      ),
    );
  await ev(
    `(async () => { game.teleport(${AT[0]}, undefined, ${AT[1]}, 0); for (let i = 0; i < 120; i++) await new Promise((r) => requestAnimationFrame(r)); return 1; })()`,
  );
  const lane = await ev(`__ram.lane(${AT[0]}, ${AT[1]})`);
  console.log('lane', lane);
  report.lane = lane;
  if (!lane) {
    save();
    return;
  }
  for (const kind of ['car', 'wall']) {
    for (const kmh of SPEEDS) {
      for (let r = 0; r < REPS; r++) {
        const res = await ev(
          `__ram.run(${JSON.stringify(lane)}, ${kmh}, '${kind}')`,
        );
        report.runs.push(res);
        console.log(JSON.stringify(res));
        save();
      }
    }
  }
  // spread between repeats: how differently the same crash ends
  const groups = {};
  for (const r of report.runs) {
    (groups[r.kind + r.kmh] ||= []).push(r);
  }
  const spread = (arr, k) => {
    const v = arr.map((r) => r[k]).filter((x) => typeof x === 'number');
    return v.length ? +(Math.max(...v) - Math.min(...v)).toFixed(2) : null;
  };
  report.summary = {
    groups: Object.fromEntries(
      Object.entries(groups).map(([k, arr]) => [
        k,
        {
          dmgA: arr.map((r) => r.dmgA),
          dmgASpread: spread(arr, 'dmgA'),
          vyMax: Math.max(...arr.map((r) => r.vyMax)),
          endKmhSpread: spread(arr, 'aEndKmh'),
          flipped: arr.filter(
            (r) => r.uprightA < 0.5 || (r.uprightB ?? 1) < 0.5,
          ).length,
        },
      ]),
    ),
    consoleErrors: [...new Set(b.errors)].length,
  };
  console.log('SUMMARY', JSON.stringify(report.summary));
  save();
});
console.log('wrote', outFile);
