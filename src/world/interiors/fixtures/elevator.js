// Elevator built from the user's library models (Models/Elevators, tools/v2/library/build_libswap.sh):
//   story/elevator_frame.glb  Elevator 1, black door frame with its two sliding doors (nodes cube_4, l, r)
//   story/elevator_panel.glb  Elevator 2, the brushed-steel call / floor button strip
//   story/elevator_cab.glb    Elevator 4, the wood-paneled cab with its inside button panel (front wall and doors left out)
// The cab stands in an elevator core boxed out of the room's back wall (the lot ends at the back wall, so nothing may stick
// out behind it). The doors slide open while the player or a guest is close; the cab can be walked into.
import * as THREE from 'three';
import { modelParts, modelBox } from '../kit/models.js';
import { addLight } from '../lighting.js';

// cab model frame (tools/v2/library/build_libswap.sh, SCALE 0.7): the door opening is centered 0.6125 m right of the model
// center, the front face at z = +0.932, back at z = -0.932
const CAB_DOOR_X = 0.6125;
const FRAME_DEPTH = 0.11; // the frame's half depth: its back face sits on the cab's front
const OPEN_R = 2.6; // actors closer than this (to the door center) hold the doors open
const SLIDE_S = 0.9; // seconds for a full open / close

export const hasElevatorModels = () =>
  !!(
    modelParts('elevator_frame') &&
    modelParts('elevator_cab') &&
    modelParts('elevator_panel')
  );

