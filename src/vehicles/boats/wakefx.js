// Boat wakes and spray: persistent foam ribbons (prop wash + two bow-wave arms that travel outward), GPU spray particles
// (bow sheets, rooster tails, slams, bilge and telltale streams), and the wake height field other hulls bounce over.
// Everything is ring-buffered and animated in the shaders: the CPU only writes new samples.
import * as THREE from 'three';

// Nov 22 (lead review: "a bright white solid tube behind the boat"): the prop wash lived 13 s (180 m of white at airboat
// speed) and the arms 9 s. Now the wash is churned foam that breaks up within ~2.5 s right behind the hull and the two
// bow-wave arms are thin lines that fade within ~20 m; alpha tops out lower. ?longwake=1 = old.
const LONG_WAKE = /[?&]longwake=1\b/.test(globalThis.location?.search || '');
// Nov 22 (user: "make the water splashing and wakes look way better, right now it's almost non-existent"): the foam rode
// a flat plane at sea level, so the swell drawn around a boat in open water swallowed most of it. Now every foam vertex
// rides the same Gerstner swell the ocean draws (waves.js GLSL, faded by the shore / inland calm sampled at emission),
// the white trail behind the hull is denser and lives a little longer before it breaks up, and the two bow-wave arms
// run outward at the Kelvin angle (lateral speed ~ 0.34 x boat speed) and fade out wide. ?boatfx=0 = the morning look.
const FX_OLD = /[?&]boatfx=0\b/.test(globalThis.location?.search || '');
const WASH_LIFE = LONG_WAKE ? 13 : FX_OLD ? 2.6 : 3.2;
const ARM_LIFE = LONG_WAKE ? 9 : FX_OLD ? 4.2 : 6.5;
const ARM_GAIN = LONG_WAKE ? 1 : FX_OLD ? 1.7 : 1.5;
const A_MAX = LONG_WAKE ? 0.62 : FX_OLD ? 0.45 : 0.82;
export const BOAT_FX_V2 = !FX_OLD && !LONG_WAKE;
const WAKE_DEBUG = /[?&]wakedebug=1\b/.test(globalThis.location?.search || ''); // arms red, wash blue

// spray (Nov 22 review: "big round soft white puffs"): each droplet is drawn as a thin streak along its motion relative
// to the camera (what the eye / a shutter sees), speckled along its length, fading in under a second. Big sprites (mist)
// are faint by size, so overlapping streaks build sheets instead of cotton balls.
const SPRAY_VS = /* glsl */ `attribute vec3 avel; attribute vec3 adat; uniform float uTime; uniform float uScale; uniform vec2 uView; uniform vec3 uCamVel;
  varying float vA; varying vec2 vDir; varying float vAsp; varying float vSeed;
  void main(){ float age = uTime - adat.x; float life = adat.z; float e = exp(-age * 0.35);
    vec3 p = position + avel * age * e + vec3(0.0, -4.9 * age * age, 0.0);
    vec3 vel = avel * e * (1.0 - 0.35 * age) + vec3(0.0, -9.8 * age, 0.0) - uCamVel;
    float t = clamp(age / life, 0.0, 1.0);
    vA = (age < 0.0 || age > life || p.y < position.y - 0.3) ? 0.0 : smoothstep(0.0, 0.05, age) * (1.0 - t) * (1.0 - t) * 0.7;
    vA *= clamp(0.14 / adat.y, 0.05, 1.0);
    vec4 mv = viewMatrix * vec4(p, 1.0); vec4 c0 = projectionMatrix * mv; vec4 c1 = projectionMatrix * viewMatrix * vec4(p + vel * 0.045, 1.0);
    gl_Position = c0;
    vec2 dpx = (c1.xy / max(c1.w, 0.05) - c0.xy / max(c0.w, 0.05)) * 0.5 * uView;
    float sz = adat.y * (1.0 + 0.8 * t) * uScale / max(0.5, -mv.z);
    float len = length(dpx);
    float L = clamp(max(sz, len + sz), 1.5, 64.0);
    gl_PointSize = L; vDir = len > 0.01 ? dpx / len : vec2(0.0, 1.0); vAsp = clamp(sz / L, 0.08, 1.0);
    vSeed = fract(adat.x * 7.13 + position.x * 3.7 + position.z * 1.9);
    if (sz < 1.5) vA *= max(0.25, sz / 1.5); }`;
