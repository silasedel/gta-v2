// Southline — Mari's secondary motion: subtle soft-tissue motion (chest, glutes) and ponytail sway.
// The springs (virtual helper bones driven by the ribcage / pelvis / head acceleration) are in ../softTissue.js, shared
// with the women among the people. Here: the painted per-vertex weights (attribute `aJiggle` = chest, glutes, hair;
// computed once from the rest-pose mesh, hair told apart from skin by the albedo) and the vertex-shader hook that moves
// each skinned vertex by its region's offset.
// Off (springs reset, offsets zero) past SOFT_DIST (30 m) from the camera or at mesh LOD > 0. ?jiggle=0 turns it off.
import * as THREE from 'three';
import { SOFT_ON, SOFT_DIST, createSoftSprings } from '../softTissue.js';
import { measureSoft, softFactors } from '../../npc/people/softFactors.js';

export const JIGGLE_DIST = SOFT_DIST;
// Mari's clothing factor (tank top, denim shorts): close to the other women
const MARI_CLOTHING = 0.88;

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// Weights from the rest pose, in the character's root frame (feet at y 0, facing +Z). Also used by the women NPCs
// (src/npc/people/jiggle.js). frameRoot: the character root to measure in. Nov 21: Mari is built while she already
// stands in the world (Key Largo, turned to her heading), and the world-space positions matched none of the
// body-centered masks, so every weight was 0 and her springs moved nothing.
export function paintWeights(mesh, albedo, frameRoot = null) {
  const g = mesh.geometry;
  const pos = g.attributes.position;
  const uv = g.attributes.uv;
  const M = mesh.matrixWorld.clone();
  if (frameRoot) M.premultiply(frameRoot.matrixWorld.clone().invert());
  const n = pos.count;
  const P = new Float32Array(n * 3);
  const v = new THREE.Vector3();
  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(pos, i).applyMatrix4(M);
    P[i * 3] = v.x;
    P[i * 3 + 1] = v.y;
    P[i * 3 + 2] = v.z;
    if (v.y < minY) minY = v.y;
    if (v.y > maxY) maxY = v.y;
  }
  const H = maxY - minY;
  // torso / head center depth (z) at a height: middle of the slice near the body axis
  const centerZ = (y, halfW) => {
    let lo = Infinity;
    let hi = -Infinity;
    for (let i = 0; i < n; i++) {
      if (
        Math.abs(P[i * 3 + 1] - y) > 0.006 * H ||
        Math.abs(P[i * 3]) > halfW * H
      )
        continue;
      lo = Math.min(lo, P[i * 3 + 2]);
      hi = Math.max(hi, P[i * 3 + 2]);
    }
    return Number.isFinite(lo) ? (lo + hi) / 2 : 0;
  };
  const zChest = centerZ(minY + 0.66 * H, 0.06);
  const zHips = centerZ(minY + 0.53 * H, 0.05);
  const zHead = centerZ(minY + 0.9 * H, 0.04);
  const out = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const x = P[i * 3];
    const y = (P[i * 3 + 1] - minY) / H;
    const z = P[i * 3 + 2];
    const ax = Math.abs(x) / H;
    // chest: in front of the ribcage between the bust line limits, near the middle (the T-posed arms are far out)
    const fwd = z - zChest;
    out[i * 3] =
      smooth(0.035, 0.085, fwd) *
      smooth(0.68, 0.71, y) *
      smooth(0.79, 0.75, y) *
      smooth(0.1, 0.07, ax);
    // glutes: behind the pelvis, between the hip crease and the small of the back
    const back = zHips - z;
    out[i * 3 + 1] =
      smooth(0.04, 0.09, back) *
      smooth(0.45, 0.49, y) *
      smooth(0.6, 0.55, y) *
      smooth(0.11, 0.08, ax);
    // ponytail: dark (hair) texels behind the skull, more toward the tip
    let dark = 1;
    if (albedo && uv) {
      const u = uv.getX(i);
      const w = uv.getY(i);
      const px = Math.min(albedo.w - 1, Math.max(0, Math.floor(u * albedo.w)));
      const py = Math.min(albedo.h - 1, Math.max(0, Math.floor(w * albedo.h)));
      const k = (py * albedo.w + px) * 4;
      const lum =
        (0.3 * albedo.d[k] + 0.59 * albedo.d[k + 1] + 0.11 * albedo.d[k + 2]) /
        255;
      dark = smooth(0.38, 0.22, lum);
    }
    const behind = zHead - z;
    out[i * 3 + 2] =
      dark *
      smooth(0.1, 0.17, behind) *
      smooth(0.74, 0.8, y) *
      smooth(0.09, 0.05, ax);
  }
  g.setAttribute('aJiggle', new THREE.BufferAttribute(out, 3));
  // size of the chest / glutes against the torso (per-woman factors, ../../npc/people/softFactors.js)
  g.userData.soft = measureSoft(P, n);
}

