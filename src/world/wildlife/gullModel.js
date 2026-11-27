// The user's seagulls as instanced, animated meshes (Nov 25).
//  - public/assets/models/animals/seagull.glb (tools/v2/wildlife/build_seagulls.sh): the rigged gull, meshes lod0 / lod1,
//    actions flap (the download's wing beat), perch (standing, wings folded, looking around) and sit (on the water or a
//    deck, legs tucked). At load every action is played once through the skeleton on the CPU and the skinned vertex
//    positions and normals are stored in a vertex-animation texture (VAT), one per LOD. The instanced meshes then read
//    their pose from it in the vertex shader (gl_VertexID): one draw per pose and LOD for every gull, no skeletons,
//    no mixers, nothing animated on the CPU per frame.
//  - public/assets/models/animals/seagull_hover.glb: the second download (static, wings raised, legs down), drawn for
//    gulls hanging in the wind, taking off and coming in to land; the wings tremble in the vertex shader.
//
//   const gm = createGullModels(group, { fly, perch, sit, hover });   // max instances per pose
//   await gm.ready;  gm.pools.fly[lod] = { mesh, anim (vec4 per instance: phase, rate, glide, -) }
//   gm.info: { feetY (perch), waterY (sit), glideFrame, ... }
import * as THREE from 'three';

const BASE = (import.meta.env && import.meta.env.BASE_URL) || '/';
// frames sampled per action (the flap action is 50 frames at 24 fps, the idles 120)
const SAMPLES = { flap: 25, perch: 30, sit: 30 };
const VAT_W = 1024;

let loaderP = null;
function loader() {
  if (!loaderP) {
    loaderP = import('three/addons/loaders/GLTFLoader.js').then(
      ({ GLTFLoader }) => new GLTFLoader(),
    );
  }
  return loaderP;
}

// yield to the frame loop now and then: the bake stays under ~4 ms per frame
function nextFrame() {
  return new Promise((r) => setTimeout(r, 0));
}

/**
 * Bake every action of the skinned meshes into one VAT per mesh.
 * Layout per mesh: texel (frame * vertexCount + vertex) * 2 = position, + 1 = normal (RGBA half floats).
 */
async function bakeVat(gltf) {
  const root = gltf.scene;
  const meshes = [];
  root.traverse((o) => {
    if (o.isSkinnedMesh) meshes.push(o);
  });
  meshes.sort((a, b) => a.name.localeCompare(b.name));
  const clips = {};
  for (const c of gltf.animations) clips[c.name] = c;
  const order = ['flap', 'perch', 'sit'].filter((n) => clips[n]);
  const mixer = new THREE.AnimationMixer(root);
  const frames = {};
  let total = 0;
  for (const n of order) {
    frames[n] = { start: total, count: SAMPLES[n] };
    total += SAMPLES[n];
  }
  const out = meshes.map((m) => {
    const v = m.geometry.attributes.position.count;
    const texels = total * v * 2;
    const h = Math.ceil(texels / VAT_W);
    return { mesh: m, v, h, data: new Uint16Array(VAT_W * h * 4) };
  });
  const mat = new THREE.Matrix4();
  const skin = [];
  const bounds = {};
  let t0 = performance.now();
  for (const n of order) {
    const clip = clips[n];
    const action = mixer.clipAction(clip);
    mixer.stopAllAction();
    action.reset().play();
    const fr = frames[n];
    const b = { minY: Infinity, maxY: -Infinity, spans: [] };
    bounds[n] = b;
    for (let f = 0; f < fr.count; f++) {
      // loops: sample [0, duration) so the last sample runs into the first
      mixer.setTime((f / fr.count) * clip.duration);
      root.updateMatrixWorld(true);
      for (const o of out) {
        const m = o.mesh;
        const sk = m.skeleton;
        // per bone: model matrix * bind inverse * bone world * bone inverse * bind (what the GPU skinning does)
        for (let i = 0; i < sk.bones.length; i++) {
          if (!skin[i]) skin[i] = new THREE.Matrix4();
          skin[i]
            .multiplyMatrices(sk.bones[i].matrixWorld, sk.boneInverses[i])
            .premultiply(
              mat.multiplyMatrices(m.matrixWorld, m.bindMatrixInverse),
            )
            .multiply(m.bindMatrix);
        }
        writeFrame(o, fr.start + f, skin, b, o === out[0]);
      }
      if (performance.now() - t0 > 3) {
        await nextFrame();
        t0 = performance.now();
      }
    }
  }
  mixer.stopAllAction();
  return { out, frames, bounds };
}