const SPRAY_FS = /* glsl */ `uniform float uNight; varying float vA; varying vec2 vDir; varying float vAsp; varying float vSeed;
  void main(){ vec2 c = gl_PointCoord - 0.5; c.y = -c.y; float u = dot(c, vDir); float v = dot(c, vec2(-vDir.y, vDir.x));
    float d = u * u * 4.0 + v * v * 4.0 / (vAsp * vAsp);
    float a = vA * (1.0 - smoothstep(0.3, 1.0, d));
    float k = floor((u + 0.5) * 7.0); float h = fract(sin(k * 12.9898 + vSeed * 78.233) * 43758.5453);
    a *= mix(1.0, mix(0.3, 1.0, h), smoothstep(0.6, 0.25, vAsp)); // droplets along a long streak
    if (a < 0.01) discard; gl_FragColor = vec4(vec3(0.94, 0.97, 1.0) * mix(1.0, 0.4, uNight), a); }`;
const SPRAY_VS_OLD = `attribute vec3 avel; attribute vec3 adat; uniform float uTime; uniform float uSea; uniform float uScale; varying float vA;
      void main(){ float age = uTime - adat.x; float life = adat.z; vec3 p = position + avel * age * exp(-age * 0.35) + vec3(0.0, -4.9 * age * age, 0.0);
        float t = clamp(age / life, 0.0, 1.0); float floorY = uSea - 0.05; vA = (age < 0.0 || age > life || p.y < floorY) ? 0.0 : (1.0 - t) * 0.42;
        vec4 mv = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = min(48.0, adat.y * (1.0 + 1.6 * t) * uScale / max(0.5, -mv.z)); }`;
const SPRAY_FS_OLD = `uniform float uNight; varying float vA; void main(){ vec2 c = gl_PointCoord - 0.5; float d = dot(c, c) * 4.0; float a = vA * smoothstep(1.0, 0.1, d); if (a < 0.01) discard; gl_FragColor = vec4(vec3(0.95, 0.98, 1.0) * mix(1.0, 0.4, uNight), a); }`;

