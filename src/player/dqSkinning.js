// Southline — dual-quaternion skinning for the people and heroes (Nov 20, user: "wrinkles / creases at the elbows and
// arms when the arms are bent down to rest"). Every Tripo body is bound in a T-pose, so a relaxed arm hangs ~75 degrees
// from its bind pose and a walking / running elbow bends up to ~90 degrees. Plain linear blend skinning (three.js) averages
// the bone matrices there: the blend is no longer a rotation, so the skin between two bones shrinks toward the joint
// (the pinched inner elbow, the collapsed deltoid and the folded armpit; "candy wrapper" when a forearm twists).
//
// Here each bone matrix is split into a rigid part (rotation + translation, as a dual quaternion) and a small linear
// part (the bone scales some heroes use for build: limb / chest thickness). The rigid parts are blended as dual
// quaternions (Kavan et al. 2008, with the scale / shear phase blended linearly first), which keeps the volume through a
// bend. A small share of the old linear result is mixed back in (DQ_MIX < 1): pure dual quaternions bulge a little on
// the outside of a tight bend; the mix keeps the elbow from either collapsing or ballooning.
//
// It runs in the vertex shader, on top of three's own skinning chunks: the four bone matrices of each vertex are
// replaced by the blended one, so the normal / tangent chunks and any later patch (the jiggle offset after skinning)
// work unchanged. '?dq=0' = the old linear skinning, '?dq=0.6' = another mix.
import * as THREE from 'three';

const Q =
  typeof location !== 'undefined' ? new URLSearchParams(location.search) : null;
const DQ_MIX = Q?.has('dq')
  ? THREE.MathUtils.clamp(+Q.get('dq') || 0, 0, 1)
  : 0.85;

export const DQ_ON = DQ_MIX > 0;

// one uniform for every patched material (tests can change it live: setDqMix)
const uDQ = { value: DQ_MIX };

export function setDqMix(v) {
  uDQ.value = THREE.MathUtils.clamp(v, 0, 1);
}

const PARS = /* glsl */ `
#ifdef USE_SKINNING
uniform float uDQ;

// rotation quaternion (x, y, z, w) of a 3x3 matrix whose columns are unit length (column-major: m[col][row])
vec4 dqQuatOf( mat3 m ) {
  float tr = m[0][0] + m[1][1] + m[2][2];
  vec4 q;
  if ( tr > 0.0 ) {
    float s = sqrt( tr + 1.0 ) * 2.0;
    q = vec4( m[1][2] - m[2][1], m[2][0] - m[0][2], m[0][1] - m[1][0], 0.25 * s * s ) / s;
  } else if ( m[0][0] > m[1][1] && m[0][0] > m[2][2] ) {
    float s = sqrt( 1.0 + m[0][0] - m[1][1] - m[2][2] ) * 2.0;
    q = vec4( 0.25 * s * s, m[1][0] + m[0][1], m[2][0] + m[0][2], m[1][2] - m[2][1] ) / s;
  } else if ( m[1][1] > m[2][2] ) {
    float s = sqrt( 1.0 + m[1][1] - m[0][0] - m[2][2] ) * 2.0;
    q = vec4( m[1][0] + m[0][1], 0.25 * s * s, m[2][1] + m[1][2], m[2][0] - m[0][2] ) / s;
  } else {
    float s = sqrt( 1.0 + m[2][2] - m[0][0] - m[1][1] ) * 2.0;
    q = vec4( m[2][0] + m[0][2], m[2][1] + m[1][2], 0.25 * s * s, m[0][1] - m[1][0] ) / s;
  }
  return normalize( q );
}

mat3 dqMatOf( vec4 q ) {
  float x = q.x, y = q.y, z = q.z, w = q.w;
  return mat3(
    1.0 - 2.0 * ( y * y + z * z ), 2.0 * ( x * y + w * z ), 2.0 * ( x * z - w * y ),
    2.0 * ( x * y - w * z ), 1.0 - 2.0 * ( x * x + z * z ), 2.0 * ( y * z + w * x ),
    2.0 * ( x * z + w * y ), 2.0 * ( y * z - w * x ), 1.0 - 2.0 * ( x * x + y * y )
  );
}

// one bone: rigid part as a dual quaternion (real r, dual d) and the leftover linear part a = R^T * M (scale / shear)
void dqSplit( mat4 b, out vec4 r, out vec4 d, out mat3 a ) {
  mat3 m = mat3( b );
  mat3 n = mat3( normalize( m[0] ), normalize( m[1] ), normalize( m[2] ) );
  r = dqQuatOf( n );
  a = transpose( dqMatOf( r ) ) * m;
  vec3 t = b[3].xyz;
  d = 0.5 * vec4( r.w * t + cross( t, r.xyz ), -dot( t, r.xyz ) );
}
#endif
`;

