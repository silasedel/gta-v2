// The user's ceiling fan (Nov 21 inbox, classic-ceiling-fan.zip): a 52" four-blade wood and brass fan with a globe light,
// converted by tools/v2/library/build_libswap.sh ceiling_fan into public/assets/models/story/ceiling_fan.glb (7k tris)
// and ceiling_fan_lod1.glb (1.4k tris, 512 px maps). Every ceiling fan in the game uses it: interiors (dining.js
// ceilingFan: bar, cafe, restaurant, payday loans), Nico's house and the generated houses' porches.
//
// Model frame (meters, Y up): the fan axis is x = z = 0, y = 0 is the bottom of the globe. Three pieces (glTF nodes):
//   body   motor housing, blade irons, switch cup and globe ('Base' + 'Light' materials); its top is FAN.housingTop
//   chain  the hanging chain and hook ring above the housing, up to FAN.chainTop
//   blades the four blades ('Blades' material); they turn about the Y axis
// Mounting: under ceilings lower than FAN.chainCeil the housing sits flush against the ceiling (a hugger, no chain);
// higher ceilings hang it on its chain with a small canopy cup over the hook, so the blades stay ~2.7 m up.
// Other kinds (o.kind / loadFan(lod, kind)), split into body / blades by tools/v2/library/fan_split.py, mounted flush at
// the top of their own body (or on o.rod): 'tropical' (tropical-ceiling-fan.zip, palm-leaf blades: bars, Low Tide
// Lola's, porches) and 'old' (old-ceiling-fan.zip, a dark hugger with a glass bowl: payday loans).
// ?libswap=0 keeps every site's old code-built fan (before / after review).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export const FAN = {
  housingTop: 0.192,
  chainTop: 0.42,
  bladeY: 0.109, // middle of the blade band (0.079 .. 0.139)
  radius: 0.52, // blade tip radius
  chainCeil: 2.85, // ceiling height (above the floor) from which the fan hangs on its chain
  canopyR: 0.055,
  canopyH: 0.045,
  spin: 1.9, // rad / s: a slow "low" setting
};
export const FAN_SWAP_OFF =
  typeof location !== 'undefined' && /[?&]libswap=0\b/.test(location.search);

const BASE =
  ((typeof import.meta !== 'undefined' && import.meta.env?.BASE_URL) || '/') +
  'assets/models/story/';
const FILES = {
  classic: ['ceiling_fan.glb', 'ceiling_fan_lod1.glb'],
  tropical: ['ceiling_fan_tropical.glb', 'ceiling_fan_tropical_lod1.glb'],
  old: ['ceiling_fan_old.glb', 'ceiling_fan_old.glb'],
};
const loads = new Map();
const ready = new Map();

// pieces of one LOD: { kind, top, body: [{ geometry, material }], chain: [...], blades: [...] }, geometry in the model
// frame; top = the body's highest point (where a flush fan meets the ceiling)
function piecesOf(scene, kind) {
  scene.updateMatrixWorld(true);
  const out = { kind, top: 0, body: [], chain: [], blades: [] };
  scene.traverse((o) => {
    if (!o.isMesh) return;
    // a node with several materials arrives as a group of meshes named after the node
    const node = o.parent && !o.parent.isScene ? o.parent : o;
    const key = /blade/i.test(node.name)
      ? 'blades'
      : /chain/i.test(node.name)
        ? 'chain'
        : 'body';
    // varnished wood and brass under a roof: dim the sky reflection (the blades mirrored the blue sky)
    o.material.envMapIntensity = 0.35;
    const geometry = o.geometry.clone();
    geometry.applyMatrix4(o.matrixWorld);
    geometry.computeBoundingSphere();
    out[key].push({ geometry, material: o.material });
    geometry.computeBoundingBox();
    if (key === 'body') out.top = Math.max(out.top, geometry.boundingBox.max.y);
  });
  return out;
}

// load once (lod 0 = full, 1 = far / many copies); resolves null when the file is missing
export function loadFan(lod = 0, kind = 'classic') {
  if (FAN_SWAP_OFF) return Promise.resolve(null);
  const k = kind + ':' + lod,
    file = FILES[kind][lod];
  if (!loads.has(k))
    loads.set(
      k,
      new GLTFLoader()
        .loadAsync(BASE + file)
        .then((g) => {
          const P = piecesOf(g.scene, kind);
          ready.set(k, P);
          return P;
        })
        .catch((e) => {
          console.warn('[ceilingFan] model missing', file, e?.message);
          return null;
        }),
    );
  return loads.get(k);
}
// the pieces if already loaded, else null (callers then draw their old code fan)
export const fanPieces = (lod = 0, kind = 'classic') =>
  ready.get(kind + ':' + lod) || null;

