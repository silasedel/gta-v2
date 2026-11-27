// Blood and wounds (Nov 20, user: "really realistic gore and blood and bones breaking, with really good sounds";
// M-rated, GTA V / RDR2 level: grounded and impactful, not gratuitous). game.gore:
//   wound(char, point, normal, kind)   a wound on the character's skin and clothes at a world point. The body shader
//                                      gets a small wound mask (up to 8 per character, bone-attached, so it follows
//                                      the animation and the ragdoll): dark entry core, a wet stain that spreads for a
//                                      few seconds and runs downhill. kind: 'bullet' | 'rifle' | 'shotgun' | 'exit' |
//                                      'knife' | 'abrasion' | 'bruise'.
//   spray(point, dir, amount, opts)    impact spray (droplets + mist), sized by amount (weapon damage / caliber);
//                                      droplets that land leave small drops on the ground.
//   splat(point, normal, size, kind)   a blood decal on the world ('spatter' | 'streak' | 'pool' | 'drops').
//   pool(char | point, size)           a pool under a downed body that grows slowly (30 - 40 s).
//   smear(vehicle, point, dir)         a smear on a car's body (decal parented to the car).
//   boneSnap(point, opts)              bone break sound (+ an open-fracture bleed on the most violent ones).
//   clear(char)                        drops a character's wounds (a pooled ped re-used for someone else).
//   level()                            'full' | 'reduced' | 'off' (Settings > Game > Blood and gore).
// Everything is pooled (fixed instanced meshes / mesh pools), with no per-frame allocation; old decals fade out when
// the cap is reached or their life ends. 'off' draws no blood at all and swaps the bone crack for a dull thud.
import * as THREE from 'three';
import { BY_CHAR, isMinor } from '../npc/ragdoll.js';
import { compileForGame } from '../core/pace.js';

const LEVEL_SCALE = { full: 1, reduced: 0.4, off: 0 };
const W_MAX = 8; // wounds per character
const DECAL_N = 192; // world decals (splats, pools)
const SMEAR_N = 24; // decals on cars
const PART_N = 512; // spray particles
// atlas cells (4 x 2): spatter A, spatter B, spatter C, drops, pool, streak (exit spray on a wall), smear, small drops
const CELL = {
  spatter: [0, 1, 2],
  drops: [3, 7],
  pool: [4],
  streak: [5],
  smear: [6],
};
// wound looks: stain radius (m), core (entry hole) strength, soak strength, colour (0 blood, 1 bruise)
const WOUND = {
  bullet: { r: 0.045, core: 1, soak: 1, bruise: 0 },
  rifle: { r: 0.06, core: 1, soak: 1, bruise: 0 },
  shotgun: { r: 0.1, core: 0.8, soak: 1, bruise: 0 },
  exit: { r: 0.075, core: 0.9, soak: 1, bruise: 0 },
  knife: { r: 0.05, core: 0.7, soak: 1, bruise: 0 },
  abrasion: { r: 0.09, core: 0, soak: 0.55, bruise: 0 },
  bruise: { r: 0.06, core: 0, soak: 0.7, bruise: 1 },
};
// bones a wound can attach to (the ragdoll's bones; the nearest bone segment to the hit point wins)
const WOUND_BONES = [
  ['Hips', 'Spine1'],
  ['Spine1', 'Spine2'],
  ['Spine2', 'Neck'],
  ['Neck', 'Head'],
  ['Head', 'HeadTop_End'],
  ['LeftArm', 'LeftForeArm'],
  ['LeftForeArm', 'LeftHand'],
  ['LeftHand', 'LeftHandMiddle1'],
  ['RightArm', 'RightForeArm'],
  ['RightForeArm', 'RightHand'],
  ['RightHand', 'RightHandMiddle1'],
  ['LeftUpLeg', 'LeftLeg'],
  ['LeftLeg', 'LeftFoot'],
  ['LeftFoot', 'LeftToeBase'],
  ['RightUpLeg', 'RightLeg'],
  ['RightLeg', 'RightFoot'],
  ['RightFoot', 'RightToeBase'],
];
const NO_WOUND_MESH = /eye|brow|lash|hair|teeth|tongue/i;

const rnd = (a, b) => a + Math.random() * (b - a);
const _v = new THREE.Vector3(),
  _v2 = new THREE.Vector3(),
  _v3 = new THREE.Vector3(),
  _q = new THREE.Quaternion(),
  _q2 = new THREE.Quaternion(),
  _m = new THREE.Matrix4(),
  _m2 = new THREE.Matrix4(),
  _s = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
const ZV = new THREE.Vector3(0, 0, 1);

// ------------------------------------------------------------------ textures (canvas, made once)
function canvas(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  return c;
}
// one irregular blob: a few overlapping discs, darker toward the middle
function blob(g, x, y, r, rough, alpha = 1) {
  const n = 7 + Math.floor(rough * 6);
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const d = Math.random() * r * 0.45 * rough;
    const rr = r * rnd(0.45, 0.75);
    g.globalAlpha = alpha * rnd(0.7, 1);
    g.beginPath();
    g.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, rr, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;
}
function drops(g, cx, cy, spread, n, size) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const d = spread * Math.sqrt(Math.random());
    const r = size * rnd(0.25, 1) * (1 - (d / spread) * 0.6);
    g.beginPath();
    g.arc(
      cx + Math.cos(a) * d,
      cy + Math.sin(a) * d,
      Math.max(0.6, r),
      0,
      Math.PI * 2,
    );
    g.fill();
  }
}
// atlas of 8 cells (128 px): white shapes in alpha, the shader tints them (fresh red to dried brown)
function makeAtlas() {
  const S = 128;
  return canvas(S * 4, S * 2, (g) => {
    g.fillStyle = '#fff';
    const cell = (i, fn) => {
      g.save();
      g.translate((i % 4) * S, Math.floor(i / 4) * S);
      g.beginPath();
      g.rect(0, 0, S, S);
      g.clip();
      fn();
      g.restore();
    };
    for (let i = 0; i < 3; i++)
      cell(i, () => {
        blob(g, 64, 64, rnd(16, 22), 1);
        drops(g, 64, 64, 54, 26 + i * 8, 5);
        // a few elongated satellite drops thrown outward
        for (let k = 0; k < 6; k++) {
          const a = Math.random() * Math.PI * 2;
          g.save();
          g.translate(
            64 + Math.cos(a) * rnd(28, 50),
            64 + Math.sin(a) * rnd(28, 50),
          );
          g.rotate(a);
          g.beginPath();
          g.ellipse(0, 0, rnd(4, 8), rnd(1.5, 2.5), 0, 0, Math.PI * 2);
          g.fill();
          g.restore();
        }
      });
    cell(3, () => drops(g, 64, 64, 56, 40, 4));
    cell(4, () => {
      // a pool is never a disc: a body of blood with lobes where it ran along the ground's slight slopes
      blob(g, 64, 64, 34, 1.2);
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2 + rnd(-0.4, 0.4);
        const d = rnd(14, 30);
        blob(g, 64 + Math.cos(a) * d, 64 + Math.sin(a) * d, rnd(10, 20), 1);
      }
      drops(g, 64, 64, 60, 18, 3);
    });
    cell(5, () => {
      // exit spray on a wall: a dense core thrown into long streaks and runs
      blob(g, 40, 64, 14, 1);
      for (let k = 0; k < 30; k++) {
        const a = rnd(-0.5, 0.5);
        const d = rnd(10, 80);
        g.save();
        g.translate(40 + Math.cos(a) * d, 64 + Math.sin(a) * d);
        g.rotate(a);
        g.beginPath();
        g.ellipse(0, 0, rnd(3, 9), rnd(1, 2.6), 0, 0, Math.PI * 2);
        g.fill();
        g.restore();
      }
    });
    cell(6, () => {
      // smear: a wiped band with drag lines and a heavier start
      blob(g, 26, 64, 18, 0.8);
      for (let k = 0; k < 14; k++) {
        const y = 64 + rnd(-16, 16);
        g.globalAlpha = rnd(0.35, 0.85);
        g.fillRect(26, y, rnd(50, 96), rnd(1, 4));
      }
      g.globalAlpha = 1;
    });
    cell(7, () => drops(g, 64, 64, 40, 14, 3));
  });
}
function makeDot(soft) {
  return canvas(32, 32, (g) => {
    const gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(
      soft ? 0.2 : 0.55,
      'rgba(255,255,255,' + (soft ? 0.6 : 1) + ')',
    );
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 32, 32);
  });
}

