// Visual recoil of the held gun and the arms (Nov 20, user: "different per weapon class ... a spring-damper, not
// keyframes"). Only the gun and the arms move (gunHold.js solves the arms to the kicked gun); the camera and the
// crosshair do not. Each shot adds velocity to a few springs; every frame the springs pull back to rest:
//   pitch  muzzle up (rad)        back  toward the shoulder (m)   yaw / roll  sideways shake (rad)
//   climb  slow muzzle climb over a burst (rad), bled off once the trigger rests
// Per class (scaled by caliber: the weapon's damage against its class reference):
//   handgun   one sharp snap and return (stiff, well damped)
//   magnum    (revolver, heavy pistol) a big upward kick, a little slower to settle
//   shotgun   a heavy shove into the shoulder (mostly back), soft spring; the pump is the action animation
//   sniper    one large kick with a slow recovery
//   smg/rifle small fast vibration (stiff, under-damped, alternating yaw / roll) that builds over a burst, with climb
const PROFILE = {
  handgun: {
    pitch: 4.2,
    back: 1.1,
    yaw: 0.25,
    roll: 0.6,
    k: 900,
    zeta: 0.78,
    climb: 0,
    ref: 30,
  },
  magnum: {
    pitch: 10,
    back: 1.6,
    yaw: 0.6,
    roll: 1.4,
    k: 420,
    zeta: 0.72,
    climb: 0,
    ref: 70,
  },
  shotgun: {
    pitch: 2.6,
    back: 3.4,
    yaw: 0.4,
    roll: 0.8,
    k: 240,
    zeta: 0.82,
    climb: 0,
    ref: 120,
  },
  sniper: {
    pitch: 7,
    back: 2.6,
    yaw: 0.3,
    roll: 0.6,
    k: 110,
    zeta: 0.92,
    climb: 0,
    ref: 110,
  },
  smg: {
    pitch: 1.1,
    back: 0.55,
    yaw: 0.9,
    roll: 1.4,
    k: 1700,
    zeta: 0.4,
    climb: 0.0055,
    ref: 18,
  },
  rifle: {
    pitch: 1.5,
    back: 0.75,
    yaw: 0.8,
    roll: 1.2,
    k: 1350,
    zeta: 0.45,
    climb: 0.0075,
    ref: 32,
  },
};
const MAGNUM = new Set(['revolver', 'heavypistol']);
const CLIMB_MAX = 0.07;
const CLIMB_RECOVER = 0.35; // rad/s once the trigger has rested for 0.12 s
const SUB = 1 / 240;

export function profileOf(key, w) {
  if (MAGNUM.has(key)) return PROFILE.magnum;
  return PROFILE[w?.cls] || PROFILE.handgun;
}

export function createRecoil() {
  const axes = ['pitch', 'back', 'yaw', 'roll'];
  const x = { pitch: 0, back: 0, yaw: 0, roll: 0 };
  const v = { pitch: 0, back: 0, yaw: 0, roll: 0 };
  let prof = PROFILE.handgun;
  let climb = 0;
  let sinceShot = 9;
  let shotN = 0;
  const pose = { pitch: 0, back: 0, yaw: 0, roll: 0 };

  // one shot: velocity into each spring, sideways alternating so a burst shakes instead of drifting
  function kick(key, w) {
    prof = profileOf(key, w);
    const s = Math.min(1.8, Math.max(0.6, (w?.dmg || prof.ref) / prof.ref));
    const side = shotN % 2 ? 1 : -1;
    shotN++;
    v.pitch += prof.pitch * s;
    v.back += prof.back * s;
    v.yaw += prof.yaw * s * side;
    v.roll += prof.roll * s * -side;
    climb = Math.min(CLIMB_MAX, climb + prof.climb * s);
    sinceShot = 0;
  }

  // damped springs toward rest, small fixed sub-steps (the stiff SMG spring is unstable at frame-sized steps)
  function update(dt) {
    dt = Math.min(0.1, Math.max(0, dt || 0));
    const w0 = Math.sqrt(prof.k);
    const c = 2 * prof.zeta * w0;
    let t = dt;
    while (t > 1e-6) {
      const h = Math.min(SUB, t);
      t -= h;
      for (const a of axes) {
        v[a] += (-prof.k * x[a] - c * v[a]) * h;
        x[a] += v[a] * h;
      }
    }
    sinceShot += dt;
    if (sinceShot > 0.12) {
      climb = Math.max(0, climb - CLIMB_RECOVER * dt);
      if (sinceShot > 0.4) shotN = 0;
    }
    pose.pitch = x.pitch + climb;
    pose.back = Math.max(-0.01, x.back);
    pose.yaw = x.yaw;
    pose.roll = x.roll;
    return pose;
  }

  function reset() {
    for (const a of axes) {
      x[a] = 0;
      v[a] = 0;
    }
    climb = 0;
  }

  return { kick, update, reset, pose };
}