/** Skin every vertex of one mesh with the bone matrices of one frame and store it. */
function writeFrame(o, frame, skin, b, measure) {
  const g = o.mesh.geometry;
  const pos = g.attributes.position;
  const nrm = g.attributes.normal;
  const si = g.attributes.skinIndex;
  const sw = g.attributes.skinWeight;
  const d = o.data;
  const toHalf = THREE.DataUtils.toHalfFloat;
  let span = 0;
  for (let v = 0; v < o.v; v++) {
    const px = pos.getX(v);
    const py = pos.getY(v);
    const pz = pos.getZ(v);
    const nx = nrm.getX(v);
    const ny = nrm.getY(v);
    const nz = nrm.getZ(v);
    let ox = 0;
    let oy = 0;
    let oz = 0;
    let qx = 0;
    let qy = 0;
    let qz = 0;
    for (let k = 0; k < 4; k++) {
      const w = sw.getComponent(v, k);
      if (w === 0) continue;
      const e = skin[si.getComponent(v, k)].elements;
      ox += w * (e[0] * px + e[4] * py + e[8] * pz + e[12]);
      oy += w * (e[1] * px + e[5] * py + e[9] * pz + e[13]);
      oz += w * (e[2] * px + e[6] * py + e[10] * pz + e[14]);
      qx += w * (e[0] * nx + e[4] * ny + e[8] * nz);
      qy += w * (e[1] * nx + e[5] * ny + e[9] * nz);
      qz += w * (e[2] * nx + e[6] * ny + e[10] * nz);
    }
    const ql = Math.hypot(qx, qy, qz) || 1;
    const i = (frame * o.v + v) * 2 * 4;
    d[i] = toHalf(ox);
    d[i + 1] = toHalf(oy);
    d[i + 2] = toHalf(oz);
    d[i + 3] = toHalf(1);
    d[i + 4] = toHalf(qx / ql);
    d[i + 5] = toHalf(qy / ql);
    d[i + 6] = toHalf(qz / ql);
    d[i + 7] = toHalf(0);
    if (measure) {
      if (oy < b.minY) b.minY = oy;
      if (oy > b.maxY) b.maxY = oy;
      if (Math.abs(ox) > span) span = Math.abs(ox);
    }
  }
  if (measure) b.spans.push(span);
}

// shared by the color and the shadow materials: the pose of this vertex from the VAT
const VAT_COMMON = `
uniform highp sampler2D uGullVat;
uniform vec4 uGullClip; // start frame, frame count, glide frame (absolute), vertex count
uniform float uGullT;
attribute vec4 aGull; // phase (0..1), rate (loops / s), glide blend, -
vec3 gullP;
vec3 gullN;
vec4 gullFetch(float frame, int part) {
  int idx = (int(frame) * int(uGullClip.w) + gl_VertexID) * 2 + part;
  return texelFetch(uGullVat, ivec2(idx % ${VAT_W}, idx / ${VAT_W}), 0);
}
void gullPose() {
  float ft = fract(uGullT * aGull.y + aGull.x) * uGullClip.y;
  float f0 = floor(ft);
  float f1 = mod(f0 + 1.0, uGullClip.y);
  float fr = ft - f0;
  gullP = mix(gullFetch(uGullClip.x + f0, 0).xyz, gullFetch(uGullClip.x + f1, 0).xyz, fr);
  gullN = mix(gullFetch(uGullClip.x + f0, 1).xyz, gullFetch(uGullClip.x + f1, 1).xyz, fr);
  if (aGull.z > 0.0) {
    gullP = mix(gullP, gullFetch(uGullClip.z, 0).xyz, aGull.z);
    gullN = mix(gullN, gullFetch(uGullClip.z, 1).xyz, aGull.z);
  }
  gullN = normalize(gullN);
}
`;

function patchVat(shader, uniforms, withNormal) {
  Object.assign(shader.uniforms, uniforms);
  shader.vertexShader = shader.vertexShader.replace(
    '#include <common>',
    '#include <common>\n' + VAT_COMMON,
  );
  if (withNormal) {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <beginnormal_vertex>',
        'gullPose();\nvec3 objectNormal = gullN;\n#ifdef USE_TANGENT\nvec3 objectTangent = vec3(1.0, 0.0, 0.0);\n#endif',
      )
      .replace('#include <begin_vertex>', 'vec3 transformed = gullP;');
  } else {
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      'gullPose();\nvec3 transformed = gullP;',
    );
  }
}

/** One instanced mesh drawing one action of one LOD. */
function vatPool(src, vat, clip, glideFrame, uT, max, name, shadow) {
  const tex = vat.texture;
  const uniforms = {
    uGullVat: { value: tex },
    uGullClip: {
      value: new THREE.Vector4(clip.start, clip.count, glideFrame, vat.v),
    },
    uGullT: uT,
  };
  const m = src.material.clone();
  m.metalness = 0;
  m.roughness = 0.78;
  m.side = THREE.DoubleSide;
  m.onBeforeCompile = (sh) => patchVat(sh, uniforms, true);
  m.customProgramCacheKey = () => 'gull-vat';
  const geo = new THREE.BufferGeometry();
  // the VAT carries the positions; the attribute is kept for the vertex count and bounds
  geo.setAttribute('position', src.geometry.attributes.position);
  geo.setAttribute('uv', src.geometry.attributes.uv);
  geo.setIndex(src.geometry.index);
  const anim = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4);
  anim.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('aGull', anim);
  const mesh = new THREE.InstancedMesh(geo, m, max);
  mesh.count = 0;
  mesh.visible = false;
  mesh.frustumCulled = false;
  mesh.castShadow = shadow;
  mesh.receiveShadow = true;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.name = name;
  if (shadow) {
    const dm = new THREE.MeshDepthMaterial({
      depthPacking: THREE.RGBADepthPacking,
    });
    dm.onBeforeCompile = (sh) => patchVat(sh, uniforms, false);
    dm.customProgramCacheKey = () => 'gull-vat-depth';
    mesh.customDepthMaterial = dm;
  }
  return { mesh, anim, max };
}

