// Southline — soft-tissue secondary motion core (chest, glutes, ponytail), shared by Mari (./mari/jiggle.js) and the
// women among the people (../npc/people/jiggle.js). Nov 20 rework of the Nov 19 springs.
//
// Model: each region is a virtual helper bone, a point mass on a damped spring (spring-damper, semi-implicit Euler),
// anchored to a real bone of the rig: the chest to Spine2 (ribcage), the glutes to Hips (pelvis), the ponytail to Head.
// The springs are driven by the acceleration of their anchor point, sampled a little in front of / behind the bone in
// the character's own frame, so a spine twist or a pelvis roll moves the tissue as well as a bob of the root. The
// Tripo rigs have no helper bones for these regions (adding real bones means rebuilding every person), so the helper's
// offset is applied in the vertex shader: a painted weight per vertex (aJiggle / aJig) times the region's offset.
//
// Tuning (AAA-subtle, never exaggerated): 2 - 3.5 Hz, damping ratio about 0.3 (one small overshoot, settled in about
// half a second), offsets capped at 1 - 2 cm, the slow part of the acceleration removed (no sag in a long fall or a
// steady turn). A per-character `strength` scales the push (0 = off). Hits add a velocity kick.
// Off past SOFT_DIST from the camera (springs reset), '?jiggle=0' off everywhere. No allocations per frame.
import * as THREE from 'three';

export const SOFT_ON = !(
  typeof location !== 'undefined' && /[?&]jiggle=0\b/.test(location.search)
);
export const SOFT_DIST = 30;

// per region: anchor bone (Mixamo name without prefix), anchor offset along the character's forward axis (m),
// natural frequency (Hz), damping ratio, gain (s^2: offset per m/s^2 of push), max offset (m), hit kick share
export const REGIONS = {
  // user (Nov 20): looser and bouncier, a visible bounce on jumps, landings and hits, less wobble while running
  // user (Nov 22): "a little too slow, make it more quick and bouncy": stiffness x1.8 (frequency x1.35), damping a
  // little lower (one clear overshoot, settled in about half a second). Static offset and caps are unchanged.
  // user (Nov 25): "they just quickly stretch down and then go back, they need a bit of jiggle": a softer, wetter
  // settle: a little lower frequency, much less damping (three or four visible wobbles after a jump or a landing),
  // a little more room, and the cap is a stiff soft wall that bounces back (it used to clamp and kill the motion)
  chest: {
    bone: 'Spine2',
    fwd: 0.11,
    hz: 2.7,
    zeta: 0.1,
    gain: 0.00095,
    max: 0.038,
    kick: 1.3,
  },
  glutes: {
    bone: 'Hips',
    fwd: -0.1,
    hz: 3.1,
    zeta: 0.17,
    gain: 0.0008,
    max: 0.025,
    kick: 1,
  },
  hair: {
    bone: 'Head',
    fwd: -0.1,
    hz: 2.1,
    zeta: 0.28,
    gain: 0.004,
    max: 0.06,
    kick: 1.6,
  },
};
// the soft wall at the cap: times the region's own stiffness
const WALL_K = 12;
// how much each axis of the push (character frame) moves tissue: the vertical bob most, the side sway least
const AXIS_SIDE = 0.25;
const AXIS_UP = 1;
const AXIS_FWD = 0.35;
// the acceleration minus its slow average (time constant, s): bounces, landings and stops, no constant offset
const HP_S = 0.22;
// push (m/s^2) past which the response is compressed
const PUSH_SOFT = 16;
// steady rhythm (running, walking) vs sudden jolts: the push is scaled by how far it rises above its own slow
// envelope, so a run's repeating steps answer softly and a landing, jump or hit answers strongly
const ENV_S = 0.6;
const RHYTHM_GAIN = 0.4;
const JOLT_GAIN = 1.7;
// the springs run in fixed substeps of SUB_DT s (frame-rate independent: a slow frame is not slow motion), and a
// frame longer than DT_MAX s is cut to DT_MAX (a hitch is not a jolt)
const SUB_DT = 1 / 120;
const DT_MAX = 0.1;
// low-pass rate on the sampled acceleration (1/s): higher answers sooner (Nov 22: 14 -> 24, quicker reaction)
const ACC_RATE = 24;
// clamp on the sampled acceleration (teleports, seat snaps, ragdoll pops), m/s^2
const ACC_MAX = 120;
// hit kick: m/s per point of damage, capped
const HIT_KICK = 0.08;
const HIT_MAX = 0.8;

