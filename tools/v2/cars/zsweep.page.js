// Car layer audit (page side, Nov 20): window.__carLayers(group) -> coplanar-overlap report of one LOD level group.
// Finds triangle pairs that lie in (almost) the same plane and overlap on screen: those resolve by depth precision only
// and flicker when the camera or TAA jitter moves (z-fighting). Buckets by material slot pair and facing:
//   same = both normals point the same way (duplicate shell / decal on panel), opp = back to back (two-sided skins).
(() => {
  const SLOT = (m) => (m && m.name) || (m && m.map ? 'tex' : 'mat');

  // triangles of every direct child mesh in the level group's frame
  function collect(group) {
    const tris = [];
    for (const o of group.children) {
      if (!o.isMesh || o.isInstancedMesh || !o.geometry) continue;
      o.updateMatrix();
      const g = o.geometry,
        P = g.getAttribute('position'),
        I = g.index ? g.index.array : null,
        n = I ? I.length : P.count,
        mat = Array.isArray(o.material) ? o.material[0] : o.material,
        slot = SLOT(mat),
        ds = mat.side === 2,
        e = o.matrix.elements;
      const v = (i, out, k) => {
        const x = P.getX(i),
          y = P.getY(i),
          z = P.getZ(i);
        out[k] = e[0] * x + e[4] * y + e[8] * z + e[12];
        out[k + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
        out[k + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
      };
      for (let c = 0; c + 2 < n; c += 3) {
        const p = new Float64Array(9);
        v(I ? I[c] : c, p, 0);
        v(I ? I[c + 1] : c + 1, p, 3);
        v(I ? I[c + 2] : c + 2, p, 6);
        const ux = p[3] - p[0],
          uy = p[4] - p[1],
          uz = p[5] - p[2],
          wx = p[6] - p[0],
          wy = p[7] - p[1],
          wz = p[8] - p[2];
        let nx = uy * wz - uz * wy,
          ny = uz * wx - ux * wz,
          nz = ux * wy - uy * wx;
        const L = Math.hypot(nx, ny, nz);
        if (L < 1e-9) continue;
        nx /= L;
        ny /= L;
        nz /= L;
        tris.push({
          p,
          n: [nx, ny, nz],
          c: [
            (p[0] + p[3] + p[6]) / 3,
            (p[1] + p[4] + p[7]) / 3,
            (p[2] + p[5] + p[8]) / 3,
          ],
          a: L / 2,
          slot,
          ds,
          mesh: o,
        });
      }
    }
    return tris;
  }

  // point q (projected into t's plane) inside triangle t, with a small tolerance
  function inside(t, q) {
    const p = t.p,
      v0 = [p[3] - p[0], p[4] - p[1], p[5] - p[2]],
      v1 = [p[6] - p[0], p[7] - p[1], p[8] - p[2]],
      v2 = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
    const d00 = v0[0] * v0[0] + v0[1] * v0[1] + v0[2] * v0[2],
      d01 = v0[0] * v1[0] + v0[1] * v1[1] + v0[2] * v1[2],
      d11 = v1[0] * v1[0] + v1[1] * v1[1] + v1[2] * v1[2],
      d20 = v2[0] * v0[0] + v2[1] * v0[1] + v2[2] * v0[2],
      d21 = v2[0] * v1[0] + v2[1] * v1[1] + v2[2] * v1[2],
      den = d00 * d11 - d01 * d01;
    if (Math.abs(den) < 1e-18) return false;
    const b = (d11 * d20 - d01 * d21) / den,
      c = (d00 * d21 - d01 * d20) / den;
    return b > -0.02 && c > -0.02 && b + c < 1.02;
  }

  window.__carLayers = (group, o = {}) => {
    const maxGap = o.maxGap ?? 0.0025,
      C = 0.05;
    const tris = collect(group);
    const grid = new Map();
    const key = (x, y, z) => (x * 73856093) ^ (y * 19349663) ^ (z * 83492791);
    tris.forEach((t, i) => {
      const p = t.p;
      const lo = [0, 1, 2].map((k) =>
          Math.floor(Math.min(p[k], p[k + 3], p[k + 6]) / C),
        ),
        hi = [0, 1, 2].map((k) =>
          Math.floor(Math.max(p[k], p[k + 3], p[k + 6]) / C),
        );
      if ((hi[0] - lo[0] + 1) * (hi[1] - lo[1] + 1) * (hi[2] - lo[2] + 1) > 400)
        return;
      for (let x = lo[0]; x <= hi[0]; x++)
        for (let y = lo[1]; y <= hi[1]; y++)
          for (let z = lo[2]; z <= hi[2]; z++) {
            const k = key(x, y, z);
            let l = grid.get(k);
            if (!l) grid.set(k, (l = []));
            l.push(i);
          }
    });
    const buckets = {},
      hit = new Uint8Array(tris.length);
    tris.forEach((t, i) => {
      const k = key(...t.c.map((v) => Math.floor(v / C)));
      const l = grid.get(k) || [];
      for (const j of l) {
        if (j === i) continue;
        const u = tris[j];
        const dot = t.n[0] * u.n[0] + t.n[1] * u.n[1] + t.n[2] * u.n[2];
        if (Math.abs(dot) < 0.985) continue;
        const d =
          (t.c[0] - u.c[0]) * u.n[0] +
          (t.c[1] - u.c[1]) * u.n[1] +
          (t.c[2] - u.c[2]) * u.n[2];
        if (Math.abs(d) > maxGap) continue;
        if (!inside(u, t.c)) continue;
        const pair =
          [t.slot, u.slot].sort().join('|') + (dot > 0 ? ' same' : ' opp');
        const B = (buckets[pair] ||= { tris: 0, cm2: 0, gapMm: 0 });
        B.tris++;
        B.cm2 += t.a * 1e4;
        B.gapMm += Math.abs(d) * 1000;
        hit[i] = 1;
        break;
      }
    });
    for (const k in buckets) {
      const B = buckets[k];
      B.gapMm = +(B.gapMm / B.tris).toFixed(2);
      B.cm2 = Math.round(B.cm2);
    }
    return { tris: tris.length, buckets, hit, list: tris };
  };
  return 'ok';
})();
