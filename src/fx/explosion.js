// Southline V2: realistic explosions (vehicle fire track, Nov 20).
//
// One explosion is built from layers, the way film and game VFX do it:
//   - flash: a white-hot core for a few frames and a pooled point light that lights the street, then dies down
//     with the fireball;
//   - fireball: 30-odd volumetric-looking puffs (noise-eroded, lit balls; a fake normal from a baked noise
//     texture, so they read as round billows, not flat sprites). Each puff starts white-hot, cools through
//     yellow, orange and deep red into black soot while it slows down and rises, so the fireball rolls upward
//     and turns into a smoke column on its own. Premultiplied blending: the fire adds light, the soot occludes;
//   - smoke column: emitters that keep feeding big dark puffs above the wreck for a while;
//   - sparks: streaks stretched along their velocity, falling and bouncing on the ground;
//   - debris: burning chunks and body panels (hood, doors, trunk lid in the car's paint) that tumble,
//     bounce, trail fire and smoke, and settle flat;
//   - ground: a shockwave ring of dust and a ring of dust puffs that run out along the ground.
// Everything is pooled and preallocated: no allocation per frame, one draw call per layer, all programs are
// compiled by warm() at load.
//
//   const xfx = createExplosionSystem(THREE, scene, { wind, dayLight, sunDir });
//   xfx.explode(pos, { scale, floor, panels: [{ color, w, l }], upward })
//   xfx.column(object3d | null, x, y, z, seconds, strength)   lingering smoke over a wreck
//   xfx.smoke(x, y, z, size, heat)                              one engine-smoke puff (car fires)
//   xfx.update(dt, camera)

const PUFF_MAX = 768;
const SPARK_MAX = 480;
const CHUNK_MAX = 72;
const PANEL_MAX = 24;
const RING_MAX = 4;
const LIGHT_MAX = 2;
const COLUMN_MAX = 10;

const PUFF_VERT = /* glsl */ `
attribute vec4 iPos;   // xyz center, w = size (diameter)
attribute vec4 iA;     // x seed, y temperature, z alpha, w rotation
attribute vec4 iTint;  // rgb soot / dust color, w = age 0..1
varying vec2 vUv;
varying vec4 vA;
varying vec4 vTint;
void main() {
  vUv = uv;
  vA = iA;
  vTint = iTint;
  vec4 mv = viewMatrix * vec4(iPos.xyz, 1.0);
  mv.xy += position.xy * iPos.w;
  gl_Position = projectionMatrix * mv;
}
`;

const PUFF_FRAG = /* glsl */ `
uniform sampler2D uNoise;
uniform float uTime;
uniform vec3 uSunV;
uniform vec3 uSunCol;
uniform vec3 uAmb;
varying vec2 vUv;
varying vec4 vA;
varying vec4 vTint;
vec3 blackBody(float h) {
  vec3 c = mix(vec3(0.22, 0.012, 0.0), vec3(0.95, 0.2, 0.02), smoothstep(0.0, 0.3, h));
  c = mix(c, vec3(1.0, 0.5, 0.1), smoothstep(0.28, 0.55, h));
  c = mix(c, vec3(1.0, 0.82, 0.42), smoothstep(0.5, 0.8, h));
  c = mix(c, vec3(1.0, 0.97, 0.88), smoothstep(0.8, 1.0, h));
  return c;
}
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r2 = dot(p, p);
  if (r2 > 1.0) discard;
  float seed = vA.x;
  float temp = vA.y;
  float age = vTint.w;
  float c = cos(vA.w);
  float s = sin(vA.w);
  vec2 pr = vec2(c * p.x - s * p.y, s * p.x + c * p.y);
  vec4 n1 = texture2D(uNoise, pr * 0.36 + vec2(seed * 7.13, seed * 3.71) + vec2(0.0, uTime * 0.02));
  vec4 n2 = texture2D(uNoise, pr * 0.85 + vec2(seed * 2.3, seed * 5.9) - vec2(uTime * 0.035, 0.0));
  float n = n1.r * 0.62 + n2.g * 0.38;
  // a ball with a billowy edge that erodes more as the puff ages and thins out
  float sph = sqrt(1.0 - r2);
  float erode = 0.55 + 0.35 * age;
  float dens = smoothstep(0.0, 0.32, sph * 1.12 - (1.0 - n) * erode);
  dens *= 0.72 + 0.56 * n2.b;
  // a torn, soft rim: never the hard circle of a sprite
  dens *= smoothstep(0.0, 0.45, sph - (1.0 - n) * 0.3);
  float a = clamp(dens, 0.0, 1.0) * vA.z;
  if (a < 0.003) discard;
  // fake normal: the sphere normal bent by the noise, so every puff is lit like a round billow
  vec3 nrm = normalize(vec3(p * 0.85 + (n1.ba - 0.5) * 1.5, sph + 0.3));
  float lit = clamp(dot(nrm, uSunV) * 0.55 + 0.45, 0.0, 1.0);
  vec3 smoke = vTint.rgb * (uAmb + uSunCol * lit);
  // fire: hotter pockets in the middle of the billow
  // mottled: hot pockets next to cooler, sooty folds (not an even glowing disc)
  float pocket = smoothstep(0.2, 0.85, n * 0.7 + n2.r * 0.45);
  float T = temp * (0.15 + 1.05 * pocket) * (0.6 + 0.4 * sph);
  float fm = smoothstep(0.16, 0.5, T);
  vec3 fire = blackBody(clamp(T, 0.0, 1.0)) * (0.75 + 3.4 * T * T * T);
  // young soot glows orange from the fire inside and under it
  smoke += vec3(1.0, 0.3, 0.04) * smoothstep(0.1, 0.7, temp) * (1.0 - fm) * (0.12 + 0.25 * (1.0 - lit));
  vec3 col = mix(smoke, fire, fm);
  gl_FragColor = vec4(col * a, a * (1.0 - 0.3 * fm));
}
`;

