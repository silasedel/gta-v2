// Jet engine flames (Nov 27). First version used plain cones; the user wanted far more detail: "actually slightly
// moving with smoke coming off ... hyper realistic ... like an actual jet". So each plume is now a ray-marched volume:
//   - turbulent gas: 3D noise advected downstream at exhaust speed, so the flame churns and flickers on its own
//   - temperature colors: blue-white core at the nozzle, yellow, orange, deep red at the ragged edges
//   - shock diamonds (Mach disks): bright rings along the axis in afterburner
//   - smoke: grey, light-absorbing gas where the plume cools at the tail
// Plus a hot disc in each nozzle and one orange point light that lights the ground and the tail in afterburner.
//
// createJetFlames(nozzles) -> { group, update(throttle, dt, time), dispose(), level, ab }
//   nozzles: [{ p: [x, y, z] (model frame, exit plane), r: radius }]; the exhaust leaves along the model's -Z.
import * as THREE from 'three';

// longest plume and widest spread, in nozzle radii (the volume box is fixed, the shader draws the plume inside it)
const MAX_LEN = 26;
const MAX_RAD = 2.6;

const PLUME_VS = `
varying vec3 vOrigin;
varying vec3 vPos;
void main() {
  vPos = position;
  vOrigin = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const PLUME_FS = `
uniform float uTime;
uniform float uR;
uniform float uLen;
uniform float uDry;
uniform float uAb;
uniform float uSeed;
uniform vec3 uBoxMin;
uniform vec3 uBoxMax;
uniform vec3 uSmoke;
varying vec3 vOrigin;
varying vec3 vPos;

float hash3(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}

float noise3(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(
      mix(hash3(i), hash3(i + vec3(1, 0, 0)), f.x),
      mix(hash3(i + vec3(0, 1, 0)), hash3(i + vec3(1, 1, 0)), f.x),
      f.y
    ),
    mix(
      mix(hash3(i + vec3(0, 0, 1)), hash3(i + vec3(1, 0, 1)), f.x),
      mix(hash3(i + vec3(0, 1, 1)), hash3(i + vec3(1, 1, 1)), f.x),
      f.y
    ),
    f.z
  );
}

float fbm(vec3 p) {
  float s = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    s += a * noise3(p);
    p = p * 2.03 + vec3(1.7, 9.2, 3.1);
    a *= 0.5;
  }
  return s;
}

vec2 hitBox(vec3 o, vec3 d) {
  vec3 inv = 1.0 / d;
  vec3 t0 = (uBoxMin - o) * inv;
  vec3 t1 = (uBoxMax - o) * inv;
  vec3 lo = min(t0, t1);
  vec3 hi = max(t0, t1);
  return vec2(max(max(lo.x, lo.y), lo.z), min(min(hi.x, hi.y), hi.z));
}

// flame color by temperature 0..1: dark red, orange, yellow, white
vec3 fireRamp(float k) {
  vec3 c = mix(vec3(0.45, 0.04, 0.0), vec3(1.0, 0.28, 0.03), smoothstep(0.0, 0.35, k));
  c = mix(c, vec3(1.0, 0.66, 0.22), smoothstep(0.3, 0.7, k));
  c = mix(c, vec3(1.0, 0.93, 0.8), smoothstep(0.7, 1.0, k));
  return c;
}

const int STEPS = 44;

