// Per-car body denting. Geometry is shared per car type, so we clone on first dent.
// Nov 21 (QA: repeated crashes grew tall spikes above the roof): the dent is computed in the car shell's frame (the frame the
// impact point comes in; a library car's paint mesh sits under its own node transform), each vertex keeps its rest position
// and its total offset from it is capped (MAX_OFFSET, and at most MAX_UP upward), and the falloff is a smooth cosine bell,
// so many hits crumple a panel instead of stacking into spikes.
import * as THREE from 'three';

const MAX_OFFSET = 0.14;
const MAX_UP = 0.04;
const _toShell = new THREE.Matrix4();
const _toMesh = new THREE.Matrix4();
const _v = new THREE.Vector3();
const _r = new THREE.Vector3();

// the vehicle's shell (callers pass v.car.shell); fallback: the ancestor right under the top object under the scene
function shellOf(mesh) {
  let o = mesh;
  while (
    o.parent &&
    o.parent.parent &&
    !o.parent.isScene &&
    !o.parent.parent.isScene
  )
    o = o.parent;
  return o === mesh ? null : o;
}

export function dentMesh(mesh, p, depth, radius = 0.6, shellObj = null) {
  if (!mesh) return;
  if (!mesh.userData.ownGeo) {
    mesh.geometry = mesh.geometry.clone();
    mesh.userData.ownGeo = true;
  }
  const pos = mesh.geometry.attributes.position;
  if (
    !mesh.userData.restPos ||
    mesh.userData.restPos.length !== pos.array.length
  ) {
    mesh.userData.restPos = Float32Array.from(pos.array);
  }
  const rest = mesh.userData.restPos;
  // mesh space -> shell (car) space and back; identity when the mesh is the shell or sits on it untransformed
  const shell = shellObj || shellOf(mesh);
  if (shell) {
    mesh.updateWorldMatrix(true, false);
    _toShell.copy(shell.matrixWorld).invert().multiply(mesh.matrixWorld);
  } else {
    _toShell.identity();
  }
  _toMesh.copy(_toShell).invert();
  const cy = p.cy ?? 0.8;
  const r2 = radius * radius;
  let touched = false;
  for (let i = 0; i < pos.count; i++) {
    _v.set(pos.getX(i), pos.getY(i), pos.getZ(i)).applyMatrix4(_toShell);
    const dx = _v.x - p.x;
    const dy = _v.y - p.y;
    const dz = _v.z - p.z;
    const d2 = dx * dx + dy * dy + dz * dz;
    if (d2 > r2) continue;
    // smooth bell: full at the impact, zero slope at the rim (a crumple, not a cone)
    const f = 0.5 + 0.5 * Math.cos((Math.PI * Math.sqrt(d2)) / radius);
    // push toward the car's center, mostly level, a little noise for a crumpled look
    const ix = -_v.x;
    const iy = (cy - _v.y) * 0.3;
    const iz = -_v.z;
    const l = Math.hypot(ix, iy, iz) || 1;
    const amt =
      depth * f * (0.85 + 0.3 * Math.abs(Math.sin(_v.x * 37.1 + _v.z * 21.7)));
    _v.x += (ix / l) * amt;
    _v.y += (iy / l) * amt;
    _v.z += (iz / l) * amt;
    // total offset from the rest pose, in the car frame: capped
    _r.set(rest[i * 3], rest[i * 3 + 1], rest[i * 3 + 2]).applyMatrix4(
      _toShell,
    );
    let ox = _v.x - _r.x;
    let oy = Math.min(_v.y - _r.y, MAX_UP);
    let oz = _v.z - _r.z;
    const ol = Math.hypot(ox, oy, oz);
    if (ol > MAX_OFFSET) {
      const k = MAX_OFFSET / ol;
      ox *= k;
      oy *= k;
      oz *= k;
    }
    _v.set(_r.x + ox, _r.y + oy, _r.z + oz).applyMatrix4(_toMesh);
    pos.setXYZ(i, _v.x, _v.y, _v.z);
    touched = true;
  }
  if (touched) {
    pos.needsUpdate = true;
    mesh.geometry.computeBoundingSphere();
  }
}

// impacts.js dents (every LOD0 / LOD1 body mesh): push vertices within `radius` of `c` along `dir` (shell space, unit),
// smoothstep falloff, crumple noise, `sag` pulls down; same shell frame, rest pose and cap as dentMesh. -> touched count
export function dentAlong(
  mesh,
  c,
  dir,
  depth,
  radius,
  sag = 0,
  shellObj = null,
) {
  const pos = mesh.geometry.attributes.position;
  if (
    !mesh.userData.restPos ||
    mesh.userData.restPos.length !== pos.array.length
  ) {
    mesh.userData.restPos = Float32Array.from(pos.array);
  }
  const rest = mesh.userData.restPos;
  const shell = shellObj || shellOf(mesh);
  if (shell) {
    mesh.updateWorldMatrix(true, false);
    _toShell.copy(shell.matrixWorld).invert().multiply(mesh.matrixWorld);
  } else {
    _toShell.identity();
  }
  _toMesh.copy(_toShell).invert();
  const r2 = radius * radius;
  let touched = 0;
  for (let i = 0; i < pos.count; i++) {
    _v.set(pos.getX(i), pos.getY(i), pos.getZ(i)).applyMatrix4(_toShell);
    const dx = _v.x - c.x;
    const dy = _v.y - c.y;
    const dz = _v.z - c.z;
    const d2 = dx * dx + dy * dy + dz * dz;
    if (d2 > r2) continue;
    const f = 1 - Math.sqrt(d2) / radius;
    const k = f * f * (3 - 2 * f);
    const n =
      0.85 + 0.3 * Math.abs(Math.sin(_v.x * 37.1 + _v.y * 11.3 + _v.z * 21.7));
    const a = depth * k * n;
    _v.x += dir.x * a;
    _v.y += dir.y * a - sag * k * (_v.y < c.y + 0.1 ? 1 : 0.3);
    _v.z += dir.z * a;
    _r.set(rest[i * 3], rest[i * 3 + 1], rest[i * 3 + 2]).applyMatrix4(
      _toShell,
    );
    let ox = _v.x - _r.x;
    let oy = Math.min(_v.y - _r.y, MAX_UP);
    let oz = _v.z - _r.z;
    const ol = Math.hypot(ox, oy, oz);
    if (ol > MAX_OFFSET) {
      const s = MAX_OFFSET / ol;
      ox *= s;
      oy *= s;
      oz *= s;
    }
    _v.set(_r.x + ox, _r.y + oy, _r.z + oz).applyMatrix4(_toMesh);
    pos.setXYZ(i, _v.x, _v.y, _v.z);
    touched++;
  }
  return touched;
}
