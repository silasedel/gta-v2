#!/usr/bin/env node
// Small fixes Nov 21, item 1: boats driven at a sand shore at full throttle. Reports how far each hull slides past the
// waterline (center over land) and its final keel height above the ground, with a chase shot on approach and a side shot
// of where it stopped.
//   node tools/v2/smallfix/beach.mjs --tag before|after [--q "aground=0"] [--boats console,racer,jetski]
import fs from 'node:fs';
import { withBrowser, startGame } from '../browser.mjs';

const arg = (k, d) => {
  const i = process.argv.indexOf('--' + k);
  return i > 0 ? process.argv[i + 1] : d;
};
const TAG = arg('tag', 'probe');
const Q = arg('q', '');
const BOATS = arg('boats', 'console,racer,jetski').split(',');
const OUT = 'docs/v2/shots/smallfix_nov21';
const SPOT_FILE = 'tools/v2/smallfix/beach_spots.json';
fs.mkdirSync(OUT, { recursive: true });

// Find a water point ~70 m off a sand beach (open approach, no colliders in the way) near (x0, z0).
const FIND_SPOT = (x0, z0) => `(() => {
  const c = game.city;
  for (let r = 40; r < 2500; r += 60) {
    for (let k = 0; k < 32; k++) {
      const a = (k / 32) * Math.PI * 2;
      const x = ${x0} + Math.cos(a) * r;
      const z = ${z0} + Math.sin(a) * r;
      if (!c.isWater(x, z) || c.groundHeightAt(x, z) > c.seaLevel - 1.5) continue;
      for (let j = 0; j < 16; j++) {
        const b2 = (j / 16) * Math.PI * 2;
        const dx = Math.cos(b2);
        const dz = Math.sin(b2);
        // water for the first 60 m, then sand up to 90 m
        let ok = true;
        for (let d = 0; d <= 60 && ok; d += 5) if (!c.isWater(x + dx * d, z + dz * d)) ok = false;
        if (!ok) continue;
        let landAt = -1;
        for (let d = 60; d <= 95; d += 1) {
          if (!c.isWater(x + dx * d, z + dz * d)) {
            landAt = d;
            break;
          }
        }
        if (landAt < 0) continue;
        const sf = c.surfaceAt(x + dx * (landAt + 6), z + dz * (landAt + 6)) || '';
        if (!/sand|beach/.test(sf)) continue;
        let land = 0;
        for (let d = landAt; d < landAt + 30; d += 3) if (!c.isWater(x + dx * d, z + dz * d)) land++;
        if (land < 9) continue;
        return JSON.stringify({ x, z, h: Math.atan2(dx, dz), landAt, dx, dz });
      }
    }
  }
  return 'null';
})()`;

const SAMPLE = `(() => {
  const v = window.__boat;
  const t = v.body.translation();
  const c = game.city;
  return JSON.stringify({
    kmh: +(v.speedKmh || 0).toFixed(1),
    x: +t.x.toFixed(2),
    y: +t.y.toFixed(2),
    z: +t.z.toFixed(2),
    water: c.isWater(t.x, t.z),
    gy: +c.groundHeightAt(t.x, t.z, c.seaLevel + 3).toFixed(2),
    ground: +(v.grounded || 0).toFixed(2),
    beached: !!v.beached,
  });
})()`;

