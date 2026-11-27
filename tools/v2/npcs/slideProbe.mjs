// Near-tier foot-slide probe (Nov 20, round 3), shared by npc-nov20.mjs and foot-slide.mjs.
// The old probe sampled bone positions from its own requestAnimationFrame: the frames it compared were not the
// frames the character was posed in (the mixer runs inside the game's update, and further than 30 m it runs every
// 2nd / 3rd frame), so a still foot read as moving with the body (0.6-1.0 of body speed even for a perfect cycle).
// This one wraps each near walker's char.update and reads the feet right after it, only on calls where the pose
// really changed, and only for the foot that is on the ground (the lower ankle, within 3 cm of that person's lowest
// ankle height). Per person and update:
//   slide   world-space horizontal speed of the planted foot (m/s; 0 = feet stay put)
//   ratio   how fast the planted foot moves back under the body / how fast the body moves (1 = cadence matches)
// In-page: window.__slide.start(radius) / .stop() -> { n, people, slideMs, slideP90, slideShare, ratio, ratioP10, ratioP90 }
export const SLIDE_PROBE = `(() => {
  if (window.__slide) return 1;
  const V = game.player.position.constructor;
  const fl = new V(), fr = new V();
  const S = { on: false, R: 25, rows: [], wrapped: new WeakSet(), per: new Map(), timer: 0, why: {} };
  const no = (k) => (S.why[k] = (S.why[k] || 0) + 1);
  // characters are pooled: a char wrapped for one person walks as someone else later, so the owner is looked up per
  // call (refreshed by scan) instead of being bound when the wrapper is made
  const owner = new WeakMap();
  function hook(p) {
    owner.set(p.char, p);
    if (S.wrapped.has(p.char)) return;
    S.wrapped.add(p.char);
    const ch = p.char, orig = ch.update;
    const L = ch.getBone('LeftFoot'), R = ch.getBone('RightFoot');
    if (!L || !R) return;
    const st = { q: null, lo: -1, fx: 0, fz: 0, lz: 0, px: 0, pz: 0, minY: 1e9, t: 0, who: null };
    ch.update = function (dt, anim) {
      const r = orig.call(this, dt, anim);
      if (!S.on) return r;
      const p = owner.get(ch);
      if (!p || p.char !== ch) return r;
      if (st.who !== p) {
        st.who = p;
        st.lo = -1;
        st.q = null;
        st.minY = 1e9;
      }
      st.t += dt;
      // pose changed this call? (the mixer skips calls further away / off screen)
      const q = L.quaternion;
      const key = q.x + q.y * 3 + q.z * 7 + R.quaternion.x * 11;
      if (key === st.q) return r;
      const dtu = st.t;
      st.t = 0;
      st.q = key;
      const cam = game.camera.position;
      const ok = p.active && !p.dead && p.state === 'walk' && !p.follow?.still &&
        Math.hypot(p.pos.x - cam.x, p.pos.z - cam.z) < S.R && ch.root?.visible !== false;
      L.getWorldPosition(fl);
      R.getWorldPosition(fr);
      const ry = p.pos.y;
      const yl = fl.y - ry, yr = fr.y - ry;
      const lo = yl < yr ? 0 : 1;
      const f = lo ? fr : fl;
      const fy = lo ? yr : yl;
      st.minY = Math.min(st.minY + 0.02 * dtu, fy); // slowly forgets (slopes, steps)
      const h = p.heading ?? 0;
      const lz = (f.x - p.pos.x) * Math.sin(h) + (f.z - p.pos.z) * Math.cos(h); // foot ahead of the body (m)
      // (headless test browsers can run at 5-10 fps: pose updates up to 0.3 s apart still see one stance phase)
      if (!ok) no('notWalkingNear');
      else if (st.lo !== lo) no('footSwitch');
      else if (!(dtu > 1e-4 && dtu < 0.3)) no('dt');
      else if (!(fy < st.minY + 0.03)) no('lifted');
      if (ok && st.lo === lo && dtu > 1e-4 && dtu < 0.3 && fy < st.minY + 0.03) {
        const bv = Math.hypot(p.pos.x - st.px, p.pos.z - st.pz) / dtu;
        if (!(bv > 0.5 && bv < 3)) no('bodySpeed');
        if (bv > 0.5 && bv < 3) {
          const slide = Math.hypot(f.x - st.fx, f.z - st.fz) / dtu;
          const back = -(lz - st.lz) / dtu;
          S.rows.push([slide, back / bv, bv]);
          let pp = S.per.get(p.id);
          if (!pp) S.per.set(p.id, (pp = { n: 0, s: 0 }));
          pp.n++;
          pp.s += slide;
        }
      }
      st.lo = lo;
      st.fx = f.x;
      st.fz = f.z;
      st.lz = lz;
      st.px = p.pos.x;
      st.pz = p.pos.z;
      return r;
    };
  }
  function scan() {
    for (const p of game.peds?.list || []) if (p.active && p.char?.getBone) hook(p);
  }
  const q = (a, k) => {
    if (!a.length) return null;
    const b = a.slice().sort((x, y) => x - y);
    return +b[Math.min(b.length - 1, Math.floor(b.length * k))].toFixed(3);
  };
  window.__slide = {
    start(R = 25) {
      S.R = R;
      S.rows = [];
      S.per.clear();
      S.why = {};
      S.on = true;
      scan();
      S.timer = setInterval(scan, 500);
    },
    // what the near tier is doing right now (why a run found no walkers)
    census() {
      const cam = game.camera.position;
      const st = {};
      let walkNear = 0;
      for (const p of game.peds.list) {
        if (!p.active) continue;
        st[p.state] = (st[p.state] || 0) + 1;
        if (p.state === 'walk' && Math.hypot(p.pos.x - cam.x, p.pos.z - cam.z) < S.R) walkNear++;
      }
      return { states: st, walkNear };
    },
    stop() {
      S.on = false;
      clearInterval(S.timer);
      const rows = S.rows;
      if (!rows.length) return { n: 0, why: S.why, hooked: game.peds.list.filter((p) => S.wrapped.has(p.char)).length };
      let s = 0, b = 0, rr = 0;
      for (const r of rows) {
        s += r[0];
        rr += r[1];
        b += r[2];
      }
      return {
        n: rows.length,
        people: S.per.size,
        slideMs: +(s / rows.length).toFixed(3),
        slideP90: q(rows.map((r) => r[0]), 0.9),
        slideShare: +(s / b).toFixed(3),
        ratio: +(rr / rows.length).toFixed(3),
        ratioP10: q(rows.map((r) => r[1]), 0.1),
        ratioP90: q(rows.map((r) => r[1]), 0.9),
        fps: Math.round(game.perf?.fps || 0),
        why: S.why,
      };
    },
  };
  return 1;
})()`;
