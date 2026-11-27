// Aim assist and lock-on, GTA V style (Nov 20, user: combat must feel skill-based, "you're the person with skill
// determining everything"). Settings > Assists > Aim assist: off / light / strong (the pause menu calls it full).
// The rules are few and always the same, so the player can predict them:
//   - Pressing aim picks ONE target: the living person closest to the crosshair inside a small cone (light 4 deg,
//     strong 9 deg), in range and in plain view; threats (cops, people fighting you) win a near tie. With no one in
//     the cone nothing happens: free aim.
//   - The crosshair eases onto that target's chest (0.14 s light, 0.10 s strong). Never the head: headshots stay the
//     player's skill.
//   - Soft lock: while aim is held the crosshair moves along with the target (60 % of its motion light, 100 % strong);
//     the mouse still moves freely on top. Pulling the crosshair well off the target (3x the cone) drops the lock.
//   - Lock-on (X while aiming): a hard lock on the nearest person to the crosshair within 30 deg, full tracking, the
//     mouse only fine-tunes. X again cycles to the next one by angle; X with no one else, or letting go of aim, drops it.
//   - A lock drops when the target dies, leaves range or goes out of view (a wall between the camera and him).
// The locked target gets a small marker (diamond) on its chest.
import * as THREE from 'three';
import { hitTargets, limbSegments } from '../hitZones.js';

const CONE = { light: 0.07, strong: 0.16 };
const SNAP = { light: 0.14, strong: 0.1 };
const TRACK = { light: 0.6, strong: 1.0 };
const LOCK_CONE = 0.52;
const MAX_RANGE = 90;

