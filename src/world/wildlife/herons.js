// The user's own birds (Nov 25, user: "remove all birds that are your models, only use mine"): the two heron
// downloads, public/assets/models/everglades/heron_blue.glb (great blue heron) and heron_grey.glb (grey heron), as
// instanced pools. They are standing birds (no wings to flap), so the game's birds now stand on shores and wade in the
// shallows; nothing flies until the user provides a flying bird model. The old procedural birds (gulls, pelicans,
// egrets, wire birds) come back with ?seabirds=1.
//
//   const pools = createHeronPools(group, max);   pools.ready (Promise), pools.kinds ('blue', 'grey')
//   pools.set(kind, i, matrix); pools.commit({ blue: n, grey: m });
import * as THREE from 'three';
import { loadModel, partsOf } from '../everglades/models.js';

// the procedural birds the user asked to remove: only on with ?seabirds=1
export const PROCEDURAL_BIRDS =
  typeof location !== 'undefined' && /[?&]seabirds=1\b/.test(location.search);

const MODELS = {
  // slate blue-gray, as the glades herons were graded (r7b)
  blue: { file: 'everglades/heron_blue.glb', tint: [0.62, 0.7, 0.86] },
  grey: { file: 'everglades/heron_grey.glb', tint: null },
};
// standing height of the birds in meters (a great blue heron stands about 1.1 m)
const HEIGHT = 1.05;

// One instanced mesh per model part, feet at y = 0, scaled to HEIGHT, facing +Z as the files do.
export function createHeronPools(group, max) {
  const parts = { blue: null, grey: null };
  const loads = Object.entries(MODELS).map(([kind, spec]) =>
    loadModel(spec.file).then((scene) => {
      if (!scene) return;
      parts[kind] = buildParts(scene, spec, kind, group, max);
    }),
  );
  const pools = {
    kinds: Object.keys(MODELS),
    ready: Promise.all(loads).catch((e) => console.warn('[herons]', e)),
    loaded: (kind) => !!parts[kind],
    set(kind, i, matrix) {
      const list = parts[kind];
      if (!list || i >= max) return;
      for (const im of list) matrix.toArray(im.instanceMatrix.array, i * 16);
    },
    commit(counts) {
      for (const kind of pools.kinds) {
        const list = parts[kind];
        if (!list) continue;
        for (const im of list) {
          im.count = Math.min(max, counts[kind] || 0);
          im.instanceMatrix.needsUpdate = true;
        }
      }
    },
  };
  return pools;
}

function buildParts(scene, spec, kind, group, max) {
  const list = partsOf(scene);
  const box = new THREE.Box3();
  for (const p of list) {
    p.geometry.computeBoundingBox();
    box.union(p.geometry.boundingBox.clone().applyMatrix4(p.matrix));
  }
  const k = HEIGHT / Math.max(0.05, box.max.y - box.min.y);
  // feet on y = 0, centered on the origin, scaled to a heron's height
  const fit = new THREE.Matrix4()
    .makeScale(k, k, k)
    .multiply(
      new THREE.Matrix4().makeTranslation(
        -(box.min.x + box.max.x) / 2,
        -box.min.y,
        -(box.min.z + box.max.z) / 2,
      ),
    );
  return list.map((p) => {
    const g = p.geometry.clone();
    g.applyMatrix4(p.matrix);
    g.applyMatrix4(fit);
    const m = p.material.clone();
    if (spec.tint && m.color) m.color.setRGB(...spec.tint);
    m.roughness = 0.75;
    m.metalness = 0;
    const im = new THREE.InstancedMesh(g, m, max);
    im.count = 0;
    im.castShadow = true;
    im.receiveShadow = true;
    im.frustumCulled = false;
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    im.name = 'heron-' + kind;
    group.add(im);
    return im;
  });
}
