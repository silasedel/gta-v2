// Southline — Mari's hair in close-ups. Her hair is part of the scanned (Tripo) mesh: thick sculpted locks with one
// smooth color each, so near the camera they read as rubber tubes (glossy, grey where they catch the sky at grazing
// angles). This adds the look of strands to the hair texels of the full-detail mesh (LOD0):
//   - fine strand streaks along the hair's fall (darker gaps between lighter strands), fading out with distance so they
//     never shimmer;
//   - a broken, mostly matte sheen (roughness streaks, never below a hair-like floor, also when she is wet, and a weaker
//     brown-tinted specular), so a lock shows strand highlights instead of one grey plastic reflection.
// Which texels are hair: dark albedo (per pixel) inside the hair region of the head (per vertex, painted once from the
// rest pose: above the neck except the front of the face, plus the ponytail behind the head down to the shoulders).
// ?mhair=0 = off (the old look).
import * as THREE from 'three';

const ON = !(
  typeof location !== 'undefined' && /[?&]mhair=0\b/.test(location.search)
);

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// Per-vertex hair region weight (0..1) in the character's root frame (feet at y 0, facing +Z)
function paintHairRegion(mesh, rootInv) {
  const g = mesh.geometry;
  const pos = g.attributes.position;
  const n = pos.count;
  const M = new THREE.Matrix4().multiplyMatrices(rootInv, mesh.matrixWorld);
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
  // the head's front-back middle at eye height (vertices near the body axis)
  let lo = Infinity;
  let hi = -Infinity;
  for (let i = 0; i < n; i++) {
    const y = (P[i * 3 + 1] - minY) / H;
    if (Math.abs(y - 0.93) > 0.01 || Math.abs(P[i * 3]) > 0.04 * H) continue;
    lo = Math.min(lo, P[i * 3 + 2]);
    hi = Math.max(hi, P[i * 3 + 2]);
  }
  const zHead = Number.isFinite(lo) ? (lo + hi) / 2 : 0;
  const w = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = P[i * 3];
    const y = (P[i * 3 + 1] - minY) / H;
    const z = P[i * 3 + 2] - zHead;
    const ax = Math.abs(x) / H;
    // the scalp and the hair round the head, above the neck; the face (in front, below the hairline) left out
    const head = smooth(0.83, 0.86, y) * smooth(0.12, 0.08, ax);
    const face = smooth(0.02, 0.05, z / H) * smooth(0.965, 0.945, y);
    // the ponytail behind the head, down to the shoulder blades
    const tail =
      smooth(0.03, 0.06, -z / H) *
      smooth(0.68, 0.72, y) *
      smooth(0.1, 0.06, ax);
    w[i] = Math.min(1, Math.max(head * (1 - face), tail));
  }
  g.setAttribute('aHairW', new THREE.BufferAttribute(w, 1));
}

const VERT_PARS = `
attribute float aHairW;
uniform mat3 uHairM;
varying float vHairW;
varying vec3 vHairP;`;

const VERT = `
vHairW = aHairW;
vHairP = uHairM * position;`;

const FRAG_PARS = `
varying float vHairW;
varying vec3 vHairP;
float hairHash( vec2 p ) { p = fract( p * vec2( 127.1, 311.7 ) ); p += dot( p, p + 19.19 ); return fract( p.x * p.y ); }
float hairNoise( vec2 p ) {
  vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( hairHash( i ), hairHash( i + vec2( 1.0, 0.0 ) ), f.x ),
              mix( hairHash( i + vec2( 0.0, 1.0 ) ), hairHash( i + vec2( 1.0, 1.0 ) ), f.x ), f.y );
}`;