function modeOf(game) {
  const m = game.settings?.aimAssist ?? 'light';
  if (m === 'full' || m === 'strong') {
    return 'strong';
  }
  if (m === 'off' || m === false) {
    return 'off';
  }
  return 'light';
}

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export function createAimAssist(game, G) {
  const { camera, world, RAPIER } = game;
  const P = game.player;
  const QF = RAPIER.QueryFilterFlags;
  const STATIC_ONLY =
    QF.EXCLUDE_DYNAMIC | QF.EXCLUDE_KINEMATIC | QF.EXCLUDE_SENSORS;
  const segs = [];
  const _c = new THREE.Vector3();
  const _d = new THREE.Vector3();
  const _f = new THREE.Vector3();
  let lock = null;
  let wasAiming = false;

  const marker = document.createElement('div');
  marker.id = 'aimLockMarker';
  marker.style.cssText =
    'position:fixed;left:0;top:0;width:14px;height:14px;margin:-7px 0 0 -7px;pointer-events:none;' +
    'border:2px solid rgba(255,255,255,.9);transform:rotate(45deg);box-shadow:0 0 3px rgba(0,0,0,.7);' +
    'display:none;z-index:40';
  document.body.appendChild(marker);

  // the chest point the assist aims at (between the upper torso halves), from the live skeleton
  function chestOf(tg, out) {
    limbSegments(tg.char, segs);
    let n = 0;
    out.set(0, 0, 0);
    for (const s of segs) {
      if (s.key === 'torso_upper') {
        out.add(s.a).add(s.b);
        n += 2;
      }
    }
    if (!n) {
      return out.set(tg.pos.x, tg.pos.y + 1.3, tg.pos.z);
    }
    return out.multiplyScalar(1 / n);
  }

  function alive(tg) {
    const o = tg.obj;
    return (
      !!o &&
      !o.dead &&
      o.state !== 'dead' &&
      (o.health ?? 1) > 0 &&
      o.active !== false
    );
  }

  // in plain view from the camera: no static world between the lens and the chest
  function visible(pt) {
    const o = camera.position;
    _d.subVectors(pt, o);
    const L = _d.length();
    if (L < 0.5) {
      return true;
    }
    _d.multiplyScalar(1 / L);
    try {
      const h = world.castRay(
        new RAPIER.Ray(o, _d),
        L - 0.3,
        true,
        STATIC_ONLY,
        undefined,
        undefined,
        undefined,
        game.playerColliderFilter || undefined,
      );
      return !h;
    } catch (e) {
      return true;
    }
  }

  function threat(tg) {
    if (tg.kind === 'cop') {
      return true;
    }
    const s = tg.obj.state;
    return s === 'fight' || s === 'cop' || !!tg.obj.hostile;
  }

  // every candidate in front of the camera: [{ tg, ang, dist, pt }] sorted by score (angle + distance, threats first)
  function candidates(cone, range) {
    camera.getWorldDirection(_f);
    const out = [];
    for (const tg of hitTargets(game, G, P.position, range)) {
      if (!alive(tg) || !tg.char) {
        continue;
      }
      const pt = chestOf(tg, new THREE.Vector3());
      _d.subVectors(pt, camera.position);
      const dist = _d.length();
      if (dist < 0.8 || dist > range) {
        continue;
      }
      const ang = Math.acos(Math.min(1, _d.dot(_f) / dist));
      if (ang > cone || !visible(pt)) {
        continue;
      }
      const score = ang + dist * 0.0015 - (threat(tg) ? 0.03 : 0);
      out.push({ tg, ang, dist, pt, score });
    }
    out.sort((a, b) => a.score - b.score);
    return out;
  }

  // yaw / pitch that make the camera look at a world point (camera looks along -raydir, see main.js updateCamera)
  function anglesTo(pt) {
    _d.subVectors(pt, camera.position).normalize();
    return { yaw: Math.atan2(-_d.x, -_d.z), pitch: Math.asin(-_d.y) };
  }

  function start(c, hard, mode) {
    const a = anglesTo(c.pt);
    lock = {
      tg: c.tg,
      hard,
      snap: SNAP[mode] ?? 0.12,
      track: hard ? 1 : (TRACK[mode] ?? 0.6),
      yaw: a.yaw,
      pitch: a.pitch,
    };
  }

  function drop() {
    lock = null;
  }

  function update(dt, aiming, range, lockPressed) {
    const mode = modeOf(game);
    const reach = Math.min(MAX_RANGE, range || MAX_RANGE);
    if (!aiming) {
      drop();
    } else if (!wasAiming && mode !== 'off') {
      const c = candidates(CONE[mode], reach)[0];
      if (c) {
        start(c, false, mode);
      }
    }
    if (aiming && lockPressed) {
      const list = candidates(LOCK_CONE, reach);
      if (lock?.hard) {
        const i = list.findIndex((c) => c.tg.obj === lock.tg.obj);
        const next = list[i + 1] || null;
        if (next) {
          start(next, true, mode);
        } else {
          drop();
        }
      } else if (list[0]) {
        start(list[0], true, mode === 'off' ? 'light' : mode);
      }
    }
    wasAiming = aiming;
    if (lock) {
      track(dt, mode, reach);
    }
    drawMarker();
  }

  function track(dt, mode, reach) {
    const tg = lock.tg;
    const pt = chestOf(tg, _c);
    const dist = pt.distanceTo(camera.position);
    if (!alive(tg) || dist > reach + 5 || !visible(pt)) {
      drop();
      return;
    }
    const a = anglesTo(pt);
    if (lock.snap > 0) {
      // ease onto the chest: the remaining offset shrinks to zero by the end of the snap time
      const k = Math.min(1, dt / lock.snap);
      game.cameraYaw += wrap(a.yaw - game.cameraYaw) * k;
      game.cameraPitch += (a.pitch - game.cameraPitch) * k;
      lock.snap -= dt;
    } else {
      // carry the crosshair along with the target's motion; the player's own mouse input stays on top
      game.cameraYaw += wrap(a.yaw - lock.yaw) * lock.track;
      game.cameraPitch += (a.pitch - lock.pitch) * lock.track;
      const off = Math.hypot(
        wrap(a.yaw - game.cameraYaw),
        a.pitch - game.cameraPitch,
      );
      const cone = CONE[mode] ?? CONE.light;
      if (!lock.hard && off > Math.max(0.12, cone * 3)) {
        drop();
        return;
      }
    }
    lock.yaw = a.yaw;
    lock.pitch = a.pitch;
  }

  function drawMarker() {
    if (!lock) {
      if (marker.style.display !== 'none') {
        marker.style.display = 'none';
      }
      return;
    }
    const p = chestOf(lock.tg, _c).project(camera);
    if (p.z > 1) {
      marker.style.display = 'none';
      return;
    }
    marker.style.display = 'block';
    marker.style.borderColor = lock.hard
      ? 'rgba(255,90,70,.95)'
      : 'rgba(255,255,255,.85)';
    const x = ((p.x + 1) / 2) * innerWidth;
    const y = ((1 - p.y) / 2) * innerHeight;
    marker.style.left = x.toFixed(1) + 'px';
    marker.style.top = y.toFixed(1) + 'px';
  }

  return {
    update,
    drop,
    get target() {
      return lock ? lock.tg : null;
    },
    get hard() {
      return !!lock?.hard;
    },
    mode: () => modeOf(game),
  };
}
