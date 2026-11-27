// Everglades nov20 shot helpers, injected into the page (shots.mjs --helpers): find a river reach, aim the shot camera,
// drive an airboat for a chase shot. Everything works off the map data, so shots follow the map if it is redrawn.
(() => {
  const T = game.THREE;
  const G = () => game.everglades.region;
  // a water point near (cx, cz) whose run of water along some heading is long and whose banks are close at the sides
  window.findReach = (cx, cz, R = 500, wantW = [25, 90]) => {
    const g = G();
    let best = null;
    for (let r = 0; r <= R; r += 25)
      for (let a = 0; a < 24; a++) {
        const an = (a / 24) * Math.PI * 2,
          x = cx + Math.cos(an) * r,
          z = cz + Math.sin(an) * r;
        if (!g.isWater(x, z)) continue;
        for (let k = 0; k < 8; k++) {
          const h = (k / 8) * Math.PI;
          const fx = Math.sin(h),
            fz = Math.cos(h);
          let run = 0;
          for (let d = 10; d <= 200; d += 10) {
            if (g.isWater(x + fx * d, z + fz * d)) run++;
            else break;
          }
          // width across: water to each side
          let wl = 0,
            wr = 0;
          for (let d = 4; d <= 120; d += 4) {
            if (g.isWater(x + fz * d, z - fx * d)) wl = d;
            else break;
          }
          for (let d = 4; d <= 120; d += 4) {
            if (g.isWater(x - fz * d, z + fx * d)) wr = d;
            else break;
          }
          const w = wl + wr;
          if (w < wantW[0] || w > wantW[1]) continue;
          const s = run - Math.abs(wl - wr) * 0.1 - r * 0.004;
          if (!best || s > best.s)
            best = {
              x: x + fz * (wl - wr) * 0.5,
              z: z - fx * (wl - wr) * 0.5,
              h,
              run,
              w,
              s,
            };
        }
      }
    return best;
  };
  window.aim = (eye, look, fov = 55) => {
    window.__shot = {
      eye: new T.Vector3(...eye),
      look: new T.Vector3(...look),
      fov,
    };
  };
  // spawn an airboat at (x, z) heading h and let the pilot drive it along the water; chase camera like the target
  window.chase = async (x, z, h, cruise = 12, secs = 6) => {
    const { createPilot } = await import('/src/vehicles/boats/airboatPilot.js');
    const B = game.boatSystem;
    const b = B.spawn('airboat', { x, z }, h);
    const pilot = createPilot(b, { isWater: G().isWater, cruise });
    window.__chaseB = b;
    const fwd = new T.Vector3(),
      tick = (dt) => pilot.update(dt);
    game.updaters.push(tick);
    game.player.position.set(x, 0, z);
    game.cameraOverride = (dt, cam) => {
      const tr = b.body.translation();
      b.mesh.getWorldDirection(fwd);
      fwd.y = 0;
      fwd.normalize();
      cam.position.set(tr.x - fwd.x * 8.5, tr.y + 3.1, tr.z - fwd.z * 8.5);
      cam.lookAt(tr.x + fwd.x * 30, -0.12 + 1.6, tr.z + fwd.z * 30);
      if (cam.fov !== 62) {
        cam.fov = 62;
        cam.updateProjectionMatrix();
      }
      return true;
    };
    // keep the player (and the streaming focus) with the boat, frozen well above it
    game.player.script = {
      lock: true,
      fixed() {
        const tr = b.body.translation();
        game.movePlayerTo(tr.x, tr.y + 30, tr.z);
      },
    };
    await new Promise((r) => setTimeout(r, secs * 1000));
    return { speed: +(b.speed || 0).toFixed(1), wp: pilot.i };
  };

  // frame cost with one system switched off at a time (GPU + CPU), at the current camera
  window.frameMs = (ms = 1500) =>
    new Promise((res) => {
      const ts = [];
      let last = performance.now();
      const t0 = last;
      (function f() {
        const n = performance.now();
        ts.push(n - last);
        last = n;
        if (n - t0 < ms) requestAnimationFrame(f);
        else {
          ts.shift();
          ts.sort((x, y) => x - y);
          const r = game.renderer.info.render;
          res({
            ms: +ts[Math.floor(ts.length / 2)].toFixed(1),
            calls: r.calls,
            tris: r.triangles,
          });
        }
      })();
    });
  window.profile = async () => {
    const out = {};
    const byName = (re) => {
      const l = [];
      game.scene.traverse((o) => {
        if (re.test(o.name || '')) l.push(o);
      });
      return l;
    };
    const tests = {
      ssr: [() => (game.waterSSR = false), () => (game.waterSSR = undefined)],
      cypress: byName(/^gl7Cyp/),
      oaks: byName(/^gl7Oak/),
      moss: byName(/Moss|moss/),
      ferns: byName(/^gl7Fern/),
      flocks: byName(/^gl7EgretFlocks/),
      wildlife: byName(/^gl7Wildlife/),
      snags: byName(/Snag|Knee|snag|knee/),
      shadowsOff: [
        () => (game.renderer.shadowMap.enabled = false),
        () => (game.renderer.shadowMap.enabled = true),
      ],
    };
    out.base = await frameMs();
    for (const [k, v] of Object.entries(tests)) {
      if (typeof v[0] === 'function') v[0]();
      else for (const o of v) o.visible = false;
      await new Promise((r) => setTimeout(r, 300));
      out[k] = await frameMs();
      if (typeof v[0] === 'function') v[1]();
      else for (const o of v) o.visible = true;
    }
    // biggest remaining draws by name (triangles, one frame)
    const big = {};
    game.scene.traverse((o) => {
      if (!o.isMesh || !o.visible || !o.geometry) return;
      const g = o.geometry,
        tri = (g.index ? g.index.count : g.attributes.position?.count || 0) / 3,
        n = o.isInstancedMesh ? o.count : 1;
      const key =
        (o.name || o.parent?.name || '?').replace(/[0-9_].*$/, '') || '?';
      big[key] = (big[key] || 0) + tri * n;
    });
    out.trisBy = Object.entries(big)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 14)
      .map(([k, v]) => k + ':' + Math.round(v / 1000) + 'k');
    const sa = game.perf?.sysAvg || {};
    out.cpu = Object.entries(sa)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([k, v]) => k + ':' + (+v).toFixed(2));
    return out;
  };
  return 1;
})();