void main() {
  vec3 rd = normalize(vPos - vOrigin);
  vec2 b = hitBox(vOrigin, rd);
  b.x = max(b.x, 0.0);
  if (b.x >= b.y) discard;
  float stepLen = (b.y - b.x) / float(STEPS);
  // jitter the start per pixel so the steps don't show as bands
  float t = b.x + stepLen * hash3(vec3(gl_FragCoord.xy, uTime * 60.0));

  float power = (0.1 + 0.35 * uDry) * (1.0 - uAb) + 0.5 * uAb;
  // the gas speeds up with thrust: the pattern flows downstream
  float flow = uTime * (5.0 + 9.0 * uDry + 22.0 * uAb);
  vec3 col = vec3(0.0);
  float trans = 1.0;

  for (int i = 0; i < STEPS; i++) {
    vec3 p = vOrigin + rd * t;
    t += stepLen;
    float along = -p.z / uLen;
    if (along < 0.0 || along > 1.25) continue;
    vec2 xy = p.xy / uR;
    float dist = length(xy);

    // turbulence: two noise layers, the fine one faster, both stretched along the flow
    vec3 q = vec3(xy * 1.4, p.z / uR * 0.55 + flow);
    q.xy += 0.35 * vec2(sin(q.z * 0.8 + uSeed), cos(q.z * 0.7 - uSeed)) * along;
    float n = fbm(q + uSeed);
    float n2 = noise3(vec3(xy * 3.5, p.z / uR * 1.6 + flow * 1.8) + uSeed * 2.0);
    float turb = n * 0.75 + n2 * 0.25;

    // plume shape: widens downstream, edges get raggeder, the tip breaks up
    float rad = 0.95 + along * (0.5 + 0.7 * uAb);
    float ragged = 0.12 + 1.1 * along;
    float edge = rad - dist + (turb - 0.5) * 2.0 * ragged;
    float shape = smoothstep(0.0, 0.45, edge);
    shape *= 1.0 - smoothstep(0.7, 1.05, along + (turb - 0.5) * 0.55);
    if (shape <= 0.001) continue;

    // temperature: hottest on the axis right behind the nozzle, cooling outward and downstream
    float heat = shape * exp(-along * (2.4 - 0.9 * uAb)) * (1.0 - 0.55 * clamp(dist / rad, 0.0, 1.0));
    heat *= 0.65 + 0.7 * turb;
    vec3 e = fireRamp(clamp(heat * (0.6 + 0.35 * uAb), 0.0, 1.0)) * heat;

    // the blue-white inner core (the mixing cone)
    float coreR = 0.62 * (1.0 - along * 1.6);
    float core = smoothstep(coreR, coreR * 0.3, dist) * step(0.0, coreR);
    e += vec3(0.42, 0.58, 1.0) * core * (0.4 + 1.3 * uAb);

    // shock diamonds: bright rings repeating along the axis, fading downstream
    float cell = uR * 2.4;
    float ring = pow(max(0.0, cos(6.2831853 * (-p.z - cell * 0.6) / cell)), 14.0);
    float dia = ring * smoothstep(0.55, 0.0, dist) * exp(-along * 2.6) * uAb * uAb;
    e += vec3(1.0, 0.8, 0.6) * dia * 4.0;

    float dens = stepLen / uR;
    col += trans * e * power * dens * 1.6;

    // smoke where the plume cools: grey, it blocks some light behind it
    float smoke = shape * smoothstep(0.35, 0.95, along) * (0.35 + 0.65 * turb) * (0.15 + 0.35 * uDry + 0.3 * uAb);
    float absorb = smoke * dens * 0.6;
    col += trans * uSmoke * absorb;
    trans *= exp(-absorb);
    if (trans < 0.02) break;
  }
  gl_FragColor = vec4(col, 1.0 - trans);
}`;

const GLOW_VS = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

// the hot nozzle: a bright ring at the lip and a glowing center (turbine face)
const GLOW_FS = `
uniform float uPower;
uniform vec3 uColor;
uniform float uTime;
varying vec2 vUv;
void main() {
  vec2 d = vUv - 0.5;
  float r = length(d) * 2.0;
  float disc = smoothstep(1.0, 0.0, r);
  float lip = smoothstep(0.15, 0.0, abs(r - 0.82)) * 0.12;
  float a = (disc * disc + lip) * uPower;
  a *= 0.94 + 0.06 * sin(uTime * 47.0 + r * 9.0);
  gl_FragColor = vec4(uColor * a, a);
}`;

function plumeMaterial(r, seed) {
  return new THREE.ShaderMaterial({
    vertexShader: PLUME_VS,
    fragmentShader: PLUME_FS,
    uniforms: {
      uTime: { value: 0 },
      uR: { value: r },
      uLen: { value: r * 4 },
      uDry: { value: 0 },
      uAb: { value: 0 },
      uSeed: { value: seed },
      uBoxMin: {
        value: new THREE.Vector3(-r * MAX_RAD, -r * MAX_RAD, -r * MAX_LEN),
      },
      uBoxMax: { value: new THREE.Vector3(r * MAX_RAD, r * MAX_RAD, 0) },
      uSmoke: { value: new THREE.Color(0.34, 0.33, 0.32) },
    },
    transparent: true,
    depthWrite: false,
    // premultiplied: the fire adds light, the smoke covers what's behind
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    side: THREE.FrontSide,
  });
}

function glowMaterial(color) {
  return new THREE.ShaderMaterial({
    vertexShader: GLOW_VS,
    fragmentShader: GLOW_FS,
    uniforms: {
      uPower: { value: 0 },
      uColor: { value: new THREE.Color(color) },
      uTime: { value: 0 },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

export function createJetFlames(nozzles) {
  const group = new THREE.Group();
  group.name = 'jet-flames';
  const parts = [];
  let seed = 0;
  for (const nz of nozzles) {
    const r = nz.r;
    const root = new THREE.Group();
    root.position.set(nz.p[0], nz.p[1], nz.p[2]);
    group.add(root);

    // the volume box the plume is drawn in: from the nozzle back to the longest flame
    const boxGeo = new THREE.BoxGeometry(
      r * MAX_RAD * 2,
      r * MAX_RAD * 2,
      r * MAX_LEN,
    );
    boxGeo.translate(0, 0, -r * MAX_LEN * 0.5);
    const plumeMat = plumeMaterial(r, seed + 3.1);
    const plume = new THREE.Mesh(boxGeo, plumeMat);
    plume.frustumCulled = false;
    plume.renderOrder = 6;
    root.add(plume);

    const glowMat = glowMaterial(0xff8a3a);
    const glow = new THREE.Mesh(
      new THREE.PlaneGeometry(r * 2.2, r * 2.2),
      glowMat,
    );
    glow.position.z = 0.05;
    glow.renderOrder = 7;
    root.add(glow);

    parts.push({ r, plume, plumeMat, glow, glowMat });
    seed += 11.3;
  }

  const light = new THREE.PointLight(0xff8a3a, 0, 60, 1.6);
  if (nozzles.length) {
    const z = nozzles.reduce((s, n) => s + n.p[2], 0) / nozzles.length;
    const y = nozzles.reduce((s, n) => s + n.p[1], 0) / nozzles.length;
    light.position.set(0, y, z - 3);
  }
  group.add(light);

  let level = 0;
  let ab = 0;

  function update(throttle, dt, time) {
    // spool: the engine follows the lever over about a second, the afterburner lights and drops out faster
    const want = Math.max(0, Math.min(1, throttle));
    level += (want - level) * Math.min(1, dt * 1.6);
    const abWant = THREE.MathUtils.smoothstep(want, 0.82, 0.97);
    ab += (abWant - ab) * Math.min(1, dt * (abWant > ab ? 4 : 2.5));
    const dry = THREE.MathUtils.smoothstep(level, 0.08, 0.8);
    // slow "breathing" of the afterburner length plus fast flicker
    const breathe =
      1 + 0.06 * Math.sin(time * 7.3) + 0.04 * Math.sin(time * 19.1 + 1.2);

    for (const P of parts) {
      const r = P.r;
      const u = P.plumeMat.uniforms;
      // dry thrust: a short, nearly clear tongue; afterburner: long and bright
      u.uLen.value = r * (2.2 + 3.5 * dry + 15 * ab) * breathe;
      u.uDry.value = dry;
      u.uAb.value = ab;
      u.uTime.value = time;
      P.plume.visible = level > 0.02;

      // the hot nozzle: dull red at idle, white-orange in afterburner
      P.glowMat.uniforms.uPower.value = 0.35 + 0.6 * dry + 1.4 * ab;
      P.glowMat.uniforms.uTime.value = time;
      P.glowMat.uniforms.uColor.value.setRGB(
        1,
        0.32 + 0.35 * dry + 0.3 * ab,
        0.12 + 0.1 * dry + 0.45 * ab,
      );
    }
    light.intensity =
      (2 + 6 * dry) * (1 - ab) * 0.3 + 90 * ab * (breathe - 0.05);
    light.visible = level > 0.05;
  }

  function dispose() {
    for (const P of parts) {
      P.plume.geometry.dispose();
      P.glow.geometry.dispose();
      P.plumeMat.dispose();
      P.glowMat.dispose();
    }
  }

  return {
    group,
    update,
    dispose,
    get level() {
      return level;
    },
    get ab() {
      return ab;
    },
  };
}