const BLEND = /* glsl */ `
#ifdef USE_SKINNING
if ( uDQ > 0.0 ) {
  float wSum = skinWeight.x + skinWeight.y + skinWeight.z + skinWeight.w;
  mat4 lbs = boneMatX * skinWeight.x + boneMatY * skinWeight.y + boneMatZ * skinWeight.z + boneMatW * skinWeight.w;
  vec4 rX; vec4 dX; mat3 aX;
  vec4 rY; vec4 dY; mat3 aY;
  vec4 rZ; vec4 dZ; mat3 aZ;
  vec4 rW; vec4 dW; mat3 aW;
  dqSplit( boneMatX, rX, dX, aX );
  dqSplit( boneMatY, rY, dY, aY );
  dqSplit( boneMatZ, rZ, dZ, aZ );
  dqSplit( boneMatW, rW, dW, aW );
  // shortest arc: every quaternion on the same hemisphere as the first one
  float sY = dot( rX, rY ) < 0.0 ? -1.0 : 1.0;
  float sZ = dot( rX, rZ ) < 0.0 ? -1.0 : 1.0;
  float sW = dot( rX, rW ) < 0.0 ? -1.0 : 1.0;
  vec4 r = rX * skinWeight.x + rY * ( skinWeight.y * sY ) + rZ * ( skinWeight.z * sZ ) + rW * ( skinWeight.w * sW );
  vec4 d = dX * skinWeight.x + dY * ( skinWeight.y * sY ) + dZ * ( skinWeight.z * sZ ) + dW * ( skinWeight.w * sW );
  mat3 a = aX * skinWeight.x + aY * skinWeight.y + aZ * skinWeight.z + aW * skinWeight.w;
  float len = max( length( r ), 1e-6 );
  r /= len;
  d /= len;
  vec3 t = 2.0 * ( r.w * d.xyz - d.w * r.xyz + cross( r.xyz, d.xyz ) );
  mat3 ra = dqMatOf( r ) * a;
  mat4 dq = mat4( vec4( ra[0], 0.0 ), vec4( ra[1], 0.0 ), vec4( ra[2], 0.0 ), vec4( t * wSum, wSum ) );
  // the stock chunks sum boneMat * weight: hand them the blend divided by the weight sum
  mat4 blended = ( lbs * ( 1.0 - uDQ ) + dq * uDQ ) / max( wSum, 1e-4 );
  boneMatX = blended;
  boneMatY = blended;
  boneMatZ = blended;
  boneMatW = blended;
}
#endif
`;

/**
 * Patches a material's vertex shader for dual-quaternion skinning (chains any onBeforeCompile already set, and the
 * program cache key). Returns the material. No-op with ?dq=0.
 */
export function useDqSkinning(material) {
  if (!DQ_ON || !material || material.userData.dqSkinning) return material;
  material.userData.dqSkinning = true;
  const prevCompile = material.onBeforeCompile;
  const prevKey = material.customProgramCacheKey;
  material.onBeforeCompile = function (sh, renderer) {
    prevCompile?.call(this, sh, renderer);
    sh.uniforms.uDQ = uDQ;
    sh.vertexShader = sh.vertexShader
      .replace(
        '#include <skinning_pars_vertex>',
        '#include <skinning_pars_vertex>\n' + PARS,
      )
      .replace(
        '#include <skinbase_vertex>',
        '#include <skinbase_vertex>\n' + BLEND,
      );
  };
  material.customProgramCacheKey = function () {
    return (prevKey ? prevKey.call(this) : '') + '|dq';
  };
  material.needsUpdate = true;
  return material;
}
