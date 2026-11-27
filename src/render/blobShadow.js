// Southline — sun-cast contact shadows for the crowd tiers (render track, Nov 20, user: "realistic shadows for
// everyone"). The crowd and far-crowd people are instanced, GPU-skinned meshes that do not draw into the sun's shadow
// maps (too costly for hundreds of people). Each one already had a round soft blob under its feet; a round blob reads
// as a "hovering" contact patch next to the cars and near people, whose real shadows stretch away from the sun.
//
// Here the blob becomes a cheap capsule shadow: in world space it is stretched along the direction away from the sun
// (longer the lower the sun, about a person's height / tan(elevation)), its near end stays under the feet, and it is a
// little darker in sun. At night or under heavy cloud it shrinks back to the round contact blob.
// ?sunblob=0 = the old round blobs.
import * as THREE from 'three';

export const SUN_BLOB = !(
  typeof location !== 'undefined' && /[?&]sunblob=0\b/.test(location.search)
);

// blob size in its own plane (meters, from the crowd's setTransform scale): the stretch is measured against it
const BLOB_LEN = 0.95;
// how tall the shadow caster reads (a walking person, arms and head included)
const CASTER_H = 1.65;

/**
 * Soft contact-shadow material for an instanced blob plane (PlaneGeometry rotated flat).
 * `alpha` is the old fixed opacity; with SUN_BLOB the per-frame sun direction stretches the blob.
 */
export function createBlobShadowMaterial(game, { name, alpha = 0.34 } = {}) {
  const mat = new THREE.MeshBasicMaterial({
    color: 0x000000,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    name,
  });
  // x, y: unit direction away from the sun on the ground; z: stretch factor along it (1 = round)
  const uSunBlob = { value: new THREE.Vector3(1, 0, 1) };
  const uBlobAlpha = { value: alpha };
  mat.userData.uSunBlob = uSunBlob;
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uSunBlob = uSunBlob;
    sh.uniforms.uBlobAlpha = uBlobAlpha;
    sh.vertexShader =
      'varying vec2 vBlobUv;\nuniform vec3 uSunBlob;\n' +
      sh.vertexShader
        .replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\n vBlobUv = uv;',
        )
        .replace(
          '#include <project_vertex>',
          SUN_BLOB ? PROJECT_STRETCHED : '#include <project_vertex>',
        );
    sh.fragmentShader =
      'varying vec2 vBlobUv;\nuniform float uBlobAlpha;\n' +
      sh.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
  float bd = length( vBlobUv - 0.5 ) * 2.0;
  diffuseColor.a = uBlobAlpha * ( 1.0 - smoothstep( 0.25, 1.0, bd ) );`,
      );
  };
  mat.customProgramCacheKey = () => 'psBlobShadow' + (SUN_BLOB ? 'S' : '');
  if (SUN_BLOB) {
    mat.userData.updateSun = () =>
      updateSunBlob(game, uSunBlob, uBlobAlpha, alpha);
  }
  return mat;
}

// world-space stretch of the blob along the shadow direction; the near end stays under the feet
const PROJECT_STRETCHED = /* glsl */ `
  vec4 mvPosition;
  {
    mat4 psM = modelMatrix;
    #ifdef USE_INSTANCING
      psM = modelMatrix * instanceMatrix;
    #endif
    vec4 psW = psM * vec4( transformed, 1.0 );
    vec4 psC = psM * vec4( 0.0, 0.0, 0.0, 1.0 );
    vec2 psD = psW.xz - psC.xz;
    float psAlong = dot( psD, uSunBlob.xy );
    float psK = uSunBlob.z;
    psW.xz += uSunBlob.xy * ( psAlong * ( psK - 1.0 ) + ( psK - 1.0 ) * ${(BLOB_LEN * 0.42).toFixed(3)} );
    mvPosition = viewMatrix * psW;
    gl_Position = projectionMatrix * mvPosition;
  }
`;

// per frame (cheap: a few multiplications): shadow direction and length from the sun, faded by daylight and cloud
function updateSunBlob(game, uSunBlob, uBlobAlpha, alpha) {
  const env = game?.env;
  const sd = env?.sunDir;
  if (!sd) return;
  const day = env.dayFactor ?? 1;
  const cloud = game.weather?.cloud ?? 0;
  const sunK = THREE.MathUtils.clamp(
    day * (1 - 0.7 * cloud) * (1 - (env.indoor || 0)),
    0,
    1,
  );
  const horiz = Math.sqrt(sd.x * sd.x + sd.z * sd.z) || 1;
  const elev = Math.max(0.12, sd.y);
  const len = Math.min(4.5, CASTER_H * (horiz / elev) * 0.8);
  const stretch = 1 + ((BLOB_LEN * 0.35 + len) / BLOB_LEN - 1) * sunK;
  uSunBlob.value.set(-sd.x / horiz, -sd.z / horiz, Math.max(1, stretch));
  uBlobAlpha.value = alpha * (1 + 0.3 * sunK);
}
