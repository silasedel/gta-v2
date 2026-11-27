// Southline — contact shadows under the near people's feet (polish Nov 21, user: "realistic shadows for everyone").
//
// The player, the near-tier people, cops and story actors cast into the sun's dynamic shadow map, but that only shows
// in direct sun. In shade, indoors, under cloud and at night nothing grounds them: the feet read as floating a little
// over the floor. The crowd tiers already have their own blobs (src/render/blobShadow.js); this does the same for the
// skinned characters: a soft dark patch under each foot (smaller and lighter as the foot lifts) and a faint one under
// the hips. Drawn as one instanced mesh with multiply blending (it only darkens what is under it, any light, any
// floor). Characters register themselves from createCharacter (characterModel.js) through trackContact().
// ?contactsh=0 = off. Stats: game.contactShadows.stats.
import * as THREE from 'three';

export const order = 120;

const ON = !(
  typeof location !== 'undefined' && /[?&]contactsh=0\b/.test(location.search)
);
const MAX_PEOPLE = 28; // nearest standing characters that get them
const RANGE = 38; // meters from the camera
const FOOT_W = 0.3; // foot patch across the foot, meters
const FOOT_L = 0.46; // and along it
const FOOT_DARK = 0.42; // multiply darkness at the patch center, foot planted
const BODY_W = 0.78;
const BODY_L = 0.62;
const BODY_DARK = 0.2;

const tracked = new Set();

/** Called by createCharacter for every skinned character (player, people, cops, story actors). */
export function trackContact(character) {
  if (ON && character?.root && character.getBone) tracked.add(character);
}
export function untrackContact(character) {
  tracked.delete(character);
}

// the soft radial patch: white outside, (1 - darkness) at the center; the instance color's red holds the darkness
function makeMaterial() {
  const mat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    depthWrite: false,
    fog: false,
    toneMapped: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -4,
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.ZeroFactor,
    blendDst: THREE.SrcColorFactor,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor, // the scene's alpha (look3's ambient share) stays as it is
    name: 'contactShadow',
  });
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader =
      'varying vec2 vCsUv;\n' +
      sh.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n vCsUv = uv;',
      );
    sh.fragmentShader =
      'varying vec2 vCsUv;\n' +
      sh.fragmentShader.replace(
        '#include <color_fragment>',
        `float csD = length( vCsUv - 0.5 ) * 2.0;
  float csK = 1.0 - smoothstep( 0.15, 1.0, csD );
  csK *= csK;
  #ifdef USE_INSTANCING_COLOR
    csK *= vColor.r;
  #endif
  diffuseColor = vec4( vec3( 1.0 - csK ), 1.0 );`,
      );
  };
  mat.customProgramCacheKey = () => 'psContactShadow1';
  return mat;
}