const SPARK_VERT = /* glsl */ `
attribute vec4 iP;   // xyz head, w = heat 0..1
attribute vec4 iV;   // xyz velocity, w = width
uniform float uStreak;
varying float vHeat;
varying vec2 vUv;
void main() {
  vec4 h = viewMatrix * vec4(iP.xyz, 1.0);
  vec4 t = viewMatrix * vec4(iP.xyz - iV.xyz * uStreak, 1.0);
  vec2 d = h.xy - t.xy;
  float L = length(d);
  d = L > 1e-5 ? d / L : vec2(0.0, 1.0);
  vec2 side = vec2(-d.y, d.x) * iV.w;
  vec4 mv = mix(t, h, position.y + 0.5);
  mv.xy += side * position.x * 2.0 + d * iV.w * (position.y + 0.5);
  gl_Position = projectionMatrix * mv;
  vHeat = iP.w;
  vUv = uv;
}
`;
const SPARK_FRAG = /* glsl */ `
varying float vHeat;
varying vec2 vUv;
void main() {
  float e = 1.0 - abs(vUv.x * 2.0 - 1.0);
  float tip = smoothstep(0.0, 0.35, vUv.y);
  vec3 col = mix(vec3(1.0, 0.22, 0.03), vec3(1.0, 0.86, 0.55), vHeat) * (1.5 + 5.0 * vHeat);
  float a = e * e * tip * min(1.0, vHeat * 2.5);
  gl_FragColor = vec4(col * a, a);
}
`;

