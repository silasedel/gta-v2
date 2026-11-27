// visual ground (topmost drawn surface) vs physics ground vs city.groundHeightAt, on a grid around window.__pc
// (default: the player), plus the player's lowest foot bone over the physics / visual ground
window.__probe2 = () => {
  const T = game.THREE,
    R = game.RAPIER,
    W = game.world,
    C = game.city;
  const c = window.__pc || game.player.position;
  const rc = new T.Raycaster();
  rc.camera = game.camera;
  const skip = (o) => {
    for (let q = o; q; q = q.parent) {
      if (q === game.playerCharacter?.root) return true;
      if (
        q.isSkinnedMesh ||
        /npc|ped|vehicle|car|sky|ocean|rain|haze/i.test(q.name || '')
      )
        return true;
    }
    return false;
  };
  const vis = (x, z, y0) => {
    rc.set(new T.Vector3(x, y0 + 3, z), new T.Vector3(0, -1, 0));
    rc.far = 6;
    const h = rc
      .intersectObjects(game.scene.children, true)
      .filter((h) => h.object.visible && !skip(h.object));
    if (!h.length) return null;
    const m = Array.isArray(h[0].object.material)
      ? h[0].object.material[0]
      : h[0].object.material;
    return {
      y: h[0].point.y,
      mat: (m && (m.userData?.ladder || m.name)) || h[0].object.name,
    };
  };
  const phys = (x, z, y0) => {
    const hit = W.castRay(
      new R.Ray({ x, y: y0 + 3, z }, { x: 0, y: -1, z: 0 }),
      6,
      true,
      R.QueryFilterFlags.EXCLUDE_DYNAMIC,
    );
    return hit ? y0 + 3 - hit.timeOfImpact : null;
  };
  const rows = [];
  const step = window.__pstep || 3,
    rad = window.__prad || 15;
  for (let dx = -rad; dx <= rad; dx += step)
    for (let dz = -rad; dz <= rad; dz += step) {
      const x = c.x + dx,
        z = c.z + dz;
      const g = C.groundHeightAt(x, z);
      const v = vis(x, z, g),
        p = phys(x, z, g);
      if (!v || p == null) continue;
      rows.push({
        x: +x.toFixed(1),
        z: +z.toFixed(1),
        s: String(C.surfaceAt?.(x, z)),
        g: +g.toFixed(3),
        v: +v.y.toFixed(3),
        p: +p.toFixed(3),
        d: +(v.y - p).toFixed(3),
        mat: v.mat,
      });
    }
  const bad = rows.filter((r) => Math.abs(r.d) > 0.025);
  const bySurf = {};
  for (const r of rows) {
    const k = r.s + '|' + r.mat;
    const b = (bySurf[k] ||= { n: 0, sum: 0, max: 0 });
    b.n++;
    b.sum += r.d;
    if (Math.abs(r.d) > Math.abs(b.max)) b.max = r.d;
  }
  for (const k in bySurf)
    ((bySurf[k].avg = +(bySurf[k].sum / bySurf[k].n).toFixed(3)),
      delete bySurf[k].sum);
  // feet
  let foot = null;
  const pm = game.playerCharacter?.root;
  if (pm) {
    pm.updateMatrixWorld(true);
    const v = new T.Vector3();
    let lo = 1e9,
      name = '';
    pm.traverse((o) => {
      if (o.isBone && /foot|toe/i.test(o.name)) {
        o.getWorldPosition(v);
        if (v.y < lo) {
          lo = v.y;
          name = o.name;
        }
      }
    });
    const pp = game.player.position;
    const vg = vis(pp.x, pp.z, C.groundHeightAt(pp.x, pp.z));
    foot = {
      bone: name,
      y: +lo.toFixed(3),
      phys: +(phys(pp.x, pp.z, C.groundHeightAt(pp.x, pp.z)) ?? NaN).toFixed(3),
      vis: vg && +vg.y.toFixed(3),
      visMat: vg && vg.mat,
      meshY: +pm.position.y.toFixed(3),
      ik: game.playerCharacter?.footIK?.stats || null,
    };
  }
  return JSON.stringify({
    n: rows.length,
    nbad: bad.length,
    bySurf,
    bad: bad.slice(0, 25),
    foot,
  });
};
(() => {
  const out = {};
  window.__pc = { x: 2417.4, z: -760 };
  out.robbery = JSON.parse(window.__probe2());
  const H = window.__hosp;
  window.__pc = H
    ? {
        x: H.x + Math.sin(H.h) * (H.hd + 4),
        z: H.z + Math.cos(H.h) * (H.hd + 4),
      }
    : { x: 2298.2, z: -947.6 };
  out.hospital = JSON.parse(window.__probe2());
  window.__pc = null;
  out.player = JSON.parse(window.__probe2()).foot;
  const v = window.__pv;
  if (v && v.body) {
    const p = v.body.translation();
    out.police = {
      p: [p.x, p.y, p.z],
      wheels: (v.wheels || []).map((w) => w.contact ?? w.inContact ?? null),
    };
  }
  out.hosp = window.__hosp || null;
  return JSON.stringify(out);
})();
