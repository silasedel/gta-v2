// Subtle soft-tissue secondary motion (chest, glutes) for the adult women among the user's people (Nov 19b, user:
// "make all the women have jiggle physics"; Nov 20 rework). The springs are the shared core in
// src/player/softTissue.js (virtual helper bones on the ribcage and pelvis, driven by their own acceleration: walk bob,
// stops, landings, hits), the same as Mari's; a painted weight per vertex moves the skinned vertex by its region's
// offset in the vertex shader.
// Who: women, never kids or teens (age 'kid' / 'teen'); strength per person (strengthFor: a touch less for seniors).
// Cost: nothing for far people. A woman within NPC_JIGGLE_DIST at LOD0 or LOD1 gets her own clone of her person
// material (same shader program for all of them, compiled once off the frame with compileAsync before the first one
// shows); at most MAX_ACTIVE at a time, nearest first in practice (people update every frame only within 30 m).
// Weights are painted once per body mesh (Uint8, 2 per vertex) on first use. No allocations per frame.
// '?npcjiggle=0' (or '?jiggle=0') = off.
import * as THREE from 'three';
import { paintWeights } from '../../player/mari/jiggle.js';
import { SOFT_DIST, createSoftSprings } from '../../player/softTissue.js';
import { clothingFactors, softFactors } from './softFactors.js';

export const NPC_JIGGLE_DIST = SOFT_DIST;
const MAX_ACTIVE = 8;
const ON = !(
  typeof location !== 'undefined' &&
  /[?&](npc)?jiggle=0\b/.test(location.search)
);

const active = new Set();
let program = 'none'; // 'none' | 'compiling' | 'ready'
const _at = new THREE.Vector3();

/**
 * Per-person clothing factors per region ({ chest, glutes }, softFactors.js), or null: men, kids and teens get no
 * soft-tissue motion. The size part is measured on the body mesh when it is first painted.
 */
export function strengthFor(meta) {
  return clothingFactors(meta);
}

// weights for one body mesh (any LOD): painted from the template mesh at rest, kept as 2 normalized bytes
function ensureWeights(template) {
  const g = template.geometry;
  if (g.attributes.aJig) return true;
  try {
    template.updateWorldMatrix(true, false);
    paintWeights(template, null);
  } catch (e) {
    console.warn('[npc jiggle] paint', e);
    return false;
  }
  const w = g.attributes.aJiggle.array;
  const n = g.attributes.position.count;
  const out = new Uint8Array(n * 2);
  for (let i = 0; i < n; i++) {
    out[i * 2] = Math.round(Math.min(1, w[i * 3]) * 255);
    out[i * 2 + 1] = Math.round(Math.min(1, w[i * 3 + 1]) * 255);
  }
  g.deleteAttribute('aJiggle');
  g.setAttribute('aJig', new THREE.BufferAttribute(out, 2, true));
  return true;
}

function jiggleMaterial(src, u) {
  const m = src.clone();
  const prev = src.onBeforeCompile;
  const prevKey = src.customProgramCacheKey;
  m.onBeforeCompile = function (sh, r) {
    prev?.call(this, sh, r);
    sh.uniforms.uJigChest = u[0];
    sh.uniforms.uJigGlute = u[1];
    sh.vertexShader = sh.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute vec2 aJig;\nuniform vec3 uJigChest;\nuniform vec3 uJigGlute;',
      )
      .replace(
        '#include <skinning_vertex>',
        '#include <skinning_vertex>\ntransformed += aJig.x * uJigChest + aJig.y * uJigGlute;',
      );
  };
  m.customProgramCacheKey = () => (prevKey ? prevKey.call(src) : '') + 'npcJig';
  m.userData = { ...src.userData, shared: false, jiggle: true };
  return m;
}

function release(J) {
  if (!J.on) return;
  J.on = false;
  active.delete(J);
  for (const b of J.bodies) {
    if (b.mesh.material === J.mat) b.mesh.material = J.src;
  }
  J.springs.reset();
  J.u[0].value.set(0, 0, 0);
  J.u[1].value.set(0, 0, 0);
}

