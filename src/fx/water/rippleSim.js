// Interactive water surface (Nov 20, user: "the water should react around the player"): a small GPU wave simulation
// around the camera that every water user stamps into (swimmers, waders, boats, seaplanes, floating props, splashes).
// The ocean shader samples it for extra surface normals and a little foam on strong crests (src/world/env/ocean.js,
// tRip / uRipRect), so wakes, rings and splash waves all come from one height field that spreads like real ripples.
//
//   const sim = createRippleSim(renderer)
//   sim.disturb(x0, z0, x1, z1, radius, strength)   world-space capsule stamp for the next step (strength in m of
//                                                   surface push per second; negative = pushed down)
//   sim.update(dt, focusX, focusZ)                  steps the field (fixed 60 Hz, at most 3 steps a frame), follows the focus
//   sim.texture / sim.rect                          for the shader: R = height (m), rect = (cx, cz, 1 / size, on)
//
// Grid: 256 x 256 texels over 80 m (0.31 m per texel). Wave speed ~3.5 m/s: slow enough that a speedboat leaves a
// V-shaped Kelvin-like wake and a swimmer pushes rings out ahead of him. Zero allocations per frame.
import * as THREE from 'three';

const RES = 256;
const SIZE = 80;
const MAX_STAMPS = 32;
const STEP = 1 / 60;
// v += C2 * laplacian(h): 0.05 => ~0.22 texel per step (~4 m/s). The 9-point stencil keeps rings round.
const C2 = 0.05;
const DAMP_V = 0.994;
const DAMP_H = 0.9985;

const VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4( position.xy, 0.0, 1.0 );
  }`;

const FRAG = /* glsl */ `
  precision highp float;
  uniform sampler2D tPrev;
  uniform vec2 uShift;
  uniform float uTexel;
  uniform float uC2;
  uniform float uDampV;
  uniform float uDampH;
  uniform float uDt;
  uniform int uCount;
  uniform vec4 uSegA[ ${MAX_STAMPS} ];
  uniform vec4 uSegB[ ${MAX_STAMPS} ];
  varying vec2 vUv;

  // outside the grid the water is calm (and the field just recentered: new border texels start flat)
  vec2 at( vec2 uv ) {
    if ( uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0 ) return vec2( 0.0 );
    return texture2D( tPrev, uv ).rg;
  }

  void main() {
    vec2 uv = vUv + uShift;
    vec2 c = at( uv );
    float e = uTexel;
    float n4 = at( uv + vec2( e, 0.0 ) ).r + at( uv - vec2( e, 0.0 ) ).r
             + at( uv + vec2( 0.0, e ) ).r + at( uv - vec2( 0.0, e ) ).r;
    float nd = at( uv + vec2( e, e ) ).r + at( uv - vec2( e, e ) ).r
             + at( uv + vec2( e, -e ) ).r + at( uv + vec2( -e, e ) ).r;
    float lap = ( n4 * 4.0 + nd - 20.0 * c.r ) / 6.0;
    float v = ( c.g + lap * uC2 ) * uDampV;
    float h = ( c.r + v ) * uDampH;
    // capsule stamps in grid uv: push the surface (height) and its velocity together, so a moving body digs a trough
    // that springs back behind it as a wake
    for ( int i = 0; i < ${MAX_STAMPS}; i++ ) {
      if ( i >= uCount ) break;
      vec4 a = uSegA[ i ];
      vec4 b = uSegB[ i ];
      vec2 pa = vUv - a.xy;
      vec2 ba = a.zw - a.xy;
      float k = clamp( dot( pa, ba ) / max( dot( ba, ba ), 1e-9 ), 0.0, 1.0 );
      float d = length( pa - ba * k ) / b.x;
      float f = exp( -d * d * 2.5 );
      h += b.y * f * uDt;
      v += b.y * f * uDt * 0.35;
    }
    // absorbing rim: waves fade out over the last 8 % instead of bouncing back off the grid edge
    vec2 r = min( vUv, 1.0 - vUv );
    float rim = smoothstep( 0.0, 0.08, min( r.x, r.y ) );
    h = clamp( h * rim, -0.6, 0.6 );
    v = clamp( v * rim, -0.6, 0.6 );
    gl_FragColor = vec4( h, v, 0.0, 1.0 );
  }`;

export function createRippleSim(renderer) {
  const isGL2 = renderer.capabilities?.isWebGL2 !== false;
  const opts = {
    type: isGL2 ? THREE.HalfFloatType : THREE.FloatType,
    format: THREE.RGBAFormat,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    wrapS: THREE.ClampToEdgeWrapping,
    wrapT: THREE.ClampToEdgeWrapping,
    depthBuffer: false,
    stencilBuffer: false,
    generateMipmaps: false,
  };
  const rts = [
    new THREE.WebGLRenderTarget(RES, RES, opts),
    new THREE.WebGLRenderTarget(RES, RES, opts),
  ];
  for (const rt of rts) rt.texture.name = 'water-ripples';
  const segA = [];
  const segB = [];
  for (let i = 0; i < MAX_STAMPS; i++) {
    segA.push(new THREE.Vector4());
    segB.push(new THREE.Vector4());
  }
  const mat = new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    uniforms: {
      tPrev: { value: rts[0].texture },
      uShift: { value: new THREE.Vector2() },
      uTexel: { value: 1 / RES },
      uC2: { value: C2 },
      uDampV: { value: DAMP_V },
      uDampH: { value: DAMP_H },
      uDt: { value: STEP },
      uCount: { value: 0 },
      uSegA: { value: segA },
      uSegB: { value: segB },
    },
    depthTest: false,
    depthWrite: false,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  quad.frustumCulled = false;
  const scene = new THREE.Scene();
  scene.add(quad);
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  // stamps queued for the next step, world space: x0, z0, x1, z1, radius, strength
  const queue = new Float32Array(MAX_STAMPS * 6);
  let queued = 0;
  let cur = 0;
  let acc = 0;
  let cx = 0;
  let cz = 0;
  let started = false;
  let energy = 0; // rough activity level: skip the GPU work once everything has calmed down
  const rect = new THREE.Vector4(0, 0, 1 / SIZE, 0);
  const snap = SIZE / RES;
  const prevClear = new THREE.Color();

  // queues a capsule stamp (merges into the weakest slot when full, so a crowd never drops the big splash)
  function disturb(x0, z0, x1, z1, radius, strength) {
    if (!Number.isFinite(x0 + z0 + x1 + z1 + radius + strength)) return;
    let i = queued;
    if (queued >= MAX_STAMPS) {
      i = 0;
      let weakest = Infinity;
      for (let k = 0; k < MAX_STAMPS; k++) {
        const s = Math.abs(queue[k * 6 + 5]);
        if (s < weakest) {
          weakest = s;
          i = k;
        }
      }
      if (weakest >= Math.abs(strength)) return;
    } else queued++;
    const o = i * 6;
    queue[o] = x0;
    queue[o + 1] = z0;
    queue[o + 2] = x1;
    queue[o + 3] = z1;
    queue[o + 4] = Math.max(radius, snap * 1.2);
    queue[o + 5] = strength;
    energy = Math.max(
      energy,
      Math.min(4, Math.abs(strength) * radius * 2 + 0.5),
    );
  }

  // grid uv of a world point: u along +x, v along +z (the ocean shader samples with the same mapping)
  function loadStamps() {
    const inv = 1 / SIZE;
    for (let i = 0; i < queued; i++) {
      const o = i * 6;
      segA[i].set(
        (queue[o] - cx) * inv + 0.5,
        (queue[o + 1] - cz) * inv + 0.5,
        (queue[o + 2] - cx) * inv + 0.5,
        (queue[o + 3] - cz) * inv + 0.5,
      );
      segB[i].set(queue[o + 4] * inv, queue[o + 5], 0, 0);
    }
    mat.uniforms.uCount.value = queued;
  }

  function stepOnce(shiftX, shiftZ) {
    const src = rts[cur];
    const dst = rts[1 - cur];
    mat.uniforms.tPrev.value = src.texture;
    mat.uniforms.uShift.value.set(shiftX, shiftZ);
    renderer.setRenderTarget(dst);
    renderer.render(scene, cam);
    cur = 1 - cur;
  }

  function update(dt, fx, fz) {
    const nx = Math.round(fx / snap) * snap;
    const nz = Math.round(fz / snap) * snap;
    if (!started) {
      cx = nx;
      cz = nz;
    }
    let shiftX = (nx - cx) / SIZE;
    let shiftZ = (nz - cz) / SIZE;
    // a long jump (teleport, camera cut): start flat
    if (Math.abs(shiftX) > 0.5 || Math.abs(shiftZ) > 0.5) {
      energy = 0;
      shiftX = 0;
      shiftZ = 0;
      started = false;
    }
    cx = nx;
    cz = nz;
    acc = Math.min(acc + Math.min(dt, 0.1), STEP * 3);
    if (energy <= 0.002 && queued === 0 && started) {
      acc = 0;
      rect.set(cx, cz, 1 / SIZE, 0);
      return;
    }
    const prevTarget = renderer.getRenderTarget();
    const prevAutoClear = renderer.autoClear;
    renderer.autoClear = false;
    if (!started) {
      // flat water: clear to zero height / velocity (not the scene's clear color)
      renderer.getClearColor(prevClear);
      const prevAlpha = renderer.getClearAlpha();
      renderer.setClearColor(0x000000, 0);
      for (const rt of rts) {
        renderer.setRenderTarget(rt);
        renderer.clear(true, false, false);
      }
      renderer.setClearColor(prevClear, prevAlpha);
      started = true;
    }
    let first = true;
    while (acc >= STEP) {
      acc -= STEP;
      loadStamps();
      stepOnce(first ? shiftX : 0, first ? shiftZ : 0);
      first = false;
      queued = 0;
      mat.uniforms.uCount.value = 0;
    }
    // no step this frame (high frame rate): still carry the recenter over to the next one
    if (first && (shiftX || shiftZ)) {
      stepOnce(shiftX, shiftZ);
      queued = 0;
    }
    renderer.setRenderTarget(prevTarget);
    renderer.autoClear = prevAutoClear;
    energy *= Math.exp(-dt / 2.5);
    if (energy < 0.002) energy = 0;
    rect.set(cx, cz, 1 / SIZE, 1);
  }

  return {
    disturb,
    update,
    rect,
    get texture() {
      return rts[cur].texture;
    },
    get active() {
      return rect.w > 0.5;
    },
    SIZE,
    RES,
  };
}