// albedo pixels for the hair mask (the 1K preview texture; flipY false = glTF UV origin at the top left)
async function loadAlbedo(url) {
  try {
    const img = await new THREE.ImageLoader().loadAsync(url);
    const c = document.createElement('canvas');
    c.width = img.width;
    c.height = img.height;
    const ctx = c.getContext('2d');
    ctx.drawImage(img, 0, 0);
    return {
      w: c.width,
      h: c.height,
      d: ctx.getImageData(0, 0, c.width, c.height).data,
    };
  } catch (e) {
    return null;
  }
}

// Hooks the jiggle into the hero material's vertex shader and returns { update(dt, near), kick(damage, from) }.
// strength: this hero's scale on the push (1 = the tuned default).
export async function addJiggle(
  character,
  { material, mesh, albedoUrl, strength = 1 },
) {
  if (!SOFT_ON || !mesh?.geometry) return null;
  character.root.updateMatrixWorld(true);
  paintWeights(mesh, await loadAlbedo(albedoUrl), character.root);
  const u = {
    uJigChest: { value: new THREE.Vector3() },
    uJigGlute: { value: new THREE.Vector3() },
    uJigHair: { value: new THREE.Vector3() },
  };
  const uniforms = [u.uJigChest, u.uJigGlute, u.uJigHair];
  const prevCompile = material.onBeforeCompile;
  const prevKey = material.customProgramCacheKey;
  material.onBeforeCompile = function (sh, r) {
    prevCompile?.call(this, sh, r);
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
attribute vec3 aJiggle;
uniform vec3 uJigChest;
uniform vec3 uJigGlute;
uniform vec3 uJigHair;`,
      )
      .replace(
        '#include <skinning_vertex>',
        `#include <skinning_vertex>
transformed += aJiggle.x * uJigChest + aJiggle.y * uJigGlute + aJiggle.z * uJigHair;`,
      );
  };
  material.customProgramCacheKey = function () {
    return (prevKey ? prevKey.call(this) : '') + 'J';
  };
  material.needsUpdate = true;

  const springs = createSoftSprings(
    character.root,
    ['chest', 'glutes', 'hair'],
    strength,
  );
  // her size measured like every woman's; clothing: about 0.88 of an equal-size woman in a bikini (user, Nov 20)
  const factors = softFactors(
    { chest: MARI_CLOTHING, glutes: MARI_CLOTHING },
    mesh.geometry.userData.soft,
  );
  springs.setRegion('chest', factors.chest, factors.chestHz);
  springs.setRegion('glutes', factors.glutes, factors.glutesHz);
  const at = new THREE.Vector3();
  let active = false;

  function zero() {
    springs.reset();
    for (const un of uniforms) un.value.set(0, 0, 0);
  }

  const J = {
    get strength() {
      return springs.strength;
    },
    set strength(v) {
      springs.strength = v;
    },
    // this frame's offset per region (cm), for tests and frame strips
    peak: springs.peak,
    factors,
    // tests: fixed world-space offsets per region (exaggerated) to see the painted masks; null = springs
    debug: null,
    // a hit from `from` (world position, optional): tissue and hair are thrown away from it, then settle
    kick(damage, from) {
      springs.kick(damage, from, character.root.getWorldPosition(at));
    },
    update(dt, near) {
      if (J.debug) {
        for (let i = 0; i < 3; i++) springs.regions[i].x.fromArray(J.debug[i]);
        springs.writeUniforms(mesh, uniforms);
        return;
      }
      if (!near || dt <= 0 || !springs.strength) {
        if (active) zero();
        active = false;
        return;
      }
      active = true;
      springs.step(dt);
      springs.writeUniforms(mesh, uniforms);
    },
  };
  return J;
}
