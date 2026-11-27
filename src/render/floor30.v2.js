// 30 fps floor (Nov 23; user: "make sure its ALWAYS above 30fps").
// A frame-time governor on top of the graphics preset. The game is CPU-bound on draw submission in the heavy places
// (Keys bridges, downtown at night), so lowering the resolution does not help there; drawing less does. When frames
// run slow, this steps a "floor level" from 0 to 3. Each level shortens the full-detail city ring, switches LODs
// earlier (trees and shrubs too), draws far set pieces as their merged proxies sooner, drops more tiny props and small
// shadow casters, shortens the shadow range and thins the traffic and the people on foot. When there is clear headroom
// again it steps back up, one level at a time, slowly enough that it never pumps.
//
// Signal: the frame interval (rAF), in 0.5 s windows. A window is "slow" when its p75 is over 30.5 ms or its mean is over
// 29 ms; two slow windows in a row step down a level. Twelve fast windows in a row (6 s, p90 under 22 ms) step back up.
// A step up that is undone within 10 s blocks the next step up for 45 s.
// Ignored: paused menus, hidden window, the throttled background, loading screens, and very long frames (> 250 ms,
// which are hitches rather than load).
//
// The preset's own values (src/render/perf60.js applyPerf60) are captured as the base; every preset change re-captures
// them and re-applies the current level. ?floor30=0 turns it off.
// API: game.floor30 = { on, level, stats, set(level) }

export const order = 60; // after quality.v2.js (6), lodBias.v2.js (8) and detailCull

const LEVELS = [
  {
    near: 1,
    mid: 1,
    bias: 0,
    mainPx: 0,
    shadowPx: 0,
    shadowFar: 1,
    traffic: 1,
    veg: 1,
    far: 1,
    peds: 1,
  },
  {
    near: 1,
    mid: 0.9,
    bias: 0.25,
    mainPx: 0.8,
    shadowPx: 4,
    shadowFar: 0.85,
    traffic: 0.85,
    veg: 1.1,
    far: 0.85,
    peds: 0.9,
  },
  {
    near: 0.82,
    mid: 0.8,
    bias: 0.55,
    mainPx: 1.8,
    shadowPx: 8,
    shadowFar: 0.7,
    traffic: 0.7,
    veg: 1.3,
    far: 0.6,
    peds: 0.8,
  },
  {
    near: 0.68,
    mid: 0.7,
    bias: 0.9,
    mainPx: 3,
    shadowPx: 14,
    shadowFar: 0.55,
    traffic: 0.55,
    veg: 1.5,
    far: 0.42,
    peds: 0.65,
  },
];

// ?floorfar=0: the far-proxy distance is never scaled
const FAR_SCALE =
  typeof location === 'undefined' || !/[?&]floorfar=0\b/.test(location.search);

