// QA sweep (Nov 21 overnight), page side: evaluated in the game page after tools/v2/qa/tourPage.js (window.__qa).
// Defines window.__qn: probes that only read the game (people / cars placement, camera clipping, HUD overlap,
// frame gaps) plus a route drive like the benchmark's (a real car on the road graph, kinematic, the normal camera).
(() => {
  const g = window.game;
  const T = g.THREE || window.THREE;
  const R = g.RAPIER;
  const W = g.world;
  const QF = R.QueryFilterFlags;
  const STATIC = QF.EXCLUDE_DYNAMIC | QF.EXCLUDE_KINEMATIC | QF.EXCLUDE_SENSORS;
  const toi = (h) => h.timeOfImpact ?? h.time_of_impact ?? h.toi;
  const r2 = (x) => Math.round(x * 100) / 100;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  function vehicles() {
    return g.vehicles.all ? g.vehicles.all() : g.vehicles.list || [];
  }

  // Every live character the game knows about (crowd, staff, cops), whatever list holds it.
  function characters() {
    const out = new Set();
    const add = (c) => {
      if (c && (c.root || c.mesh || c.group)) out.add(c);
    };
    const lists = [g.peds, g.people, g.characters, g.npcs];
    for (const L of lists) {
      if (!L) continue;
      const arr = Array.isArray(L) ? L : L.list || L.all?.() || L.active || [];
      if (Array.isArray(arr)) arr.forEach(add);
      else if (arr.forEach) arr.forEach(add);
    }
    return [...out];
  }

  function charPos(c) {
    const o = c.root || c.group || c.mesh;
    if (!o) return null;
    const v = new T.Vector3();
    o.getWorldPosition(v);
    return v;
  }

  // People: feet (root y) against the physics ground under them. Floating > 0.12 m, sunk < -0.12 m.
  function people(rad = 60) {
    const P = g.player.position;
    const res = {
      n: 0,
      float: [],
      sink: [],
      inWall: [],
      lists: Object.keys(g).filter((k) => /ped|people|char|npc/i.test(k)),
    };
    for (const c of characters()) {
      const p = charPos(c);
      if (!p) continue;
      const o = c.root || c.group || c.mesh;
      let vis = true;
      for (let q = o; q; q = q.parent) if (q.visible === false) vis = false;
      if (!vis) continue;
      const dx = p.x - P.x;
      const dz = p.z - P.z;
      if (dx * dx + dz * dz > rad * rad) continue;
      res.n++;
      if (c.inVehicle || c.vehicle || c.seated || c.swimming || c.ragdoll)
        continue;
      const gy = window.__qa.physY(p.x, p.z, p.y + 0.6, true);
      if (gy == null) continue;
      const d = p.y - gy;
      const row = {
        x: r2(p.x),
        y: r2(p.y),
        z: r2(p.z),
        d: r2(d),
        name: c.name || c.personMeta?.id || c.human?.id || '',
        act: c.act || c.state || c.mode || '',
      };
      if (d > 0.12) res.float.push(row);
      else if (d < -0.12) res.sink.push(row);
      // a body inside a wall: a short horizontal ray at hip height leaves a static collider within 0.15 m on both sides
      const hits = [];
      for (const [ax, az] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        try {
          const h = W.castRay(
            new R.Ray({ x: p.x, y: p.y + 0.9, z: p.z }, { x: ax, y: 0, z: az }),
            0.15,
            false,
            STATIC,
          );
          if (h) hits.push(1);
        } catch (e) {
          /* */
        }
      }
      if (hits.length >= 2) res.inWall.push(row);
    }
    return res;
  }

  // Cars: overlapping footprints (spawned inside each other), floating / sunk bodies.
  function cars(rad = 120) {
    const P = g.player.position;
    const list = [];
    for (const v of vehicles()) {
      if (!v.body?.isValid?.() && !v.body?.translation) continue;
      let t;
      try {
        t = v.body.translation();
      } catch (e) {
        continue;
      }
      const dx = t.x - P.x;
      const dz = t.z - P.z;
      if (dx * dx + dz * dz > rad * rad) continue;
      const q = v.body.rotation();
      const fwd = new T.Vector3(0, 0, 1).applyQuaternion(
        new T.Quaternion(q.x, q.y, q.z, q.w),
      );
      const L = v.spec?.L || v.spec?.length || 4.4;
      const Wd = v.spec?.W || v.spec?.width || 1.85;
      list.push({
        v,
        x: t.x,
        y: t.y,
        z: t.z,
        fx: fwd.x,
        fz: fwd.z,
        L,
        W: Wd,
        id: v.id,
        name: v.name || v.typeKey,
      });
    }
    const overlap = [];
    // separating-axis test on the two footprints (shrunk 10 % so touching bumpers do not count)
    const corners = (a) => {
      const l = (a.L / 2) * 0.9;
      const w = (a.W / 2) * 0.9;
      const rx = a.fz;
      const rz = -a.fx;
      return [
        [a.x + a.fx * l + rx * w, a.z + a.fz * l + rz * w],
        [a.x + a.fx * l - rx * w, a.z + a.fz * l - rz * w],
        [a.x - a.fx * l - rx * w, a.z - a.fz * l - rz * w],
        [a.x - a.fx * l + rx * w, a.z - a.fz * l + rz * w],
      ];
    };
    const sep = (A, B, ax, az) => {
      let a0 = 1e9;
      let a1 = -1e9;
      let b0 = 1e9;
      let b1 = -1e9;
      for (const c of A) {
        const d = c[0] * ax + c[1] * az;
        a0 = Math.min(a0, d);
        a1 = Math.max(a1, d);
      }
      for (const c of B) {
        const d = c[0] * ax + c[1] * az;
        b0 = Math.min(b0, d);
        b1 = Math.max(b1, d);
      }
      return a1 < b0 || b1 < a0;
    };
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i];
        const b = list[j];
        if (Math.abs(a.y - b.y) > 2.5) continue;
        const dd = (a.x - b.x) ** 2 + (a.z - b.z) ** 2;
        if (dd > 64) continue;
        const A = corners(a);
        const B = corners(b);
        const axes = [
          [a.fx, a.fz],
          [a.fz, -a.fx],
          [b.fx, b.fz],
          [b.fz, -b.fx],
        ];
        if (axes.some(([ax, az]) => sep(A, B, ax, az))) continue;
        overlap.push({
          a: a.name,
          b: b.name,
          at: [r2(a.x), r2(a.y), r2(a.z)],
          d: r2(Math.sqrt(dd)),
        });
      }
    }
    const air = [];
    const sunk = [];
    for (const c of list) {
      const s = window.__qa.carState(c.v);
      if (!s) continue;
      if (s.wheelAir > 0.15)
        air.push({
          name: c.name,
          at: [r2(c.x), r2(c.y), r2(c.z)],
          air: r2(s.wheelAir),
        });
      if (s.wheelSink > 0.1)
        sunk.push({
          name: c.name,
          at: [r2(c.x), r2(c.y), r2(c.z)],
          sink: r2(s.wheelSink),
        });
    }
    return { n: list.length, overlap, air, sunk };
  }

  // Camera clipping: a static collider between the player's head and the camera (the camera is behind or in a wall).
  function camClip() {
    const cam = g.camera;
    if (!cam) return null;
    const P = g.player.position;
    const head = { x: P.x, y: P.y + 1.6, z: P.z };
    if (g.player.state?.inVehicle) head.y = P.y + 1.4;
    const c = cam.position;
    const dx = c.x - head.x;
    const dy = c.y - head.y;
    const dz = c.z - head.z;
    const L = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (L < 0.5) return { L: r2(L), clip: false };
    let h = null;
    try {
      const veh = g.player.state?.inVehicle
        ? g.player.vehicle?.body
        : undefined;
      h = W.castRay(
        new R.Ray(head, { x: dx / L, y: dy / L, z: dz / L }),
        L,
        true,
        STATIC,
        undefined,
        g.player.collider,
        veh || g.player.body,
      );
    } catch (e) {
      return { err: String(e).slice(0, 80) };
    }
    const d = h ? toi(h) : null;
    return {
      L: r2(L),
      hit: d == null ? null : r2(d),
      clip: d != null && d < L - 0.25,
      cam: [r2(c.x), r2(c.y), r2(c.z)],
    };
  }

  // HUD: visible fixed/absolute elements with text or a picture that overlap another one (not nested).
  function hud() {
    const els = [];
    for (const el of document.querySelectorAll('body *')) {
      if (
        el.tagName === 'CANVAS' ||
        el.tagName === 'SCRIPT' ||
        el.tagName === 'STYLE'
      )
        continue;
      const cs = getComputedStyle(el);
      if (
        cs.display === 'none' ||
        cs.visibility === 'hidden' ||
        +cs.opacity < 0.05
      )
        continue;
      if (cs.position !== 'fixed' && cs.position !== 'absolute') continue;
      const r = el.getBoundingClientRect();
      if (
        r.width * r.height < 150 ||
        r.width > innerWidth * 0.9 ||
        r.height > innerHeight * 0.9
      )
        continue;
      if (
        r.right < 0 ||
        r.bottom < 0 ||
        r.left > innerWidth ||
        r.top > innerHeight
      )
        continue;
      const txt = (el.innerText || '').trim();
      if (
        !txt &&
        cs.backgroundImage === 'none' &&
        el.children.length === 0 &&
        cs.backgroundColor === 'rgba(0, 0, 0, 0)'
      )
        continue;
      let hidden = false;
      for (
        let q = el.parentElement;
        q && q !== document.body;
        q = q.parentElement
      ) {
        const qs = getComputedStyle(q);
        if (
          qs.display === 'none' ||
          qs.visibility === 'hidden' ||
          +qs.opacity < 0.05
        )
          hidden = true;
      }
      if (hidden) continue;
      els.push({
        el,
        r,
        id: el.id || el.className?.toString?.().slice(0, 40) || el.tagName,
        txt: txt.slice(0, 40),
      });
    }
    const pairs = [];
    for (let i = 0; i < els.length; i++) {
      for (let j = i + 1; j < els.length; j++) {
        const a = els[i];
        const b = els[j];
        if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
        const ix =
          Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
        const iy =
          Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
        if (ix <= 4 || iy <= 4) continue;
        pairs.push({
          a: a.id,
          at: a.txt,
          b: b.id,
          bt: b.txt,
          px: Math.round(ix * iy),
        });
      }
    }
    pairs.sort((p, q) => q.px - p.px);
    return { n: els.length, pairs: pairs.slice(0, 25) };
  }

  // Frame gaps between rAFs while something runs.
  const gaps = { on: false, list: [], last: 0 };
  function gapLoop(t) {
    if (!gaps.on) return;
    if (gaps.last) gaps.list.push(t - gaps.last);
    gaps.last = t;
    requestAnimationFrame(gapLoop);
  }
  function gapsStart() {
    gaps.on = true;
    gaps.list = [];
    gaps.last = 0;
    requestAnimationFrame(gapLoop);
  }
  function gapsStop() {
    gaps.on = false;
    const s = gaps.list.slice().sort((a, b) => a - b);
    const n = s.length;
    const p = (k) => (n ? r2(s[Math.min(n - 1, Math.floor(n * k))]) : 0);
    return {
      frames: n,
      p50: p(0.5),
      p95: p(0.95),
      max: n ? r2(s[n - 1]) : 0,
      over50: s.filter((x) => x > 50).length,
    };
  }

  // ---- route drive (the benchmark's way: a real car moved kinematically along the road graph, normal camera)
  function buildRoute(x, z, need) {
    const G = g.city.roadGraph;
    let e = G.nearestEdge(x, z, {}, 2000)?.edge;
    if (!e) return null;
    let node = e.a;
    const used = new Set();
    const pts = [];
    let len = 0;
    const rank = {
      trunk: 5,
      primary: 4,
      secondary: 3,
      tertiary: 2,
      residential: 1,
    };
    for (let guard = 0; guard < 4000 && len < need; guard++) {
      used.add(e.id);
      const fwd = e.a === node;
      const ep = fwd ? e.pts : [...e.pts].reverse();
      const ey = fwd ? [...(e.y || [])] : [...(e.y || [])].reverse();
      for (let i = pts.length ? 1 : 0; i < ep.length; i++) {
        pts.push([ep[i][0], ey[i] || 0, ep[i][1]]);
        if (pts.length > 1) {
          const a = pts[pts.length - 2];
          const b = pts[pts.length - 1];
          len += Math.sqrt((b[0] - a[0]) ** 2 + (b[2] - a[2]) ** 2);
        }
      }
      node = fwd ? e.b : e.a;
      const nd = G.nodes[node];
      const a2 = ep[ep.length - 2];
      const a3 = ep[ep.length - 1];
      const dx = a3[0] - a2[0];
      const dz = a3[1] - a2[1];
      const dl = Math.sqrt(dx * dx + dz * dz) || 1;
      let best = null;
      for (const k of nd.edges) {
        const f = G.edges[k];
        if (used.has(f.id) || (f.oneway && f.a !== node)) continue;
        const fp = f.a === node ? f.pts : [...f.pts].reverse();
        const ex = fp[1][0] - fp[0][0];
        const ez = fp[1][1] - fp[0][1];
        const el = Math.sqrt(ex * ex + ez * ez) || 1;
        const straight = (dx * ex + dz * ez) / (dl * el);
        const sc =
          straight * 2 + (rank[f.kind] || 0) * 0.35 + Math.random() * 0.6;
        if (!best || sc > best[0]) best = [sc, f];
      }
      if (!best) break;
      e = best[1];
    }
    // keep right of the center line (3 m), so the car drives in a lane, not on the paint
    const out = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[Math.max(0, i - 1)];
      const b = pts[Math.min(pts.length - 1, i + 1)];
      let dx = b[0] - a[0];
      let dz = b[2] - a[2];
      const l = Math.sqrt(dx * dx + dz * dz) || 1;
      dx /= l;
      dz /= l;
      out.push([pts[i][0] - dz * 3, pts[i][1], pts[i][2] + dx * 3]);
    }
    const cum = [0];
    for (let i = 1; i < out.length; i++)
      cum.push(
        cum[i - 1] +
          Math.sqrt(
            (out[i][0] - out[i - 1][0]) ** 2 + (out[i][2] - out[i - 1][2]) ** 2,
          ),
      );
    return { pts: out, cum, len };
  }

  function at(Rt, s, o) {
    const c = Rt.cum;
    let i = 1;
    while (i < c.length - 1 && c[i] < s) i++;
    const u = Math.max(0, Math.min(1, (s - c[i - 1]) / (c[i] - c[i - 1] || 1)));
    const p = Rt.pts[i - 1];
    const q = Rt.pts[i];
    o.x = p[0] + (q[0] - p[0]) * u;
    o.y = p[1] + (q[1] - p[1]) * u;
    o.z = p[2] + (q[2] - p[2]) * u;
    o.h = Math.atan2(q[0] - p[0], q[2] - p[2]);
    return o;
  }

  const D = { drive: null, hooked: false };
  const _p = { x: 0, y: 0, z: 0, h: 0 };
  let hSm = null;
  function hook() {
    if (D.hooked) return;
    D.hooked = true;
    g.fixedHooks.unshift(function qaDrive() {
      const d = D.drive;
      if (!d) return;
      const v = d.v;
      if (!v?.body?.isValid?.()) return;
      // the player left the car (killed, thrown out): stop, or the streamer follows a driverless car away from him
      if (!g.player.state?.inVehicle) {
        D.drive = null;
        return;
      }
      // a kinematic car has no mass for the crash-injury rule: keep the driver alive so the drive keeps going
      if (g.player.health < 100) g.player.health = 100;
      if (g.emit && !g.emit.qaSafe) {
        // the kinematic car's impacts reach the crash-injury rule as 'crash' events: drop the QA car's own
        const emit0 = g.emit;
        const safe = function (name, e) {
          if (D.drive && name === 'crash' && e?.vehicle === D.drive.v)
            return undefined;
          return emit0.apply(this, arguments);
        };
        safe.qaSafe = true;
        g.emit = safe;
      }
      at(d.R, d.s, _p);
      // smooth the heading so corners do not snap the camera
      if (hSm == null) hSm = _p.h;
      let dh = _p.h - hSm;
      while (dh > Math.PI) dh -= Math.PI * 2;
      while (dh < -Math.PI) dh += Math.PI * 2;
      hSm += dh * 0.08;
      const gy = g.groundHeightAt ? g.groundHeightAt(_p.x, _p.z) : null;
      // on a bridge or causeway the ground height is the water or the land under the deck: the road graph's y wins
      const y = (Number.isFinite(gy) ? Math.max(gy, _p.y) : _p.y) + 0.9;
      const half = hSm / 2;
      v.body.setNextKinematicTranslation({ x: _p.x, y, z: _p.z });
      v.body.setNextKinematicRotation({
        x: 0,
        y: Math.sin(half),
        z: 0,
        w: Math.cos(half),
      });
    });
    g.updaters.push(function qaDriveClock(dt) {
      if (D.drive) {
        D.drive.s += dt * D.drive.speed;
        D.drive.v.benchSpeed = D.drive.speed;
      }
    });
  }

  async function driveStart(speed = 18, secs = 60, key = 'sedan') {
    hook();
    const P = g.player.position;
    const Rt = buildRoute(P.x, P.z, speed * secs + 300);
    if (!Rt) return { err: 'no route' };
    at(Rt, 0, _p);
    const v = g.vehicles.spawn(key, { x: _p.x, y: _p.y + 1, z: _p.z }, _p.h, {
      snap: false,
    });
    if (!v) return { err: 'no car' };
    g.enterVehicle(v);
    await sleep(600);
    v.body.setBodyType(R.RigidBodyType.KinematicPositionBased, true);
    // a kinematic car rams traffic with unlimited force: without this it burns out and explodes in seconds
    v.health = 1e9;
    hSm = null;
    D.drive = { v, R: Rt, s: 0, speed };
    window.__qv = v;
    return { len: Math.round(Rt.len), from: [r2(_p.x), r2(_p.z)] };
  }

  // Pop / flicker watch: every `stepMs` the meshes that really draw near the camera (visible up the parent chain, layer 0,
  // in the frustum, center within `rad` m) are listed. A mesh that shows within `close` m of the camera after the first
  // sample is a pop-in near the camera; a mesh that goes hidden -> shown -> hidden (or the reverse) within 2 s while it
  // stays in view is a flicker (LOD copies fighting, culling at a boundary).
  async function popWatch(secs = 20, stepMs = 100, rad = 90, close = 35) {
    const cam = g.camera;
    const fr = new T.Frustum();
    const m4 = new T.Matrix4();
    const sph = new T.Sphere();
    const hist = new Map();
    const pops = [];
    const t0 = performance.now();
    let n = 0;
    const vis = (o) => {
      for (let q = o; q; q = q.parent) if (q.visible === false) return false;
      return o.layers.test(cam.layers);
    };
    while (performance.now() - t0 < secs * 1000) {
      cam.updateMatrixWorld();
      m4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
      fr.setFromProjectionMatrix(m4);
      const t = performance.now() - t0;
      const seen = new Set();
      g.scene.traverse((o) => {
        if (!o.isMesh || o.isSkinnedMesh || !o.geometry) return;
        if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
        if (!o.geometry.boundingSphere) return;
        sph.copy(o.geometry.boundingSphere).applyMatrix4(o.matrixWorld);
        if (sph.radius > 400) return;
        const d = sph.center.distanceTo(cam.position);
        if (d - sph.radius > rad || !fr.intersectsSphere(sph)) return;
        const on = vis(o);
        let h = hist.get(o);
        if (!h) {
          h = { o, on, flips: [], d };
          hist.set(o, h);
          if (n > 0 && on && d - sph.radius < close)
            pops.push({ t: Math.round(t), name: nm(o), d: r2(d) });
        } else if (h.on !== on) {
          h.flips.push(t);
          h.on = on;
          if (on && d - sph.radius < close)
            pops.push({ t: Math.round(t), name: nm(o), d: r2(d), re: true });
        }
        h.d = d;
        seen.add(o);
      });
      n++;
      await sleep(stepMs);
    }
    const flicker = [];
    for (const h of hist.values()) {
      for (let i = 2; i < h.flips.length; i++) {
        if (h.flips[i] - h.flips[i - 2] < 2000) {
          flicker.push({ name: nm(h.o), flips: h.flips.length, d: r2(h.d) });
          break;
        }
      }
    }
    const group = (list) => {
      const m = new Map();
      for (const p of list) m.set(p.name, (m.get(p.name) || 0) + 1);
      return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12);
    };
    return {
      samples: n,
      tracked: hist.size,
      pops: pops.length,
      popsBy: group(pops),
      popEx: pops.slice(0, 8),
      flicker: flicker.length,
      flickerBy: group(flicker),
      flickerEx: flicker.slice(0, 8),
    };
  }
  function nm(o) {
    const p = [];
    for (let x = o; x && x !== g.scene && p.length < 3; x = x.parent)
      if (x.name) p.push(x.name);
    const m = Array.isArray(o.material) ? o.material[0] : o.material;
    return (
      (p.join('<') || o.type).slice(0, 70) +
      ' [' +
      ((m && (m.name || m.type)) || '?').slice(0, 30) +
      ']'
    );
  }

  function driveStop() {
    const d = D.drive;
    D.drive = null;
    if (!d) return null;
    try {
      d.v.body.setBodyType(R.RigidBodyType.Dynamic, true);
      d.v.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      d.v.benchSpeed = undefined;
    } catch (e) {
      /* */
    }
    return { s: Math.round(d.s) };
  }

  function driving() {
    return D.drive
      ? { s: Math.round(D.drive.s), at: [r2(_p.x), r2(_p.z)] }
      : null;
  }

  window.__qn = {
    people,
    cars,
    camClip,
    hud,
    gapsStart,
    gapsStop,
    driveStart,
    driveStop,
    driving,
    vehicles,
    characters,
    popWatch,
  };
})();