const RING_FRAG = /* glsl */ `
uniform sampler2D uNoise;
uniform vec3 uColor;
varying vec2 vUv;
varying float vK;
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  float ang = atan(p.y, p.x);
  float n = texture2D(uNoise, vec2(ang * 0.32, r * 0.5 + vK * 0.3)).r;
  float band = smoothstep(0.55 + 0.2 * n, 0.88, r) * (1.0 - smoothstep(0.9, 1.0, r));
  float a = band * (1.0 - vK) * (1.0 - vK) * 0.35 * (0.6 + 0.6 * n);
  if (a < 0.004) discard;
  gl_FragColor = vec4(uColor * a, a);
}
`;
const RING_VERT = /* glsl */ `
uniform float uK;
varying vec2 vUv;
varying float vK;
void main() {
  vUv = uv;
  vK = uK;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

// ---------------------------------------------------------------- baked tileable noise
// RGBA: r = low-frequency fbm, g = higher-frequency fbm, b / a = two more fbm fields used to bend the fake
// normals. Built once at load (~10 ms); every puff reads it twice instead of running noise per pixel.
function makeNoiseTexture(THREE, size = 128) {
  const data = new Uint8Array(size * size * 4);
  const periods = [4, 8, 6, 5];
  for (let ch = 0; ch < 4; ch++) {
    const field = new Float32Array(size * size);
    let amp = 0.5;
    let norm = 0;
    for (let oct = 0; oct < 5; oct++) {
      const per = periods[ch] << oct;
      const lat = new Float32Array(per * per);
      for (let i = 0; i < lat.length; i++) {
        lat[i] = Math.random();
      }
      for (let y = 0; y < size; y++) {
        const fy = (y / size) * per;
        const y0 = Math.floor(fy);
        const ty = fy - y0;
        const sy = ty * ty * (3 - 2 * ty);
        const ya = y0 % per;
        const yb = (y0 + 1) % per;
        for (let x = 0; x < size; x++) {
          const fx = (x / size) * per;
          const x0 = Math.floor(fx);
          const tx = fx - x0;
          const sx = tx * tx * (3 - 2 * tx);
          const xa = x0 % per;
          const xb = (x0 + 1) % per;
          const v0 =
            lat[ya * per + xa] + (lat[ya * per + xb] - lat[ya * per + xa]) * sx;
          const v1 =
            lat[yb * per + xa] + (lat[yb * per + xb] - lat[yb * per + xa]) * sx;
          field[y * size + x] += (v0 + (v1 - v0) * sy) * amp;
        }
      }
      norm += amp;
      amp *= 0.5;
    }
    // stretch the contrast: fbm bunches around 0.5
    for (let i = 0; i < field.length; i++) {
      const v = (field[i] / norm - 0.5) * 2.2 + 0.5;
      data[i * 4 + ch] = Math.max(0, Math.min(255, Math.round(v * 255)));
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

function premultipliedMaterial(THREE, params) {
  const m = new THREE.ShaderMaterial({
    ...params,
    transparent: true,
    depthWrite: false,
    blending: THREE.CustomBlending,
  });
  m.blendSrc = THREE.OneFactor;
  m.blendDst = THREE.OneMinusSrcAlphaFactor;
  m.blendSrcAlpha = THREE.ZeroFactor;
  m.blendDstAlpha = THREE.OneFactor;
  return m;
}

function instancedQuad(THREE, max, attrs) {
  const base = new THREE.PlaneGeometry(1, 1);
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = base.index;
  geo.setAttribute('position', base.getAttribute('position'));
  geo.setAttribute('uv', base.getAttribute('uv'));
  const out = { geo };
  for (const name of attrs) {
    const a = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4);
    a.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute(name, a);
    out[name] = a;
  }
  geo.instanceCount = 0;
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e7);
  return out;
}

export function createExplosionSystem(THREE, scene, opts = {}) {
  const rnd = (a, b) => a + Math.random() * (b - a);
  const noiseTex = makeNoiseTexture(THREE);
  const uTime = { value: 0 };
  const stats = {
    puffs: 0,
    sparks: 0,
    chunks: 0,
    panels: 0,
    cpuMs: 0,
    explosions: 0,
  };

  // ---------------------------------------------------------------- puffs (fire, soot, dust)
  const puffQ = instancedQuad(THREE, PUFF_MAX, ['iPos', 'iA', 'iTint']);
  const puffUniforms = {
    uNoise: { value: noiseTex },
    uTime,
    uSunV: { value: new THREE.Vector3(0, 1, 0) },
    uSunCol: { value: new THREE.Color(1, 0.95, 0.88) },
    uAmb: { value: new THREE.Color(0.35, 0.37, 0.42) },
  };
  const puffMat = premultipliedMaterial(THREE, {
    uniforms: puffUniforms,
    vertexShader: PUFF_VERT,
    fragmentShader: PUFF_FRAG,
  });
  const puffMesh = new THREE.Mesh(puffQ.geo, puffMat);
  puffMesh.name = 'fx-explosion-puffs';
  puffMesh.frustumCulled = false;
  // under the fire.js flames (6): engine flames stay visible through their own smoke
  puffMesh.renderOrder = 5;

  // structure of arrays: no objects per puff
  const P = {
    alive: new Uint8Array(PUFF_MAX),
    x: new Float32Array(PUFF_MAX),
    y: new Float32Array(PUFF_MAX),
    z: new Float32Array(PUFF_MAX),
    vx: new Float32Array(PUFF_MAX),
    vy: new Float32Array(PUFF_MAX),
    vz: new Float32Array(PUFF_MAX),
    s0: new Float32Array(PUFF_MAX),
    s1: new Float32Array(PUFF_MAX),
    life: new Float32Array(PUFF_MAX),
    max: new Float32Array(PUFF_MAX),
    temp: new Float32Array(PUFF_MAX),
    tau: new Float32Array(PUFF_MAX),
    op: new Float32Array(PUFF_MAX),
    seed: new Float32Array(PUFF_MAX),
    rot: new Float32Array(PUFF_MAX),
    rotV: new Float32Array(PUFF_MAX),
    drag: new Float32Array(PUFF_MAX),
    buoy: new Float32Array(PUFF_MAX),
    ax: new Float32Array(PUFF_MAX),
    az: new Float32Array(PUFF_MAX),
    pull: new Float32Array(PUFF_MAX),
    r: new Float32Array(PUFF_MAX),
    g: new Float32Array(PUFF_MAX),
    b: new Float32Array(PUFF_MAX),
  };
  let puffNext = 0;
  const order = new Int32Array(PUFF_MAX);
  const depth = new Float32Array(PUFF_MAX);
  // spawn spec, filled by the caller (one reused object instead of a dozen arguments)
  const S = {
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    s0: 1,
    s1: 3,
    max: 3,
    temp: 0,
    tau: 0.5,
    op: 0.8,
    drag: 1,
    buoy: 0.5,
    ax: 0,
    az: 0,
    pull: 0,
    r: 0.06,
    g: 0.055,
    b: 0.05,
  };
  function resetSpec() {
    S.vx = 0;
    S.vy = 0;
    S.vz = 0;
    S.temp = 0;
    S.tau = 0.5;
    S.op = 0.8;
    S.drag = 1;
    S.buoy = 0.5;
    S.pull = 0;
    S.r = 0.06;
    S.g = 0.055;
    S.b = 0.05;
  }
  // take the next slot; when the pool is full the oldest puff is recycled
  function spawnPuff() {
    let i = puffNext;
    for (let k = 0; k < 8 && P.alive[i]; k++) {
      i = (i + 1) % PUFF_MAX;
    }
    puffNext = (i + 1) % PUFF_MAX;
    P.alive[i] = 1;
    P.x[i] = S.x;
    P.y[i] = S.y;
    P.z[i] = S.z;
    P.vx[i] = S.vx;
    P.vy[i] = S.vy;
    P.vz[i] = S.vz;
    P.s0[i] = S.s0;
    P.s1[i] = S.s1;
    P.life[i] = 0;
    P.max[i] = S.max;
    P.temp[i] = S.temp;
    P.tau[i] = S.tau;
    P.op[i] = S.op;
    P.seed[i] = Math.random();
    P.rot[i] = Math.random() * 6.283;
    P.rotV[i] = rnd(-0.6, 0.6);
    P.drag[i] = S.drag;
    P.buoy[i] = S.buoy;
    P.ax[i] = S.ax;
    P.az[i] = S.az;
    P.pull[i] = S.pull;
    P.r[i] = S.r;
    P.g[i] = S.g;
    P.b[i] = S.b;
    return i;
  }

  // ---------------------------------------------------------------- sparks (streaks)
  const sparkQ = instancedQuad(THREE, SPARK_MAX, ['iP', 'iV']);
  const sparkMat = new THREE.ShaderMaterial({
    uniforms: { uStreak: { value: 0.035 } },
    vertexShader: SPARK_VERT,
    fragmentShader: SPARK_FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneFactor,
  });
  const sparkMesh = new THREE.Mesh(sparkQ.geo, sparkMat);
  sparkMesh.name = 'fx-explosion-sparks';
  sparkMesh.frustumCulled = false;
  sparkMesh.renderOrder = 7;
  const SP = {
    alive: new Uint8Array(SPARK_MAX),
    x: new Float32Array(SPARK_MAX),
    y: new Float32Array(SPARK_MAX),
    z: new Float32Array(SPARK_MAX),
    vx: new Float32Array(SPARK_MAX),
    vy: new Float32Array(SPARK_MAX),
    vz: new Float32Array(SPARK_MAX),
    life: new Float32Array(SPARK_MAX),
    max: new Float32Array(SPARK_MAX),
    w: new Float32Array(SPARK_MAX),
    floor: new Float32Array(SPARK_MAX),
  };
  let sparkNext = 0;
  function spark(x, y, z, vx, vy, vz, life, width, floor) {
    const i = sparkNext;
    sparkNext = (sparkNext + 1) % SPARK_MAX;
    SP.alive[i] = 1;
    SP.x[i] = x;
    SP.y[i] = y;
    SP.z[i] = z;
    SP.vx[i] = vx;
    SP.vy[i] = vy;
    SP.vz[i] = vz;
    SP.life[i] = 0;
    SP.max[i] = life;
    SP.w[i] = width;
    SP.floor[i] = floor;
  }

  // ---------------------------------------------------------------- debris: chunks and body panels
  const chunkGeo = new THREE.IcosahedronGeometry(1, 0);
  {
    // squash and jitter the icosahedron so the chunks look torn, not like gems
    const pos = chunkGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      pos.setXYZ(
        i,
        pos.getX(i) * rnd(0.6, 1.2),
        pos.getY(i) * rnd(0.3, 0.6),
        pos.getZ(i) * rnd(0.6, 1.3),
      );
    }
    chunkGeo.computeVertexNormals();
  }
  const chunkMat = new THREE.MeshStandardMaterial({
    color: 0x1b1816,
    roughness: 0.92,
    metalness: 0.15,
    emissive: 0x3a0e02,
    emissiveIntensity: 0.6,
  });
  const chunkMesh = new THREE.InstancedMesh(chunkGeo, chunkMat, CHUNK_MAX);
  chunkMesh.name = 'fx-explosion-chunks';
  chunkMesh.frustumCulled = false;
  chunkMesh.count = 0;
  chunkMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

  // a panel: a thin slab with a slight crown (a crumpled hood / door skin)
  const panelGeo = new THREE.BoxGeometry(1, 1, 1, 4, 1, 4);
  {
    const pos = panelGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const crown = (0.25 - x * x) * 1.2 + (0.25 - z * z) * 0.8;
      const crumple = Math.sin(x * 9.1 + z * 4.3) * 0.35;
      pos.setY(i, pos.getY(i) + crown * 3 + crumple);
    }
    panelGeo.computeVertexNormals();
  }
  const panelMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.6,
    metalness: 0.45,
  });
  const panelMesh = new THREE.InstancedMesh(panelGeo, panelMat, PANEL_MAX);
  panelMesh.name = 'fx-explosion-panels';
  panelMesh.frustumCulled = false;
  panelMesh.count = 0;
  panelMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  panelMesh.setColorAt(0, new THREE.Color(1, 1, 1));
  panelMesh.instanceColor.setUsage(THREE.DynamicDrawUsage);

  function makeBodies(max) {
    return {
      max,
      alive: new Uint8Array(max),
      x: new Float32Array(max),
      y: new Float32Array(max),
      z: new Float32Array(max),
      vx: new Float32Array(max),
      vy: new Float32Array(max),
      vz: new Float32Array(max),
      rx: new Float32Array(max),
      ry: new Float32Array(max),
      rz: new Float32Array(max),
      wx: new Float32Array(max),
      wy: new Float32Array(max),
      wz: new Float32Array(max),
      sx: new Float32Array(max),
      sy: new Float32Array(max),
      sz: new Float32Array(max),
      floor: new Float32Array(max),
      life: new Float32Array(max),
      max_: new Float32Array(max),
      burn: new Float32Array(max),
      acc: new Float32Array(max),
      rest: new Uint8Array(max),
      cr: new Float32Array(max),
      cg: new Float32Array(max),
      cb: new Float32Array(max),
      next: 0,
    };
  }
  const CH = makeBodies(CHUNK_MAX);
  const PN = makeBodies(PANEL_MAX);
  function launchBody(B, x, y, z, vx, vy, vz, sx, sy, sz, floor, life, burn) {
    const i = B.next;
    B.next = (B.next + 1) % B.max;
    B.alive[i] = 1;
    B.x[i] = x;
    B.y[i] = y;
    B.z[i] = z;
    B.vx[i] = vx;
    B.vy[i] = vy;
    B.vz[i] = vz;
    B.rx[i] = rnd(0, 6.28);
    B.ry[i] = rnd(0, 6.28);
    B.rz[i] = rnd(0, 6.28);
    B.wx[i] = rnd(-9, 9);
    B.wy[i] = rnd(-5, 5);
    B.wz[i] = rnd(-9, 9);
    B.sx[i] = sx;
    B.sy[i] = sy;
    B.sz[i] = sz;
    B.floor[i] = floor;
    B.life[i] = 0;
    B.max_[i] = life;
    B.burn[i] = burn;
    B.acc[i] = 0;
    B.rest[i] = 0;
    return i;
  }

  // ---------------------------------------------------------------- shockwave rings
  const ringGeo = new THREE.PlaneGeometry(2, 2);
  ringGeo.rotateX(-Math.PI / 2);
  const rings = [];
  for (let i = 0; i < RING_MAX; i++) {
    const mat = premultipliedMaterial(THREE, {
      uniforms: {
        uNoise: { value: noiseTex },
        uColor: { value: new THREE.Color(0.36, 0.32, 0.27) },
        uK: { value: 0 },
      },
      vertexShader: RING_VERT,
      fragmentShader: RING_FRAG,
    });
    mat.polygonOffset = true;
    mat.polygonOffsetFactor = -4;
    const mesh = new THREE.Mesh(ringGeo, mat);
    mesh.name = 'fx-explosion-ring';
    mesh.visible = false;
    mesh.frustumCulled = false;
    mesh.renderOrder = 5;
    rings.push({ mesh, t: 0, dur: 0.7, R: 10, alive: false });
  }

  // ---------------------------------------------------------------- flash lights (fixed count: no recompiles)
  const lights = [];
  for (let i = 0; i < LIGHT_MAX; i++) {
    const l = new THREE.PointLight(0xffa955, 0, 80, 2);
    l.castShadow = false;
    l.name = 'fx-explosion-light';
    lights.push({ l, t: 9, k: 1, x: 0, y: 0, z: 0 });
  }

  // ---------------------------------------------------------------- smoke columns over wrecks
  const columns = [];
  for (let i = 0; i < COLUMN_MAX; i++) {
    columns.push({
      alive: false,
      obj: null,
      x: 0,
      y: 0,
      z: 0,
      t: 0,
      dur: 1,
      k: 1,
      acc: 0,
    });
  }
  const _cv = new THREE.Vector3();
  function column(obj, x, y, z, seconds, strength = 1) {
    let c = columns.find((q) => !q.alive);
    if (!c) {
      c = columns[0];
      for (const q of columns) {
        if (q.dur - q.t < c.dur - c.t) {
          c = q;
        }
      }
    }
    c.alive = true;
    c.obj = obj || null;
    c.x = x;
    c.y = y;
    c.z = z;
    c.t = 0;
    c.dur = seconds;
    c.k = strength;
    c.acc = 0;
    return c;
  }

  const group = new THREE.Group();
  group.name = 'fx-explosions';
  group.add(puffMesh, sparkMesh, chunkMesh, panelMesh);
  for (const r of rings) {
    group.add(r.mesh);
  }
  for (const L of lights) {
    group.add(L.l);
  }
  scene.add(group);

  // ---------------------------------------------------------------- wind / light
  const wind = { x: 0.4, z: 0.1 };
  function readWind() {
    const w = opts.wind?.();
    if (w && w.dir) {
      wind.x = (w.dir.x || 0) * (w.speed || 0);
      wind.z = (w.dir.y ?? w.dir.z ?? 0) * (w.speed || 0);
    }
  }

  // ---------------------------------------------------------------- one smoke puff (engine fires)
  function smoke(x, y, z, size = 1, heat = 0) {
    resetSpec();
    S.x = x;
    S.y = y;
    S.z = z;
    S.vx = rnd(-0.3, 0.3);
    S.vy = rnd(1.2, 2.2);
    S.vz = rnd(-0.3, 0.3);
    S.s0 = 0.5 * size;
    S.s1 = rnd(2.4, 3.4) * size;
    S.max = rnd(3.5, 6);
    S.temp = heat;
    S.tau = 0.25;
    S.op = 0.75;
    S.drag = 0.35;
    S.buoy = 0.5;
    const grey = rnd(0.035, 0.07);
    S.r = grey;
    S.g = grey * 0.95;
    S.b = grey * 0.9;
    spawnPuff();
  }

  // ---------------------------------------------------------------- the explosion
  function explode(pos, o = {}) {
    const k = Math.max(0.3, o.scale ?? 1);
    const floor = Number.isFinite(o.floor) ? o.floor : pos.y - 0.6;
    const cx = pos.x;
    const cy = Math.max(pos.y, floor + 0.4);
    const cz = pos.z;
    stats.explosions++;

    // flash: a few white-hot puffs that blow up fast and are gone in a quarter second
    for (let i = 0; i < 4; i++) {
      resetSpec();
      S.x = cx + rnd(-0.5, 0.5) * k;
      S.y = cy + rnd(0.2, 0.8) * k;
      S.z = cz + rnd(-0.5, 0.5) * k;
      S.s0 = 1.0 * k;
      S.s1 = rnd(3.5, 5) * k;
      S.max = rnd(0.16, 0.26);
      S.temp = 2.2;
      S.tau = 0.4;
      S.op = 1;
      S.drag = 6;
      S.buoy = 0;
      spawnPuff();
    }
    // fireball: hot puffs thrown out, quickly braked by the air, then rising as they cool into soot
    const n = Math.round(30 * Math.sqrt(k));
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const up = rnd(0.05, 1);
      const h = Math.sqrt(1 - up * up);
      const sp = rnd(6, 15) * k;
      resetSpec();
      S.x = cx + Math.cos(a) * 0.4 * k;
      S.y = cy + rnd(0.1, 0.9) * k;
      S.z = cz + Math.sin(a) * 0.4 * k;
      S.vx = Math.cos(a) * h * sp;
      S.vy = up * sp * 0.8 + rnd(0, 2);
      S.vz = Math.sin(a) * h * sp;
      S.s0 = rnd(0.9, 1.5) * k;
      S.s1 = rnd(3.2, 4.8) * k;
      S.max = rnd(5.5, 9.5);
      S.temp = rnd(1.15, 1.5);
      S.tau = rnd(0.3, 0.55);
      S.op = 0.95;
      S.drag = rnd(3.2, 4.5);
      S.buoy = rnd(5, 8);
      S.ax = cx;
      S.az = cz;
      S.pull = 0.9;
      const grey = rnd(0.025, 0.06);
      S.r = grey;
      S.g = grey * 0.94;
      S.b = grey * 0.9;
      spawnPuff();
    }
    // the rolling cap: a hot core that rises fast and keeps rolling up into a mushroom of soot
    const nCap = Math.round(10 * Math.sqrt(k));
    for (let i = 0; i < nCap; i++) {
      resetSpec();
      S.x = cx + rnd(-0.8, 0.8) * k;
      S.y = cy + rnd(0.5, 1.5) * k;
      S.z = cz + rnd(-0.8, 0.8) * k;
      S.vx = rnd(-1.5, 1.5);
      S.vy = rnd(7, 11) * Math.sqrt(k);
      S.vz = rnd(-1.5, 1.5);
      S.s0 = rnd(1.2, 1.8) * k;
      S.s1 = rnd(4.5, 6.5) * k;
      S.max = rnd(8, 12);
      S.temp = rnd(1.2, 1.45);
      S.tau = rnd(0.6, 0.95);
      S.op = 0.9;
      S.drag = rnd(1.2, 1.8);
      S.buoy = rnd(3, 5);
      S.ax = cx;
      S.az = cz;
      S.pull = 1.6;
      const grey = rnd(0.03, 0.055);
      S.r = grey;
      S.g = grey * 0.95;
      S.b = grey * 0.92;
      spawnPuff();
    }
    // ground dust: a ring of dust puffs racing out along the ground, braking hard
    const nDust = Math.round(22 * Math.sqrt(k));
    for (let i = 0; i < nDust; i++) {
      const a = (i / nDust) * Math.PI * 2 + rnd(-0.1, 0.1);
      const sp = rnd(11, 18) * k;
      resetSpec();
      S.x = cx + Math.cos(a) * 1.2 * k;
      S.y = floor + rnd(0.25, 0.6);
      S.z = cz + Math.sin(a) * 1.2 * k;
      S.vx = Math.cos(a) * sp;
      S.vy = rnd(0.3, 1.4);
      S.vz = Math.sin(a) * sp;
      S.s0 = 0.6 * k;
      S.s1 = rnd(2.6, 3.8) * k;
      S.max = rnd(1.8, 3.2);
      S.op = 0.42;
      S.drag = rnd(3.5, 5);
      S.buoy = 0.25;
      S.r = 0.42;
      S.g = 0.38;
      S.b = 0.32;
      spawnPuff();
    }
    // sparks
    const nSpark = Math.round(90 * k);
    for (let i = 0; i < nSpark; i++) {
      const a = Math.random() * Math.PI * 2;
      const up = rnd(-0.1, 1);
      const h = Math.sqrt(Math.max(0, 1 - up * up));
      const sp = rnd(8, 30);
      spark(
        cx + rnd(-0.4, 0.4),
        cy + rnd(0.2, 1),
        cz + rnd(-0.4, 0.4),
        Math.cos(a) * h * sp,
        up * sp + 3,
        Math.sin(a) * h * sp,
        rnd(0.6, 2.2),
        rnd(0.025, 0.06),
        floor,
      );
    }
    // burning chunks
    const nChunk = Math.round((o.chunks ?? 16) * k);
    for (let i = 0; i < nChunk; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = rnd(4, 15) * k;
      const s = rnd(0.06, 0.22);
      launchBody(
        CH,
        cx + rnd(-0.6, 0.6),
        cy + rnd(0.3, 1),
        cz + rnd(-0.6, 0.6),
        Math.cos(a) * sp,
        rnd(5, 16),
        Math.sin(a) * sp,
        s,
        s,
        s,
        floor,
        rnd(14, 22),
        Math.random() < 0.55 ? rnd(4, 9) : 0,
      );
    }
    // body panels (hood, doors, trunk lid) in the car's paint, scorched
    if (o.panels) {
      for (const pd of o.panels) {
        const a = pd.dir ?? Math.random() * Math.PI * 2;
        const sp = rnd(5, 11) * k;
        const i = launchBody(
          PN,
          cx + Math.cos(a) * 0.8,
          cy + rnd(0.6, 1.2),
          cz + Math.sin(a) * 0.8,
          Math.cos(a) * sp,
          rnd(9, 17),
          Math.sin(a) * sp,
          pd.w,
          0.045,
          pd.l,
          floor,
          rnd(28, 40),
          rnd(5, 9),
        );
        PN.wx[i] = rnd(-7, 7);
        PN.wz[i] = rnd(-7, 7);
        PN.cr[i] = pd.color.r * 0.55 + 0.02;
        PN.cg[i] = pd.color.g * 0.55 + 0.018;
        PN.cb[i] = pd.color.b * 0.55 + 0.015;
      }
    }
    // shockwave ring on the ground
    if (cy - floor < 3) {
      let r = rings.find((q) => !q.alive) || rings[0];
      r.alive = true;
      r.t = 0;
      r.dur = 0.65;
      r.R = 11 * k;
      r.mesh.position.set(cx, floor + 0.06, cz);
      r.mesh.visible = true;
    }
    // flash light: the brightest light in the street for a moment, then the fireball's glow
    let L = lights[0];
    for (const q of lights) {
      if (q.t > L.t) {
        L = q;
      }
    }
    L.t = 0;
    L.k = k;
    L.x = cx;
    L.y = cy + 1.5 * k;
    L.z = cz;
    // a column of black smoke keeps rising from the blast for a while
    if (o.column !== false) {
      column(null, cx, cy + 1.5 * k, cz, 6 * k, 1.2 * k);
    }
  }

  // ---------------------------------------------------------------- update
  const _m = new THREE.Matrix4();
  const _q = new THREE.Quaternion();
  const _e = new THREE.Euler();
  const _p = new THREE.Vector3();
  const _s = new THREE.Vector3();
  const _c = new THREE.Color();
  const _sun = new THREE.Vector3();
  let idleFrames = 0;

  function updatePuffs(dt, camera) {
    const iPos = puffQ.iPos.array;
    const iA = puffQ.iA.array;
    const iTint = puffQ.iTint.array;
    let n = 0;
    const cx = camera ? camera.position.x : 0;
    const cy = camera ? camera.position.y : 0;
    const cz = camera ? camera.position.z : 0;
    let fx = 0;
    let fy = 0;
    let fz = -1;
    if (camera) {
      const e = camera.matrixWorld.elements;
      fx = -e[8];
      fy = -e[9];
      fz = -e[10];
    }
    for (let i = 0; i < PUFF_MAX; i++) {
      if (!P.alive[i]) {
        continue;
      }
      P.life[i] += dt;
      const a = P.life[i] / P.max[i];
      if (a >= 1) {
        P.alive[i] = 0;
        continue;
      }
      const heat = P.temp[i] * Math.exp(-P.life[i] / P.tau[i]);
      const drag = Math.min(1, P.drag[i] * dt);
      P.vx[i] -= P.vx[i] * drag;
      P.vy[i] -= P.vy[i] * drag;
      P.vz[i] -= P.vz[i] * drag;
      // hot gas rises; soot keeps a gentle lift
      P.vy[i] += (P.buoy[i] * Math.min(1, heat) + 0.35) * dt;
      // the rising core pulls the cloud in under it: the fireball rolls up into a cap instead of a dome
      if (P.pull[i] > 0 && P.life[i] > 0.15) {
        const pk = P.pull[i] * Math.min(1, heat + 0.25) * dt;
        P.vx[i] -= (P.x[i] - P.ax[i]) * pk;
        P.vz[i] -= (P.z[i] - P.az[i]) * pk;
      }
      const drift = Math.min(1, a * 3);
      P.x[i] += (P.vx[i] + wind.x * 0.7 * drift) * dt;
      P.y[i] += P.vy[i] * dt;
      P.z[i] += (P.vz[i] + wind.z * 0.7 * drift) * dt;
      P.rot[i] += P.rotV[i] * dt;
      // fast early growth, then a slow spread
      const g =
        1 - Math.pow(1 - Math.min(1, P.life[i] / (P.max[i] * 0.3)), 2.4);
      const size = P.s0[i] + (P.s1[i] - P.s0[i]) * g + P.s1[i] * 0.35 * a;
      const fadeIn = Math.min(1, P.life[i] / 0.05);
      const fadeOut = 1 - a * a;
      const j = n * 4;
      iPos[j] = P.x[i];
      iPos[j + 1] = P.y[i];
      iPos[j + 2] = P.z[i];
      iPos[j + 3] = size;
      iA[j] = P.seed[i];
      iA[j + 1] = heat;
      iA[j + 2] = P.op[i] * fadeIn * fadeOut;
      iA[j + 3] = P.rot[i];
      iTint[j] = P.r[i];
      iTint[j + 1] = P.g[i];
      iTint[j + 2] = P.b[i];
      iTint[j + 3] = a;
      order[n] = n;
      depth[n] = (P.x[i] - cx) * fx + (P.y[i] - cy) * fy + (P.z[i] - cz) * fz;
      n++;
    }
    // back to front (insertion sort of the slot order; the attribute arrays are reordered below)
    for (let a = 1; a < n; a++) {
      const id = order[a];
      const d = depth[id];
      let b = a - 1;
      while (b >= 0 && depth[order[b]] < d) {
        order[b + 1] = order[b];
        b--;
      }
      order[b + 1] = id;
    }
    reorder(iPos, n);
    reorder(iA, n);
    reorder(iTint, n);
    puffQ.geo.instanceCount = n;
    if (n > 0) {
      puffQ.iPos.needsUpdate = true;
      puffQ.iA.needsUpdate = true;
      puffQ.iTint.needsUpdate = true;
    }
    stats.puffs = n;
  }
  // permute rows of a 4-wide array by `order` through a scratch buffer
  const scratch = new Float32Array(PUFF_MAX * 4);
  function reorder(arr, n) {
    for (let k = 0; k < n; k++) {
      const s = order[k] * 4;
      const d = k * 4;
      scratch[d] = arr[s];
      scratch[d + 1] = arr[s + 1];
      scratch[d + 2] = arr[s + 2];
      scratch[d + 3] = arr[s + 3];
    }
    arr.set(scratch.subarray(0, n * 4));
  }

  function updateSparks(dt) {
    const iP = sparkQ.iP.array;
    const iV = sparkQ.iV.array;
    let n = 0;
    for (let i = 0; i < SPARK_MAX; i++) {
      if (!SP.alive[i]) {
        continue;
      }
      SP.life[i] += dt;
      const a = SP.life[i] / SP.max[i];
      if (a >= 1) {
        SP.alive[i] = 0;
        continue;
      }
      const drag = Math.min(1, 0.9 * dt);
      SP.vx[i] -= SP.vx[i] * drag;
      SP.vy[i] -= SP.vy[i] * drag + 9.81 * dt;
      SP.vz[i] -= SP.vz[i] * drag;
      SP.x[i] += SP.vx[i] * dt;
      SP.y[i] += SP.vy[i] * dt;
      SP.z[i] += SP.vz[i] * dt;
      if (SP.y[i] < SP.floor[i] + 0.02 && SP.vy[i] < 0) {
        SP.y[i] = SP.floor[i] + 0.02;
        SP.vy[i] *= -0.3;
        SP.vx[i] *= 0.55;
        SP.vz[i] *= 0.55;
      }
      const j = n * 4;
      iP[j] = SP.x[i];
      iP[j + 1] = SP.y[i];
      iP[j + 2] = SP.z[i];
      iP[j + 3] = 1 - a;
      iV[j] = SP.vx[i];
      iV[j + 1] = SP.vy[i];
      iV[j + 2] = SP.vz[i];
      iV[j + 3] = SP.w[i];
      n++;
    }
    sparkQ.geo.instanceCount = n;
    if (n > 0) {
      sparkQ.iP.needsUpdate = true;
      sparkQ.iV.needsUpdate = true;
    }
    stats.sparks = n;
  }

  // tumbling bodies with a ground plane: bounce, scrape, settle flat; burning ones trail fire and smoke
  function updateBodies(B, mesh, dt, panel) {
    let n = 0;
    for (let i = 0; i < B.max; i++) {
      if (!B.alive[i]) {
        continue;
      }
      B.life[i] += dt;
      if (B.life[i] >= B.max_[i]) {
        B.alive[i] = 0;
        continue;
      }
      if (!B.rest[i]) {
        const drag = Math.min(1, (panel ? 0.5 : 0.15) * dt);
        B.vx[i] -= B.vx[i] * drag;
        B.vy[i] -= B.vy[i] * drag + 9.81 * dt;
        B.vz[i] -= B.vz[i] * drag;
        B.x[i] += B.vx[i] * dt;
        B.y[i] += B.vy[i] * dt;
        B.z[i] += B.vz[i] * dt;
        B.rx[i] += B.wx[i] * dt;
        B.ry[i] += B.wy[i] * dt;
        B.rz[i] += B.wz[i] * dt;
        const lift = B.sy[i] * 0.5 + 0.01;
        if (B.y[i] < B.floor[i] + lift) {
          B.y[i] = B.floor[i] + lift;
          if (B.vy[i] < -1.5) {
            B.vy[i] *= panel ? -0.25 : -0.35;
            B.vx[i] *= 0.6;
            B.vz[i] *= 0.6;
            B.wx[i] *= 0.5;
            B.wz[i] *= 0.5;
            B.wy[i] *= 0.7;
          } else {
            // sliding to a stop, lying flat
            B.vy[i] = 0;
            B.vx[i] *= 1 - Math.min(1, 4 * dt);
            B.vz[i] *= 1 - Math.min(1, 4 * dt);
            B.wx[i] = 0;
            B.wz[i] = 0;
            B.wy[i] *= 1 - Math.min(1, 3 * dt);
            const flatX = Math.round(B.rx[i] / Math.PI) * Math.PI;
            const flatZ = Math.round(B.rz[i] / Math.PI) * Math.PI;
            B.rx[i] += (flatX - B.rx[i]) * Math.min(1, 8 * dt);
            B.rz[i] += (flatZ - B.rz[i]) * Math.min(1, 8 * dt);
            if (
              Math.abs(B.vx[i]) + Math.abs(B.vz[i]) < 0.05 &&
              Math.abs(flatX - B.rx[i]) < 0.01
            ) {
              B.rest[i] = 1;
            }
          }
        }
      }
      // fire and smoke trails while it burns (burning stops a few seconds after landing)
      if (B.burn[i] > 0 && B.life[i] < B.burn[i]) {
        const k = 1 - B.life[i] / B.burn[i];
        const sz = (panel ? 0.4 : 0.2) + B.sx[i] * 0.5;
        B.acc[i] += dt * (B.rest[i] ? 3 : 11) * (panel ? 1.5 : 1);
        // the puffs due this frame are spread back along the path flown this frame (Nov 21): all at the
        // body's current point, a low frame rate left the trail as clumps of dark balls one frame apart
        const nf = Math.floor(B.acc[i]);
        let j = 0;
        while (B.acc[i] >= 1) {
          B.acc[i] -= 1;
          const back = nf > 0 ? ((j++ + Math.random()) / nf) * dt : 0;
          resetSpec();
          S.x = B.x[i] - B.vx[i] * back + rnd(-0.1, 0.1);
          S.y = B.y[i] - B.vy[i] * back + 0.05;
          S.z = B.z[i] - B.vz[i] * back + rnd(-0.1, 0.1);
          S.vx = B.vx[i] * 0.1;
          S.vy = rnd(0.6, 1.4);
          S.vz = B.vz[i] * 0.1;
          S.s0 = sz * 0.5;
          S.s1 = sz * (B.rest[i] ? 2.2 : 3.2);
          S.max = rnd(1.2, 2.4);
          S.temp = rnd(0.45, 0.8) * (0.4 + 0.6 * k);
          S.tau = rnd(0.12, 0.22);
          S.op = 0.7;
          S.drag = 1.5;
          S.buoy = 1.5;
          const grey = rnd(0.04, 0.07);
          S.r = grey;
          S.g = grey;
          S.b = grey * 0.95;
          spawnPuff();
        }
      }
      _e.set(B.rx[i], B.ry[i], B.rz[i]);
      _q.setFromEuler(_e);
      _p.set(B.x[i], B.y[i], B.z[i]);
      _s.set(B.sx[i], B.sy[i], B.sz[i]);
      _m.compose(_p, _q, _s);
      mesh.setMatrixAt(n, _m);
      if (panel) {
        _c.setRGB(B.cr[i], B.cg[i], B.cb[i]);
        mesh.setColorAt(n, _c);
      }
      n++;
    }
    mesh.count = n;
    if (n > 0) {
      mesh.instanceMatrix.needsUpdate = true;
      if (panel) {
        mesh.instanceColor.needsUpdate = true;
      }
    }
    return n;
  }

  function updateColumns(dt) {
    for (const c of columns) {
      if (!c.alive) {
        continue;
      }
      c.t += dt;
      if (c.t >= c.dur) {
        c.alive = false;
        c.obj = null;
        continue;
      }
      const k = 1 - c.t / c.dur;
      c.acc += dt * (3 + 6 * k) * c.k;
      if (c.acc < 1) {
        continue;
      }
      _cv.set(c.x, c.y, c.z);
      if (c.obj) {
        c.obj.localToWorld(_cv);
      }
      while (c.acc >= 1) {
        c.acc -= 1;
        resetSpec();
        S.x = _cv.x + rnd(-0.6, 0.6);
        S.y = _cv.y + rnd(0, 0.6);
        S.z = _cv.z + rnd(-0.6, 0.6);
        S.vx = rnd(-0.4, 0.4);
        S.vy = rnd(2.2, 3.6) * (0.6 + 0.4 * k);
        S.vz = rnd(-0.4, 0.4);
        S.s0 = rnd(0.9, 1.4) * c.k;
        S.s1 = rnd(4, 6) * c.k;
        S.max = rnd(7, 11);
        S.temp = c.t < 1.5 ? 0.35 : 0;
        S.tau = 0.4;
        S.op = 0.55 + 0.25 * k;
        S.drag = 0.3;
        S.buoy = 0.4;
        const grey = rnd(0.025, 0.05) + (1 - k) * 0.05;
        S.r = grey;
        S.g = grey * 0.96;
        S.b = grey * 0.93;
        spawnPuff();
      }
    }
  }

  function updateLights(dt) {
    for (const L of lights) {
      if (L.t > 2) {
        L.l.intensity = 0;
        L.l.visible = true;
        continue;
      }
      L.t += dt;
      // a sharp flash, then the fireball glow with flicker, gone by about 1.8 s
      const flash = Math.exp(-L.t / 0.05);
      const glow = Math.max(0, 1 - L.t / 1.8);
      const flick = 0.8 + 0.2 * Math.sin(L.t * 41) * Math.sin(L.t * 23 + 1.7);
      L.l.position.set(L.x, L.y + L.t * 2, L.z);
      L.l.intensity = (4000 * flash + 900 * glow * glow * flick) * L.k;
      L.l.distance = 90 * Math.sqrt(L.k);
    }
  }

  function updateRings(dt) {
    for (const r of rings) {
      if (!r.alive) {
        continue;
      }
      r.t += dt;
      const k = r.t / r.dur;
      if (k >= 1) {
        r.alive = false;
        r.mesh.visible = false;
        continue;
      }
      const s = r.R * (1 - Math.pow(1 - k, 2.5));
      r.mesh.scale.set(s, 1, s);
      r.mesh.material.uniforms.uK.value = k;
    }
  }

  function update(dt, camera) {
    const t0 = performance.now();
    dt = Math.min(dt || 0.016, 0.1);
    uTime.value += dt;
    // idle: nothing alive, nothing to do (checked cheaply through last frame's counts)
    let busy = stats.puffs + stats.sparks + stats.chunks + stats.panels > 0;
    for (let i = 0; i < COLUMN_MAX && !busy; i++) {
      busy = columns[i].alive;
    }
    for (let i = 0; i < LIGHT_MAX && !busy; i++) {
      busy = lights[i].t <= 2;
    }
    if (!busy) {
      idleFrames++;
      if (idleFrames > 2) {
        stats.cpuMs = 0;
        return;
      }
    } else {
      idleFrames = 0;
    }
    readWind();
    const day = opts.dayLight?.() ?? 1;
    const sd = opts.sunDir?.();
    if (sd) {
      _sun.copy(sd);
    } else {
      _sun.set(0.3, 0.85, 0.25);
    }
    if (_sun.y < 0.05) {
      _sun.y = 0.05;
    }
    _sun.normalize();
    if (camera) {
      _sun.transformDirection(camera.matrixWorldInverse);
    }
    puffUniforms.uSunV.value.copy(_sun);
    puffUniforms.uSunCol.value
      .setRGB(1.0, 0.95, 0.88)
      .multiplyScalar(0.15 + 0.95 * day);
    puffUniforms.uAmb.value
      .setRGB(0.32, 0.31, 0.3)
      .multiplyScalar(0.25 + 0.75 * day);
    updateColumns(dt);
    stats.chunks = updateBodies(CH, chunkMesh, dt, false);
    stats.panels = updateBodies(PN, panelMesh, dt, true);
    updatePuffs(dt, camera);
    updateSparks(dt);
    updateRings(dt);
    updateLights(dt);
    stats.cpuMs = performance.now() - t0;
  }

  // compile every program now (behind the loading screen), not on the first explosion
  function warm(renderer, camera, compile) {
    const at = { x: 0, y: -400, z: 0 };
    explode(at, {
      scale: 0.5,
      floor: -401,
      panels: [{ color: _c.setRGB(1, 0, 0), w: 1, l: 1 }],
    });
    update(0.016, camera);
    try {
      if (compile) {
        compile(group);
      } else {
        renderer?.compile?.(group, camera);
      }
    } catch (e) {
      // the warm-up frames will compile it
    }
  }

  return {
    explode,
    smoke,
    column,
    update,
    warm,
    stats,
    group,
    meshes: [puffMesh, sparkMesh, chunkMesh, panelMesh],
  };
}