// ------------------------------------------------------------------ wound mask shader
const WOUND_VERT_DECL = 'varying vec3 vGoreP;\n';
const WOUND_FRAG_DECL = `varying vec3 vGoreP;
uniform vec4 uWound[${W_MAX}];
uniform vec4 uWoundD[${W_MAX}];
uniform vec4 uWoundK[${W_MAX}];
uniform int uWoundN;
float goreHash(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float goreNoise(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(goreHash(i), goreHash(i + vec3(1, 0, 0)), f.x),
      mix(goreHash(i + vec3(0, 1, 0)), goreHash(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(goreHash(i + vec3(0, 0, 1)), goreHash(i + vec3(1, 0, 1)), f.x),
      mix(goreHash(i + vec3(0, 1, 1)), goreHash(i + vec3(1, 1, 1)), f.x), f.y),
    f.z);
}
`;
// uWound: mesh-local centre + stain radius; uWoundD: mesh-local run direction (down at the time of the hit) + age;
// uWoundK: core, soak, bruise, wetness
const WOUND_FRAG_COLOR = `
float goreSoak = 0.0;
{
  float goreCore = 0.0;
  float goreBruise = 0.0;
  for (int i = 0; i < ${W_MAX}; i++) {
    if (i >= uWoundN) break;
    vec4 W = uWound[i];
    vec3 d = vGoreP - W.xyz;
    float along = dot(d, uWoundD[i].xyz);
    // the stain runs downhill: squash the distance along the run direction
    vec3 dr = d - uWoundD[i].xyz * along * (along > 0.0 ? 0.6 : 0.0);
    float dist = length(dr) / W.w;
    float n = goreNoise(vGoreP * (5.0 / W.w)) + 0.5 * goreNoise(vGoreP * (11.0 / W.w));
    float stain = smoothstep(1.0, 0.6, dist + (n - 0.75) * 0.55);
    float core = smoothstep(0.2, 0.09, length(d) / W.w + (n - 0.75) * 0.08);
    vec4 K = uWoundK[i];
    goreSoak = max(goreSoak, stain * K.y * (1.0 - K.z));
    goreBruise = max(goreBruise, stain * K.z);
    goreCore = max(goreCore, core * K.x);
  }
  vec3 blood = diffuseColor.rgb * vec3(0.32, 0.035, 0.03) + vec3(0.09, 0.0, 0.0);
  diffuseColor.rgb = mix(diffuseColor.rgb, blood, goreSoak);
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.55, 0.38, 0.55), goreBruise * 0.7);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.045, 0.004, 0.004), goreCore);
}
`;
const WOUND_FRAG_ROUGH = `
roughnessFactor = mix(roughnessFactor, 0.22, goreSoak * 0.85);
`;
function injectBefore(src, anchors, code) {
  for (const a of anchors) {
    if (src.includes(a)) return src.replace(a, code + '\n' + a);
  }
  return null;
}