/**
 * game; bodies: [{ mesh, template }] per LOD (index = LOD level; LOD0 and LOD1 used), root: the character root,
 * strength: strengthFor(meta). Returns { update(dt, dist, lod), kick(damage, from), dispose() } or null.
 */
export function createNpcJiggle(game, { bodies, root, strength }) {
  const ok = (b) =>
    b?.mesh && b.template && b.mesh.geometry === b.template.geometry;
  if (!ON || !strength || !bodies?.length || !ok(bodies[0])) return null;
  bodies = bodies.slice(0, 2).filter(ok);
  const J = {
    on: false,
    bodies,
    src: null,
    mat: null,
    seen: 0,
    painted: false,
    u: [{ value: new THREE.Vector3() }, { value: new THREE.Vector3() }],
    springs: createSoftSprings(root, ['chest', 'glutes'], 1),
    factors: null,
  };

  // first use: compile the shared jiggle program off the frame (KHR_parallel_shader_compile); nobody jiggles until it is linked
  function warm() {
    const r = game?.renderer;
    if (!r?.compileAsync || !game.camera || !game.scene) {
      program = 'ready';
      return;
    }
    program = 'compiling';
    const mesh = bodies[0].mesh;
    const tmp = new THREE.SkinnedMesh(mesh.geometry, J.mat);
    tmp.bind(mesh.skeleton, mesh.bindMatrix);
    tmp.frustumCulled = false;
    r.compileAsync(tmp, game.camera, game.scene)
      .then(() => {
        program = 'ready';
      })
      .catch(() => {
        program = 'ready';
      });
  }

  // drop people that stopped updating (despawned, pooled) so they never hold a slot
  function prune(now) {
    for (const o of active) {
      if (now - o.seen > 1) release(o);
    }
  }

  // switch on (slot, weights, material): false while waiting for a slot or the shader
  function start(now) {
    if (active.size >= MAX_ACTIVE) {
      prune(now);
      if (active.size >= MAX_ACTIVE) return false;
    }
    if (!J.painted) {
      if (!bodies.every((b) => ensureWeights(b.template))) {
        J.update = () => {};
        return false;
      }
      J.painted = true;
      // per-woman factors: clothing (strengthFor) x size measured on her full-detail body (paintWeights)
      J.factors = softFactors(
        strength,
        bodies[0].template.geometry.userData.soft,
      );
      J.springs.setRegion('chest', J.factors.chest, J.factors.chestHz);
      J.springs.setRegion('glutes', J.factors.glutes, J.factors.glutesHz);
      J.src = bodies[0].mesh.material;
      J.mat = jiggleMaterial(J.src, J.u);
    }
    if (program === 'none') warm();
    if (program !== 'ready') return false;
    J.src = bodies[0].mesh.material === J.mat ? J.src : bodies[0].mesh.material;
    J.on = true;
    active.add(J);
    return true;
  }

  J.update = (dt, dist, lod) => {
    const now = performance.now() / 1000;
    J.seen = now;
    const body = bodies[lod];
    const want = !!body && dist < NPC_JIGGLE_DIST && root.visible;
    // hysteresis: once on, it stays on a little past the edge
    if (!want && !(J.on && body && dist < NPC_JIGGLE_DIST * 1.1)) {
      release(J);
      return;
    }
    if (!J.on && !start(now)) return;
    // the person material's textures can change (close-up resolution): follow them
    const s = J.src;
    const m = J.mat;
    m.map = s.map;
    m.normalMap = s.normalMap;
    m.roughnessMap = s.roughnessMap;
    m.metalnessMap = s.metalnessMap;
    m.color.copy(s.color);
    for (const b of bodies) {
      if (b.mesh.material !== m) b.mesh.material = m;
    }
    J.springs.step(dt);
    J.springs.writeUniforms(body.mesh, J.u);
  };
  J.kick = (damage, from) => {
    if (J.on) J.springs.kick(damage, from, root.getWorldPosition(_at));
  };
  // the clone is not disposed: it keeps the shared program linked for the next woman who comes near
  J.dispose = () => {
    release(J);
  };
  return J;
}

/** tests: how many women jiggle right now, and whether the shared program is linked */
export function npcJiggleStats() {
  return { active: active.size, program };
}
