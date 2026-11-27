// Southline metro: where everything is.
// Station frame (per station, the frame the older subway activities already use): x along the platform, y up, z across.
//   Island platform x [-68, 72], z [2, 16], top at y = PLAT_Y. Track A at z = -0.25, track B at z = 18.25.
//   The street entrance (stair kiosk) sits beyond the +x end: kiosk local (lx, lz) = frame (lz + KX, KZ - lx), its stairs
//   descend toward -x to a passage, a second flight lands on the island at x = 69.5.
// The line: one closed loop through all stations (right-hand running): up the line on one track, a balloon loop past the
//   last station, down the line on the other track, a balloon loop past the first station. Trains run the loop one way.
// Profile: station segments are flat at their platform level; between stations the track follows a smoothed grade that
//   keeps at least 9 m of cover under the ground and 14 m under open water.
import * as THREE from 'three';

export const PLAT_Y = 0.837;
export const DEPTH = 7.6; // platform top below the street at the entrance
export const KX = 88.8; // kiosk origin in the station frame
export const KZ = 9;
export const ISLAND = { x0: -75.5, x1: 74, z0: 2, z1: 16 };
export const TRACK_Z = [-0.25, 18.25];
export const HALL = { x0: -76, x1: 74, z0: -4.4, z1: 22.4, top: PLAT_Y + 4.6 };
export const STOP_X = 20; // train center when stopped
export const FLOOR = PLAT_Y + 0.02; // car floor height in the station frame (level boarding)
export const CAR_GAP = 24.97; // car center to car center (the kit's coupled pair)
// doorway centers along a car (car-local z) and their half width
export const DOORS_Z = [-8.265, -2.755, 2.755, 8.265];
export const DOOR_HALF = 0.78;
export const VMAX = 80 / 3.6;
export const ACC = 1.15;

// ---------------------------------------------------------------- station frames
export function stationFrame(s) {
  // kiosk local -> world, as the kiosk group is placed (rotation.y = yaw)
  const c = Math.cos(s.yaw),
    sn = Math.sin(s.yaw);
  const lx = KZ,
    lz = -KX; // frame origin in kiosk local
  const origin = new THREE.Vector3(
    s.kx + lx * c + lz * sn,
    s.gy - DEPTH - PLAT_Y,
    s.kz - lx * sn + lz * c,
  );
  const obj = new THREE.Object3D();
  obj.position.copy(origin);
  obj.rotation.y = s.yaw - Math.PI / 2;
  obj.updateMatrixWorld(true);
  const inv = obj.matrixWorld.clone().invert();
  return { obj, origin, yaw: obj.rotation.y, m: obj.matrixWorld.clone(), inv };
}

// ---------------------------------------------------------------- the loop path
function bezier(a, b, c, d, t, out) {
  const u = 1 - t;
  out.x =
    u * u * u * a.x +
    3 * u * u * t * b.x +
    3 * u * t * t * c.x +
    t * t * t * d.x;
  out.y =
    u * u * u * a.y +
    3 * u * u * t * b.y +
    3 * u * t * t * c.y +
    t * t * t * d.y;
  out.z =
    u * u * u * a.z +
    3 * u * u * t * b.z +
    3 * u * t * t * c.z +
    t * t * t * d.z;
  return out;
}

// cover above the track: city ground (or the bay) at x, z; NaN when unknown
function coverLimit(city, x, z) {
  try {
    if (city?.isWater?.(x, z)) return -15.5;
    const g = city?.groundHeightAt?.(x, z);
    if (Number.isFinite(g)) return g - 8.5;
  } catch (e) {
    /* no data here */
  }
  return NaN;
}

