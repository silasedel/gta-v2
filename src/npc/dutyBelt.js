// Duty-belt gear on uniformed people (Nov 21 inbox): the user's side-handle baton (police-baton (1).zip ->
// public/assets/models/story/baton.glb, 0.61 m, built by tools/v2/library/build_libswap.sh baton) hung in its ring on
// the left hip, side handle forward and up, the long end down along the thigh, the way a PR-24 is carried.
//   addBaton(char)    char: a people character (getBone, root); idempotent; resolves to the baton or null
// Used by the police (gameplay/police.js, every officer the people cast dresses) and the metro guards
// (world/metro/guards.js). ?libswap=0 = no belt gear (before / after review).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const OFF =
  typeof location !== 'undefined' && /[?&]libswap=0\b/.test(location.search);
const URL_ =
  ((typeof import.meta !== 'undefined' && import.meta.env?.BASE_URL) || '/') +
  'assets/models/story/baton.glb';
let load = null;

// the baton as a template Group in "carry" orientation: long axis vertical (long end down, y < 0), side handle pointing
// +z (the wearer's front), the ring point (where the shaft meets the side handle) at the origin
function template() {
  load ||= new GLTFLoader()
    .loadAsync(URL_)
    .then((g) => {
      const s = g.scene;
      s.updateMatrixWorld(true);
      const parts = [];
      s.traverse((o) => {
        if (!o.isMesh) return;
        const geo = o.geometry.clone();
        geo.applyMatrix4(o.matrixWorld);
        parts.push({ geo, mat: o.material });
      });
      // the model lies along z, its side handle off to one side in x: find the handle (the vertices far out in x)
      const v = new THREE.Vector3();
      let hx = 0,
        hz = 0,
        n = 0,
        zMin = Infinity,
        zMax = -Infinity,
        xMid = 0,
        nAll = 0;
      for (const p of parts) {
        const a = p.geo.attributes.position;
        for (let i = 0; i < a.count; i++) {
          v.fromBufferAttribute(a, i);
          zMin = Math.min(zMin, v.z);
          zMax = Math.max(zMax, v.z);
          xMid += v.x;
          nAll++;
        }
      }
      xMid /= nAll;
      for (const p of parts) {
        const a = p.geo.attributes.position;
        for (let i = 0; i < a.count; i++) {
          v.fromBufferAttribute(a, i);
          if (Math.abs(v.x - xMid) > 0.045) {
            hx += v.x;
            hz += v.z;
            n++;
          }
        }
      }
      hx /= n || 1;
      hz /= n || 1;
      // the shaft runs along z; the handle sits nearer one end (the grip end goes up)
      const gripUp = hz - zMin < zMax - hz ? -1 : 1; // -1: the grip end is the low-z end
      const m = new THREE.Matrix4()
        .makeTranslation(-xMid, 0, -hz)
        // shaft z -> y with the grip end up, then the handle (+-x) turned to face +z
        .premultiply(new THREE.Matrix4().makeRotationX((gripUp * -Math.PI) / 2))
        .premultiply(
          new THREE.Matrix4().makeRotationY(
            hx > xMid ? -Math.PI / 2 : Math.PI / 2,
          ),
        );
      const g2 = new THREE.Group();
      g2.name = 'baton';
      for (const p of parts) {
        p.geo.applyMatrix4(m);
        p.geo.computeBoundingSphere();
        const mesh = new THREE.Mesh(p.geo, p.mat);
        mesh.castShadow = true;
        mesh.raycast = () => {};
        g2.add(mesh);
      }
      return g2;
    })
    .catch((e) => {
      console.warn('[dutyBelt] baton missing', e?.message);
      return null;
    });
  return load;
}

const _m = new THREE.Matrix4(),
  _q = new THREE.Quaternion(),
  _p = new THREE.Vector3(),
  _s = new THREE.Vector3(),
  _l = new THREE.Vector3();

export async function addBaton(char) {
  if (OFF || !char?.getBone || char.userData?.baton) return null;
  const t = await template();
  const hips = char.getBone('Hips'),
    leg = char.getBone('LeftUpLeg');
  if (!t || !hips || !leg || char.userData?.baton) return null;
  char.root.updateMatrixWorld(true);
  // in the character's root frame (front +z, its left +x): the ring on the belt line just behind the left hip bone
  const inv = new THREE.Matrix4().copy(char.root.matrixWorld).invert();
  const hp = hips.getWorldPosition(new THREE.Vector3()).applyMatrix4(inv),
    lp = leg.getWorldPosition(new THREE.Vector3()).applyMatrix4(inv);
  const side = Math.sign(lp.x - hp.x) || 1;
  _l.set(lp.x + side * 0.07, hp.y + 0.03, hp.z - 0.06);
  // root-space carry pose -> world -> the hips bone's own frame (keeps whatever scale the rig has)
  char.root.matrixWorld.decompose(_p, _q, _s);
  const world = new THREE.Matrix4().compose(
    _l.clone().applyMatrix4(char.root.matrixWorld),
    _q,
    new THREE.Vector3(1, 1, 1),
  );
  const b = t.clone(true);
  hips.updateMatrixWorld(true);
  b.matrixAutoUpdate = false;
  b.matrix.copy(_m.copy(hips.matrixWorld).invert().multiply(world));
  hips.add(b);
  char.userData = char.userData || {};
  char.userData.baton = b;
  return b;
}
