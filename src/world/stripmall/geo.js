// Strip-mall kit: geometry accumulator in a site's local frame (u along the facade, y up, v toward the street).
// Everything is collected per material and merged into one mesh per material at the end (a whole strip mall is a few
// draw calls). UVs are in meters divided by the material's texture size (`tex` on the material's userData: [su, sv] in
// meters per texture), so neighboring pieces continue each other's texture. Pure geometry: no scene, no physics.
//
//   const g = createGeo()
//   g.quad(mat, [p0, p1, p2, p3], [uv0..uv3]?)       p = [u, y, v], counter-clockwise seen from the front
//   g.box(mat, u0, u1, y0, y1, v0, v1, o)            o: { yb (texture origin in y), ub, skip: 'bottom,top,...', uvRot }
//   g.wall(mat, u0, u1, y0, y1, v, holes, o)         a facade plane facing +v with rectangular holes [{ u0, u1, y0, y1 }]
//   g.prism(mat, pts2d, a, b, o)                     an extrusion of a 2D outline (in the u-y or v-y plane) along an axis
//   g.tube(mat, pts, r, o)                           a round tube through [u, y, v] points (wires, rails, conduit)
//   g.cyl(mat, u, y0, v, r, h, o)                    an upright cylinder (bollards, posts)
//   g.mesh(mat, geometry, matrix)                    any three.js geometry placed with a local matrix
//   g.build(group, { shadow }) -> meshes             merges and adds one mesh per material
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const FACES = {
  // name: [normal axis, sign]
  front: ['v', 1],
  back: ['v', -1],
  right: ['u', 1],
  left: ['u', -1],
  top: ['y', 1],
  bottom: ['y', -1],
};