export async function initV2(game) {
  if (!ON || !game.scene) return;
  const geo = new THREE.PlaneGeometry(1, 1);
  geo.rotateX(-Math.PI / 2);
  const MAX = MAX_PEOPLE * 3;
  const mesh = new THREE.InstancedMesh(geo, makeMaterial(), MAX);
  mesh.name = 'contact-shadows';
  mesh.frustumCulled = false;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.renderOrder = 1;
  mesh.count = 0;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.setColorAt(0, new THREE.Color(1, 1, 1));
  mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
  mesh.userData.noDetailCull = true;
  mesh.userData.noTileBatch = true;
  game.scene.add(mesh);
  if (game.playerCharacter) trackContact(game.playerCharacter);

  const stats = { tracked: 0, drawn: 0 };
  const near = [];
  const nearD = [];
  const bonesOf = new WeakMap();
  const goneT = new WeakMap();
  const M = mesh.instanceMatrix.array;
  const CC = mesh.instanceColor.array;
  let lastT = -1;

  function bones(ch) {
    let b = bonesOf.get(ch);
    if (!b) {
      b = {
        hips: ch.getBone('Hips'),
        lf: ch.getBone('LeftFoot'),
        rf: ch.getBone('RightFoot'),
      };
      bonesOf.set(ch, b);
    }
    return b;
  }
  // drawn this frame: attached to the scene, every parent visible
  function shown(o) {
    while (o) {
      if (!o.visible) return false;
      if (o === game.scene) return true;
      o = o.parent;
    }
    return false;
  }
  // one flat patch: center (x, y, z), heading h, size w x l, darkness k
  function put(i, x, y, z, h, w, l, k) {
    const c = Math.cos(h);
    const s = Math.sin(h);
    const o = i * 16;
    M[o] = c * w;
    M[o + 1] = 0;
    M[o + 2] = -s * w;
    M[o + 3] = 0;
    M[o + 4] = 0;
    M[o + 5] = 1;
    M[o + 6] = 0;
    M[o + 7] = 0;
    M[o + 8] = s * l;
    M[o + 9] = 0;
    M[o + 10] = c * l;
    M[o + 11] = 0;
    M[o + 12] = x;
    M[o + 13] = y;
    M[o + 14] = z;
    M[o + 15] = 1;
    CC[i * 3] = k;
    CC[i * 3 + 1] = k;
    CC[i * 3 + 2] = k;
  }
  // a foot: the patch sits a little ahead of the ankle joint, fades and shrinks as the foot lifts
  function foot(i, fb, gy, h, fx, fz) {
    const e = fb.matrixWorld.elements;
    const lift = e[13] - gy - 0.08;
    const k = FOOT_DARK * (1 - THREE.MathUtils.smoothstep(lift, 0.0, 0.32));
    if (k <= 0.01) return i;
    const g = 1 - 0.35 * THREE.MathUtils.clamp(lift / 0.32, 0, 1);
    put(
      i,
      e[12] + fx * 0.06,
      gy + 0.012,
      e[14] + fz * 0.06,
      h,
      FOOT_W * g,
      FOOT_L * g,
      k,
    );
    return i + 1;
  }

  function update(cam) {
    const now = performance.now();
    if (now - lastT < 3) return; // several scene renders in one frame (reflections, depth copies): place once
    lastT = now;
    const cx = cam.position.x;
    const cz = cam.position.z;
    near.length = 0;
    nearD.length = 0;
    tracked.forEach(collect);
    function collect(ch) {
      const r = ch.root;
      if (!r.parent) {
        // removed without dispose(): forget it after a while
        const t = goneT.get(ch) ?? now;
        goneT.set(ch, t);
        if (now - t > 10000) tracked.delete(ch);
        return;
      }
      goneT.delete(ch);
      const e = r.matrixWorld.elements;
      const dx = e[12] - cx;
      const dz = e[14] - cz;
      const d = dx * dx + dz * dz;
      if (d > RANGE * RANGE || !shown(r)) return;
      // keep the nearest MAX_PEOPLE (insertion into a short sorted list)
      let j = near.length;
      if (j >= MAX_PEOPLE && d >= nearD[j - 1]) return;
      if (j < MAX_PEOPLE) {
        near.push(ch);
        nearD.push(d);
      } else j--;
      while (j > 0 && nearD[j - 1] > d) {
        near[j] = near[j - 1];
        nearD[j] = nearD[j - 1];
        j--;
      }
      near[j] = ch;
      nearD[j] = d;
    }
    let n = 0;
    for (let q = 0; q < near.length; q++) {
      const ch = near[q];
      const b = bones(ch);
      if (!b.hips || !b.lf || !b.rf) continue;
      const re = ch.root.matrixWorld.elements;
      const gy = re[13];
      const he = b.hips.matrixWorld.elements;
      const hipH = he[13] - gy;
      // standing, walking, running, crouching only: lying, sitting, swimming and ragdolls are left out
      if (hipH < 0.5 || hipH > 1.3) continue;
      // root's facing (+z forward) from its world matrix
      const fx = re[8];
      const fz = re[10];
      const fl = Math.sqrt(fx * fx + fz * fz) || 1;
      const h = Math.atan2(fx / fl, fz / fl);
      n = foot(n, b.lf, gy, h, fx / fl, fz / fl);
      n = foot(n, b.rf, gy, h, fx / fl, fz / fl);
      put(n, he[12], gy + 0.01, he[14], h, BODY_W, BODY_L, BODY_DARK);
      n++;
    }
    mesh.count = n;
    if (n) {
      mesh.instanceMatrix.clearUpdateRanges();
      mesh.instanceMatrix.addUpdateRange(0, n * 16);
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor.clearUpdateRanges();
      mesh.instanceColor.addUpdateRange(0, n * 3);
      mesh.instanceColor.needsUpdate = true;
    }
    stats.tracked = tracked.size;
    stats.drawn = n;
  }

  const scene = game.scene;
  const prevB = scene.onBeforeRender;
  scene.onBeforeRender = function (r, sc, camera, ...rest) {
    if (prevB) prevB.call(this, r, sc, camera, ...rest);
    if (camera === game.camera) {
      try {
        update(camera);
      } catch (e) {
        mesh.count = 0;
      }
    }
  };
  game.contactShadows = { mesh, stats, tracked };
}