// where the model origin goes under a ceiling at yCeil over a floor at yFloor; o.chain forces either mount;
// o.rod (meters) hangs the housing on a brass downrod of that length instead (sloped / peaked ceilings)
// P: the pieces (other kinds than classic mount flush at their own top, or on o.rod)
export function fanMount(yCeil, yFloor = 0, o = {}, P = null) {
  if (P && P.kind !== 'classic')
    return {
      chain: false,
      rod: o.rod || 0,
      y: yCeil - (o.rod || 0) - P.top,
      top: P.top,
    };
  if (o.rod > 0)
    return { chain: false, rod: o.rod, y: yCeil - o.rod - FAN.housingTop };
  const chain = o.chain ?? yCeil - yFloor >= FAN.chainCeil;
  return {
    chain,
    rod: 0,
    y: chain ? yCeil - 0.015 - FAN.chainTop : yCeil - FAN.housingTop,
  };
}

// a ready-to-add fan: Group at (x, mount y, z) with the static pieces, a canopy cup when chained, and the blades as
// child 'blades' (turn it with fanSpin). o: { kind, lod, chain, rod, slope, yFloor, material(m) -> m (per-site hook), cast }
export function fanObject(x, yCeil, z, o = {}) {
  const P = fanPieces(o.lod ?? 0, o.kind);
  if (!P) return null;
  const mount = fanMount(yCeil, o.yFloor ?? 0, o, P);
  const g = new THREE.Group();
  g.name = 'ceiling-fan';
  g.position.set(x, mount.y, z);
  const mat = o.material || ((m) => m);
  const add = (parent, list) => {
    for (const p of list) {
      const m = new THREE.Mesh(p.geometry, mat(p.material));
      m.castShadow = o.cast ?? false;
      m.receiveShadow = true;
      m.raycast = () => {};
      parent.add(m);
    }
  };
  add(g, P.body);
  if (mount.chain) add(g, P.chain);
  if (mount.chain || mount.rod) {
    const brass = brassMaterial();
    // canopy cup against the ceiling (tilted to o.slope = [dy/dx, dy/dz] on a sloped ceiling), and the downrod
    const cup = new THREE.Mesh(canopyGeometry(), mat(brass));
    const [sx, sz] = o.slope || [0, 0];
    cup.position.y = yCeil - mount.y - FAN.canopyH;
    cup.rotation.set(Math.atan(-sz), 0, Math.atan(sx), 'XYZ');
    cup.raycast = () => {};
    g.add(cup);
    if (mount.rod) {
      const rod = new THREE.Mesh(rodGeometry(), mat(brass));
      rod.position.y = (mount.top ?? FAN.housingTop) - 0.01;
      rod.scale.y = mount.rod + 0.01;
      rod.raycast = () => {};
      g.add(rod);
    }
  }
  const blades = new THREE.Group();
  blades.name = 'blades';
  blades.rotation.y = hashAngle(x, z);
  add(blades, P.blades);
  g.add(blades);
  g.userData.blades = blades;
  g.userData.mount = mount;
  return g;
}
// turn the blades (call from a per-frame updater); k scales the speed (0 = off)
export function fanSpin(fan, dt, k = 1) {
  const b = fan?.userData?.blades;
  if (b) b.rotation.y -= dt * FAN.spin * k;
}

// the canopy cup over the hook: a short flared brass cylinder, base at y = 0, flat top against the ceiling
let canopyGeo = null;
export function canopyGeometry() {
  if (!canopyGeo) {
    const pts = [
      [0.008, 0],
      [FAN.canopyR * 0.55, 0.002],
      [FAN.canopyR * 0.9, FAN.canopyH * 0.45],
      [FAN.canopyR, FAN.canopyH],
      [0.001, FAN.canopyH],
    ].map(([r, y]) => new THREE.Vector2(r, y));
    canopyGeo = new THREE.LatheGeometry(pts, 20);
    canopyGeo.computeVertexNormals();
  }
  return canopyGeo;
}
// plain brass for the canopy and downrod (the model's atlas UVs do not fit generated shapes): the fan's trim color
let brassMat = null;
export const FAN_BRASS = 0xbf9f6e;
function brassMaterial() {
  brassMat ||= new THREE.MeshStandardMaterial({
    color: FAN_BRASS,
    metalness: 0.75,
    roughness: 0.38,
    name: 'fan_brass',
  });
  return brassMat;
}
// the downrod: 1 m tall unit cylinder (scaled to length), base at y = 0
let rodGeo = null;
export function rodGeometry() {
  if (!rodGeo) {
    rodGeo = new THREE.CylinderGeometry(0.011, 0.011, 1, 10, 1, true);
    rodGeo.translate(0, 0.5, 0);
  }
  return rodGeo;
}
// a fixed but different blade angle per fan, so a row of fans is not in lockstep
export function hashAngle(x, z) {
  const v = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453;
  return (v - Math.floor(v)) * Math.PI * 2;
}