const rep = { tag: TAG, q: Q, boats: {} };
await withBrowser({ width: 1280, height: 720, maxSeconds: 1500 }, async (b) => {
  await b.goto('http://127.0.0.1:5200/?mute=1' + (Q ? '&' + Q : ''));
  await startGame(b);
  await b.eval(
    '(() => { game.timeExternal = true; game.timeOfDay = 11; return 1; })()',
  );
  const tele = (x, z) =>
    b.eval(
      `(async () => { const P = game.player; const c = game.city;
      const y = Math.max(c.groundHeightAt(${x}, ${z}), c.seaLevel) + 1.5;
      P.body.setTranslation({ x: ${x}, y, z: ${z} }, true); P.position.set(${x}, y, ${z});
      for (let i = 0; i < 120; i++) { if (!c.collidersReadyAt || c.collidersReadyAt(${x}, ${z})) break;
        await new Promise((r) => setTimeout(r, 250)); } return 1; })()`,
      120000,
    );
  let spot = fs.existsSync(SPOT_FILE)
    ? JSON.parse(fs.readFileSync(SPOT_FILE, 'utf8'))
    : null;
  if (!spot) {
    // South Beach's Atlantic shore
    await tele(2480, 660);
    await b.sleep(6000);
    spot = JSON.parse(await b.eval(FIND_SPOT(2480, 660), 200000));
    if (!spot) throw new Error('no beach spot');
    fs.writeFileSync(SPOT_FILE, JSON.stringify(spot, null, 1));
  }
  rep.spot = spot;
  console.log('spot', JSON.stringify(spot));
  const wlx = spot.x + spot.dx * spot.landAt;
  const wlz = spot.z + spot.dz * spot.landAt;
  for (const key of BOATS) {
    const R = (rep.boats[key] = { samples: [] });
    await tele(spot.x, spot.z);
    await b.sleep(5000);
    await b.eval(`(() => {
      if (window.__boat) game.vehicles.removeBoat?.(window.__boat);
      window.__boat = game.vehicles.spawnBoat('${key}', { x: ${spot.x}, z: ${spot.z} }, ${spot.h});
      return 1; })()`);
    await b.sleep(2500);
    await b.eval('(() => { game.enterVehicle(window.__boat); return 1; })()');
    await b.sleep(1500);
    // chase camera, slightly to the side
    await b.eval(`(() => { game.cameraOverride = (dt, cam) => { const v = window.__boat; const t = v.body.translation();
      const h = ${spot.h}; cam.position.set(t.x - Math.sin(h) * 13 + Math.cos(h) * 6, t.y + 4,
      t.z - Math.cos(h) * 13 - Math.sin(h) * 6); cam.lookAt(t.x + Math.sin(h) * 6, t.y + 0.5, t.z + Math.cos(h) * 6);
      return true; }; return 1; })()`);
    await b.key('KeyW', true);
    let shotApproach = false;
    for (let i = 0; i < 36; i++) {
      await b.sleep(400);
      const s = JSON.parse(await b.eval(SAMPLE));
      R.samples.push(s);
      const along = (s.x - spot.x) * spot.dx + (s.z - spot.z) * spot.dz;
      if (!shotApproach && along > spot.landAt - 14) {
        shotApproach = true;
        await b.screenshot(`${OUT}/beach_${key}_approach_${TAG}.jpg`, {
          format: 'jpeg',
        });
      }
    }
    await b.key('KeyW', false);
    for (let i = 0; i < 8; i++) {
      await b.sleep(400);
      R.samples.push(JSON.parse(await b.eval(SAMPLE)));
    }
    const f = R.samples[R.samples.length - 1];
    // how far past the waterline (along the approach) the hull's center ended up; max speed; speed at the waterline
    R.pastWaterline = +(
      (f.x - wlx) * spot.dx +
      (f.z - wlz) * spot.dz
    ).toFixed(2);
    R.maxKmh = Math.max(...R.samples.map((s) => s.kmh));
    const atWl = R.samples.find(
      (s) => (s.x - wlx) * spot.dx + (s.z - wlz) * spot.dz > -3,
    );
    R.kmhAtWaterline = atWl ? atWl.kmh : null;
    R.final = f;
    R.keelAboveGround = +(f.y - f.gy).toFixed(2);
    console.log(
      key,
      'past waterline',
      R.pastWaterline,
      'm, at wl',
      R.kmhAtWaterline,
      'km/h, final',
      JSON.stringify(f),
    );
    // side shot of where it stopped
    await b.eval(`(() => { const v = window.__boat; const t = v.body.translation(); const h = ${spot.h};
      const p = [t.x + Math.cos(h) * 16 - Math.sin(h) * 6, t.y + 4.5, t.z - Math.sin(h) * 16 - Math.cos(h) * 6];
      game.cameraOverride = (dt, cam) => { cam.position.set(p[0], p[1], p[2]); cam.lookAt(t.x, t.y, t.z); return true; };
      return 1; })()`);
    await b.sleep(1500);
    await b.screenshot(`${OUT}/beach_${key}_stop_${TAG}.jpg`, {
      format: 'jpeg',
    });
    await b.eval(
      '(() => { game.exitVehicle(); game.cameraOverride = null; return 1; })()',
    );
    await b.sleep(1200);
  }
  rep.errors = [...new Set(b.errors)].slice(0, 20);
});
fs.writeFileSync(
  `${OUT}/beach_${TAG}.json`,
  JSON.stringify(rep, null, 1),
);
console.log('errors', rep.errors?.length);
