// Southline V2 perf: world.updateSceneQueries() only when the collider set changed (perf track, Nov 19).
// Several systems (main loop, peds, vehicles, gameplay util) call world.updateSceneQueries() each frame so that rays never
// touch a removed collider. In Rapier 0.14 every call rebuilds the query tree over all ~3500 colliders: several rebuilds a
// frame, and 200+ ms ones while tiles stream colliders in (CPU profile of the in-app benchmark). world.step() refreshes the
// tree itself. Now a call is skipped unless a collider or body was created or removed since the last refresh, or a body was
// teleported (setTranslation / setRotation) since then. ?sqguard=0 = old.
export const order = 2;

export function initV2(game) {
  if (
    typeof location !== 'undefined' &&
    /[?&]sqguard=0\b/.test(location.search)
  )
    return;
  const w = game.world;
  if (!w || typeof w.updateSceneQueries !== 'function') return;
  const st = (game.sceneQueryGuard = { dirty: true, runs: 0, skipped: 0 });
  const mark = (name) => {
    const f = w[name];
    if (typeof f !== 'function') return;
    w[name] = function (...a) {
      st.dirty = true;
      return f.apply(this, a);
    };
  };
  for (const n of [
    'createCollider',
    'removeCollider',
    'createRigidBody',
    'removeRigidBody',
  ])
    mark(n);
  // step spikes (Nov 20): every world.step() over 25 ms is recorded with what changed since the previous step (colliders
  // and bodies created / removed) and how many dynamic bodies were awake, to tell streaming churn from a busy solver.
  // ?stepprof=1 also records Rapier's own breakdown (its profiler costs a little). game.sceneQueryGuard.spikes (last 40).
  const PROF =
    typeof location !== 'undefined' && /[?&]stepprof=1\b/.test(location.search);
  if (PROF) w.profilerEnabled = true;
  const churn = { cc: 0, rc: 0, cb: 0, rb: 0 };
  st.spikes = [];
  st.stepMax = 0;
  for (const [n, k] of [
    ['createCollider', 'cc'],
    ['removeCollider', 'rc'],
    ['createRigidBody', 'cb'],
    ['removeRigidBody', 'rb'],
  ]) {
    const f = w[n];
    if (typeof f === 'function')
      w[n] = function (...a) {
        churn[k]++;
        return f.apply(this, a);
      };
  }
  function spike(ms) {
    let dyn = 0,
      awake = 0,
      awakeFar = 0,
      awakeSlow = 0;
    const p = game.player?.position;
    w.bodies.forEach((b) => {
      if (b.isDynamic()) {
        dyn++;
        if (!b.isSleeping()) {
          awake++;
          const t = b.translation();
          if (p && (t.x - p.x) ** 2 + (t.z - p.z) ** 2 > 120 * 120) awakeFar++;
          const v = b.linvel();
          if (v.x * v.x + v.y * v.y + v.z * v.z < 0.25) awakeSlow++;
        }
      }
    });
    const s = {
      ms: +ms.toFixed(1),
      ...churn,
      dyn,
      awake,
      awakeFar,
      awakeSlow,
      cols: w.colliders.len(),
    };
    if (PROF)
      for (const k of [
        'timingBroadPhase',
        'timingNarrowPhase',
        'timingSolver',
        'timingCcd',
      ])
        if (typeof w[k] === 'function') s[k.slice(6)] = +w[k]().toFixed(1);
    st.spikes.push(s);
    if (st.spikes.length > 40) st.spikes.shift();
  }
  // Sleeper (Nov 20, step spikes): the steady 25-50 ms steps downtown came with ~48 awake dynamic bodies and no collider
  // churn. Rapier puts a body to sleep only after it has been still for a while, and a body resting on a big trimesh or
  // in light contact often never gets there. Twice a second, dynamic bodies far from the player and the camera
  // (> SLEEP_R m) that barely move are put to sleep; any contact or force with wake-up wakes them again as usual.
  // ?sleeper=0 = off. game.sceneQueryGuard.slept counts them.
  const SLEEPER = !(
    typeof location !== 'undefined' && /[?&]sleeper=0\b/.test(location.search)
  );
  const SLEEP_R = 90;
  st.slept = 0;
  let sleepT = 0;
  const driving = new Set();
  const awakeSince = new Map(); // body handle -> when it was first seen awake and far (ms)
  function sleepFar(now) {
    if (awakeSince.size > 2000) awakeSince.clear();
    const p = game.player?.position;
    const c = game.camera?.position;
    if (!p) return;
    const r2 = SLEEP_R * SLEEP_R;
    // AI traffic is driven by the vehicle controller's engine force, which does not wake a sleeping body: never put a
    // driving AI car to sleep (parked and frozen cars may sleep)
    driving.clear();
    for (const v of game.vehicles?.list || []) {
      if (v?.body && v.ai && !v.parked && !v.frozen) driving.add(v.body.handle);
    }
    w.bodies.forEach((b) => {
      if (!b.isDynamic() || b.isSleeping() || driving.has(b.handle)) return;
      const t = b.translation();
      const near =
        (t.x - p.x) ** 2 + (t.z - p.z) ** 2 < r2 ||
        (c && (t.x - c.x) ** 2 + (t.z - c.z) ** 2 < r2);
      if (near) {
        awakeSince.delete(b.handle);
        return;
      }
      const v = b.linvel(),
        a = b.angvel();
      const still =
        v.x * v.x + v.y * v.y + v.z * v.z <= 0.09 &&
        a.x * a.x + a.y * a.y + a.z * a.z <= 0.09;
      // a far body that has been awake for 15 s straight (a twitching ragdoll, a prop jittering on a trimesh) sleeps too
      const since = awakeSince.get(b.handle);
      if (since === undefined) awakeSince.set(b.handle, now);
      if (!still && (since === undefined || now - since < 15000)) return;
      awakeSince.delete(b.handle);
      b.sleep();
      st.slept++;
    });
  }
  const ccdGate = installCcdGate(game, w, st);
  const step = w.step;
  w.step = function (...a) {
    if (ccdGate) {
      try {
        ccdGate();
      } catch (e) {
        /* never break the step */
      }
    }
    if (SLEEPER) {
      const now = performance.now();
      if (now - sleepT > 500) {
        sleepT = now;
        try {
          sleepFar(now);
        } catch (e) {
          /* never break the step */
        }
      }
    }
    const t0 = performance.now();
    const r = step.apply(this, a);
    const ms = performance.now() - t0;
    if (ms > st.stepMax) st.stepMax = ms;
    if (ms > 25) spike(ms);
    churn.cc = churn.rc = churn.cb = churn.rb = 0;
    st.dirty = false;
    return r;
  };
  const upd = w.updateSceneQueries;
  w.updateSceneQueries = function (...a) {
    if (!st.dirty) {
      st.skipped++;
      return;
    }
    st.dirty = false;
    st.runs++;
    return upd.apply(this, a);
  };
  // teleported bodies (setTranslation / setRotation outside the step) also need a refresh before the next query
  const R = game.RAPIER;
  const P = R?.RigidBody?.prototype;
  if (P && !P.__psSqGuard) {
    P.__psSqGuard = true;
    for (const n of ['setTranslation', 'setRotation']) {
      const f = P[n];
      if (typeof f === 'function')
        P[n] = function (...a) {
          st.dirty = true;
          return f.apply(this, a);
        };
    }
    const fc = R.Collider?.prototype;
    if (fc)
      for (const n of [
        'setTranslation',
        'setRotation',
        'setTranslationWrtParent',
        'setShape',
        'setEnabled',
      ]) {
        const f = fc[n];
        if (typeof f === 'function')
          fc[n] = function (...a) {
            st.dirty = true;
            return f.apply(this, a);
          };
      }
  }
}

