// rayGrid check (60 fps overnight, Nov 22): the car-damage contact ray (impacts.js damageAt) against three.js's own
// Raycaster on the same full-detail car meshes: 300 horizontal rays from around each test car toward its center, as
// damageAt casts them. Prints how many hits agree (within 1 mm) and the time of each method.
//   node tools/v2/perf/raygrid_check.mjs [--port 5293]
import { withBrowser, GAME_READY, startGame } from '../browser.mjs';

const argv = process.argv.slice(2);
const o = {};
for (let i = 0; i < argv.length; i++) {
  if (argv[i].startsWith('--')) {
    const next = argv[i + 1];
    o[argv[i].slice(2)] = next && !next.startsWith('--') ? argv[++i] : true;
  }
}
const port = o.port || 5293;

await withBrowser({ width: 1280, height: 720, maxSeconds: 400 }, async (b) => {
  await b.goto(`http://127.0.0.1:${port}/?mute`);
  await b.waitFor(GAME_READY, 600);
  await startGame(b);
  const res = await b.eval(`(async () => {
    const THREE = game.THREE || (await import('/node_modules/.vite/deps/three.js'));
    const fast = game.physics.rayFirstHit;
    const out = [];
    for (const type of ['sedan', 'suv', 'pickup', 'sports']) {
      const p = game.player.position.clone();
      p.x += 8;
      const v = game.vehicles.spawn(type, p, 0, { snap: true });
      if (!v) continue;
      await new Promise((r) => setTimeout(r, 300));
      const meshes = [];
      const lv = v.car?.lod?.levels || [];
      lv[0]?.object.traverse((m) => { if (m.isMesh && !m.isInstancedMesh && m.geometry?.attributes?.position && !m.userData.r2Decal) meshes.push(m); });
      v.car.shell.updateMatrixWorld(true);
      // compare against a double-sided three.js test (the grid hits both faces)
      const sides = meshes.map((m) => { const mm = Array.isArray(m.material) ? m.material : [m.material]; const s = mm.map((x) => x.side); mm.forEach((x) => (x.side = THREE.DoubleSide)); return [mm, s]; });
      const rc = new THREE.Raycaster();
      const t = v.body.translation();
      let agree = 0, both = 0, onlyA = 0, onlyB = 0, tA = 0, tB = 0, worst = 0;
      for (let i = 0; i < 300; i++) {
        const a = Math.random() * Math.PI * 2, y = t.y - 0.4 + Math.random() * 1.4;
        const dir = new THREE.Vector3(-Math.sin(a), 0, -Math.cos(a));
        const org = new THREE.Vector3(t.x + Math.sin(a) * 3.5, y, t.z + Math.cos(a) * 3.5);
        rc.set(org, dir); rc.far = 3;
        let t0 = performance.now();
        const h1 = rc.intersectObjects(meshes, false)[0] || null;
        tA += performance.now() - t0;
        t0 = performance.now();
        const h2 = fast(meshes, org, dir, 3);
        tB += performance.now() - t0;
        if (h1 && h2) { both++; const d = h1.point.distanceTo(h2.point); worst = Math.max(worst, d); if (d < 1e-3) agree++; }
        else if (h1) onlyA++; else if (h2) onlyB++; else agree++;
      }
      sides.forEach(([mm, s]) => mm.forEach((x, k) => (x.side = s[k])));
      out.push({ type, meshes: meshes.length, agree, both, onlyThree: onlyA, onlyGrid: onlyB, worstMm: +(worst * 1000).toFixed(2), threeMs: +tA.toFixed(1), gridMs: +tB.toFixed(1) });
      game.vehicles.remove?.(v);
    }
    return JSON.stringify(out);
  })()`);
  for (const r of JSON.parse(res)) console.log(JSON.stringify(r));
  if (b.errors.length) console.log('CONSOLE ERRORS', b.errors.slice(0, 5));
});