export function createWakeFx(scene, opts = {}) {
  const waves = opts.waves || null; // shared swell (src/world/env/waves.js): the foam rides it
  const waveGlsl = waves?.glsl && BOAT_FX_V2;
  const MAXQ = opts.quads || 3600,
    MAXP = opts.particles || 4800;
  // ---------------- foam ribbons: each quad = 4 verts {center xyz, dir xz * side, birth, w0, kind/strength}
  const pos = new Float32Array(MAXQ * 4 * 3),
    dir = new Float32Array(MAXQ * 4 * 2),
    dat = new Float32Array(MAXQ * 4 * 4),
    ext = new Float32Array(MAXQ * 4 * 2),
    idx = new Uint32Array(MAXQ * 6);
  for (let i = 0; i < MAXQ; i++) {
    const a = i * 4;
    idx.set([a, a + 2, a + 1, a + 1, a + 2, a + 3], i * 6);
  }
  const g = new THREE.BufferGeometry();
  const aPos = new THREE.BufferAttribute(pos, 3).setUsage(
      THREE.DynamicDrawUsage,
    ),
    aDir = new THREE.BufferAttribute(dir, 2).setUsage(THREE.DynamicDrawUsage),
    aDat = new THREE.BufferAttribute(dat, 4).setUsage(THREE.DynamicDrawUsage),
    aExt = new THREE.BufferAttribute(ext, 2).setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('position', aPos);
  g.setAttribute('adir', aDir);
  g.setAttribute('adat', aDat);
  g.setAttribute('aext', aExt); // x: arm spread speed (m/s), y: swell weight at the sample (0 calm .. 1 open sea)
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
  const uni = {
    uTime: { value: 0 },
    uTint: { value: new THREE.Color(0.93, 0.97, 1.0) },
    uNight: { value: 0 },
    uFoamWave: { value: 0 },
  };
  if (waveGlsl) {
    for (const k of ['uWaveA', 'uWaveB', 'uWaveTime', 'uWaveOn'])
      uni[k] = waves.uniforms[k];
  }
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    uniforms: uni,
    vertexShader: `${waveGlsl ? waves.glsl : ''}
      attribute vec2 adir; attribute vec4 adat; attribute vec2 aext; uniform float uTime; uniform float uFoamWave; varying float vAge; varying float vLife; varying float vKind; varying float vStr; varying vec2 vW; varying float vSide; varying vec2 vD;
      void main(){ float age = max(0.0, uTime - adat.x); vAge = age; vKind = adat.z; vStr = adat.w; vLife = adat.z < 0.5 ? ${WASH_LIFE.toFixed(1)} : ${ARM_LIFE.toFixed(1)};
        float sgn = sign(adat.y); float w0 = abs(adat.y);
        float armV = ${BOAT_FX_V2 ? 'max(aext.x, 0.8)' : '2.1'};
        float spread = adat.z < 0.5 ? ${BOAT_FX_V2 ? '0.3' : '0.22'} * age : armV * age * exp(-age * 0.05);   // wash widens slowly; arms run outward (Kelvin)
        float halfW = adat.z < 0.5 ? w0 + spread : 0.0;
        vec3 p = position; vec2 off = adir * (adat.z < 0.5 ? sgn * halfW : (spread + w0) + sgn * (${BOAT_FX_V2 ? '0.22 + 0.06 * age' : '0.35 + 0.1 * age'}));
        p.xz += off;
        ${waveGlsl ? 'if ( uFoamWave > 0.5 && aext.y > 0.001 ) { vec3 wn; p.y += waveDisp( p.xz, 140.0, 0.0, wn ).y * aext.y; }' : ''}
        vSide = sgn; vW = p.xz - floor(cameraPosition.xz / 512.0) * 512.0; vD = normalize(adir + vec2(1e-5, 0.0));
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
    // nov20 (user target: a white, torn airboat wake): foam is streaks along the track (noise stretched along the
    // wake), dense and white only right behind the hull, thinning to lace at the wash's sides and with age, milky
    // aerated water where it is thin; alpha-blended, never an opaque band
    fragmentShader: `uniform float uTime; uniform vec3 uTint; uniform float uNight; varying float vAge; varying float vLife; varying float vKind; varying float vStr; varying vec2 vW; varying float vSide; varying vec2 vD;
      // sin-free hash on wrapped coordinates (c2: sin() of world coords in the thousands lost all variation on this GPU,
      // so the foam noise went flat and the wash read as one solid white band)
      float h(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
      void main(){ float t = clamp(vAge / vLife, 0.0, 1.0); float fade = pow(1.0 - t, 1.5);
        vec2 q = vec2(dot(vW, vD), dot(vW, vec2(-vD.y, vD.x)));   // x across the track, y along it
        float streak = n(vec2(q.x * 2.2, q.y * 0.35) + uTime * 0.02) * 0.55 + n(vec2(q.x * 6.0, q.y * 1.1) - uTime * 0.05) * 0.3 + n(vW * 9.0) * 0.15;
        ${
          BOAT_FX_V2
            ? `// coarse churned blotches (0.5 - 2 m) that survive the TAA at speed: the trail reads broken and turbulent, not a stripe
        { vec2 qq = vec2(q.x * 1.15, q.y * 0.5); streak = n(qq + uTime * 0.04) * 0.5 + n(qq * 2.4 + 5.2 - uTime * 0.07) * 0.32 + n(vW * 3.3) * 0.18; }`
            : ''
        }
        float s = abs(vSide), young = exp(-vAge * 0.9);
        // fades in over the first ~0.4 s behind the hull, so the newest segment has no hard leading edge
        float born = smoothstep(0.0, ${BOAT_FX_V2 ? '0.1' : '0.4'}, vAge);
        float lace = smoothstep(0.62, 0.92, s) * (1.0 - smoothstep(0.95, 1.0, s));
        float core = pow(max(0.0, 1.0 - s * s), 1.6);
        float prof = vKind < 0.5 ? core * mix(0.6, 1.0, young) + lace * 0.45 * (1.0 - young) : smoothstep(1.0, 0.15, s) * 0.8;
        ${
          BOAT_FX_V2
            ? `// the TAA smears foam detail along the track at speed, so the shape has to read in the profile: a white churned
        // core only for the first second or so, then the center clears to aerated turquoise and two lace lines carry on
        if (vKind < 0.5) { float yc = exp(-vAge * 1.3); prof = core * (0.08 + 0.92 * yc) + lace * 0.6 * smoothstep(0.2, 1.4, vAge); }
        fade = pow(1.0 - t, 1.8);`
            : ''
        }
        // e1: the young core passed the threshold almost everywhere and read as a flat white slab; it now stays
        // torn (higher threshold, wider ramp) and tops out semi-transparent
        float th = ${BOAT_FX_V2 ? 'vKind < 0.5 ? mix(0.3, 0.92, pow(t, 0.5)) - young * 0.16 : mix(0.4, 0.86, t)' : 'mix(0.46, 0.76, sqrt(t)) - young * 0.04'};
        float a = smoothstep(th, th + ${BOAT_FX_V2 ? '0.07' : '0.2'}, streak) * prof * fade * vStr * ${BOAT_FX_V2 ? 'mix(0.7, 0.3, t) * (1.0 + 0.6 * young)' : 'mix(0.62, 0.4, t)'} * born;
        ${
          BOAT_FX_V2
            ? `// big torn patches: the trail breaks up into islands of foam as it ages; the V arms into broken lace
        float tear = n(vec2(q.x * 0.45, q.y * 0.11) + 7.3);
        a *= vKind < 0.5 ? mix(1.0, smoothstep(0.32, 0.68, tear), clamp(0.45 + t * 1.2, 0.0, 1.0)) : smoothstep(0.3, 0.7, n(vec2(q.x * 0.6, q.y * 0.3) + 3.1));`
            : ''
        }
        float milk = young * vStr * ${BOAT_FX_V2 ? 'core * 0.07' : 'prof * 0.09'} * streak * born;
        a += milk;
        a *= vKind > 0.5 ? ${ARM_GAIN.toFixed(2)} : 1.0; // Nov 22: the V lines read on dark swamp water
        if (a < 0.01) discard;
        vec3 col = mix(vec3(0.7, 0.9, 0.86), uTint, smoothstep(0.1, 0.5, a));
        gl_FragColor = vec4(col * mix(1.0, 0.35, uNight), min(a, ${A_MAX.toFixed(2)}));
        ${WAKE_DEBUG ? 'gl_FragColor.rgb = vKind > 0.5 ? vec3(1.0, 0.1, 0.1) : vec3(0.1, 0.2, 1.0);' : ''} }`,
  });
  const mesh = new THREE.Mesh(g, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  scene.add(mesh);
  let curSpread = 2.1,
    curWave = 0;
  let qHead = 0,
    qCount = 0,
    qDirty = false;
  const last = new Map(); // key -> { x, y, z, rx, rz, w, t }
  function quad(
    ax,
    ay,
    az,
    arx,
    arz,
    aw,
    at,
    bx,
    by,
    bz,
    brx,
    brz,
    bw,
    bt,
    kind,
    str,
    sgnA,
    sgnB,
  ) {
    const i = qHead;
    qHead = (qHead + 1) % MAXQ;
    qCount = Math.min(MAXQ, qCount + 1);
    const v = i * 4;
    // verts: A-, A+, B-, B+ ; for arms (kind 1) both verts sit on one side (sgn selects port/starboard arm), edges encoded +-1
    const S = kind < 0.5 ? [-1, 1, -1, 1] : [-1, 1, -1, 1];
    const P = [
      [ax, ay, az, arx, arz, aw, at],
      [ax, ay, az, arx, arz, aw, at],
      [bx, by, bz, brx, brz, bw, bt],
      [bx, by, bz, brx, brz, bw, bt],
    ];
    for (let k = 0; k < 4; k++) {
      const p = P[k],
        sd = kind < 0.5 ? 1 : k < 2 ? sgnA : sgnB;
      pos[(v + k) * 3] = p[0];
      pos[(v + k) * 3 + 1] = p[1];
      pos[(v + k) * 3 + 2] = p[2];
      dir[(v + k) * 2] = p[3] * sd;
      dir[(v + k) * 2 + 1] = p[4] * sd;
      dat[(v + k) * 4] = p[6];
      dat[(v + k) * 4 + 1] = Math.max(0.001, p[5]) * S[k];
      dat[(v + k) * 4 + 2] = kind;
      dat[(v + k) * 4 + 3] = str;
      ext[(v + k) * 2] = curSpread;
      ext[(v + k) * 2 + 1] = curWave;
    }
    qDirty = true;
  }
  // add a wake sample at the stern. (rx, rz) = unit vector to port. w = half width of the wash, str 0..1, arms: bow-wave strength
  // ex (optional): { spread: arm speed outward m/s, wave: swell weight 0..1 at this spot }
  function addWake(key, x, y, z, rx, rz, w, str, arms, time, ex = null) {
    curSpread = ex?.spread ?? 2.1;
    curWave = ex?.wave ?? 0;
    const L = last.get(key);
    if (L && time - L.t < 1.2 && Math.hypot(x - L.x, z - L.z) < 12) {
      quad(
        L.x,
        y,
        L.z,
        L.rx,
        L.rz,
        L.w,
        L.t,
        x,
        y,
        z,
        rx,
        rz,
        w,
        time,
        0,
        str,
        1,
        1,
      );
      if (arms > 0.02) {
        quad(
          L.x,
          y,
          L.z,
          L.rx,
          L.rz,
          L.w,
          L.t,
          x,
          y,
          z,
          rx,
          rz,
          w,
          time,
          1,
          arms,
          1,
          1,
        );
        quad(
          L.x,
          y,
          L.z,
          L.rx,
          L.rz,
          L.w,
          L.t,
          x,
          y,
          z,
          rx,
          rz,
          w,
          time,
          1,
          arms,
          -1,
          -1,
        );
      }
    }
    last.set(key, { x, y, z, rx, rz, w, t: time });
  }
  function endWake(key) {
    last.delete(key);
  }
  // ---------------- spray particles (ballistic in the vertex shader)
  const pp = new Float32Array(MAXP * 3),
    pv = new Float32Array(MAXP * 3),
    pd = new Float32Array(MAXP * 3);
  const pg = new THREE.BufferGeometry();
  const bP = new THREE.BufferAttribute(pp, 3).setUsage(THREE.DynamicDrawUsage),
    bV = new THREE.BufferAttribute(pv, 3).setUsage(THREE.DynamicDrawUsage),
    bD = new THREE.BufferAttribute(pd, 3).setUsage(THREE.DynamicDrawUsage);
  pg.setAttribute('position', bP);
  pg.setAttribute('avel', bV);
  pg.setAttribute('adat', bD);
  pg.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
  for (let i = 0; i < MAXP; i++) pd[i * 3] = -100;
  const pmat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: uni.uTime,
      uSea: { value: -0.12 },
      uScale: { value: 600 },
      uNight: uni.uNight,
      uView: { value: new THREE.Vector2(1280, 720) },
      uCamVel: { value: new THREE.Vector3() },
    },
    vertexShader: BOAT_FX_V2 ? SPRAY_VS : SPRAY_VS_OLD,
    fragmentShader: BOAT_FX_V2 ? SPRAY_FS : SPRAY_FS_OLD,
  });
  const pts = new THREE.Points(pg, pmat);
  pts.frustumCulled = false;
  pts.renderOrder = 4;
  scene.add(pts);
  let pHead = 0,
    pDirty = false;
  function spray(x, y, z, vx, vy, vz, size, life, time) {
    const i = pHead;
    pHead = (pHead + 1) % MAXP;
    pp[i * 3] = x;
    pp[i * 3 + 1] = y;
    pp[i * 3 + 2] = z;
    pv[i * 3] = vx;
    pv[i * 3 + 1] = vy;
    pv[i * 3 + 2] = vz;
    pd[i * 3] = time;
    pd[i * 3 + 1] = size;
    pd[i * 3 + 2] = life;
    pDirty = true;
  }
  // a burst of n droplets around a direction
  function burst(n, x, y, z, vx, vy, vz, jitter, size, life, time) {
    for (let k = 0; k < n; k++)
      spray(
        x + (Math.random() - 0.5) * 0.3,
        y,
        z + (Math.random() - 0.5) * 0.3,
        vx + (Math.random() - 0.5) * jitter,
        vy * (0.6 + Math.random() * 0.7),
        vz + (Math.random() - 0.5) * jitter,
        size * (0.6 + Math.random() * 0.8),
        life * (0.7 + Math.random() * 0.6),
        time,
      );
  }
  let camT = -1;
  const camLast = new THREE.Vector3();
  function update(time, night, sea, viewH, camPos = null) {
    pmat.uniforms.uView.value.set(globalThis.innerWidth || 1280, viewH || 720);
    if (camPos) {
      const dt = time - camT;
      if (camT >= 0 && dt > 0.001 && dt < 0.25) {
        const cv = pmat.uniforms.uCamVel.value;
        const k = Math.min(1, dt * 12);
        cv.x += ((camPos.x - camLast.x) / dt - cv.x) * k;
        cv.y += ((camPos.y - camLast.y) / dt - cv.y) * k;
        cv.z += ((camPos.z - camLast.z) / dt - cv.z) * k;
      }
      camT = time;
      camLast.copy(camPos);
    }
    uni.uTime.value = time;
    uni.uNight.value = night ? 1 : 0;
    uni.uFoamWave.value = waves?.shaderOn ? 1 : 0;
    pmat.uniforms.uSea.value = sea;
    if (viewH) pmat.uniforms.uScale.value = viewH * 0.55;
    if (qDirty) {
      aPos.needsUpdate =
        aDir.needsUpdate =
        aDat.needsUpdate =
        aExt.needsUpdate =
          true;
      qDirty = false;
      g.setDrawRange(0, qCount * 6);
    }
    if (pDirty) {
      bP.needsUpdate = bV.needsUpdate = bD.needsUpdate = true;
      pDirty = false;
    }
  }
  // ---------------- wake height field (physics): circles expanding from recent hull positions of fast boats
  const sources = new Map(); // key -> { samples: [{x, z, t, a}], x, z }
  function source(key, x, z, t, amp) {
    let s = sources.get(key);
    if (!s) sources.set(key, (s = { samples: [], x, z, lastT: -1 }));
    s.x = x;
    s.z = z;
    if (t - s.lastT < 0.4) return;
    s.lastT = t;
    s.samples.push({ x, z, t, a: amp });
    if (s.samples.length > 22) s.samples.shift();
  }
  function dropSource(key) {
    sources.delete(key);
  }
  const C = 2.1,
    K = (Math.PI * 2) / 3.2;
  function heightAt(x, z, t, skipKey) {
    let h = 0;
    for (const [key, s] of sources) {
      if (key === skipKey) continue;
      if (Math.abs(s.x - x) > 110 || Math.abs(s.z - z) > 110) continue;
      const sm = s.samples;
      for (let i = sm.length - 1; i >= 0; i--) {
        const q = sm[i],
          age = t - q.t;
        if (age > 9) break;
        const dx = x - q.x,
          dz = z - q.z,
          d2 = dx * dx + dz * dz,
          R = C * age + 0.8;
        if (d2 > (R + 4) * (R + 4)) continue;
        const d = Math.sqrt(d2),
          e = (d - R) / 1.3;
        if (e * e > 6) continue;
        h +=
          (q.a *
            Math.exp(-age * 0.3) *
            Math.exp(-e * e) *
            Math.cos((d - R) * K)) /
          (1 + R * 0.12);
      }
    }
    return h;
  }
  function dispose() {
    scene.remove(mesh);
    scene.remove(pts);
    g.dispose();
    pg.dispose();
    mat.dispose();
    pmat.dispose();
  }
  return {
    addWake,
    endWake,
    spray,
    burst,
    update,
    source,
    dropSource,
    heightAt,
    dispose,
    mesh,
    points: pts,
  };
}
