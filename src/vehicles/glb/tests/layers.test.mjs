// node src/vehicles/glb/tests/layers.test.mjs: dedupeLayers on synthetic slot geometry (coplanar layer pairs)
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { dedupeLayers } from '../layers.js';

let fails = 0;
function check(name, ok, info = '') {
  console.log((ok ? 'ok   ' : 'FAIL ') + name + (info ? '  ' + info : ''));
  if (!ok) fails++;
}
/** a w x h plane facing +Z (or -Z when flip) at z, segmented */
function plane(w, h, z, flip = false, seg = 4) {
  const g = new THREE.PlaneGeometry(w, h, seg, seg);
  if (flip) g.rotateY(Math.PI);
  g.translate(0, 1, z);
  g.deleteAttribute('uv');
  g.deleteAttribute('normal');
  return g;
}
const tris = (g) => g.index.count / 3;

// 1. a chrome strip 1 mm in front of a bigger black panel (two pieces): the panel's covered part goes, the strip stays
{
  const g = mergeGeometries([plane(0.4, 0.4, 2.0), plane(0.2, 0.2, 2.001)]);
  const before = tris(g);
  const n = dedupeLayers(g, [0, 1, 0]);
  check(
    'strip over panel: panel triangles under the strip dropped',
    n > 0 && n < 32,
    `${before} -> ${tris(g)}`,
  );
  const pos = g.getAttribute('position');
  let front = 0;
  for (let i = 0; i < g.index.count; i++)
    if (pos.getZ(g.index.getX(i)) > 2.0005) front++;
  check('strip itself kept', front === 32 * 3);
}
// 2. an exact duplicate shell: one copy left
{
  const g = mergeGeometries([plane(0.4, 0.4, 2.0), plane(0.4, 0.4, 2.0)]);
  dedupeLayers(g, [0, 1, 0]);
  check('exact duplicate: one copy left', tris(g) === 32, `${tris(g)} tris`);
}
// 3. back-to-back skins 0.5 mm apart: the one facing into the car (center at z = 0) goes
{
  const g = mergeGeometries([
    plane(0.4, 0.4, 2.0),
    plane(0.4, 0.4, 1.9995, true),
  ]);
  dedupeLayers(g, [0, 1, 0]);
  const p = g.getAttribute('position');
  const a = new THREE.Vector3().fromBufferAttribute(p, g.index.getX(0));
  const b = new THREE.Vector3().fromBufferAttribute(p, g.index.getX(1));
  const c = new THREE.Vector3().fromBufferAttribute(p, g.index.getX(2));
  const nz = new THREE.Vector3().subVectors(b, a).cross(c.clone().sub(a)).z;
  check(
    'back to back: outward skin kept',
    tris(g) === 32 && nz > 0,
    `${tris(g)} tris, nz ${nz.toFixed(4)}`,
  );
}
// 4. layers 5 mm apart are real geometry: untouched
{
  const g = mergeGeometries([plane(0.4, 0.4, 2.0), plane(0.2, 0.2, 2.005)]);
  const n = dedupeLayers(g, [0, 1, 0]);
  check('5 mm gap: nothing dropped', n === 0);
}
// 5. a partly overlapping layer: the panel keeps every triangle the strip does not fully cover (no holes)
{
  const g = mergeGeometries([
    plane(0.4, 0.4, 2.0, false, 4),
    plane(0.15, 0.15, 2.001, false, 1),
  ]);
  const n = dedupeLayers(g, [0, 1, 0]);
  check(
    'partial cover: no triangle dropped that the strip leaves open',
    n === 0,
    `${n} dropped`,
  );
}
process.exit(fails ? 1 : 0);