const _p = new THREE.Vector3();
const _f = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _qi = new THREE.Quaternion();

function findBone(root, name) {
  return (
    root.getObjectByName('mixamorig' + name) ||
    root.getObjectByName('mixamorig:' + name) ||
    root.getObjectByName(name)
  );
}

/**
 * root: the character root (its world rotation is the character frame), names: region keys in shader order,
 * strength: per-character scale (0..1.5). Returns the spring set; call step(dt) each frame it is near, reset() when not.
 */
export function createSoftSprings(root, names, strength = 1) {
  const regions = names.map((n) => {
    const r = REGIONS[n];
    const w = 2 * Math.PI * r.hz;
    return {
      ...r,
      name: n,
      anchor: findBone(root, r.bone),
      k: w * w,
      c: 2 * r.zeta * w,
      x: new THREE.Vector3(),
      v: new THREE.Vector3(),
      p0: new THREE.Vector3(),
      vel: new THREE.Vector3(),
      acc: new THREE.Vector3(),
      slow: new THREE.Vector3(),
      env: 0,
      // per-character, per-region scale (size x clothing, ../npc/people/softFactors.js) and its base cap
      s: 1,
      max0: r.max,
    };
  });
  const S = {
    regions,
    strength,
    has: false,
    // this frame's offset per region in cm (tests, frame strips)
    peak: new Array(names.length).fill(0),
  };

  // the anchor point of a region in world space: its bone, shifted along the character's forward axis
  function anchorPoint(r, out) {
    r.anchor.getWorldPosition(out);
    _f.set(0, 0, r.fwd).applyQuaternion(_q);
    return out.add(_f);
  }

  // per-region tuning for this character: scale on the push and the cap (size x clothing), frequency scale
  S.setRegion = (name, scale, hzMul = 1) => {
    const r = regions.find((x) => x.name === name);
    if (!r) return;
    const w = 2 * Math.PI * REGIONS[name].hz * hzMul;
    r.s = scale;
    r.k = w * w;
    r.c = 2 * r.zeta * w;
    r.max = r.max0 * Math.min(1.4, Math.max(0.6, scale));
  };

  S.reset = () => {
    for (const r of regions) {
      r.x.set(0, 0, 0);
      r.v.set(0, 0, 0);
    }
    S.peak.fill(0);
    S.has = false;
  };

  // a hit from world point `from` (optional, {x, z}): tissue is thrown away from it, then settles
  S.kick = (damage, from, at) => {
    if (!S.has || !S.strength) return;
    root.getWorldQuaternion(_q);
    if (from && Number.isFinite(from.x) && at)
      _f.set(at.x - from.x, 0, at.z - from.z);
    else _f.set(0, 0, 0);
    if (_f.lengthSq() < 1e-4) _f.set(0, 0, -1).applyQuaternion(_q);
    _f.y = 0;
    _f.normalize();
    _f.y = 0.35;
    const v = Math.min(HIT_MAX, HIT_KICK * (damage || 6)) * S.strength;
    for (const r of regions) r.v.addScaledVector(_f, v * r.kick * r.s);
  };

  S.step = (dt) => {
    if (dt <= 0) return;
    dt = Math.min(dt, DT_MAX);
    const steps = Math.max(1, Math.ceil(dt / SUB_DT - 1e-6));
    const h = dt / steps;
    root.getWorldQuaternion(_q);
    _qi.copy(_q).invert();
    const first = !S.has;
    S.has = true;
    for (let i = 0; i < regions.length; i++) {
      const r = regions[i];
      if (!r.anchor) continue;
      anchorPoint(r, _p);
      // first frame, or a teleport / seat snap (more than 1.5 m in one step): restart from rest
      if (first || _p.distanceToSquared(r.p0) > 2.25) {
        r.p0.copy(_p);
        r.vel.set(0, 0, 0);
        r.acc.set(0, 0, 0);
        r.slow.set(0, 0, 0);
        r.env = 0;
        continue;
      }
      // anchor velocity / acceleration (lightly low-passed: the clips' own frame steps are not jolts)
      _f.copy(_p).sub(r.p0).divideScalar(dt);
      r.p0.copy(_p);
      const nvx = _f.x;
      const nvy = _f.y;
      const nvz = _f.z;
      _f.sub(r.vel).divideScalar(dt);
      r.vel.set(nvx, nvy, nvz);
      if (_f.length() > ACC_MAX) _f.setLength(ACC_MAX);
      r.acc.lerp(_f, 1 - Math.exp(-dt * ACC_RATE));
      r.slow.lerp(r.acc, 1 - Math.exp(-dt / HP_S));
      // the push: fast part of the acceleration, axis-weighted in the character's frame
      _f.copy(r.acc).sub(r.slow).applyQuaternion(_qi);
      _f.x *= AXIS_SIDE;
      _f.y *= AXIS_UP;
      _f.z *= AXIS_FWD;
      _f.applyQuaternion(_q);
      // big jolts (jump take-off, landing, a fall) grow only logarithmically past PUSH_SOFT: tissue still answers a
      // landing, but never slams into the offset cap and sticks there for frames
      const push = _f.length();
      // rhythm vs jolt: compare with the slow envelope of the push
      const rise = Math.min(1, Math.max(0, (push - 1.3 * r.env) / (r.env + 6)));
      r.env += (push - r.env) * (1 - Math.exp(-dt / ENV_S));
      _f.multiplyScalar(RHYTHM_GAIN + JOLT_GAIN * rise);
      const pushed = _f.length();
      if (pushed > PUSH_SOFT)
        _f.multiplyScalar(
          (PUSH_SOFT * (1 + Math.log(pushed / PUSH_SOFT))) / pushed,
        );
      // tissue lags behind the body: pushed against the acceleration, pulled back by the spring, damped
      const g = -r.gain * r.k * S.strength * r.s;
      for (let n = 0; n < steps; n++) {
        r.v.x += (g * _f.x - r.k * r.x.x - r.c * r.v.x) * h;
        r.v.y += (g * _f.y - r.k * r.x.y - r.c * r.v.y) * h;
        r.v.z += (g * _f.z - r.k * r.x.z - r.c * r.v.z) * h;
        r.x.addScaledVector(r.v, h);
        // past the cap: a stiff spring on the excess pushes it back (the motion bounces off the cap instead of
        // stopping dead on it), and a hard stop at 1.35 times the cap
        const len = r.x.length();
        if (len > r.max) {
          const over = len - r.max;
          const k = (r.k * WALL_K * over) / len;
          r.v.x -= r.x.x * k * h;
          r.v.y -= r.x.y * k * h;
          r.v.z -= r.x.z * k * h;
          if (len > r.max * 1.35) {
            r.x.setLength(r.max * 1.35);
          }
        }
      }
      S.peak[i] = r.x.length() * 100;
    }
  };

  // the offsets into shader uniforms (Vector3 values), in the skinned mesh's local frame
  const _m3 = new THREE.Matrix3();
  S.writeUniforms = (mesh, uniforms) => {
    _m3.setFromMatrix4(mesh.matrixWorld).invert();
    for (let i = 0; i < regions.length; i++)
      uniforms[i].value.copy(regions[i].x).applyMatrix3(_m3);
  };
  return S;
}