export async function initV2(game) {
  const off =
    typeof location !== 'undefined' && /[?&]floor30=0\b/.test(location.search);

  const F = (game.floor30 = {
    on: !off,
    level: 0,
    panicPx: 0,
    pedScale: 1,
    stats: { downs: 0, ups: 0, blocked: 0, p75: 0, mean: 0 },
    set(level) {
      applyLevel(Math.max(0, Math.min(LEVELS.length - 1, level | 0)));
    },
  });

  let base = null;
  let baseFor = null;

  function capture() {
    const st = game.city?.streamer;
    const r = st?.radii?.() || null;
    const B = game.lodBias;
    const dc = game.detailCull;
    const db = dc?.base || dc || null;
    const td = game.vehicles?.trafficDebug;
    base = {
      nearR: r?.nearR,
      midR: r?.midR,
      biasOn: B ? B.on : false,
      bias: B ? B.preset : 1,
      mainPx: db?.mainPx,
      shadowPx: db?.shadowPx,
      shadowFar: db?.shadowFar,
      traffic: td ? (td.scale ?? 1) : 1,
      // the presets never set it: keep the first value seen (a later capture would read the scaled one)
      farOn: Number.isFinite(base?.farOn) ? base.farOn : game.farProxy?.farOn,
    };
    baseFor = game.perf60 || null;
  }

  function applyLevel(level) {
    if (!base || baseFor !== (game.perf60 || null)) {
      capture();
    }
    F.level = level;
    const L = LEVELS[level];
    // npc/peds.js reads it for its target count (fewer full characters)
    F.pedScale = L.peds;
    // last level: when the GPU is what holds the frame (post.js governor emergency), the internal picture may go from
    // 1080p to 1600x900 (TAA + FSR upscale it); never lower
    F.panicPx = level >= LEVELS.length - 1 ? 1600 * 900 : 0;
    try {
      const st = game.city?.streamer;
      if (st?.setRadii && Number.isFinite(base.nearR)) {
        st.setRadii({ nearR: base.nearR * L.near, midR: base.midR * L.mid });
      }
    } catch (e) {
      console.warn('[floor30] tiles', e);
    }
    try {
      const B = game.lodBias;
      if (B) {
        if (level > 0) {
          B.on = true;
          B.preset = (base.biasOn ? base.bias : 1) + L.bias;
        } else {
          B.on = base.biasOn;
          B.preset = base.bias;
        }
      }
    } catch (e) {
      console.warn('[floor30] lod', e);
    }
    try {
      const dc = game.detailCull;
      const db = dc?.base || dc;
      if (db && Number.isFinite(base.mainPx)) {
        db.mainPx = base.mainPx + L.mainPx;
        db.shadowPx = base.shadowPx + L.shadowPx;
        db.shadowFar = base.shadowFar * L.shadowFar;
      }
    } catch (e) {
      console.warn('[floor30] detail cull', e);
    }
    applyVeg();
    try {
      // far proxies (farProxy.v2.js): set pieces seen from far draw as one merged mesh; nearer at the higher levels
      // (Keys: the bar and the civic sets 400-700 m off the highway drew ~70 draws of their own)
      const fp = game.farProxy;
      if (fp && FAR_SCALE && Number.isFinite(base.farOn)) {
        fp.farOn = base.farOn * L.far;
        fp.farOff = fp.farOn - 100;
      }
    } catch (e) {
      console.warn('[floor30] far proxies', e);
    }
    try {
      const td = game.vehicles?.trafficDebug;
      if (td) {
        td.scale = base.traffic * L.traffic;
      }
    } catch (e) {
      console.warn('[floor30] traffic', e);
    }
  }

  // trees and shrubs (countryside, city tiles, set-piece fields): the detailed mesh hands over to the lighter LOD sooner.
  // The countryside can be rebuilt (deferred tree models), so the governor re-applies it when the value differs; the
  // city and field setters return at once when the value is unchanged.
  function applyVeg() {
    try {
      const cs = game.vegetation?.countryside;
      const k = LEVELS[F.level].veg;
      if (cs?.setLodScale && Math.abs((cs.lodScale ?? 1) - k) > 0.01) {
        cs.setLodScale(k);
      }
      // city tiles' library palms and trees: simplified mesh -> impostor sooner (tilebuild.js setVegLodScale)
      game.city?.setVegLodScale?.(k);
      // set-piece and dressing plant fields (field.js)
      game.vegetation?.setFieldLodScale?.(k);
    } catch (e) {
      console.warn('[floor30] veg', e);
    }
  }

  const win = [];
  let winT = 0;
  let slow = 0;
  let fast = 0;
  let sinceUp = 99;
  let block = 0;
  let last = 0;

  function skip() {
    if (document.hidden) return true;
    if (game.ui?.paused) return true;
    if (game.framePacing?.background) return true;
    if (game.loading || game.story?.loading || game.storyLoading) return true;
    return false;
  }

  game.updaters.push(function floor30Gov() {
    const now = performance.now();
    const ms = last ? now - last : 0;
    last = now;
    if (!F.on) return;
    // the preset changed (applyPerf60 makes a new game.perf60): its values are the new base, keep the level
    if (base && baseFor !== (game.perf60 || null)) {
      capture();
      if (F.level > 0) applyLevel(F.level);
    }
    if (F.level > 0) applyVeg();
    if (!(ms > 0) || ms > 250 || skip()) {
      return;
    }
    sinceUp += ms / 1000;
    block -= ms / 1000;
    win.push(ms);
    winT += ms;
    if (winT < 500) return;

    const s = win.slice().sort((a, b) => a - b);
    const p75 = s[Math.floor(s.length * 0.75)] || 0;
    const p90 = s[Math.floor(s.length * 0.9)] || 0;
    const mean = winT / win.length;
    win.length = 0;
    winT = 0;
    F.stats.p75 = +p75.toFixed(1);
    F.stats.mean = +mean.toFixed(1);

    if (p75 > 30.5 || mean > 29) {
      slow++;
      fast = 0;
    } else if (p90 < 22) {
      fast++;
      slow = 0;
    } else {
      slow = 0;
      fast = 0;
    }

    if (slow >= 2 && F.level < LEVELS.length - 1) {
      slow = 0;
      if (sinceUp < 10) {
        block = 45;
        F.stats.blocked++;
      }
      F.stats.downs++;
      applyLevel(F.level + 1);
    } else if (fast >= 12 && F.level > 0 && block <= 0) {
      fast = 0;
      sinceUp = 0;
      F.stats.ups++;
      applyLevel(F.level - 1);
    }
  });
}