export function buildLine(stations, frames, city) {
  const n = stations.length;
  const P = frames.map((f) => f.origin);
  const plus = frames.map((f) =>
    new THREE.Vector3(1, 0, 0)
      .applyMatrix4(f.m)
      .sub(f.origin)
      .setY(0)
      .normalize(),
  );
  // which end of each station leads to the next / previous station
  const nextEnd = new Array(n),
    prevEnd = new Array(n);
  for (let i = 0; i < n; i++) {
    const toNext =
      i < n - 1 ? P[i + 1].clone().sub(P[i]).setY(0).normalize() : null;
    const toPrev =
      i > 0 ? P[i - 1].clone().sub(P[i]).setY(0).normalize() : null;
    if (toNext && toPrev) {
      const a = plus[i].dot(toNext) - plus[i].dot(toPrev);
      nextEnd[i] = a >= 0 ? 1 : -1;
    } else if (toNext) nextEnd[i] = plus[i].dot(toNext) >= 0 ? 1 : -1;
    else nextEnd[i] = plus[i].dot(toPrev) >= 0 ? -1 : 1;
    prevEnd[i] = -nextEnd[i];
  }
  // up the line travels from prevEnd to nextEnd; right-hand running: the track on the right of travel
  const upTrack = nextEnd.map((e) => (e > 0 ? 1 : 0)); // +x travel -> right = +z -> track B (z 18.25)
  const W = new THREE.Vector3();
  const local = (i, x, z) =>
    W.set(x, FLOOR, z).applyMatrix4(frames[i].m).clone();
  const endX = (e) => (e > 0 ? HALL.x1 + 6 : HALL.x0 - 6);

  const pts = []; // dense polyline { p, lock (flat station level), st }
  const stops = [];
  const push = (p, lock, st = -1) => pts.push({ p, lock, st });
  function straight(i, track, fromE, toE) {
    const z = TRACK_Z[track];
    const xa = endX(fromE),
      xb = endX(toE);
    const steps = Math.ceil(Math.abs(xb - xa));
    for (let k = 0; k <= steps; k++) {
      const x = xa + ((xb - xa) * k) / steps;
      push(local(i, x, z), true, i);
      if (
        Math.abs(x - STOP_X) < 0.51 &&
        !stops.some((s) => s.st === i && s.track === track)
      )
        stops.push({
          st: i,
          track,
          dir: Math.sign(xb - xa),
          idx: pts.length - 1,
          x,
        });
    }
  }
  function curve(a, da, b, db, k) {
    const c1 = a.clone().addScaledVector(da, k),
      c2 = b.clone().addScaledVector(db, -k);
    const len = a.distanceTo(b) + k;
    const steps = Math.max(8, Math.ceil(len));
    const o = new THREE.Vector3();
    for (let s = 1; s < steps; s++)
      push(bezier(a, c1, c2, b, s / steps, o).clone(), false);
  }
  function balloon(a, da, b) {
    // a: exit point (travel da), b: entry point (travel -da), side by side; a wide bulb so 25 m cars ride it smoothly
    const nrm = a.clone().sub(b).setY(0).normalize();
    const c1 = a.clone().addScaledVector(da, 85).addScaledVector(nrm, 60);
    const c2 = b.clone().addScaledVector(da, 85).addScaledVector(nrm, -60);
    const o = new THREE.Vector3();
    for (let s = 1; s < 260; s++)
      push(bezier(a, c1, c2, b, s / 260, o).clone(), true);
  }
  const dirOf = (i, e) => plus[i].clone().multiplyScalar(e);
  // up the line
  for (let i = 0; i < n; i++) {
    const fromE = i === 0 ? -nextEnd[0] : prevEnd[i];
    const toE = i === n - 1 ? -prevEnd[n - 1] : nextEnd[i];
    straight(i, upTrack[i], fromE, toE);
    if (i < n - 1) {
      const a = pts[pts.length - 1].p;
      const b = local(i + 1, endX(prevEnd[i + 1]), TRACK_Z[upTrack[i + 1]]);
      curve(
        a,
        dirOf(i, nextEnd[i]),
        b,
        dirOf(i + 1, -prevEnd[i + 1]),
        a.distanceTo(b) * 0.38,
      );
    }
  }
  {
    const last = n - 1,
      e = -prevEnd[last];
    const a = pts[pts.length - 1].p;
    const b = local(last, endX(e), TRACK_Z[1 - upTrack[last]]);
    balloon(a, dirOf(last, e), b);
  }
  // down the line
  for (let i = n - 1; i >= 0; i--) {
    const fromE = i === n - 1 ? -prevEnd[n - 1] : nextEnd[i];
    const toE = i === 0 ? -nextEnd[0] : prevEnd[i];
    straight(i, 1 - upTrack[i], fromE, toE);
    if (i > 0) {
      const a = pts[pts.length - 1].p;
      const b = local(i - 1, endX(nextEnd[i - 1]), TRACK_Z[1 - upTrack[i - 1]]);
      curve(
        a,
        dirOf(i, prevEnd[i]),
        b,
        dirOf(i - 1, -nextEnd[i - 1]),
        a.distanceTo(b) * 0.38,
      );
    }
  }
  {
    const e = -nextEnd[0];
    const a = pts[pts.length - 1].p;
    const b = pts[0].p;
    balloon(a, dirOf(0, e), b);
  }

  // ---- vertical profile: interpolate between locked runs, keep under the cover limit, smooth, re-lock
  const N0 = pts.length;
  const ys = pts.map((q) => q.p.y);
  for (let k = 0; k < N0; k++) {
    if (pts[k].lock) continue;
    let a = k,
      b = k;
    while (!pts[(a - 1 + N0) % N0].lock) a = (a - 1 + N0) % N0;
    while (!pts[(b + 1) % N0].lock) b = (b + 1) % N0;
    const ya = pts[(a - 1 + N0) % N0].p.y,
      yb = pts[(b + 1) % N0].p.y;
    const span = (b - a + N0) % N0 || 1;
    const t = ((k - a + N0) % N0) / span;
    ys[k] = ya + (yb - ya) * t;
    const lim = coverLimit(city, pts[k].p.x, pts[k].p.z);
    if (Number.isFinite(lim)) ys[k] = Math.min(ys[k], lim);
  }
  // erode (a dip under the bay starts well before the shore), then smooth into gentle grades
  let sm = ys.slice();
  for (let k = 0; k < N0; k++) {
    if (pts[k].lock) continue;
    let lo = ys[k];
    for (let d = -110; d <= 110; d += 2) {
      const q = (k + d + N0) % N0;
      if (!pts[q].lock) lo = Math.min(lo, ys[q]);
    }
    sm[k] = lo;
  }
  for (let pass = 0; pass < 8; pass++) {
    const nx = sm.slice();
    for (let k = 0; k < N0; k++) {
      if (pts[k].lock) continue;
      let acc = 0;
      for (let d = -30; d <= 30; d++) acc += sm[(k + d + N0) % N0];
      nx[k] = acc / 61;
    }
    sm = nx;
  }
  for (let k = 0; k < N0; k++) if (!pts[k].lock) pts[k].p.y = sm[k];

  // ---- resample by arc length (0.5 m) so lookups are O(1)
  const cum = new Float64Array(N0 + 1);
  for (let k = 1; k <= N0; k++)
    cum[k] = cum[k - 1] + pts[k - 1].p.distanceTo(pts[k % N0].p);
  const total = cum[N0];
  const DS = 0.5;
  const M = Math.floor(total / DS);
  const X = new Float32Array(M),
    Y = new Float32Array(M),
    Z = new Float32Array(M);
  let j = 0;
  for (let m = 0; m < M; m++) {
    const s = m * DS;
    while (cum[j + 1] < s) j++;
    const t = (s - cum[j]) / Math.max(1e-6, cum[j + 1] - cum[j]);
    const a = pts[j].p,
      b = pts[(j + 1) % N0].p;
    X[m] = a.x + (b.x - a.x) * t;
    Y[m] = a.y + (b.y - a.y) * t;
    Z[m] = a.z + (b.z - a.z) * t;
  }
  const L = M * DS;
  for (const st of stops) st.s = cum[st.idx] + 0; // exact enough (pts are 1 m apart inside stations)
  stops.sort((a, b) => a.s - b.s);
  const wrap = (s) => ((s % L) + L) % L;
  const line = {
    L,
    stops,
    nextEnd,
    upTrack,
    X,
    Y,
    Z,
    wrap,
    // position on the loop at arc length s
    at(s, out) {
      const u = wrap(s) / DS;
      const i = Math.floor(u),
        f = u - i;
      const i2 = (i + 1) % M;
      return out.set(
        X[i] + (X[i2] - X[i]) * f,
        Y[i] + (Y[i2] - Y[i]) * f,
        Z[i] + (Z[i2] - Z[i]) * f,
      );
    },
    // nearest arc length to a world point (coarse search then refine), within maxD meters
    nearest(p, hint = null, maxD = 1e9) {
      let best = -1,
        bd = maxD * maxD;
      const scan = (a, b, step) => {
        for (let m = a; m < b; m += step) {
          const mm = ((m % M) + M) % M;
          const dx = X[mm] - p.x,
            dy = Y[mm] - p.y,
            dz = Z[mm] - p.z;
          const d = dx * dx + dy * dy * 4 + dz * dz;
          if (d < bd) {
            bd = d;
            best = mm;
          }
        }
      };
      if (hint !== null)
        scan(Math.floor(hint / DS) - 200, Math.floor(hint / DS) + 200, 1);
      if (best < 0) {
        scan(0, M, 8);
        if (best >= 0) {
          const c = best;
          best = -1;
          bd = maxD * maxD;
          scan(c - 10, c + 10, 1);
        }
      }
      return best < 0 ? null : { s: best * DS, d: Math.sqrt(bd) };
    },
  };
  return line;
}

