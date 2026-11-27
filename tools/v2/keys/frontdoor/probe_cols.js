// Front-door view collider audit: anything solid standing on the set piece's paved road or the drive (invisible walls), and
// the colliders of the fence, cars, boats, roll-off and rocks of the new layout. Run with shot.mjs --probe.
(async () => {
  const T = game.THREE;
  const R = game.RAPIER;
  const W = game.world;
  const NH = game.nicoHouse;
  const Y = await import('/src/world/setpieces/nicoHouse/yard.data.js');
  const out = { onRoad: [], onDrive: [], tags: {} };
  const ground = (x, z) => game.city?.groundHeightAt?.(x, z) ?? 0;
  const probe = (gx, gz, where, list) => {
    const w = NH.toWorld(new T.Vector3(gx, 0, gz));
    const y = ground(w.x, w.z);
    const shape = new R.Cuboid(0.4, 0.5, 0.4);
    W.intersectionsWithShape(
      { x: w.x, y: y + 0.9, z: w.z },
      { x: 0, y: 0, z: 0, w: 1 },
      shape,
      (c) => {
        const d = NH.colliderDesc?.(c);
        const body = c.parent();
        list.push({
          where,
          g: [+gx.toFixed(1), +gz.toFixed(1)],
          tag: d?.tag || (body?.isDynamic?.() ? 'dynamic' : 'other'),
          h: d?.h || null,
        });
        return true;
      },
    );
  };
  for (const path of Y.FRONT_ROAD.paths) {
    const P = path.pts;
    for (let i = 0; i < P.length - 1; i++) {
      const [ax, az] = P[i];
      const [bx, bz] = P[i + 1];
      const len = Math.hypot(bx - ax, bz - az);
      for (let t = 0; t <= len; t += 1.5) {
        const x = ax + ((bx - ax) * t) / len;
        const z = az + ((bz - az) * t) / len;
        const nx = -(bz - az) / len;
        const nz = (bx - ax) / len;
        for (const o of [-2.2, 0, 2.2]) {
          probe(x + nx * o, z + nz * o, 'road', out.onRoad);
        }
      }
    }
  }
  const D = Y.DRIVE.main;
  for (let i = 0; i < D.length - 1; i++) {
    const [ax, az] = D[i];
    const [bx, bz] = D[i + 1];
    const len = Math.hypot(bx - ax, bz - az);
    for (let t = 0; t <= len; t += 1.0) {
      probe(
        ax + ((bx - ax) * t) / len,
        az + ((bz - az) * t) / len,
        'drive',
        out.onDrive,
      );
    }
  }
  for (const c of NH.house.colliders) {
    out.tags[c.tag] = (out.tags[c.tag] || 0) + 1;
  }
  const veh = [];
  for (const v of game.vehicles?.list || []) {
    const p = v.mesh?.position || v.position;
    if (!p) continue;
    const l = new T.Vector3(p.x, 0, p.z).applyMatrix4(
      new T.Matrix4().copy(NH.group.matrixWorld).invert(),
    );
    if (Math.hypot(l.x + 15, l.z - 5) < 25)
      veh.push({
        key: v.key || v.type,
        g: [+l.x.toFixed(1), +l.z.toFixed(1)],
        body: !!v.body,
      });
  }
  out.vehicles = veh;
  return JSON.stringify(out, null, 1);
})();
