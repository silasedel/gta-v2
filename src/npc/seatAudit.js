// Seat-fit audit (tools only: tools/v2/player/seatfit.mjs imports it into the page; the game never loads it).
// Measures one seated character against the vehicle it sits in, in the vehicle's own frame (shell / boat mesh space):
//   crown     clearance from the top of the head to the headliner straight above it (rays start at the chest, so a
//             head already through the roof still finds the headliner under it); negative = head through the roof
//   headBack  gap from the back of the head to the headrest / backrest behind it; negative = head in the headrest
//   backGap   the same for the upper back (shoulder blades) against the backrest
//   roll      side tilt of the pelvis and of the spine relative to the seat frame (deg); a level sitter is ~0
//   pitchErr  how far the pelvis is pitched relative to the seat frame beyond a normal seated pelvis (deg)
//   hands     distance of each palm to its control (wheel rim, grip), meters; null = no control for this seat
import * as THREE from 'three';

const V = () => new THREE.Vector3();

function isPerson(o) {
  for (let p = o; p; p = p.parent) {
    if (p.name && /^(npc-|character-)/.test(p.name)) return true;
  }
  return false;
}

function vehicleMeshes(shell, chars) {
  const roots = new Set(chars.map((c) => c.root));
  const out = [];
  shell.traverse((m) => {
    if (!m.isMesh || m.isSkinnedMesh || m.visible === false) return;
    for (let p = m; p; p = p.parent) {
      if (roots.has(p)) return;
    }
    if (isPerson(m)) return;
    out.push(m);
  });
  return out;
}

function withDoubleSided(meshes, fn) {
  const sides = [];
  for (const m of meshes) {
    for (const mt of Array.isArray(m.material) ? m.material : [m.material]) {
      if (mt && mt.side !== THREE.DoubleSide) {
        sides.push([mt, mt.side]);
        mt.side = THREE.DoubleSide;
      }
    }
  }
  try {
    return fn();
  } finally {
    for (const [mt, sd] of sides) mt.side = sd;
  }
}

/** distance from point p to a circle (center c, radius r, plane normal n) */
function distToRim(p, c, r, n) {
  const d = V().copy(p).sub(c);
  const along = d.dot(n);
  const inPlane = V().copy(d).addScaledVector(n, -along);
  const radial = inPlane.length() - r;
  return Math.hypot(radial, along);
}