// CCD gate (morning Nov 20). In Rapier 0.14 every step with an awake CCD body runs the CCD solver, which rebuilds its own
// query tree over every collider in the world (~3,800 downtown) and sweeps the CCD bodies against it, whatever their
// speed. Measured in the app downtown: three knocked-down peds (42 ragdoll capsules, all CCD, lying almost still) took
// world.step from 2.2 ms to 21-23 ms per step; the same bodies with CCD off: 2.9 ms. The player's car and every AI car
// within 40 m of it also had CCD on while driving.
// Owners still ask for CCD as before (RigidBodyDesc.setCcdEnabled / enableCcd); the gate turns it on only while a body
// is fast enough to cross a thin collider in one step (over CCD_ON m/s, off again under CCD_OFF), so a falling limb, a
// thrown grenade or a fast car keeps its tunnelling protection and a resting or slow body costs nothing.
// ?ccdgate=0 = old (CCD always on where asked). game.sceneQueryGuard.ccd = { wanted, on }.
const CCD_ON = 4;
const CCD_OFF = 3;

function installCcdGate(game, w, st) {
  if (
    typeof location !== 'undefined' &&
    /[?&]ccdgate=0\b/.test(location.search)
  )
    return null;
  const R = game.RAPIER;
  const BP = R?.RigidBody?.prototype;
  if (!BP || typeof BP.enableCcd !== 'function' || BP.__psCcdGate) return null;
  BP.__psCcdGate = true;
  const rawEnable = BP.enableCcd;
  // handle -> { body, on }: bodies whose owner asked for CCD
  const wanted = new Map();
  const stats = (st.ccd = { wanted: 0, on: 0 });

  function want(body) {
    if (!body || wanted.has(body.handle)) return;
    // start with CCD on: a new body is often launched fast (ragdoll hit, throw); the gate decides from the next step
    wanted.set(body.handle, { body, on: true });
  }
  BP.enableCcd = function enableCcd(on) {
    if (on) {
      want(this);
      return rawEnable.call(this, true);
    }
    wanted.delete(this.handle);
    return rawEnable.call(this, false);
  };
  const create = w.createRigidBody;
  w.createRigidBody = function createRigidBody(desc) {
    const b = create.call(this, desc);
    if (desc?.ccdEnabled && b) want(b);
    return b;
  };
  const remove = w.removeRigidBody;
  w.removeRigidBody = function removeRigidBody(b) {
    if (b) wanted.delete(b.handle);
    return remove.call(this, b);
  };
  // bodies made before this module loaded (parked cars, props, peds' first ragdolls)
  w.bodies.forEach((b) => {
    if (b.isDynamic() && b.isCcdEnabled()) want(b);
  });

  return function gateCcd() {
    let on = 0;
    for (const [h, e] of wanted) {
      const b = e.body;
      if (!w.bodies.contains(h)) {
        wanted.delete(h);
        continue;
      }
      let fast = false;
      if (!b.isSleeping()) {
        const v = b.linvel();
        const s2 = v.x * v.x + v.y * v.y + v.z * v.z;
        const lim = e.on ? CCD_OFF : CCD_ON;
        fast = s2 > lim * lim;
      }
      if (fast !== e.on) {
        rawEnable.call(b, fast);
        e.on = fast;
      }
      if (fast) on++;
    }
    stats.wanted = wanted.size;
    stats.on = on;
  };
}