export function createGeo() {
  const bins = new Map(); // mat -> { p: [], n: [], uv: [] }
  const extra = new Map(); // mat -> [BufferGeometry]
  const bin = (mat) => {
    let b = bins.get(mat);
    if (!b) bins.set(mat, (b = { p: [], n: [], uv: [] }));
    return b;
  };
  const texOf = (mat) => mat.userData?.tex || [1, 1];
  const _a = new THREE.Vector3(),
    _b = new THREE.Vector3(),
    _c = new THREE.Vector3();

  function tri(mat, p0, p1, p2, t0, t1, t2) {
    const b = bin(mat);
    _a.set(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]);
    _b.set(p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2]);
    _c.crossVectors(_a, _b).normalize();
    for (const [p, t] of [
      [p0, t0],
      [p1, t1],
      [p2, t2],
    ]) {
      b.p.push(p[0], p[1], p[2]);
      b.n.push(_c.x, _c.y, _c.z);
      b.uv.push(t[0], t[1]);
    }
  }
  // world-mapped UVs for a point on a face with the given normal axis
  function wuv(mat, p, axis, sign, o = {}) {
    const [su, sv] = texOf(mat);
    const ub = o.ub || 0,
      yb = o.yb || 0,
      vb = o.vb || 0;
    if (axis === 'v') return [((p[0] - ub) * sign) / su, (p[1] - yb) / sv];
    if (axis === 'u') return [((p[2] - vb) * -sign) / su, (p[1] - yb) / sv];
    return [(p[0] - ub) / su, (-(p[2] - vb) * sign) / sv];
  }
  const g = {
    tri,
    quad(mat, P, T, o = {}) {
      if (!T) {
        // planar quad: map by its dominant axis
        _a.set(P[1][0] - P[0][0], P[1][1] - P[0][1], P[1][2] - P[0][2]);
        _b.set(P[3][0] - P[0][0], P[3][1] - P[0][1], P[3][2] - P[0][2]);
        _c.crossVectors(_a, _b);
        const ax = Math.abs(_c.x),
          ay = Math.abs(_c.y),
          az = Math.abs(_c.z);
        const axis = ay >= ax && ay >= az ? 'y' : ax >= az ? 'u' : 'v';
        const sign =
          axis === 'y'
            ? Math.sign(_c.y)
            : axis === 'u'
              ? Math.sign(_c.x)
              : Math.sign(_c.z);
        T = P.map((p) => wuv(mat, p, axis, sign || 1, o));
      }
      tri(mat, P[0], P[1], P[2], T[0], T[1], T[2]);
      tri(mat, P[0], P[2], P[3], T[0], T[2], T[3]);
    },
    // axis-aligned box in the local frame
    box(mat, u0, u1, y0, y1, v0, v1, o = {}) {
      if (u1 - u0 < 1e-4 || y1 - y0 < 1e-4 || v1 - v0 < 1e-4) return;
      const skip = o.skip || '';
      const fm = o.faceMat || {};
      const F = {
        front: [
          [u0, y0, v1],
          [u1, y0, v1],
          [u1, y1, v1],
          [u0, y1, v1],
        ],
        back: [
          [u1, y0, v0],
          [u0, y0, v0],
          [u0, y1, v0],
          [u1, y1, v0],
        ],
        right: [
          [u1, y0, v1],
          [u1, y0, v0],
          [u1, y1, v0],
          [u1, y1, v1],
        ],
        left: [
          [u0, y0, v0],
          [u0, y0, v1],
          [u0, y1, v1],
          [u0, y1, v0],
        ],
        top: [
          [u0, y1, v1],
          [u1, y1, v1],
          [u1, y1, v0],
          [u0, y1, v0],
        ],
        bottom: [
          [u0, y0, v0],
          [u1, y0, v0],
          [u1, y0, v1],
          [u0, y0, v1],
        ],
      };
      for (const [name, P] of Object.entries(F)) {
        if (skip.includes(name)) continue;
        const m = fm[name] || mat;
        const [axis, sign] = FACES[name];
        g.quad(
          m,
          P,
          P.map((p) => wuv(m, p, axis, sign, o)),
        );
      }
    },
    // facade plane facing +v (or -v with o.flip) from u0..u1, y0..y1, minus rectangular holes; o.reveal = depth of the
    // returns drawn inside each hole (jambs, head, sill) going back to v - reveal
    wall(mat, u0, u1, y0, y1, v, holes = [], o = {}) {
      const us = new Set([u0, u1]);
      for (const h of holes) {
        us.add(Math.max(u0, Math.min(u1, h.u0)));
        us.add(Math.max(u0, Math.min(u1, h.u1)));
      }
      const U = [...us].sort((a, b) => a - b);
      const sgn = o.flip ? -1 : 1;
      for (let i = 0; i < U.length - 1; i++) {
        const a = U[i],
          b = U[i + 1];
        if (b - a < 1e-4) continue;
        const m = (a + b) / 2;
        // y intervals covered by holes over this column
        const cov = holes
          .filter((h) => h.u0 <= m && h.u1 >= m)
          .map((h) => [Math.max(y0, h.y0), Math.min(y1, h.y1)])
          .sort((p, q) => p[0] - q[0]);
        let y = y0;
        const spans = [];
        for (const [c0, c1] of cov) {
          if (c0 > y) spans.push([y, c0]);
          y = Math.max(y, c1);
        }
        if (y < y1) spans.push([y, y1]);
        for (const [s0, s1] of spans) {
          if (s1 - s0 < 1e-4) continue;
          const P = o.flip
            ? [
                [b, s0, v],
                [a, s0, v],
                [a, s1, v],
                [b, s1, v],
              ]
            : [
                [a, s0, v],
                [b, s0, v],
                [b, s1, v],
                [a, s1, v],
              ];
          g.quad(
            mat,
            P,
            P.map((p) => wuv(mat, p, 'v', sgn, o)),
          );
        }
      }
      if (o.reveal)
        for (const h of holes) {
          const d = o.reveal * sgn,
            rm = o.revealMat || mat,
            hu0 = Math.max(u0, h.u0),
            hu1 = Math.min(u1, h.u1),
            hy0 = Math.max(y0, h.y0),
            hy1 = Math.min(y1, h.y1),
            vb = v - d;
          const Q = (P) =>
            g.quad(rm, o.flip ? P.slice().reverse() : P, null, o);
          Q([
            [hu0, hy0, v],
            [hu0, hy0, vb],
            [hu0, hy1, vb],
            [hu0, hy1, v],
          ]); // left jamb, faces +u
          Q([
            [hu1, hy0, vb],
            [hu1, hy0, v],
            [hu1, hy1, v],
            [hu1, hy1, vb],
          ]); // right jamb, faces -u
          if (hy1 < y1 - 1e-4)
            Q([
              [hu0, hy1, vb],
              [hu1, hy1, vb],
              [hu1, hy1, v],
              [hu0, hy1, v],
            ]); // head, faces down
          if (hy0 > y0 + 1e-4 && !h.noSill)
            Q([
              [hu0, hy0, v],
              [hu1, hy0, v],
              [hu1, hy0, vb],
              [hu0, hy0, vb],
            ]); // sill, faces up
        }
    },
    // extrude a closed 2D outline [[a, y]...] (counter-clockwise seen from +axis) along `axis` ('u' or 'v') from s0 to s1
    prism(mat, pts, axis, s0, s1, o = {}) {
      // pts: counter-clockwise in (a, y), a = v for axis 'u' (seen from -u... normalized below) or u for axis 'v'
      if (axis === 'u') pts = pts.slice().reverse();
      const P3 = (a, y, s) => (axis === 'u' ? [s, y, a] : [a, y, s]);
      const ax = axis === 'u' ? 'u' : 'v';
      const n = pts.length;
      const capA = pts.map(([a, y]) => P3(a, y, s1));
      const capB = pts.map(([a, y]) => P3(a, y, s0)).reverse();
      for (const cap of [capA, capB])
        for (let i = 1; i < n - 1; i++) {
          const T = [cap[0], cap[i], cap[i + 1]].map((p) =>
            wuv(mat, p, ax, 1, o),
          );
          tri(mat, cap[0], cap[i], cap[i + 1], T[0], T[1], T[2]);
        }
      for (let i = 0; i < n; i++) {
        const [a0, y0] = pts[i],
          [a1, y1] = pts[(i + 1) % n];
        g.quad(
          mat,
          [P3(a0, y0, s0), P3(a1, y1, s0), P3(a1, y1, s1), P3(a0, y0, s1)],
          null,
          o,
        );
      }
    },
    tube(mat, pts, r, o = {}) {
      const seg = o.seg || 6;
      const curve = new THREE.CatmullRomCurve3(
        pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])),
        false,
        'catmullrom',
        0,
      );
      const geo = new THREE.TubeGeometry(
        curve,
        o.steps || Math.max(2, pts.length * 2),
        r,
        seg,
        false,
      );
      g.mesh(mat, geo, null);
    },
    cyl(mat, u, y0, v, r, h, o = {}) {
      const geo = new THREE.CylinderGeometry(
        o.r2 ?? r,
        r,
        h,
        o.seg || 12,
        1,
        !!o.open,
      );
      geo.translate(u, y0 + h / 2, v);
      g.mesh(mat, geo, null);
    },
    mesh(mat, geo, m) {
      if (m) geo.applyMatrix4(m);
      const gg = geo.index ? geo.toNonIndexed() : geo;
      if (gg !== geo) geo.dispose();
      for (const k of Object.keys(gg.attributes))
        if (!['position', 'normal', 'uv'].includes(k)) gg.deleteAttribute(k);
      if (!gg.attributes.uv)
        gg.setAttribute(
          'uv',
          new THREE.Float32BufferAttribute(
            new Float32Array((gg.attributes.position.count * 2) | 0),
            2,
          ),
        );
      if (!extra.has(mat)) extra.set(mat, []);
      extra.get(mat).push(gg);
    },
    build(group, o = {}) {
      const out = [];
      const mats = new Set([...bins.keys(), ...extra.keys()]);
      for (const mat of mats) {
        const list = [];
        const b = bins.get(mat);
        if (b && b.p.length) {
          const geo = new THREE.BufferGeometry();
          geo.setAttribute(
            'position',
            new THREE.Float32BufferAttribute(b.p, 3),
          );
          geo.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3));
          geo.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
          list.push(geo);
        }
        for (const e of extra.get(mat) || []) list.push(e);
        if (!list.length) continue;
        const geo = list.length === 1 ? list[0] : mergeGeometries(list, false);
        if (list.length > 1) for (const l of list) l.dispose();
        // materials that read vertex colors (the city's elevated concrete) get a flat tone per mesh
        if (mat.vertexColors && !geo.attributes.color) {
          const n = geo.attributes.position.count,
            c = mat.userData?.vcol || [1, 1, 1],
            arr = new Float32Array(n * 3);
          for (let i = 0; i < n; i++) arr.set(c, i * 3);
          geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
        }
        geo.computeBoundingSphere();
        const mesh = new THREE.Mesh(geo, mat);
        mesh.name = 'strip:' + (mat.name || 'part');
        const sh = mat.userData?.shadow ?? o.shadow ?? true;
        mesh.castShadow = sh && !mat.transparent;
        mesh.receiveShadow = !mat.userData?.noReceive;
        if (mat.userData?.order != null) mesh.renderOrder = mat.userData.order;
        group.add(mesh);
        out.push(mesh);
      }
      bins.clear();
      extra.clear();
      return out;
    },
  };
  return g;
}