/** The hovering gull: the static download, wings trembling (more toward the tips). */
function hoverPools(scene, uT, max, group) {
  const lods = [[], []];
  scene.updateMatrixWorld(true);
  scene.traverse((o) => {
    if (!o.isMesh) return;
    const lod =
      o.name.startsWith('lod1') || o.parent?.name?.startsWith('lod1') ? 1 : 0;
    const g = o.geometry.clone();
    g.applyMatrix4(o.matrixWorld);
    const m = o.material.clone();
    m.metalness = 0;
    m.roughness = 0.8;
    m.side = THREE.DoubleSide;
    if (m.transparent || m.alphaMap || m.map?.format === THREE.RGBAFormat) {
      // the feather cards: cut out, not blended (no sorting, shadows work)
      m.transparent = false;
      m.alphaTest = 0.45;
      m.depthWrite = true;
    }
    // the second download is a warmer, beige gull: closer to the first one's cool white and gray
    if (m.color) m.color.setRGB(0.96, 0.98, 1.04);
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uGullT = uT;
      sh.vertexShader = sh.vertexShader
        .replace(
          '#include <common>',
          '#include <common>\nuniform float uGullT;',
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          { float ph = instanceMatrix[3][0] * 0.37 + instanceMatrix[3][2] * 0.61;
            float tip = clamp((abs(transformed.x) - 0.12) / 0.6, 0.0, 1.0);
            transformed.y += sin(uGullT * 11.0 + ph) * tip * tip * 0.05;
            transformed.x *= 1.0 + sin(uGullT * 2.3 + ph) * tip * 0.04; }`,
        );
      sh.fragmentShader = sh.fragmentShader.replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        { float l = dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15));
          diffuseColor.rgb = mix(vec3(l), diffuseColor.rgb, 0.45) * vec3(1.0, 1.0, 1.04); }`,
      );
    };
    m.customProgramCacheKey = () => 'gull-hover';
    const im = new THREE.InstancedMesh(g, m, max);
    im.count = 0;
    im.visible = false;
    im.frustumCulled = false;
    im.castShadow = lod === 0;
    im.receiveShadow = true;
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    im.name = 'gull-hover-' + lod;
    group.add(im);
    lods[lod].push(im);
  });
  return lods.map((parts) => ({ parts, max }));
}

export function createGullModels(group, max) {
  const uT = { value: 0 };
  const pools = { fly: [], perch: [], sit: [], hover: [] };
  const info = {
    feetY: 0,
    waterY: 0,
    glideFrame: 0,
    frames: null,
    hover: false,
  };
  const ready = (async () => {
    const l = await loader();
    const gltf = await l.loadAsync(BASE + 'assets/models/animals/seagull.glb');
    const vat = await bakeVat(gltf);
    // the glide pose: the flap frame with the widest span (wings straight out)
    const spans = vat.bounds.flap.spans;
    let gi = 0;
    for (let i = 1; i < spans.length; i++) if (spans[i] > spans[gi]) gi = i;
    info.glideFrame = vat.frames.flap.start + gi;
    info.feetY = vat.bounds.perch.minY;
    info.waterY = vat.bounds.sit.minY;
    info.frames = vat.frames;
    for (const o of vat.out) {
      const tex = new THREE.DataTexture(
        o.data,
        VAT_W,
        o.h,
        THREE.RGBAFormat,
        THREE.HalfFloatType,
      );
      tex.minFilter = THREE.NearestFilter;
      tex.magFilter = THREE.NearestFilter;
      tex.generateMipmaps = false;
      tex.needsUpdate = true;
      o.texture = tex;
    }
    const lodOf = (o) => (o.mesh.name.includes('lod1') ? 1 : 0);
    for (const o of vat.out) {
      const lod = lodOf(o);
      for (const pose of ['fly', 'perch', 'sit']) {
        const clip = vat.frames[pose === 'fly' ? 'flap' : pose];
        const p = vatPool(
          o.mesh,
          o,
          clip,
          info.glideFrame,
          uT,
          max[pose],
          'gull-' + pose + '-' + lod,
          pose !== 'fly' && lod === 0,
        );
        pools[pose][lod] = p;
        group.add(p.mesh);
      }
    }
    try {
      const hv = await l.loadAsync(
        BASE + 'assets/models/animals/seagull_hover.glb',
      );
      pools.hover = hoverPools(hv.scene, uT, max.hover, group);
      info.hover = true;
    } catch (e) {
      console.warn('[gulls] hover model', e);
    }
  })();
  return { ready, pools, info, uT };
}