/** audit every character in `chars` seated in `shell`; returns one record per seated character */
export function auditSeats(shell, chars) {
  shell.updateWorldMatrix(true, true);
  const meshes = vehicleMeshes(shell, chars);
  const rc = new THREE.Raycaster();
  const inv = new THREE.Matrix4().copy(shell.matrixWorld).invert();
  const toL = (w) => V().copy(w).applyMatrix4(inv);
  const up = V().setFromMatrixColumn(shell.matrixWorld, 1).normalize();
  const out = [];
  withDoubleSided(meshes, () => {
    for (const c of chars) {
      const S = c._seat;
      if (!S) continue;
      const A = S.anchor;
      const bw = (n) => c.getBone?.(n)?.getWorldPosition(V()) || null;
      const head = bw('Head');
      const neck = bw('Neck');
      const sp2 = bw('Spine2');
      const hips = bw('Hips');
      const lu = bw('LeftUpLeg');
      const ru = bw('RightUpLeg');
      if (!head || !neck || !sp2 || !lu || !ru) continue;
      const scale = S.scale || 1;
      // seat frame (world)
      const yaw = A.yaw || 0;
      const fwd = V().setFromMatrixColumn(shell.matrixWorld, 2).normalize();
      const left = V().setFromMatrixColumn(shell.matrixWorld, 0).normalize();
      if (yaw) {
        const q = new THREE.Quaternion().setFromAxisAngle(up, yaw);
        fwd.applyQuaternion(q);
        left.applyQuaternion(q);
      }
      const rec = {
        seat: A.id,
        who: c.isNico ? 'nico' : c.personMeta?.name || 'npc',
        h: +(c.archetype?.height || c.personMeta?.height || 1.78).toFixed(2),
        open: !!S.open,
      };
      // crown: 0.2 m past the head joint along the neck -> head line (the solver's crown)
      const crown = V()
        .copy(head)
        .addScaledVector(V().copy(head).sub(neck).normalize(), 0.2 * scale);
      // straight up from the chest: the first surface is the headliner (or nothing: open top)
      rc.set(sp2, up);
      rc.near = 0;
      rc.far = 2.2;
      const hu = rc.intersectObjects(meshes, false)[0];
      rec.crown = hu ? +(toL(hu.point).y - toL(crown).y).toFixed(3) : null;
      // back of the head / upper back: rays from 0.45 m in front, going back along the seat axis
      // (from 0.3 m in front of the joint; a hit more than 0.2 m in front of the joint is the steering wheel or the
      // dash between, not the seat: skipped)
      const back = (p, radius) => {
        const o = V().copy(p).addScaledVector(fwd, 0.3);
        rc.set(o, V().copy(fwd).negate());
        rc.near = 0;
        rc.far = 1.2;
        const h = rc
          .intersectObjects(meshes, false)
          .find((i) => i.distance > 0.1);
        if (!h) return null;
        return +(h.distance - 0.3 - radius).toFixed(3);
      };
      // head ~ 0.1 m radius behind the head joint; upper back ~ 0.1 m behind Spine2
      rec.headBack = back(
        V()
          .copy(head)
          .addScaledVector(up, 0.06 * scale),
        0.1 * scale,
      );
      rec.backGap = back(sp2, 0.11 * scale);
      // roll: pelvis left-right axis against the seat's horizontal plane, spine side lean
      const hipAx = V().copy(lu).sub(ru).normalize();
      rec.roll = +(
        (Math.asin(THREE.MathUtils.clamp(hipAx.dot(up), -1, 1)) * 180) /
        Math.PI
      ).toFixed(1);
      const spine = V()
        .copy(neck)
        .sub(V().addVectors(lu, ru).multiplyScalar(0.5))
        .normalize();
      rec.lean = +(
        (Math.asin(THREE.MathUtils.clamp(spine.dot(left), -1, 1)) * 180) /
        Math.PI
      ).toFixed(1);
      rec.recline = +(
        (Math.atan2(-spine.dot(fwd), spine.dot(up)) * 180) /
        Math.PI
      ).toFixed(1);
      // side lean against the WORLD's vertical (boats: the torso should stay near upright while the hull rolls)
      const wLeft = V().copy(left).setY(0).normalize();
      rec.worldLean = +(
        (Math.asin(THREE.MathUtils.clamp(spine.dot(wLeft), -1, 1)) * 180) /
        Math.PI
      ).toFixed(1);
      rec.boat = !!S.worldUpright;
      // hip height above the cushion target (the solver's H-point)
      const hipMid = V().addVectors(lu, ru).multiplyScalar(0.5);
      const hipT = (S.hip || A.hip).clone();
      rec.hipDY = +(toL(hipMid).y - hipT.y).toFixed(3);
      // hip joints above the probed cushion (~0.1 normal; < 0.02 = sunk through the cushion)
      const cy = S.probe?.cushionY;
      rec.cushGap = Number.isFinite(cy)
        ? +(toL(hipMid).y - cy).toFixed(3)
        : null;
      rec.interior = !!(
        S.probe &&
        (Number.isFinite(cy) || S.probe.back?.length)
      );
      rec.wheelEst = !!A.wheelEst;
      void hips;
      // hands
      const palm = (s) => {
        const h = c.getBone?.(s + 'HandMiddle1') || c.getBone?.(s + 'Hand');
        return h ? h.getWorldPosition(V()) : null;
      };
      rec.hands = null;
      if (A.grips?.length) {
        rec.hands = {};
        for (const g of A.grips) {
          const p = palm(g.side);
          const gw = V().copy(g.p).applyMatrix4(shell.matrixWorld);
          if (p) rec.hands[g.side[0]] = +p.distanceTo(gw).toFixed(3);
        }
      } else if (S.role === 'driver' && A.wheel) {
        const W = A.wheel;
        const cw = V().copy(W.c).applyMatrix4(shell.matrixWorld);
        const tilt = W.tilt ?? 0.38;
        const n = V()
          .copy(up)
          .multiplyScalar(Math.sin(tilt))
          .addScaledVector(fwd, -Math.cos(tilt))
          .normalize();
        rec.hands = {};
        for (const s of ['Left', 'Right']) {
          const p = palm(s);
          if (p) rec.hands[s[0]] = +distToRim(p, cw, W.r ?? 0.19, n).toFixed(3);
        }
      }
      rec.fit = {
        sink: +(S.sink || 0).toFixed(3),
        extra: +(S.extraRecline || 0).toFixed(1),
        chin: +(S.chin || 0).toFixed(1),
        slide: +(S.slide || 0).toFixed(3),
      };
      out.push(rec);
    }
  });
  return out;
}

/** the reasons a record fails (empty = pass) */
export function seatFails(r) {
  const why = [];
  if (!r.open && r.crown !== null && r.crown < 0.03)
    why.push('crown ' + Math.round(r.crown * 100) + 'cm');
  if (r.headBack !== null && r.headBack < -0.03)
    why.push('head in rest ' + Math.round(-r.headBack * 100) + 'cm');
  if (r.backGap !== null && r.backGap < -0.05)
    why.push('back in seat ' + Math.round(-r.backGap * 100) + 'cm');
  if (r.cushGap !== null && r.cushGap !== undefined && r.cushGap < -0.03)
    why.push('hips in cushion ' + Math.round(-r.cushGap * 100) + 'cm');
  if (Math.abs(r.roll) > 5) why.push('roll ' + r.roll);
  if (r.boat) {
    if (Math.abs(r.worldLean) > 6) why.push('world lean ' + r.worldLean);
  } else if (Math.abs(r.lean) > 6) why.push('lean ' + r.lean);
  if (r.hands) {
    for (const [k, d] of Object.entries(r.hands))
      if (d > 0.08) why.push(k + 'hand ' + Math.round(d * 100) + 'cm');
  }
  return why;
}