export function createGore(game) {
  const THREEScene = game.scene;
  const world = game.world;
  const RAPIER = game.RAPIER;
  const stats = {
    wounds: 0,
    sprays: 0,
    splats: 0,
    pools: 0,
    smears: 0,
    snaps: 0,
    patched: 0,
  };

  function level() {
    const v = game.settings?.gore;
    return v === 'off' || v === 'reduced' ? v : 'full';
  }
  const scaleOf = () => LEVEL_SCALE[level()];

  // ---------------------------------------------------------------- static ray (ground / walls)
  const QF = RAPIER?.QueryFilterFlags;
  const STATIC = QF
    ? QF.EXCLUDE_DYNAMIC | QF.EXCLUDE_KINEMATIC | QF.EXCLUDE_SENSORS
    : 0;
  const ray = RAPIER
    ? new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 })
    : null;
  const rayHit = {
    point: new THREE.Vector3(),
    normal: new THREE.Vector3(),
    toi: 0,
  };
  function castStatic(from, dir, max) {
    if (!world || !ray) return null;
    ray.origin = { x: from.x, y: from.y, z: from.z };
    ray.dir = { x: dir.x, y: dir.y, z: dir.z };
    let h = null;
    try {
      h = world.castRayAndGetNormal(ray, max, true, STATIC);
    } catch (e) {
      return null;
    }
    if (!h) return null;
    rayHit.toi = h.timeOfImpact ?? h.toi;
    rayHit.point.copy(from).addScaledVector(dir, rayHit.toi);
    rayHit.normal.set(h.normal.x, h.normal.y, h.normal.z);
    return rayHit;
  }

  // ---------------------------------------------------------------- world decals (one instanced batch)
  const atlas = new THREE.CanvasTexture(makeAtlas());
  atlas.colorSpace = THREE.SRGBColorSpace;
  atlas.anisotropy = 4;
  const decGeo = new THREE.PlaneGeometry(1, 1);
  const aCell = new THREE.InstancedBufferAttribute(
    new Float32Array(DECAL_N * 2),
    2,
  );
  const aLook = new THREE.InstancedBufferAttribute(
    new Float32Array(DECAL_N * 2),
    2,
  ); // fade, age
  aCell.setUsage(THREE.DynamicDrawUsage);
  aLook.setUsage(THREE.DynamicDrawUsage);
  decGeo.setAttribute('aCell', aCell);
  decGeo.setAttribute('aLook', aLook);
  function decalMaterial() {
    const m = new THREE.MeshStandardMaterial({
      map: atlas,
      color: 0xffffff,
      roughness: 0.25,
      metalness: 0,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    });
    m.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader
        .replace(
          '#include <common>',
          '#include <common>\nattribute vec2 aCell;\nattribute vec2 aLook;\nvarying vec2 vLook;',
        )
        .replace(
          '#include <uv_vertex>',
          '#include <uv_vertex>\nvMapUv = vMapUv * vec2(0.25, 0.5) + aCell;\nvLook = aLook;',
        );
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vLook;')
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
          {
            // fresh blood is a deep wet red; over a couple of minutes it darkens to a dry brown
            float dry = smoothstep(20.0, 150.0, vLook.y);
            vec3 fresh = vec3(0.1, 0.004, 0.002);
            vec3 old = vec3(0.03, 0.011, 0.007);
            diffuseColor.rgb = mix(fresh, old, dry);
            diffuseColor.a = smoothstep(0.25, 0.6, diffuseColor.a) * vLook.x * 0.96;
          }`,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          '#include <roughnessmap_fragment>\nroughnessFactor = mix(0.18, 0.75, smoothstep(20.0, 150.0, vLook.y));',
        );
    };
    m.customProgramCacheKey = () => 'gore-decal-1';
    return m;
  }
  const decMat = decalMaterial();
  const decals = new THREE.InstancedMesh(decGeo, decMat, DECAL_N);
  decals.name = 'gore-decals';
  decals.frustumCulled = false;
  decals.renderOrder = 3;
  decals.receiveShadow = true;
  decals.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const D = Array.from({ length: DECAL_N }, () => ({
    alive: false,
    p: new THREE.Vector3(),
    q: new THREE.Quaternion(),
    s: 0,
    s0: 0,
    grow: 0,
    age: 0,
    life: 0,
    fade: 1,
  }));
  {
    _m.makeScale(0, 0, 0);
    for (let i = 0; i < DECAL_N; i++) decals.setMatrixAt(i, _m);
    THREEScene?.add(decals);
  }
  let decNext = 0;
  function placeDecal(i) {
    const it = D[i];
    _s.set(it.s, it.s, 1);
    decals.setMatrixAt(i, _m.compose(it.p, it.q, _s));
  }
  // kind: 'spatter' | 'drops' | 'pool' | 'streak'; grow: seconds to reach full size (pools)
  function addDecal(kind, point, normal, size, o = {}) {
    const cells = CELL[kind] || CELL.spatter;
    const i = decNext;
    decNext = (decNext + 1) % DECAL_N;
    const it = D[i];
    const n = _v.copy(normal);
    if (n.lengthSq() < 0.01) n.set(0, 1, 0);
    n.normalize();
    it.alive = true;
    it.p.copy(point).addScaledVector(n, 0.008 + (i % 9) * 0.0007);
    it.q.setFromUnitVectors(ZV, n);
    // streaks point along the shot (projected into the wall); everything else at a random angle
    let spin = Math.random() * Math.PI * 2;
    if (o.along) {
      _v2.copy(o.along).addScaledVector(n, -o.along.dot(n));
      if (_v2.lengthSq() > 1e-4) {
        _v3.set(1, 0, 0).applyQuaternion(it.q);
        _v2.normalize();
        spin = Math.atan2(_v3.clone().cross(_v2).dot(n), _v3.dot(_v2));
      }
    }
    it.q.multiply(_q.setFromAxisAngle(ZV, spin));
    it.s0 = o.grow ? size * 0.35 : size;
    it.s = it.s0;
    it.target = size;
    it.grow = o.grow || 0;
    it.age = 0;
    it.life = o.life || 180;
    it.fade = 1;
    const c = cells[Math.floor(Math.random() * cells.length)];
    aCell.setXY(i, (c % 4) * 0.25, 1 - (Math.floor(c / 4) + 1) * 0.5);
    aLook.setXY(i, 1, 0);
    aCell.needsUpdate = true;
    aLook.needsUpdate = true;
    placeDecal(i);
    decals.instanceMatrix.needsUpdate = true;
    stats.splats++;
    return i;
  }
  let lookDirty = false;
  function tickDecals(dt) {
    let dirty = false;
    lookAcc += dt;
    const lookTick = lookAcc > 0.5; // ageing and fades are slow: update the look attribute twice a second
    if (lookTick) lookAcc = 0;
    for (let i = 0; i < DECAL_N; i++) {
      const it = D[i];
      if (!it.alive) continue;
      it.age += dt;
      it.life -= dt;
      if (it.life <= 0) {
        it.alive = false;
        decals.setMatrixAt(i, _m.makeScale(0, 0, 0));
        dirty = true;
        continue;
      }
      if (it.grow && it.s < it.target) {
        // pools spread fast at first and slow down, like blood finding its level (~40 % after 5 s, ~95 % at `grow`)
        const k = 1 - Math.exp((-3 * it.age) / it.grow);
        it.s = it.s0 + (it.target - it.s0) * k;
        if (it.age > it.grow) it.s = it.target;
        placeDecal(i);
        dirty = true;
      }
      if (lookTick) {
        const fade = Math.min(1, it.life / 3);
        aLook.setXY(i, fade, it.age);
        lookDirty = true;
      }
    }
    if (dirty) decals.instanceMatrix.needsUpdate = true;
    if (lookDirty) {
      aLook.needsUpdate = true;
      lookDirty = false;
    }
  }
  let lookAcc = 0;
  function hideAllDecals() {
    for (let i = 0; i < DECAL_N; i++) {
      if (!D[i].alive) continue;
      D[i].alive = false;
      decals.setMatrixAt(i, _m.makeScale(0, 0, 0));
    }
    decals.instanceMatrix.needsUpdate = true;
  }

  // ---------------------------------------------------------------- car smears (meshes parented to the car)
  const smearMat = decMat; // same look; each smear is a small mesh using the atlas cell through its own geometry
  const smearGeo = (() => {
    const g = new THREE.PlaneGeometry(1, 1);
    const n = g.attributes.position.count;
    const cell = CELL.smear[0];
    const c = new Float32Array(n * 2);
    const l = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      c[i * 2] = (cell % 4) * 0.25;
      c[i * 2 + 1] = 1 - (Math.floor(cell / 4) + 1) * 0.5;
      l[i * 2] = 1;
      l[i * 2 + 1] = 0;
    }
    // the decal shader reads aCell / aLook as plain vertex attributes here (one smear per mesh)
    g.setAttribute('aCell', new THREE.BufferAttribute(c, 2));
    g.setAttribute('aLook', new THREE.BufferAttribute(l, 2));
    return g;
  })();
  const smears = Array.from({ length: SMEAR_N }, () => {
    const m = new THREE.Mesh(smearGeo, smearMat);
    m.name = 'gore-smear';
    m.renderOrder = 3;
    m.visible = false;
    m.userData.age = 0;
    return m;
  });
  let smearNext = 0;
  const raycaster = new THREE.Raycaster();
  const _hits = [];
  // the car's own visual surface where the body met it (a three.js ray against the car meshes, once per hit)
  function carSurface(v, from, toward) {
    const root = v.mesh;
    if (!root) return null;
    raycaster.set(from, toward);
    raycaster.near = 0;
    raycaster.far = 3;
    _hits.length = 0;
    try {
      raycaster.intersectObject(root, true, _hits);
    } catch (e) {
      return null;
    }
    for (const h of _hits) {
      if (!h.face || h.object.name === 'gore-smear' || !h.object.visible)
        continue;
      if (/glass|window|light|lamp|wheel|tire|tyre/i.test(h.object.name))
        continue;
      const n = h.face.normal.clone().transformDirection(h.object.matrixWorld);
      if (n.dot(toward) > 0) n.negate();
      return { point: h.point, normal: n };
    }
    return null;
  }
  function smear(v, point, dir, size = 0.55) {
    if (level() !== 'full' || !v?.mesh) return false;
    // a car that has (almost) stopped has no travel direction (velDir is null): smear straight down its side
    if (!dir) dir = UP;
    const c = v.body?.translation?.() || v.mesh.position;
    _v.set(c.x, point.y, c.z).sub(point);
    if (_v.lengthSq() < 1e-4) _v.copy(dir).negate();
    _v.normalize();
    const from = point.clone().addScaledVector(_v, -0.6);
    const s = carSurface(v, from, _v.clone());
    if (!s) return false;
    const m = smears[smearNext];
    smearNext = (smearNext + 1) % SMEAR_N;
    m.parent?.remove(m);
    // world placement first, then expressed in the car's frame so it rides along
    _q.setFromUnitVectors(ZV, s.normal);
    const along = dir.clone().addScaledVector(s.normal, -dir.dot(s.normal));
    if (along.lengthSq() > 1e-4) {
      _v3.set(1, 0, 0).applyQuaternion(_q);
      along.normalize();
      const spin = Math.atan2(
        _v3.clone().cross(along).dot(s.normal),
        _v3.dot(along),
      );
      _q.multiply(_q2.setFromAxisAngle(ZV, spin));
    }
    v.mesh.updateMatrixWorld(true);
    _m.compose(
      s.point.clone().addScaledVector(s.normal, 0.006),
      _q,
      _s.set(size * 1.6, size * 0.7, 1),
    );
    _m2.copy(v.mesh.matrixWorld).invert().multiply(_m);
    _m2.decompose(m.position, m.quaternion, m.scale);
    m.visible = true;
    m.userData.age = 0;
    v.mesh.add(m);
    stats.smears++;
    return true;
  }

  // ---------------------------------------------------------------- spray particles (camera-facing, instanced)
  const dotTex = new THREE.CanvasTexture(makeDot(false));
  const mistTex = new THREE.CanvasTexture(makeDot(true));
  const partUniforms = { uLight: { value: 1 } };
  function partMaterial(tex, additiveMist) {
    return new THREE.ShaderMaterial({
      uniforms: { map: { value: tex }, uLight: partUniforms.uLight },
      vertexShader: `
        attribute float aAlpha;
        attribute float aStretch;
        varying vec2 vUv;
        varying float vAlpha;
        void main() {
          vUv = uv;
          vAlpha = aAlpha;
          vec4 mv = modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
          float sc = length(instanceMatrix[0].xyz);
          mv.xy += position.xy * sc * vec2(1.0, aStretch);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        uniform sampler2D map;
        uniform float uLight;
        varying vec2 vUv;
        varying float vAlpha;
        void main() {
          float a = texture2D(map, vUv).a * vAlpha;
          if (a < 0.02) discard;
          gl_FragColor = vec4(vec3(0.16, 0.006, 0.009) * uLight, a);
          #include <colorspace_fragment>
        }`,
      transparent: true,
      depthWrite: false,
      blending: additiveMist ? THREE.NormalBlending : THREE.NormalBlending,
    });
  }
  function makeParts(n, tex) {
    const g = new THREE.PlaneGeometry(1, 1);
    const aA = new THREE.InstancedBufferAttribute(new Float32Array(n), 1);
    const aS = new THREE.InstancedBufferAttribute(
      new Float32Array(n).fill(1),
      1,
    );
    aA.setUsage(THREE.DynamicDrawUsage);
    aS.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aAlpha', aA);
    g.setAttribute('aStretch', aS);
    const mesh = new THREE.InstancedMesh(g, partMaterial(tex), n);
    mesh.frustumCulled = false;
    mesh.renderOrder = 4;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    _m.makeScale(0, 0, 0);
    for (let i = 0; i < n; i++) mesh.setMatrixAt(i, _m);
    THREEScene?.add(mesh);
    const P = Array.from({ length: n }, () => ({
      alive: false,
      p: new THREE.Vector3(),
      v: new THREE.Vector3(),
      s0: 0,
      s1: 0,
      age: 0,
      life: 1,
      drag: 1,
      grav: 9.81,
      floor: -1e9,
      a: 1,
      mark: false,
    }));
    return { mesh, aA, aS, P, next: 0, n };
  }
  const drops3 = makeParts(PART_N, dotTex);
  const mist = makeParts(96, mistTex);
  drops3.mesh.name = 'gore-drops';
  mist.mesh.name = 'gore-mist';
  function emit(sys, p, o) {
    const i = sys.next;
    sys.next = (sys.next + 1) % sys.n;
    const it = sys.P[i];
    it.alive = true;
    it.p.copy(p);
    it.v.set(o.vx, o.vy, o.vz);
    it.s0 = o.s0;
    it.s1 = o.s1;
    it.age = 0;
    it.life = o.life;
    it.drag = o.drag;
    it.grav = o.grav;
    it.floor = o.floor ?? -1e9;
    it.a = o.a;
    it.mark = !!o.mark;
  }
  let landMarks = 0; // ground drops left by one spray (capped)
  function tickParts(sys, dt) {
    let any = false;
    for (let i = 0; i < sys.n; i++) {
      const it = sys.P[i];
      if (!it.alive) continue;
      any = true;
      it.age += dt;
      if (it.age >= it.life) {
        it.alive = false;
        sys.mesh.setMatrixAt(i, _m.makeScale(0, 0, 0));
        continue;
      }
      it.v.y -= it.grav * dt;
      it.v.multiplyScalar(Math.exp(-it.drag * dt));
      it.p.addScaledVector(it.v, dt);
      if (it.p.y < it.floor) {
        // a drop reached the ground: it stops there, and a few of them leave a mark
        it.alive = false;
        sys.mesh.setMatrixAt(i, _m.makeScale(0, 0, 0));
        if (it.mark && landMarks > 0) {
          landMarks--;
          _v2.set(it.p.x, it.floor, it.p.z);
          addDecal('drops', _v2, UP, rnd(0.08, 0.18), { life: 150 });
        }
        continue;
      }
      const k = it.age / it.life;
      const s = it.s0 + (it.s1 - it.s0) * k;
      _s.set(s, s, s);
      sys.mesh.setMatrixAt(i, _m.compose(it.p, _q.identity(), _s));
      sys.aA.setX(i, it.a * (1 - k * k));
      const sp = it.v.length();
      sys.aS.setX(i, Math.min(3, 1 + sp * 0.12));
    }
    if (any) {
      sys.mesh.instanceMatrix.needsUpdate = true;
      sys.aA.needsUpdate = true;
      sys.aS.needsUpdate = true;
    }
  }
  // impact spray: amount ~ 0.5 (pistol to a limb) .. 1.5 (shotgun / rifle to the torso)
  const _dir = new THREE.Vector3();
  function spray(point, dir, amount = 1, o = {}) {
    const k = scaleOf();
    if (k <= 0 || !point || nearMinorHit(point)) return;
    stats.sprays++;
    _dir.copy(dir || UP);
    if (_dir.lengthSq() < 1e-6) _dir.copy(UP);
    _dir.normalize();
    const g = castStatic(
      _v3.set(point.x, point.y + 0.2, point.z),
      _v.set(0, -1, 0),
      3.5,
    );
    const floor = g ? g.point.y + 0.01 : point.y - 1.2;
    landMarks = level() === 'full' ? Math.round(2 + amount * 2) : 0;
    const a = Math.max(0.2, amount) * k;
    // forward droplets (out of the exit side, along the shot) and a smaller back-spatter toward the shooter
    const nF = Math.round(10 * a + 4);
    for (let i = 0; i < nF; i++) {
      const sp = rnd(1.5, 5.5) * (0.7 + amount * 0.3);
      emit(drops3, point, {
        vx: _dir.x * sp + rnd(-1, 1),
        vy: _dir.y * sp + rnd(-0.3, 1.6),
        vz: _dir.z * sp + rnd(-1, 1),
        s0: rnd(0.012, 0.03),
        s1: rnd(0.02, 0.045),
        life: rnd(0.5, 1.1),
        drag: 0.9,
        grav: 9.81,
        floor,
        a: 0.95,
        mark: i % 3 === 0,
      });
    }
    const nB = Math.round(4 * a + 2);
    for (let i = 0; i < nB; i++) {
      const sp = rnd(0.8, 2.6);
      emit(drops3, point, {
        vx: -_dir.x * sp + rnd(-0.6, 0.6),
        vy: rnd(0, 1.4),
        vz: -_dir.z * sp + rnd(-0.6, 0.6),
        s0: rnd(0.01, 0.022),
        s1: rnd(0.015, 0.03),
        life: rnd(0.35, 0.7),
        drag: 1.4,
        grav: 9.81,
        floor,
        a: 0.9,
      });
    }
    // a fine mist puff that hangs for a moment
    const nM = Math.round(2 + a * 2);
    for (let i = 0; i < nM; i++)
      emit(mist, point, {
        vx: _dir.x * rnd(0.4, 1.4) + rnd(-0.3, 0.3),
        vy: rnd(-0.1, 0.4),
        vz: _dir.z * rnd(0.4, 1.4) + rnd(-0.3, 0.3),
        s0: 0.06 + 0.05 * amount,
        s1: 0.22 + 0.2 * amount,
        life: rnd(0.25, 0.45) + 0.1 * amount,
        drag: 4,
        grav: 0.6,
        a: 0.5 * Math.min(1, k + 0.3),
      });
  }

  // ---------------------------------------------------------------- wounds (character shader mask)
  const WU = {
    uWound: { value: Array.from({ length: W_MAX }, () => new THREE.Vector4()) },
    uWoundD: {
      value: Array.from({ length: W_MAX }, () => new THREE.Vector4()),
    },
    uWoundK: {
      value: Array.from({ length: W_MAX }, () => new THREE.Vector4()),
    },
    uWoundN: { value: 0 },
  };
  function canPatch(m) {
    return (
      !!m &&
      !m.userData.gorePatched &&
      (m.isMeshStandardMaterial ||
        m.isMeshPhysicalMaterial ||
        m.isMeshLambertMaterial)
    );
  }
  // the wound shader hooks for material m, built on top of the hooks it has now
  function woundHooks(m) {
    const prev = m.onBeforeCompile;
    const prevKey = m.customProgramCacheKey;
    const onBeforeCompile = function goreCompile(sh, r) {
      prev?.call(this, sh, r);
      if (!sh.vertexShader.includes('#include <project_vertex>')) return;
      sh.vertexShader = (WOUND_VERT_DECL + sh.vertexShader).replace(
        '#include <project_vertex>',
        'vGoreP = transformed;\n#include <project_vertex>',
      );
      const f1 = injectBefore(
        sh.fragmentShader,
        ['#include <roughnessmap_fragment>', '#include <emissivemap_fragment>'],
        WOUND_FRAG_COLOR,
      );
      if (!f1) return;
      const f2 =
        injectBefore(
          f1,
          ['#include <normal_fragment_begin>'],
          WOUND_FRAG_ROUGH,
        ) || f1;
      sh.fragmentShader = WOUND_FRAG_DECL + f2;
      sh.uniforms.uWound = WU.uWound;
      sh.uniforms.uWoundD = WU.uWoundD;
      sh.uniforms.uWoundK = WU.uWoundK;
      sh.uniforms.uWoundN = WU.uWoundN;
      m.userData.goreProgram = true;
    };
    const customProgramCacheKey = function () {
      return (prevKey ? prevKey.call(this) : '') + '|gore-wound-1';
    };
    const prevOBR = m.onBeforeRender;
    const onBeforeRender = function goreRender(
      renderer,
      scene,
      camera,
      geometry,
      object,
      group,
    ) {
      prevOBR?.call(this, renderer, scene, camera, geometry, object, group);
      uploadWounds(renderer, this, object);
    };
    return { onBeforeCompile, customProgramCacheKey, onBeforeRender };
  }
  function patchMaterial(m) {
    if (!canPatch(m) || m.userData.goreWarming) return;
    m.userData.gorePatched = true;
    stats.patched++;
    const hooks = warmHooks.get(m) || woundHooks(m);
    warmHooks.delete(m);
    m.onBeforeCompile = hooks.onBeforeCompile;
    m.customProgramCacheKey = hooks.customProgramCacheKey;
    m.onBeforeRender = hooks.onBeforeRender;
    m.needsUpdate = true;
  }

  // Perf (Nov 25, the swamp fight crash: 2-8 s frames right after the shooting started). Patching a material switches
  // it to a new shader program at its next draw, and three.js compiled and linked that program inside the frame (a
  // skinned physical character material: hundreds of ms on Metal, the hero's 4K materials more; every person hit for
  // the first time added more). The wound variant is now compiled in the background first: a clone of the material with
  // the same hooks (so the same program key) is compiled for the character's real meshes between frames, and the real
  // materials switch once the GPU has linked it (usually a few frames: the first wound shows that much later). A program
  // that is still not ready after WARM_MAX_MS switches anyway. ?gorewarm=0 = old (patched at once).
  const WARM_ON = !(
    typeof location !== 'undefined' && /[?&]gorewarm=0\b/.test(location.search)
  );
  const WARM_MAX_MS = 4000;
  const warming = []; // { mats, clones, progs, t, done }
  const warmHooks = new WeakMap(); // material -> the hooks its clone was compiled with
  const fakeRoot = {
    list: [],
    traverse(cb) {
      for (let i = 0; i < this.list.length; i++) cb(this.list[i]);
    },
    traverseVisible() {
      /* the meshes hold no lights */
    },
  };
  function compileWoundVariants(meshes) {
    const r = game.renderer;
    if (!WARM_ON || !r || !game.camera || !game.scene) return false;
    const mats = [];
    const clones = new Map();
    for (const mesh of meshes) {
      for (const m of [].concat(mesh.material)) {
        if (!canPatch(m) || m.userData.goreWarming || clones.has(m)) continue;
        let c = null;
        try {
          const hooks = woundHooks(m);
          c = m.clone();
          c.onBeforeCompile = hooks.onBeforeCompile;
          c.customProgramCacheKey = hooks.customProgramCacheKey;
          // the real material gets these very hooks later: the same program key, so it finds the compiled program
          warmHooks.set(m, hooks);
        } catch (e) {
          continue; // not clonable (odd userData): patched at once instead
        }
        m.userData.goreWarming = true;
        clones.set(m, c);
        mats.push(m);
      }
    }
    if (!mats.length) return false;
    // each mesh compiled with its clone in place of its material (same geometry, skinning, shadows: the same key)
    fakeRoot.list.length = 0;
    const swaps = [];
    for (const mesh of meshes) {
      const list = [].concat(mesh.material);
      if (!list.some((m) => clones.has(m))) continue;
      swaps.push([mesh, mesh.material]);
      mesh.material = Array.isArray(mesh.material)
        ? list.map((m) => clones.get(m) || m)
        : clones.get(mesh.material);
      fakeRoot.list.push(mesh);
    }
    try {
      compileForGame(r, THREE, fakeRoot, game.camera, game.scene);
    } catch (e) {
      // drawn (and compiled) at the switch instead
    } finally {
      for (const [mesh, mat] of swaps) mesh.material = mat;
      fakeRoot.list.length = 0;
    }
    const progs = [];
    for (const c of clones.values()) {
      const p = r.properties.get(c)?.currentProgram;
      if (p) progs.push(p);
    }
    warming.push({
      mats,
      clones: [...clones.values()],
      progs,
      t: performance.now(),
      done: 0,
    });
    stats.warmed = (stats.warmed || 0) + mats.length;
    return true;
  }
  function programReady(p) {
    if (game.progPoll) return game.progPoll.ok(p);
    return !p.isReady || p.isReady();
  }
  // linked variants: the real materials switch; their clones are let go a few seconds later (by then the real
  // materials hold the program too, so releasing the clones never deletes it)
  function tickWarming() {
    const now = performance.now();
    for (let i = warming.length - 1; i >= 0; i--) {
      const w = warming[i];
      if (w.done) {
        if (now - w.done > 8000) {
          for (const c of w.clones) c.dispose();
          warming.splice(i, 1);
        }
        continue;
      }
      const late = now - w.t > WARM_MAX_MS;
      if (!late && !w.progs.every(programReady)) continue;
      if (late) stats.warmLate = (stats.warmLate || 0) + 1;
      for (const m of w.mats) {
        delete m.userData.goreWarming;
        patchMaterial(m);
      }
      w.done = now;
    }
  }
  const _wm = new THREE.Matrix4();
  const _wp = new THREE.Vector3();
  const _wd = new THREE.Vector3();
  // fill the shared wound uniforms with this object's wounds (mesh-local, current pose) and push them to the program:
  // materials are shared between people, so the values go up per object, right before it is drawn
  function uploadWounds(renderer, mat, object) {
    const W = object.userData.goreW;
    const k = scaleOf();
    let n = 0;
    if (W && k > 0 && W.list.length) {
      _wm.copy(object.matrixWorld).invert();
      const meshScale = object.matrixWorld.getMaxScaleOnAxis() || 1;
      const now = clockNow();
      const reduced = level() === 'reduced';
      for (const w of W.list) {
        if (n >= W_MAX) break;
        w.bone.updateWorldMatrix?.(false, false);
        _wp.copy(w.local).applyMatrix4(w.bone.matrixWorld).applyMatrix4(_wm);
        _wd
          .copy(w.down)
          .transformDirection(w.bone.matrixWorld)
          .transformDirection(_wm);
        const age = now - w.t;
        // the stain spreads over the first seconds after the hit
        const grow = Math.min(1, 0.35 + (age / 4) * 0.65);
        const r = (w.r * grow * (reduced ? 0.6 : 1)) / meshScale;
        WU.uWound.value[n].set(_wp.x, _wp.y, _wp.z, r);
        WU.uWoundD.value[n].set(_wd.x, _wd.y, _wd.z, age);
        WU.uWoundK.value[n].set(reduced ? 0 : w.core, w.soak, w.bruise, 1);
        n++;
      }
    }
    WU.uWoundN.value = n;
    const pr = renderer.properties?.get(mat)?.currentProgram;
    if (!pr || !mat.userData.goreProgram) return;
    try {
      const gl = renderer.getContext();
      renderer.state.useProgram(pr.program);
      const u = pr.getUniforms();
      u.setValue(gl, 'uWoundN', n);
      if (n) {
        u.setValue(gl, 'uWound', WU.uWound.value);
        u.setValue(gl, 'uWoundD', WU.uWoundD.value);
        u.setValue(gl, 'uWoundK', WU.uWoundK.value);
      }
    } catch (e) {
      /* the next material refresh uploads the shared values */
    }
  }
  const clockNow = () => game.clock?.elapsed ?? performance.now() / 1000;
  // kids and teens never bleed (same rule as the ragdoll's breaks: src/npc/ragdoll.js isMinor)
  function minor(target, ch = charOf(target)) {
    const owner =
      target && !target.getBone && target !== 'player' ? target : null;
    return isMinor(ch, owner);
  }
  const minorHit = { p: new THREE.Vector3(), t: -1e9 };
  function nearMinorHit(p) {
    return (
      clockNow() - minorHit.t < 0.3 &&
      minorHit.p.distanceToSquared(p) < 1.5 * 1.5
    );
  }
  function charOf(target) {
    if (!target) return null;
    if (target === 'player' || target === game.player)
      return game.playerCharacter || null;
    if (target.getBone) return target;
    return target.char || null;
  }
  function meshesOf(ch) {
    const out = [];
    (ch.model || ch.root)?.traverse?.((o) => {
      if (o.isSkinnedMesh && !NO_WOUND_MESH.test(o.name)) out.push(o);
    });
    return out;
  }
  // nearest bone segment to a world point
  function nearestBone(ch, point) {
    let best = null;
    let bd = Infinity;
    for (const [a, b] of WOUND_BONES) {
      const A = ch.getBone(a);
      if (!A) continue;
      const B = ch.getBone(b);
      A.getWorldPosition(_v);
      if (B) B.getWorldPosition(_v2);
      else _v2.copy(_v);
      _v3.subVectors(_v2, _v);
      const L2 = _v3.lengthSq();
      const t =
        L2 > 1e-8
          ? THREE.MathUtils.clamp(
              _v.clone().sub(point).negate().dot(_v3) / L2,
              0,
              1,
            )
          : 0;
      const d = _v.addScaledVector(_v3, t).distanceToSquared(point);
      if (d < bd) {
        bd = d;
        best = A;
      }
    }
    return best;
  }
  function wound(target, point, normal, kind = 'bullet') {
    if (level() === 'off' || !point) return null;
    const ch = charOf(target);
    if (!ch?.getBone || minor(target, ch)) return null;
    const spec = WOUND[kind] || WOUND.bullet;
    const bone = nearestBone(ch, point);
    if (!bone) return null;
    let W = ch.__gore;
    if (!W) {
      W = ch.__gore = { list: [] };
    }
    if (!W.meshes) {
      W.meshes = meshesOf(ch);
      for (const m of W.meshes) m.userData.goreW = W;
      if (!compileWoundVariants(W.meshes)) {
        for (const m of W.meshes) {
          for (const mt of [].concat(m.material)) patchMaterial(mt);
        }
      }
    }
    bone.updateWorldMatrix(true, false);
    _m.copy(bone.matrixWorld).invert();
    // the centre sits just under the surface along the shot, so the mask catches skin and clothes around the hole
    const n =
      normal && normal.lengthSq() > 1e-6
        ? _v2.copy(normal).normalize()
        : _v2.set(0, 0, 0);
    const local = point.clone().addScaledVector(n, -0.01).applyMatrix4(_m);
    const down = new THREE.Vector3(0, -1, 0).transformDirection(_m);
    const w = {
      bone,
      local,
      down,
      r: spec.r * rnd(0.85, 1.2),
      core: spec.core,
      soak: spec.soak,
      bruise: spec.bruise,
      kind,
      t: clockNow(),
    };
    // a new wound close to an old one of the same kind replaces it (keeps the 8 slots for distinct wounds)
    const same = W.list.findIndex(
      (o) =>
        o.bone === bone &&
        o.kind === kind &&
        o.local.distanceTo(local) <
          0.03 * (1 / (bone.matrixWorld.getMaxScaleOnAxis() || 1)),
    );
    if (same >= 0) W.list.splice(same, 1);
    W.list.push(w);
    if (W.list.length > W_MAX) W.list.shift();
    stats.wounds++;
    return w;
  }
  function clear(target) {
    const ch = charOf(target);
    if (ch?.__gore) ch.__gore.list.length = 0;
  }
  function woundCount(target) {
    return charOf(target)?.__gore?.list.length || 0;
  }

  // ---------------------------------------------------------------- pools under downed bodies
  const bleeders = []; // { ch, rd, t, size, done }
  function pool(target, size = 0.9) {
    if (level() === 'off') return false;
    if (target?.isVector3) return placePool(target, size);
    const ch = charOf(target);
    if (!ch?.getBone || minor(target, ch)) return false;
    if (bleeders.some((b) => b.ch === ch && !b.done)) return true;
    bleeders.push({ ch, t: 0, size, done: false });
    if (bleeders.length > 24) bleeders.shift();
    return true;
  }
  function placePool(at, size) {
    const g = castStatic(
      _v3.set(at.x, at.y + 0.6, at.z),
      _v.set(0, -1, 0),
      2.5,
    );
    if (!g || g.normal.y < 0.6) return false;
    const k = level() === 'reduced' ? 0.55 : 1;
    // grows over ~20 s (fast at first); a big pool for torso / head wounds, smaller for limbs
    addDecal('pool', g.point, g.normal, size * k * rnd(0.9, 1.15), {
      grow: 20,
      life: 300,
    });
    stats.pools++;
    return true;
  }
  // where the blood comes out: the lowest wound (blood runs down to the ground there), else between hips and chest
  function bleedPoint(ch) {
    let best = null;
    for (const w of ch.__gore?.list || []) {
      if (w.bruise) continue;
      w.bone.updateWorldMatrix(true, false);
      _v.copy(w.local).applyMatrix4(w.bone.matrixWorld);
      if (!best || _v.y < best.y) best = _v.clone();
    }
    if (best) return best;
    const hips = ch.getBone('Hips');
    if (!hips) return null;
    const chest = ch.getBone('Spine2') || hips;
    hips.getWorldPosition(_v2);
    chest.getWorldPosition(_v3);
    return _v2.lerp(_v3, 0.5).clone();
  }
  function tickBleeders(dt) {
    for (const b of bleeders) {
      if (b.done) continue;
      b.t += dt;
      // wait until the body lies still: the pool starts where it came to rest
      const rd = BY_CHAR.get(b.ch);
      // starts as the body comes to rest (or 1.2 s after it went down, if it keeps twitching)
      const still =
        !rd || rd.frozen || rd.settled || (rd.modeT > 1.2 && rd.still > 0.1);
      if (!still && b.t < 4) continue;
      b.done = true;
      // a despawned (pooled, parked far below the world) character leaves no pool
      if (!b.ch.root?.parent || b.ch.root.visible === false) continue;
      const at = bleedPoint(b.ch);
      if (at && at.y > -50) placePool(at, b.size);
    }
  }

  // ---------------------------------------------------------------- splats (exit wounds, landings)
  function splat(point, normal, size = 0.4, kind = 'spatter', o = {}) {
    const k = level();
    if (k === 'off' || !point || nearMinorHit(point)) return false;
    if (k === 'reduced' && kind !== 'pool') return false;
    addDecal(kind, point, normal || UP, size, o);
    return true;
  }
  // blood thrown out of an exit wound lands on whatever is behind the victim
  function exitSplat(point, dir, amount = 1) {
    if (level() !== 'full') return false;
    const d = _dir.copy(dir).normalize();
    const from = _v.copy(point).addScaledVector(d, 0.3);
    const h = castStatic(from, d, 4.5);
    if (h) {
      const size = 0.25 + 0.12 * h.toi + 0.15 * amount;
      addDecal(
        h.normal.y > 0.7 ? 'spatter' : 'streak',
        h.point,
        h.normal,
        Math.min(1.1, size),
        {
          along: d,
        },
      );
      return true;
    }
    // nothing behind: it rains onto the ground a little further on
    _v2.copy(point).addScaledVector(d, rnd(0.8, 2.2));
    const g = castStatic(
      _v3.set(_v2.x, _v2.y + 0.5, _v2.z),
      _v.set(0, -1, 0),
      3,
    );
    if (g)
      addDecal('spatter', g.point, g.normal, 0.3 + 0.15 * amount, { along: d });
    return !!g;
  }

  // ---------------------------------------------------------------- sounds
  function play(name, point, volume) {
    try {
      game.audio?.play?.(name, { position: point, volume });
    } catch (e) {
      /* audio optional */
    }
  }
  // blood and gore sounds (combat bank: blood_spatter, gore_squish, gore_rip, gore_scream, real recordings since
  // Nov 20): 'off' plays none of them, 'reduced' plays the wet ones at half level and never the rip or the scream.
  // Each kind waits a moment before it can play again, so a burst of hits is one wet sound, not a stutter.
  const goreT = {};
  const GORE_GAP = {
    blood_spatter: 0.22,
    gore_squish: 0.3,
    gore_rip: 1.5,
    gore_scream: 25,
  };
  function goreSound(name, point, volume, delay = 0) {
    const lv = level();
    if (lv === 'off' || !point) return false;
    if (lv === 'reduced' && (name === 'gore_rip' || name === 'gore_scream'))
      return false;
    const now = clockNow();
    if (now - (goreT[name] ?? -1e9) < (GORE_GAP[name] ?? 0.2)) return false;
    goreT[name] = now;
    const v = volume * (lv === 'reduced' ? 0.5 : 1);
    const p = point.clone ? point.clone() : point;
    if (delay > 0) setTimeout(() => play(name, p, v), delay * 1000);
    else play(name, p, v);
    return true;
  }
  // violent: 0..1 (how far past the break threshold); spine / hips crunch, limbs snap
  function boneSnap(point, o = {}) {
    stats.snaps++;
    const lv = level();
    if (lv === 'off') {
      play('punch_body', point, 0.5);
      return;
    }
    const crunch = /spine|chest|hip|neck/.test(o.joint || '');
    play(
      crunch ? 'bone_crack' : 'bone_snap',
      point,
      lv === 'reduced' ? 0.55 : 0.95,
    );
    // an open fracture is wet as well
    if ((o.violent ?? 0) > 0.5) goreSound('gore_squish', point, 0.4, 0.02);
    // an open fracture on the most violent breaks: a little blood where the bone went through
    if (lv === 'full' && (o.violent ?? 0) > 0.5 && point) {
      spray(point, UP, 0.35);
      if (o.char) wound(o.char, point, null, 'knife');
    }
  }

  // ---------------------------------------------------------------- game events
  const HEAVY_W =
    /shot|saw|pump|snip|rifle|carb|ak|m4|marks|heavy|lmg|minigun|magnum|deagle|revol/i;
  function woundKindFor(e) {
    const w = String(e.weapon || '');
    if (e.kind === 'bullet') {
      if (/shot|saw|pump/i.test(w)) return 'shotgun';
      if (HEAVY_W.test(w)) return 'rifle';
      return 'bullet';
    }
    if (/knife|machete|blade|bottle/i.test(w)) return 'knife';
    // Nov 22 (user: falls should not bleed): a fall grazes only when it nearly kills
    if (e.kind === 'car' || e.kind === 'train') return 'abrasion';
    if (e.kind === 'fall' && (e.damage ?? 0) >= 60) return 'abrasion';
    if (e.kind === 'melee' && (e.damage ?? 0) >= 20) return 'bruise';
    return null;
  }
  const THICK = {
    head: 0.16,
    torso: 0.24,
    chest: 0.24,
    stomach: 0.22,
    arm: 0.08,
    leg: 0.12,
  };
  function onHit(e) {
    if (!e || (e.target !== 'ped' && e.target !== 'player')) return;
    const target = e.target === 'player' ? 'player' : e.object;
    const point = e.point;
    if (!target || !point?.isVector3) return;
    if (minor(target)) {
      // weapons.js sprays right after the hit event: that spray (and any blood decal) is dropped too
      minorHit.p.copy(point);
      minorHit.t = clockNow();
      return;
    }
    const kind = woundKindFor(e);
    // shot direction: the event's normal faces back toward the shooter
    // its own vector: wound() -> nearestBone() reuses the _v scratch, which threw exit wounds (and their spatter)
    // far off the body
    const dir = e.normal ? new THREE.Vector3().copy(e.normal).negate() : null;
    if (kind) wound(target, point, e.normal || null, kind);
    if (kind === 'knife') goreSound('gore_squish', point, 0.45);
    // Nov 22 (user: "if it's a really hard perfect punch, then maybe a blood squirt"): only a heavy blow (combo
    // finisher / sprint punch, strength 1) to the head, or one that hits 30+, splits the skin: a small squirt
    if (
      (e.kind === 'punch' || e.kind === 'melee') &&
      (e.strength ?? 0) >= 1 &&
      (e.zone === 'head' || (e.damage ?? 0) >= 30)
    ) {
      const d = e.normal
        ? new THREE.Vector3()
            .copy(e.normal)
            .setY(Math.max(0.25, e.normal.y || 0))
        : UP;
      spray(point, d, 0.22);
      stats.meleeSquirts = (stats.meleeSquirts || 0) + 1;
    }
    if (e.kind === 'bullet' && dir) {
      const heavy = kind !== 'bullet' || e.zone === 'head';
      // big calibers (and head shots) go through: an exit wound on the far side, and blood on what is behind
      if (heavy) {
        const t = THICK[e.zone] ?? 0.2;
        const exit = point.clone().addScaledVector(dir, t);
        wound(target, exit, dir.clone(), 'exit');
        exitSplat(exit, dir, kind === 'shotgun' ? 0.6 : 1);
        spray(exit, dir, 0.6);
        // what came out the far side lands a moment later
        goreSound(
          'blood_spatter',
          exit,
          kind === 'shotgun' ? 0.7 : 0.5,
          0.06 + Math.random() * 0.1,
        );
      }
    }
    if (e.kind === 'car') {
      const kmh = (e.damage ?? 30) / 1.5;
      play('body_car_hit', point, Math.min(1, 0.45 + kmh / 80));
      // at speed: the heavy fatal layer (core/audio.js 'fatal_hit', also with gore off), the wet crush, and past
      // 80 km/h now and then a tear
      if (kmh > 45)
        play('fatal_hit', point, Math.min(1, 0.35 + (kmh - 45) / 60));
      if (kmh > 35)
        goreSound('gore_squish', point, Math.min(0.9, 0.3 + kmh / 150), 0.03);
      if (kmh > 80 && Math.random() < 0.6)
        goreSound('gore_rip', point, 0.7, 0.05);
      const v = e.vehicle || nearestVehicle(point);
      if (v && kmh > 25)
        smear(v, point, v.body?.linvel ? velDir(v) : UP, 0.4 + kmh / 160);
      if (kmh > 35) spray(point, velDir(v) || UP, 0.4 + kmh / 120);
    }
  }
  function velDir(v) {
    const lv = v?.body?.linvel?.();
    if (!lv) return null;
    const d = new THREE.Vector3(lv.x, 0, lv.z);
    return d.lengthSq() > 0.01 ? d.normalize() : null;
  }
  function nearestVehicle(p) {
    let best = null;
    let bd = 16;
    for (const v of game.vehicles?.list || []) {
      const t = v.body?.translation?.();
      if (!t) continue;
      const d = (t.x - p.x) ** 2 + (t.z - p.z) ** 2;
      if (d < bd) {
        bd = d;
        best = v;
      }
    }
    return best;
  }
  game.on?.('hit', onHit);
  // a train (src/world/metro): the body hit, the fatal layer and the tear (the wound and blood come from onHit)
  game.on?.('hit', (e) => {
    if (e?.kind !== 'train' || !e.point?.isVector3) return;
    play('body_car_hit', e.point, 1);
    play('fatal_hit', e.point, 1);
    // the tear is gore: never on a kid or a teen
    const t = e.target === 'player' ? 'player' : e.object;
    if (!(t && typeof t === 'object' && minor(t)))
      goreSound('gore_rip', e.point, 0.9, 0.04);
  });
  // now and then a man who survives a bad break screams (the recording is a man's voice): never on a death, never
  // the player, at most once every 25 s, full gore only (goreSound)
  game.on?.('boneBreak', (e) => {
    const o = e?.owner;
    // (kids never get breaks: src/npc/ragdollApi.js onBreak)
    if (
      !o ||
      e.lethal ||
      o === game.player ||
      o.dead ||
      !/^(arm|leg)/.test(e.limb || '')
    )
      return;
    const fem =
      o.female ??
      (o.gender ? /^f/i.test(o.gender) : o.sex ? /^f/i.test(o.sex) : null) ??
      (o._vf ??= Math.random() < 0.5);
    if (fem || Math.random() > 0.3) return;
    goreSound('gore_scream', e.point, 0.8, 0.15);
  });
  game.on?.('settings:changed', (e) => {
    if (e?.key === 'gore' && e.value === 'off') {
      hideAllDecals();
      for (const m of smears) m.visible = false;
    }
  });

  // ---------------------------------------------------------------- per frame
  let lightT = 0;
  let lights = null;
  // spray particles are unlit: scale them by how bright the scene is (no glowing red mist at night)
  function sceneLight(dt) {
    lightT -= dt;
    if (lightT > 0) return;
    lightT = 0.5;
    if (!lights) {
      lights = [];
      THREEScene?.traverse((o) => {
        if (o.isDirectionalLight || o.isHemisphereLight || o.isAmbientLight)
          lights.push(o);
      });
    }
    let L = 0;
    for (const l of lights)
      L += l.intensity * (l.isDirectionalLight ? 0.35 : 0.5);
    partUniforms.uLight.value = THREE.MathUtils.clamp(L, 0.12, 1.3);
  }
  function update(dt) {
    if (!(dt > 0)) return;
    tickParts(drops3, dt);
    tickParts(mist, dt);
    tickDecals(dt);
    tickBleeders(dt);
    sceneLight(dt);
    if (warming.length) tickWarming();
  }
  if (Array.isArray(game.updaters))
    game.updaters.push(function goreUpdate(dt) {
      update(dt);
    });

  // everything off the screen at once (bench scenarios, a mission reset); wounds go with their characters
  function reset() {
    hideAllDecals();
    for (const m of smears) {
      m.visible = false;
      m.parent?.remove(m);
    }
    for (const sys of [drops3, mist]) {
      for (let i = 0; i < sys.n; i++) {
        sys.P[i].alive = false;
        sys.mesh.setMatrixAt(i, _m.makeScale(0, 0, 0));
      }
      sys.mesh.instanceMatrix.needsUpdate = true;
    }
    bleeders.length = 0;
  }
  const api = {
    level,
    reset,
    wound,
    spray,
    splat,
    exitSplat,
    pool,
    smear,
    boneSnap,
    clear,
    woundCount,
    update,
    stats,
    _decals: D,
  };
  game.gore = api;
  return api;
}