// ---------------------------------------------------------------- the timetable (one lap, all trains share it)
export function buildSchedule(line, o = {}) {
  const dwell = o.dwell ?? 24;
  const termDwell = o.termDwell ?? 30;
  const phases = [];
  let t = 0;
  const st = line.stops;
  for (let k = 0; k < st.length; k++) {
    const a = st[k],
      b = st[(k + 1) % st.length];
    const term = a.st === 0 || a.st === o.last;
    const dw = term ? termDwell : dwell;
    phases.push({ type: 'dwell', t0: t, t1: t + dw, s: a.s, stop: k });
    t += dw;
    let d = b.s - a.s;
    if (d <= 0) d += line.L;
    const v = VMAX,
      acc = ACC;
    let tr, vpk;
    if (d > (v * v) / acc) {
      tr = d / v + v / acc;
      vpk = v;
    } else {
      vpk = Math.sqrt(d * acc);
      tr = (2 * vpk) / acc;
    }
    phases.push({
      type: 'run',
      t0: t,
      t1: t + tr,
      s: a.s,
      d,
      vpk,
      from: k,
      to: (k + 1) % st.length,
    });
    t += tr;
  }
  const T = t;
  // state of a train at lap time tau: { s, v, a, phase, stop, doorK, dwellT, dwellLeft }
  function stateAt(tau, out = {}) {
    tau = ((tau % T) + T) % T;
    let lo = 0,
      hi = phases.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (phases[mid].t0 <= tau) lo = mid;
      else hi = mid - 1;
    }
    const ph = phases[lo];
    const u = tau - ph.t0;
    if (ph.type === 'dwell') {
      const len = ph.t1 - ph.t0;
      out.s = ph.s;
      out.v = 0;
      out.a = 0;
      out.phase = 'dwell';
      out.stop = ph.stop;
      out.dwellT = u;
      out.dwellLeft = len - u;
      // doors: settle 1 s, open over 1.6 s, closing starts 4.5 s before departure, shut 1.2 s before it
      const open = Math.min(1, Math.max(0, (u - 1.0) / 1.6));
      const close = Math.min(1, Math.max(0, (len - u - 1.2) / 3.3));
      out.doorK = Math.min(open, close);
      return out;
    }
    const acc = ACC,
      vp = ph.vpk,
      ta = vp / acc,
      dur = ph.t1 - ph.t0;
    let s, v, a;
    if (u < ta) {
      s = 0.5 * acc * u * u;
      v = acc * u;
      a = acc;
    } else if (u > dur - ta) {
      const r = dur - u;
      s = ph.d - 0.5 * acc * r * r;
      v = acc * r;
      a = -acc;
    } else {
      s = 0.5 * acc * ta * ta + vp * (u - ta);
      v = vp;
      a = 0;
    }
    out.s = line.wrap(ph.s + s);
    out.v = v;
    out.a = a;
    out.phase = 'run';
    out.stop = -1;
    out.from = ph.from;
    out.to = ph.to;
    out.doorK = 0;
    out.dwellT = 0;
    out.dwellLeft = 0;
    return out;
  }
  // seconds until a train at lap time tau next starts dwelling at stop k
  function etaTo(tau, k) {
    const t0 = phases.find((p) => p.type === 'dwell' && p.stop === k).t0;
    return (((t0 - tau) % T) + T) % T;
  }
  return { T, phases, stateAt, etaTo };
}
