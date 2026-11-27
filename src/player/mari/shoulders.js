// Southline — Mari's shoulder correctives, driven by each upper arm's direction every frame.
//
// Nov 20 build (tools/v2/player/rebind_armsdown.py + raised_corrective.py): her skin is bound in her own arms-down
// scan pose, so hanging / walking / running arms sit on the bind. Lifting an arm far from it (aiming, arms out)
// would balloon the back of the shoulder, so the build stores the old T-pose-bound shape there as morph targets:
// 'armUpSideL/R' (arm out to the side) and 'armUpFwdL/R' (arm forward, aiming). Each blends in by the upper arm's
// elevation (smooth ramp from ELEV_0 to ELEV_1 degrees above hanging, no pop) and is split between side and forward
// by the arm's horizontal direction.
//
// Older builds (T-pose bind, corrective.py) carry 'armDownL/R' instead: blended in as the arm hangs near the
// calibration direction (meta.corrective). Either set is picked up from the mesh's morph targets.
import * as THREE from 'three';

const FULL = Math.cos(THREE.MathUtils.degToRad(14));
const NONE = Math.cos(THREE.MathUtils.degToRad(60));
// Nov 21: 30 -> 80 left a pistol's support arm (~45 deg up) at 22 % of its shape and the rifle arms at ~40 % (torn
// flaps under the arm); the aim keys are made for those poses, so they are fully on by 42 deg. A walking arm swings
// to ~25 - 30 deg, where the relaxed-hang key still holds.
const ELEV_0 = 24;
const ELEV_1 = 42;
// the relaxed-hang shape fades out from this arm elevation (degrees) over 20 degrees
const HANG_OFF = 30;

const smooth = (t) => t * t * (3 - 2 * t);

export function createShoulderCorrective({ model, mesh, meta }) {
  const dict = mesh?.morphTargetDictionary;
  if (!dict) return null;
  // raised-arm keys and the upper-arm direction (out, forward, up) each was made for (meta.raised)
  const dirs = meta?.raised && !Array.isArray(meta.raised) ? meta.raised : null;
  const raised = !!dirs && Object.keys(dirs).some((k) => dict[k] !== undefined);
  // relaxed-hang keys: on between the scan's arm angle and the relaxed stance's, off again as the arm rises
  const hang = meta?.hang || null;
  const lowered = dict.armDownL !== undefined && meta?.corrective;
  if (!raised && !lowered) return null;
  const bone = (n) =>
    model.getObjectByName('mixamorig' + n) ||
    model.getObjectByName('mixamorig:' + n);
  const cal = meta?.corrective;
  const sides = [
    { s: 'Left', k: 'L', out: 1 },
    { s: 'Right', k: 'R', out: -1 },
  ]
    .map((o) => ({
      ...o,
      arm: bone(o.s + 'Arm'),
      fore: bone(o.s + 'ForeArm'),
      cal: lowered ? new THREE.Vector3(...cal[o.k]) : null,
      down: dict['armDown' + o.k],
      hang:
        hang && dict['armHang' + o.k] !== undefined
          ? { i: dict['armHang' + o.k], e: hang[o.k] }
          : null,
      keys: dirs
        ? Object.keys(dirs)
            .filter((k) => k.endsWith(o.k) && dict[k] !== undefined)
            .map((k) => ({ i: dict[k], d: dirs[k], w: 0 }))
        : [],
    }))
    .filter((o) => o.arm && o.fore);
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const line = new THREE.Vector3(1, 0, 0);
  const inf = mesh.morphTargetInfluences;

  return {
    // after every bone edit of the frame (clips, relaxed stance, IK, the weapon aim pose): called right before the
    // mesh draws (onBeforeRender), since the aim pose is applied after the character's own update
    update() {
      model.getWorldQuaternion(q).invert();
      if (raised && sides.length === 2) {
        sides[0].arm.getWorldPosition(line);
        line.sub(sides[1].arm.getWorldPosition(a)).normalize();
      }
      for (const o of sides) {
        o.arm.getWorldPosition(a);
        o.fore.getWorldPosition(b);
        // upper-arm direction in the model frame (+Y up, +Z forward, +X her left)
        const d = b.sub(a).applyQuaternion(q).normalize();
        if (raised) {
          // world frame: elevation from straight down; forward vs out to the side from the shoulder line
          const dw = b
            .copy(o.fore.getWorldPosition(b))
            .sub(o.arm.getWorldPosition(a))
            .normalize();
          const up = THREE.MathUtils.clamp(dw.y, -1, 1);
          const elev = THREE.MathUtils.radToDeg(Math.acos(-up));
          const t = smooth(
            THREE.MathUtils.clamp((elev - ELEV_0) / (ELEV_1 - ELEV_0), 0, 1),
          );
          const out = dw.dot(line) * o.out;
          const fwd = Math.sqrt(Math.max(0, 1 - up * up - out * out));
          // each key by how close the arm is to the direction it was made for (sharp, normalized)
          let sum = 0;
          for (const k of o.keys) {
            const c = Math.max(0, out * k.d[0] + fwd * k.d[1] + up * k.d[2]);
            k.w = c ** 8;
            sum += k.w;
          }
          for (const k of o.keys) inf[k.i] = sum > 1e-6 ? (t * k.w) / sum : 0;
          if (o.hang) {
            const [e0, e1] = o.hang.e;
            const on = smooth(
              THREE.MathUtils.clamp((elev - e0) / Math.max(1, e1 - e0), 0, 1),
            );
            const off = smooth(
              THREE.MathUtils.clamp((elev - HANG_OFF) / 20, 0, 1),
            );
            inf[o.hang.i] = on * (1 - off);
          }
        } else {
          const t = THREE.MathUtils.clamp(
            (d.dot(o.cal) - NONE) / (FULL - NONE),
            0,
            1,
          );
          inf[o.down] = smooth(t);
        }
      }
    },
  };
}
