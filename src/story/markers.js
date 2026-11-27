// Story markers: the available-mission markers (a lettered blip on the minimap and pause map, plus a ground ring in the
// world when the player is near) and the objective waypoint of the running mission (blip, ring, map waypoint).
// Rings are the shared GTA-style marker (src/gameplay/markers.js through src/jobs/kit.js); blips go through
// game.mapBlips like every other system (see src/activities/common.js).
import { makeMarker, removeMarker } from '../jobs/kit.js';

export const STORY_PINK = '#ff2e8a';
export const OBJECTIVE_YELLOW = '#ffd25a';
const RING_SHOW_M = 220; // build the ground ring inside this distance, drop it past RING_SHOW_M + 40
const START_R = 2.6; // stepping into this radius starts the mission

// ---------------------------------------------------------------- blips
const ICONS = new Map();
function blipIcon(letter, color) {
  const key = letter + color;
  if (ICONS.has(key)) return ICONS.get(key);
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  g.beginPath();
  g.arc(32, 32, 28, 0, Math.PI * 2);
  g.fillStyle = '#140c22';
  g.fill();
  g.lineWidth = 5;
  g.strokeStyle = color;
  g.stroke();
  g.fillStyle = color;
  if (letter) {
    g.font = '900 32px Inter, system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(letter, 32, 34);
  } else {
    g.beginPath();
    g.arc(32, 32, 10, 0, Math.PI * 2);
    g.fill();
  }
  ICONS.set(key, c);
  return c;
}

export function addBlip(
  game,
  { x, z, letter = '', color = STORY_PINK, label = '', size = 9 },
) {
  const img = blipIcon(letter, color);
  const b = {
    x,
    z,
    kind: 'story',
    label,
    prio: 90,
    draw(g, sx, sy, k = 1) {
      const r = size * k;
      g.drawImage(img, sx - r, sy - r, r * 2, r * 2);
    },
  };
  game.mapBlips = (game.mapBlips || []).concat([b]);
  return b;
}

export function removeBlip(game, b) {
  if (b && Array.isArray(game.mapBlips))
    game.mapBlips = game.mapBlips.filter((q) => q !== b);
}

// The floor under a target that names its height (a roof, a deck, a set floor): the first static surface within
// 0.6 m above to 2.4 m below it (a door hood just over the spot must not catch it), so the ring lies on the roof it
// marks instead of hanging over a lower one
// (story polish, Nov 21). No physics or no hit: the given height.
function surfaceY(game, p) {
  const R = game.RAPIER;
  const Wd = game.world;
  if (!R || !Wd) return p.y;
  try {
    const QF = R.QueryFilterFlags;
    const flags = QF
      ? QF.EXCLUDE_DYNAMIC | QF.EXCLUDE_KINEMATIC | QF.EXCLUDE_SENSORS
      : undefined;
    const ray = new R.Ray(
      { x: p.x, y: p.y + 0.6, z: p.z },
      { x: 0, y: -1, z: 0 },
    );
    const hit = Wd.castRay(ray, 3.0, true, flags);
    const t = hit ? (hit.timeOfImpact ?? hit.toi) : -1;
    // no hit, or the ray started inside something (a wall, a bulkhead): keep the given height
    if (!(t > 0.05)) return p.y;
    return p.y + 0.6 - t;
  } catch (e) {
    return p.y;
  }
}

// ---------------------------------------------------------------- objective waypoint (one at a time)
// target: { x, z } or a function returning one (a moving car, a fleeing man). opts.ring = false skips the ground ring.
export function createObjectiveMarker(game) {
  const W = { target: null, blip: null, ring: null, opts: {}, t: 0 };

  W.set = (target, opts = {}) => {
    W.clear();
    if (!target) return;
    W.target = target;
    W.opts = opts;
    const p = W.pos();
    if (!p) return;
    W.blip = addBlip(game, {
      x: p.x,
      z: p.z,
      color: OBJECTIVE_YELLOW,
      label: opts.label || '',
    });
    if (opts.ring !== false) {
      const at = Number.isFinite(p.y)
        ? { x: p.x, y: surfaceY(game, p), z: p.z }
        : p;
      W.ring = makeMarker(game, at, 0xffd25a, { radius: opts.radius ?? 2.2 });
    }
    // no GPS route to a target a few steps away (an interior set, the next room): the navigator only said
    // "Destination reached" there. A far target, or one the player walks away from, gets its route (update below).
    if (opts.gps !== false && flatDist(p) > GPS_MIN_M)
      game.waypoint = { x: p.x, z: p.z };
  };
  const GPS_MIN_M = 40;
  const flatDist = (p) => {
    const pp = game.player.position;
    return Math.hypot(p.x - pp.x, p.z - pp.z);
  };

  W.pos = () => {
    const t = typeof W.target === 'function' ? W.target() : W.target;
    return t && Number.isFinite(t.x) && Number.isFinite(t.z) ? t : null;
  };

  // moving targets: the blip follows every frame, the map waypoint (route) every 1.5 s
  W.update = (dt) => {
    if (!W.target) return;
    if (typeof W.target !== 'function') {
      // a fixed target set while he stood near it: route once he is far enough away
      W.t += dt;
      if (W.t > 1.5 && W.opts.gps !== false && !game.waypoint) {
        W.t = 0;
        const p = W.pos();
        if (p && flatDist(p) > GPS_MIN_M) game.waypoint = { x: p.x, z: p.z };
      }
      return;
    }
    const p = W.pos();
    if (!p || !W.blip) return;
    W.blip.x = p.x;
    W.blip.z = p.z;
    // a target that names its height (a roof, a deck, an interior floor) moves the ring to it; on the ground the ring
    // follows the terrain when the target has moved on (story polish, Nov 21: the escape's ring floated 1.7 m over
    // the lower roof after the leg changed)
    if (W.ring) {
      let y = W.ring.position.y;
      const moved =
        Math.abs(p.x - W.ring.position.x) + Math.abs(p.z - W.ring.position.z);
      if (Number.isFinite(p.y)) {
        if (moved > 0.5 || Math.abs(p.y + 0.03 - y) > 1.6)
          y = surfaceY(game, p) + 0.03;
      } else if (moved > 1.5) {
        const gy = game.city?.groundHeightAt?.(p.x, p.z);
        if (Number.isFinite(gy)) y = gy + 0.03;
      }
      W.ring.position.set(p.x, y, p.z);
    }
    W.t += dt;
    if (W.t > 1.5 && W.opts.gps !== false) {
      W.t = 0;
      const pp = game.player.position;
      if (Math.hypot(p.x - pp.x, p.z - pp.z) > 30)
        game.waypoint = { x: p.x, z: p.z };
    }
  };

  W.clear = () => {
    removeBlip(game, W.blip);
    removeMarker(game, W.ring);
    if (W.target && game.waypoint) game.waypoint = null;
    W.blip = null;
    W.ring = null;
    W.target = null;
  };
  return W;
}

