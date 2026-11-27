// Player swim check at the South Beach water line (Nov 21, player swim on the captured crawl): Nico starts 14 m out,
// swims to the beach and walks out. Side-on and from-behind frames while swimming, at the shelf (wading) and walking;
// every frame the head, hips and feet heights against the sea surface and the seabed.
//   node tools/v2/combat/swim.mjs [--tag crawl] [--q "&playerswim=crawl"] [--at 2716,700] [--out <dir>] [--from 20]
// --at: the water line on a known sandy shelf (default: South Beach at z 700, the shelf of commit 2c6105de);
// --at search = the old scan east of South Beach. Output: docs/v2/reports/swim-<tag>.json, <out>/swim_<tag>_*.png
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
const TAG = o.tag || 'new';
const SHOTS = o.out || 'docs/v2/shots/combat_nov20';
const AT =
  o.at && o.at !== 'search'
    ? o.at.split(',').map(Number)
    : o.at
      ? null
      : [2716, 700];
const FROM = +(o.from || 20);
fs.mkdirSync(SHOTS, { recursive: true });

await withBrowser({ width: 1280, height: 720, maxSeconds: 470 }, async (b) => {
  await b.goto('http://127.0.0.1:5200/?mute=1' + (o.q || ''));
  await b.waitFor(GAME_READY + " && typeof game.teleport === 'function'", 400);
  await startGame(b);
  const ev = async (code) =>
    JSON.parse(
      await b.eval(
        `(async () => JSON.stringify((await (${code})) ?? null))()`,
        120000,
      ),
    );
  // a sandy water line along South Beach: the first water going east, on a gentle shelf (not a seawall)
  const spot = await ev(`(async () => {
    game.timeExternal = true; game.timeOfDay = 12;
    try { game.weather?.set?.('clear', { instant: true }); game.weather?.hold?.(true); } catch (e) {}
    if (game.police) game.police.enabled = false;
    if (${JSON.stringify(AT)}) {
      const [ax, az] = ${JSON.stringify(AT)};
      let x = ax - 20;
      while (!game.city.isWater(x, az) && x < ax + 40) x += 0.5;
      return { shoreX: x, z: az, startX: x + ${FROM} };
    }
    const C = game.city;
    let best = null;
    for (let z = 200; z <= 1400 && !best; z += 25) {
      let x = 2300;
      while (!C.isWater(x, z) && x < 3600) x += 2;
      if (x >= 3600) continue;
      const g = (d) => C.groundHeightAt(x + d, z) - (C.seaLevel ?? -0.12);
      if (g(-4) < 0.8 && g(3) > -0.6 && g(8) > -1.2 && g(16) < -1.0) best = { shoreX: x, z, startX: x + 16 };
    }
    return best || { shoreX: 0, z: 0, startX: 0, err: 'no beach' };
  })()`);
  console.log('spot', spot);
  const frame = () => 'new Promise((r) => requestAnimationFrame(() => r()))';
  await ev(`(async () => {
    game.teleport(${spot.startX}, undefined, ${spot.z}, -Math.PI / 2);
    for (let i = 0; i < 150; i++) await ${frame()};
    return 1;
  })()`);
  const report = { tag: TAG, spot, samples: [], shots: [] };
  // swim toward the beach (heading -x), camera override per phase
  const phases = [
    ['swim', 2.0],
    ['shelf', 0],
    ['walk', 0],
  ];
  await b.eval(`(() => {
    window.__sw = { log: [] };
    const P = game.player, ch = game.playerCharacter, T = game.THREE, sea = game.city.seaLevel ?? -0.12;
    game.updaters.push(function swimProbe() {
      const w = (n) => ch.getBone(n)?.getWorldPosition(new T.Vector3());
      const head = w('Head'), hips = w('Hips'), lf = w('LeftFoot'), rf = w('RightFoot');
      if (!head) return;
      const C = game.city;
      const bed = C.seabed?.heightAt?.(P.position.x, P.position.z) ?? C.groundHeightAt(P.position.x, P.position.z);
      const ry = ch.root.position.y;
      window.__sw.log.push({ x: +P.position.x.toFixed(2), swim: !!P.swimming, head: +(head.y - sea).toFixed(3), hips: +(hips.y - sea).toFixed(3), foot: +(Math.min(lf.y, rf.y) - bed).toFixed(3), bed: +(bed - sea).toFixed(2), root: +ry.toFixed(3), py: +(P.position.y - sea).toFixed(3), dep: +(P.waterDepth || 0).toFixed(2), dbg: P.waterDbg ? JSON.stringify(P.waterDbg) : null, t: +performance.now().toFixed(0) });
    });
    // splashes: count the fx splashes while he swims (stroke hand entries)
    window.__sw.splash = 0;
    const fx = game.fx;
    if (fx && fx.splash && !fx.__swCount) {
      const o = fx.splash.bind(fx);
      fx.splash = (...a) => { window.__sw.splash++; return o(...a); };
      fx.__swCount = 1;
    }
    // buoyancy: a 0.6 m wooden crate (density 600) dropped 3 m beside him; where it rides after a few seconds
    try {
      const R = window.RAPIER || game.RAPIER, W = game.world;
      const bd = W.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(P.position.x - 2, sea + 3, P.position.z + 2));
      W.createCollider(R.ColliderDesc.cuboid(0.3, 0.3, 0.3).setDensity(600), bd);
      window.__sw.crate = bd;
    } catch (e) { window.__sw.crateErr = String(e); }
    game.cameraYaw = Math.PI / 2;
    dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', key: 'w' }));
    return 1;
  })()`);
  const cams = {
    side: (t) =>
      `cam.position.set(P.position.x, ${t} + 0.9, P.position.z + 4.5); cam.lookAt(P.position.x, ${t}, P.position.z);`,
    behind: (t) =>
      `cam.position.set(P.position.x + 4.5, ${t} + 1.4, P.position.z); cam.lookAt(P.position.x - 1, ${t}, P.position.z);`,
  };
  let n = 0;
  const shotAt = async (label) => {
    for (const [view, fn] of Object.entries(cams)) {
      await b.eval(
        `(() => { const P = game.player; game.cameraOverride = (dt, cam) => { const t = Math.max(game.city.seaLevel ?? -0.12, P.position.y); ${fn('t')} return true; }; return 1; })()`,
      );
      await b.sleep(250);
      const f = `${SHOTS}/swim_${TAG}_${n++}_${label}_${view}.png`;
      await b.screenshot(f);
      report.shots.push(f);
    }
    await b.eval('(() => { game.cameraOverride = null; return 1; })()');
  };
  // 1. swimming (a few seconds in), 2. at the shelf (just after swimming stops), 3. walking out
  await b.sleep(2500);
  await shotAt('swim');
  for (let i = 0; i < 60; i++) {
    const s = await ev(
      '({ swim: !!game.player.swimming, x: game.player.position.x })',
    );
    if (!s.swim) break;
    await b.sleep(250);
  }
  await shotAt('shelf');
  await b.sleep(1800);
  await shotAt('walk');
  await b.eval(
    `(() => { dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW', key: 'w' })); return 1; })()`,
  );
  const log = await ev('window.__sw.log');
  report.splashes = await ev('window.__sw.splash');
  report.crate = await ev(
    `(() => { const b = window.__sw.crate; if (!b) return window.__sw.crateErr || null; const t = b.translation(); return { yAboveSea: +(t.y - (game.city.seaLevel ?? -0.12)).toFixed(3), vy: +b.linvel().y.toFixed(3) }; })()`,
  );
  const sw = log.filter((s) => s.swim);
  const pct = (a, p) =>
    a.length
      ? a.slice().sort((x, y) => x - y)[Math.floor((a.length - 1) * p)]
      : null;
  report.summary = {
    swimFrames: sw.length,
    headAboveSeaMin: sw.length ? Math.min(...sw.map((s) => s.head)) : null,
    headAboveSeaP50: pct(
      sw.map((s) => s.head),
      0.5,
    ),
    hipsBelowSeaP50: pct(
      sw.map((s) => s.hips),
      0.5,
    ),
    feetIntoSeabedFrames: log.filter((s) => s.foot < -0.03).length,
    feetIntoSeabedMin: Math.min(...log.map((s) => s.foot)),
    // smoothness: the biggest root height jump between two frames, and around the swim -> wade switch
    rootStepMax: Math.max(
      0,
      ...log.slice(1).map((s, i) => Math.abs(s.root - log[i].root)),
    ),
    switchAt: (() => {
      const i = log.findIndex((s, k) => k > 0 && log[k - 1].swim && !s.swim);
      if (i < 0) return null;
      const w = log.slice(Math.max(0, i - 20), i + 40);
      return {
        x: log[i].x,
        bed: log[i].bed,
        rootStepMax: Math.max(
          ...w.slice(1).map((s, k) => Math.abs(s.root - w[k].root)),
        ),
        headMinAfter: Math.min(...w.map((s) => s.head)),
      };
    })(),
    consoleErrors: [...new Set(b.errors)].slice(0, 5),
  };
  report.samples = log.filter((_, i) => i % 10 === 0);
  {
    // every frame around the swim -> wade switch
    const i = log.findIndex((s, k) => k > 0 && log[k - 1].swim && !s.swim);
    report.switchFrames = i < 0 ? [] : log.slice(Math.max(0, i - 6), i + 24);
  }
  console.log(JSON.stringify(report.summary), 'splashes', report.splashes, 'crate', JSON.stringify(report.crate));
  fs.writeFileSync(
    `docs/v2/reports/swim-${TAG}.json`,
    JSON.stringify(report, null, 1),
  );
});