// One elevator against the back wall z = zBack of the current G frame, in the room x range [x0, x1], tight against the
// side wall on `side` (-1: x0, +1: x1). wallMat clads the core, ceilY tops it. flat: no core (narrow rooms). Returns false
// while a model is missing.
export function libElevator(
  ctx,
  { x0, x1, zBack, side, ceilY, wallMat, flat },
) {
  if (!hasElevatorModels()) return false;
  const { G, M } = ctx;
  const cabBox = modelBox('elevator_cab');
  const cabHalfD = (cabBox.max.z - cabBox.min.z) / 2;
  const cabL = -cabBox.min.x + CAB_DOOR_X; // cab extent left of the door center
  const cabR = cabBox.max.x - CAB_DOOR_X; // and right of it
  const zw = zBack + 0.03 + cabHalfD * 2 + FRAME_DEPTH; // the core's front face (frame center plane)
  // the door center: the cab tight against the side wall
  const xd = side > 0 ? x1 - cabR - 0.05 : x0 + cabL + 0.05;
  const cx0 = side > 0 ? xd - cabL - 0.05 : x0;
  const cx1 = side > 0 ? x1 : xd + cabR + 0.05;
  const place = (name, x, y, z, skip) => {
    const m = new THREE.Matrix4().makeTranslation(x, y, z);
    for (const p of modelParts(name)) {
      if (skip && skip.test(p.name || '')) continue;
      G.add(M.adopt(p.material), p.geometry, m);
    }
  };
  // a room too narrow for the core: the frame with its doors shut and the call panel, flat on the back wall
  if (flat) {
    const fx = side > 0 ? x1 - 1.1 : x0 + 1.1;
    place('elevator_frame', fx, 0, zBack + FRAME_DEPTH);
    if (
      typeof location !== 'undefined' &&
      /[?&]libtrace=1\b/.test(location.search)
    )
      (globalThis.__libPlaced ||= []).push({
        n: 'elevator_frame',
        p: G.local(fx, 0, zBack, new THREE.Vector3()).toArray(),
        yaw: G.yaw(),
      });
    place('elevator_panel', fx - side * 1.15, 0.95, zBack + 0.02);
    ctx.solid(fx - 0.9, 0, zBack, fx + 0.9, 2.2, zBack + 0.22, { occ: false });
    return true;
  }
  // cab, its front on the frame's back face
  place('elevator_cab', xd - CAB_DOOR_X, 0, zw - FRAME_DEPTH - cabHalfD);
  // frame (the doors are separate moving parts)
  place('elevator_frame', xd, 0, zw, /^(l|r)$/);
  // core cladding: the front wall around the frame (deep enough to hide the open doors), above it, and the room-side wall
  const zf0 = zw - FRAME_DEPTH;
  const zf1 = zw + 0.07;
  const zc = (zf0 + zf1) / 2;
  const dz = zf1 - zf0;
  const wallPiece = (a, b, y0, y1, z, d) => {
    if (b - a < 0.02 || y1 - y0 < 0.02) return;
    G.box(wallMat, (a + b) / 2, (y0 + y1) / 2, z, b - a, y1 - y0, d);
  };
  wallPiece(cx0, xd - 0.9, 0, ceilY, zc, dz);
  wallPiece(xd + 0.9, cx1, 0, ceilY, zc, dz);
  wallPiece(xd - 0.9, xd + 0.9, 2.2, ceilY, zc, dz);
  const sx = side > 0 ? cx0 : cx1;
  G.box(
    wallMat,
    sx - side * 0.05,
    ceilY / 2,
    (zBack + zf0) / 2,
    0.1,
    ceilY,
    zf0 - zBack,
  );
  // call panel beside the frame, on the room side
  const px = side > 0 ? xd - 1.15 : xd + 1.15;
  place('elevator_panel', px, 0.95, zf1 + 0.02);
  // colliders: the core walls and the cab's inside walls (the doorway stays open: the doors only close with nobody near)
  const cz0 = zBack + 0.03;
  const cz1 = zf0;
  const solid = (a, y0, b, c, y1, d) => ctx.solid(a, y0, b, c, y1, d);
  solid(cx0, 0, zf0, xd - 0.68, ceilY, zf1);
  solid(xd + 0.68, 0, zf0, cx1, ceilY, zf1);
  solid(sx - side * 0.1, 0, zBack, sx, ceilY, zf0);
  const ix0 = xd - cabL;
  const ix1 = xd + cabR;
  solid(ix0, 0, cz0, ix1, 2.3, cz0 + 0.08);
  solid(ix0, 0, cz0, ix0 + 0.08, 2.3, cz1);
  solid(ix1 - 0.08, 0, cz0, ix1, 2.3, cz1);
  // cab light (the model's ceiling panel glows; this lights the walls)
  addLight(ctx, {
    p: [xd - cabL / 2 + cabR / 2, 2.0, (cz0 + cz1) / 2],
    c: [0.55, 0.47, 0.36],
    ch: 1,
    type: 'omni',
    noPool: true,
  });
  // doors: Elevator 1's own leaves, sliding apart into the core wall
  const doorPart = (n) =>
    ctx.dynHere(xd, 0, zw, 0, (LG) => {
      for (const p of modelParts('elevator_frame'))
        if (p.name === n) LG.add(M.adopt(p.material), p.geometry);
    });
  const dl = doorPart('l');
  const dr = doorPart('r');
  const baseL = dl.position.clone();
  const baseR = dr.position.clone();
  const along = new THREE.Vector3(1, 0, 0).applyAxisAngle(
    new THREE.Vector3(0, 1, 0),
    dl.rotation.y,
  );
  const door = G.local(xd, 0, zw, new THREE.Vector3());
  if (
    typeof location !== 'undefined' &&
    /[?&]libtrace=1\b/.test(location.search)
  )
    (globalThis.__elevPlaced ||= []).push({
      p: door.toArray(),
      yaw: G.yaw(),
      anim: () => open,
    });
  let open = 0;
  ctx.anim.push((dt, t, store) => {
    let near = false;
    for (const a of store.actorsNow || []) {
      if ((a.x - door.x) ** 2 + (a.z - door.z) ** 2 < OPEN_R * OPEN_R) {
        near = true;
        break;
      }
    }
    const goal = near ? 1 : 0;
    if (open === goal) return;
    open = THREE.MathUtils.clamp(
      open + (goal > open ? dt : -dt) / SLIDE_S,
      0,
      1,
    );
    const e = open * open * (3 - 2 * open);
    dl.position.copy(baseL).addScaledVector(along, -0.64 * e);
    dr.position.copy(baseR).addScaledVector(along, 0.7 * e);
    dl.updateMatrix();
    dr.updateMatrix();
  });
  return true;
}