// ---------------------------------------------------------------- available-mission markers
// story: the game.story object (missions, state, active, startMission). Runs from index.js's updater.
export function createMissionMarkers(game, story) {
  const shown = new Map(); // mission id -> { blip, ring, at }
  let latch = null; // mission id the player is standing in (no restart until he steps out)
  let checkT = 0;

  function startPoint(def) {
    const at = def.start?.at;
    const p = typeof at === 'function' ? at(game) : at;
    return p && Number.isFinite(p.x) && Number.isFinite(p.z) ? p : null;
  }

  function available(def) {
    if (!def.start?.marker) return false;
    // a showcase run (src/story/showcase.js) shows only its own mission: no other marker on the way can start one
    // (the yacht party's pier is also Midnight Tide's start)
    const sc = game.showcase;
    if (sc?.on && sc.mission !== def.id) return false;
    if (story.state.isDone(def.id) && !def.repeatable) return false;
    return story.state.meets(def.requires);
  }

  function show(def) {
    const at = startPoint(def);
    if (!at) return;
    const letter = (def.giver || def.title || '?')
      .trim()
      .charAt(0)
      .toUpperCase();
    const blip = addBlip(game, {
      x: at.x,
      z: at.z,
      letter,
      color: def.color || STORY_PINK,
      label: def.title,
    });
    shown.set(def.id, { def, blip, ring: null, at });
  }

  function hide(id) {
    const m = shown.get(id);
    if (!m) return;
    removeBlip(game, m.blip);
    removeMarker(game, m.ring);
    shown.delete(id);
  }

  // which markers should exist: re-run whenever the state changes or a mission ends
  function refresh() {
    const busy = !!story.active;
    for (const def of story.missions.values()) {
      const want = !busy && available(def);
      if (want && !shown.has(def.id)) show(def);
      else if (!want && shown.has(def.id)) hide(def.id);
    }
  }

  function update(dt) {
    if ((checkT -= dt) > 0) return;
    checkT = 0.2;
    if (story.active || game.ui?.title || game.frontEnd?.active) return;
    const pp = game.player.position;
    for (const [id, m] of shown) {
      // the start spot may move once its set piece has loaded (house anchors): follow it
      const at = startPoint(m.def);
      if (at && (at.x !== m.at.x || at.z !== m.at.z)) moveMarker(m, at);
      const d = Math.hypot(pp.x - m.at.x, pp.z - m.at.z);
      if (d < RING_SHOW_M && !m.ring)
        m.ring = makeMarker(game, m.at, 0xff2e8a, { radius: 2.4 });
      else if (d > RING_SHOW_M + 40 && m.ring) {
        removeMarker(game, m.ring);
        m.ring = null;
      }
      if (latch === id && d > START_R + 3) latch = null;
      if (d < START_R && latch !== id && canStart()) {
        latch = id;
        story.startMission(id, { from: 'marker' });
        return;
      }
    }
  }

  function moveMarker(m, at) {
    m.at = at;
    m.blip.x = at.x;
    m.blip.z = at.z;
    removeMarker(game, m.ring);
    m.ring = null;
  }

  function canStart() {
    const ui = game.ui || {};
    if (ui.paused || ui.dead || ui.arrested || ui.phoneOpen) return false;
    if ((game.wanted?.level || 0) > 0) return false;
    const st = game.player.state;
    return !(st?.inVehicle && Math.abs(st.vehicle?.speedKmh || 0) > 15);
  }

  return {
    refresh,
    update,
    shown,
    latch: (id) => {
      latch = id;
    },
  };
}
