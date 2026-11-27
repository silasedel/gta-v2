#!/usr/bin/env node
// QA #14 check (Rapier "recursive use of an object" panic): boots the game, then makes the calls that used to poison the
// physics world (methods on a removed body / collider, a collider on a removed body, a throwing query callback, a removal
// and a create inside a query callback, a NaN pose) and spawns / removes boats in a loop between frames. Reports whether
// physics is still alive, the [physq] counters and the console errors.
//
//   node tools/v2/physics/physq_check.mjs [--port 5231] [--q "&physq=0"] [--tag on]
// Report: docs/v2/reports/physq-<tag>.json
// macOS has no `timeout`: perl -e 'alarm shift; exec @ARGV' 240 node tools/v2/physics/physq_check.mjs
import fs from 'node:fs';
import path from 'node:path';
import { withBrowser, startGame } from '../browser.mjs';

const arg = (k, d) => {
  const i = process.argv.indexOf('--' + k);
  return i > 0 ? process.argv[i + 1] : d;
};
const PORT = arg('port', '5231');
const Q = arg('q', '');
const TAG = arg('tag', 'on');
const REPORT = path.resolve(`docs/v2/reports/physq-${TAG}.json`);

// runs in the page: every call is wrapped so the probe itself never stops on a throw
const PROBE = `(() => { try {
  const R = game.RAPIER, W = game.world, out = {};
  const tryIt = (k, f) => { try { out[k] = f(); } catch (e) { out[k] = 'THROW ' + String(e.message || e).slice(0, 80); } };
  // 1. methods on a removed body and its collider
  const body = W.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(0, -500, 0));
  const col = W.createCollider(R.ColliderDesc.ball(0.5), body);
  W.removeRigidBody(body);
  tryIt('deadTranslation', () => JSON.stringify(body.translation()));
  tryIt('deadSetLinvel', () => (body.setLinvel({ x: 1, y: 0, z: 0 }, true), 'ok'));
  tryIt('deadColliderTranslation', () => JSON.stringify(col.translation()));
  tryIt('colliderOnDeadBody', () => String(W.createCollider(R.ColliderDesc.ball(0.5), body)));
  // 2. a query callback that throws
  tryIt('throwingCallback', () => {
    W.intersectionsWithShape({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0, w: 1 }, new R.Ball(5000), () => { throw new Error('probe'); });
    return 'ok';
  });
  // 3. a removal and a create inside a query callback
  const b2 = W.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(0, -600, 0));
  W.createCollider(R.ColliderDesc.cuboid(2, 2, 2), b2);
  tryIt('removeInCallback', () => {
    let n = 0;
    W.intersectionsWithShape({ x: 0, y: -600, z: 0 }, { x: 0, y: 0, z: 0, w: 1 }, new R.Ball(3), () => {
      n++;
      W.removeRigidBody(b2);
      W.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(0, -700, 0));
      return true;
    });
    return 'hits ' + n + ', valid after ' + b2.isValid();
  });
  // 4. a NaN pose
  const b3 = W.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(0, -800, 0));
  W.createCollider(R.ColliderDesc.ball(0.5), b3);
  tryIt('nanPose', () => (b3.setTranslation({ x: NaN, y: 0, z: 0 }, true), JSON.stringify(b3.translation())));
  W.removeRigidBody(b3);
  // 5. the world still steps and reads
  tryIt('stepAfter', () => (W.step(), 'ok'));
  tryIt('playerRead', () => JSON.stringify(game.player.body.translation()));
  out.physq = game.physq ? { ...game.physq, isBusy: undefined, queued: undefined } : null;
  return JSON.stringify(out);
} catch (e) { return JSON.stringify({ probeThrew: String(e.message || e).slice(0, 120) }); } })()`;

const report = { when: new Date().toISOString(), q: Q, port: PORT };
const save = (stage) => {
  report.stage = stage;
  fs.writeFileSync(REPORT, JSON.stringify(report, null, 1));
  console.log('[physq_check] ' + stage);
};
await withBrowser({ width: 1280, height: 720, maxSeconds: 400 }, async (b) => {
  await b.goto(`http://127.0.0.1:${PORT}/?mute${Q}`);
  report.started = await startGame(b, 90);
  save('started');
  await b.sleep(3000);
  report.deadBefore = await b.eval('String(game.physicsDead || "")');
  report.probe = JSON.parse(await b.eval(PROBE));
  report.errors = b.errors.slice(0, 20);
  report.warnings = (b.logs || [])
    .filter((w) => /physq/.test(String(w)))
    .slice(0, 20);
  save('probed');
  // boats spawned and removed between frames, plus one removed the same frame it is spawned
  report.boats = await b.eval(`(async () => {
    const V = game.vehicles, P = game.player.position, keys = ['console', 'jetski', 'airboat'];
    let made = 0, removed = 0, err = null;
    const t0 = performance.now();
    for (let i = 0; i < 12 && performance.now() - t0 < 50000; i++) {
      try {
        const bt = await V.spawnBoat(keys[i % 3], new game.THREE.Vector3(P.x + 40 + i * 6, 0, P.z + 40), i);
        if (bt) made++;
        const frame = () => new Promise((r) => { requestAnimationFrame(r); setTimeout(r, 200); });
        if (i % 2) await frame();
        if (bt) { V.removeBoat(bt); removed++; }
        await frame();
      } catch (e) { err = String(e.message || e).slice(0, 120); }
    }
    return JSON.stringify({ made, removed, err });
  })()`);
  save('boats');
  await b.sleep(4000);
  report.physicsDead = await b.eval('String(game.physicsDead || "")');
  report.playerAfter = await b.eval(
    'JSON.stringify(game.player.body.translation())',
  );
  report.physqAfter = await b.eval(
    'game.physq ? JSON.stringify({ ...game.physq, isBusy: undefined, queued: undefined }) : null',
  );
  report.errors = b.errors.slice(0, 20);
  report.warnings = (b.logs || [])
    .filter((w) => /physq/.test(String(w)))
    .slice(0, 20);
  await b.screenshot(`docs/v2/shots/physq_${TAG}.jpg`);
});
fs.writeFileSync(REPORT, JSON.stringify(report, null, 1));
console.log(JSON.stringify(report, null, 1).slice(0, 4000));