// after the albedo: which texels are hair, the strand pattern, darker gaps between strands
const FRAG_MAP = `
float hairM = 0.0;
float hairS = 0.5;
{
  float lum = dot( diffuseColor.rgb, vec3( 0.299, 0.587, 0.114 ) );
  float cmax = max( diffuseColor.r, max( diffuseColor.g, diffuseColor.b ) );
  float sat = ( cmax - min( diffuseColor.r, min( diffuseColor.g, diffuseColor.b ) ) ) / max( cmax, 1e-4 );
  // hair: dark texels, or the grey highlights the scan baked into the hair (skin and gold are saturated)
  hairM = vHairW * max( smoothstep( 0.2, 0.07, lum ), 1.0 - smoothstep( 0.22, 0.4, sat ) );
  // the locks fall mostly down the back (y) and run front to back over the scalp: strands are long along that
  // direction and fine across it (~1 mm)
  vec3 p = vHairP;
  float up = smoothstep( 1.52, 1.58, p.y );
  vec2 q = mix( vec2( p.x * 620.0 + p.z * 410.0, p.y * 16.0 ), vec2( p.x * 700.0, p.z * 14.0 + p.y * 9.0 ), up );
  float s1 = hairNoise( q );
  float s2 = hairNoise( q * vec2( 2.3, 1.7 ) + 13.7 );
  hairS = 0.6 * s1 + 0.4 * s2;
  // fade the pattern out where a strand is under a pixel wide (no shimmer at a distance)
  float fw = length( fwidth( p ) );
  float near = 1.0 - smoothstep( 0.0007, 0.0022, fw );
  // one controlled dark brown for all of it (the baked grey highlights would read as grey hair under real light),
  // keeping some of the scan's own light and dark, then the strands on top
  float tone = clamp( lum / 0.07, 0.35, 1.6 );
  vec3 brown = vec3( 0.05, 0.03, 0.018 ) * ( 0.55 + 0.45 * tone );
  diffuseColor.rgb = mix( diffuseColor.rgb, brown, hairM );
  float k = hairM * near;
  diffuseColor.rgb *= mix( 1.0, 0.62 + 0.62 * hairS, k );
  hairS = mix( 0.5, hairS, near );
}`;

// after the hero material's own roughness (and its wet look): hair keeps a broken, mostly matte sheen
const FRAG_ROUGH = `
roughnessFactor = mix( roughnessFactor, max( roughnessFactor, 0.5 ) + 0.26 * ( 0.5 - hairS ), hairM );
#include <normal_fragment_begin>`;

// hair reflects less and more softly than skin: a dark lock lit from the front otherwise shows one broad grey sheen
// (the specular of a smooth dielectric outshines its dark albedo); real hair's highlight is a thin tinted band
const FRAG_SPEC = `#include <lights_physical_fragment>
material.specularColor *= mix( vec3( 1.0 ), vec3( 0.28, 0.24, 0.2 ), hairM );
material.roughness = mix( material.roughness, max( material.roughness, 0.6 ), hairM );`;

// Hooks the strand look into the hero material (shared by all her mesh LODs; only LOD0 carries the hair weights).
export function addHairDetail(character, { material, mesh }) {
  if (!ON || !material || !mesh?.geometry) return null;
  character.root.updateMatrixWorld(true);
  const rootInv = new THREE.Matrix4().copy(character.root.matrixWorld).invert();
  paintHairRegion(mesh, rootInv);
  const m4 = new THREE.Matrix4().multiplyMatrices(rootInv, mesh.matrixWorld);
  const u = { uHairM: { value: new THREE.Matrix3().setFromMatrix4(m4) } };
  const prevCompile = material.onBeforeCompile;
  const prevKey = material.customProgramCacheKey;
  material.onBeforeCompile = (sh, r) => {
    prevCompile?.call(material, sh, r);
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>' + VERT_PARS)
      .replace('#include <begin_vertex>', '#include <begin_vertex>' + VERT);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>' + FRAG_PARS)
      .replace('#include <map_fragment>', '#include <map_fragment>' + FRAG_MAP)
      .replace('#include <normal_fragment_begin>', FRAG_ROUGH)
      .replace('#include <lights_physical_fragment>', FRAG_SPEC);
  };
  material.customProgramCacheKey = () =>
    (prevKey ? prevKey.call(material) : '') + 'H';
  material.needsUpdate = true;
  return { uniforms: u };
}
