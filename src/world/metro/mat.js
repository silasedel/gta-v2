// Southline metro: underground materials.
// MeshStandardMaterial (so normal, roughness and metalness maps work as usual) with the outdoor lighting replaced:
//   - the sun, sky ambient and hemisphere light never reach the metro (they would light a station 8 m underground);
//   - the station's ceiling fixtures are evaluated per pixel as real point lights, found analytically: each fixture row
//     repeats every `period` meters, so a pixel only lights itself with the 3 nearest fixtures of each row (a 140 m
//     platform is evenly lit at the cost of 12 lights per pixel);
//   - object-local rows: the light strips of a train car (they move with the car) or the wall lamp of a tunnel segment;
//   - up to 6 "extra" lights in view space (the cabin light that spills from a train standing at the platform, head
//     lights), chosen per frame by the metro module;
//   - indirect: a flat ambient plus the RoomEnvironment reflection probe (glossy tiles and steel get soft highlights).
// One rig (uniform set) is shared by every metro material; the metro module updates it once per frame.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

const BASE = (import.meta.env && import.meta.env.BASE_URL) || '/';
const N_ROWS = 8; // station.js LIGHT_ROWS (hall x4, stair shaft, street stair, concourse x2)
const N_EXTRA = 6;

export const RIG = {
  uStView: { value: new THREE.Matrix4() }, // station frame -> view
  uWorldToSt: { value: new THREE.Matrix4() }, // world -> station frame
  uStRow: { value: Array.from({ length: N_ROWS }, () => new THREE.Vector4()) }, // y, z, x0, x1 (station frame)
  uStRowC: { value: Array.from({ length: N_ROWS }, () => new THREE.Vector4()) }, // rgb, intensity
  uStPeriod: { value: 4 },
  uStRange: { value: 11 },
  uXP: { value: Array.from({ length: N_EXTRA }, () => new THREE.Vector4()) }, // view xyz, range
  uXC: { value: Array.from({ length: N_EXTRA }, () => new THREE.Vector4()) }, // rgb * intensity
  uAmb: { value: new THREE.Color(0.08, 0.08, 0.085) },
};

let ENV = null;
export function metroEnv(renderer) {
  if (!ENV && renderer) {
    const pm = new THREE.PMREMGenerator(renderer);
    ENV = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    pm.dispose();
  }
  return ENV;
}

// ---------------------------------------------------------------- textures
const TL = new THREE.TextureLoader();
const TEX = new Map();
export function tex(path, srgb) {
  const key = path + (srgb ? '|s' : '');
  let t = TEX.get(key);
  if (t) return t;
  t = TL.load(BASE + 'assets/metro/' + path);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  TEX.set(key, t);
  return t;
}
// a high-res surface set from public/assets/metro/hd (tools/v2/metro/hd_textures.py)
export function hdSet(name) {
  return {
    map: tex(`hd/${name}_c.jpg`, true),
    normalMap: tex(`hd/${name}_n.jpg`, false),
    roughnessMap: tex(`hd/${name}_r.jpg`, false),
  };
}

// ---------------------------------------------------------------- the shader patch
const HEAD_VERT = `
varying vec3 vMSt;
varying vec3 vMLoc;
varying vec4 vMV0;
varying vec4 vMV1;
varying vec4 vMV2;
uniform mat4 uWorldToSt;
`;
const BODY_VERT = `
	{
		vec4 mW = vec4( transformed, 1.0 );
		mat4 mv = modelViewMatrix;
		#ifdef USE_INSTANCING
			mW = instanceMatrix * mW;
			mv = modelViewMatrix * instanceMatrix;
		#endif
		vMSt = ( uWorldToSt * modelMatrix * mW ).xyz;
		vMLoc = transformed;
		vMV0 = vec4( mv[ 0 ].xyz, mv[ 3 ].x );
		vMV1 = vec4( mv[ 1 ].xyz, mv[ 3 ].y );
		vMV2 = vec4( mv[ 2 ].xyz, mv[ 3 ].z );
	}
`;
const HEAD_FRAG = `
varying vec3 vMSt;
varying vec3 vMLoc;
varying vec4 vMV0;
varying vec4 vMV1;
varying vec4 vMV2;
uniform mat4 uStView;
uniform vec4 uStRow[ ${N_ROWS} ];
uniform vec4 uStRowC[ ${N_ROWS} ];
uniform float uStPeriod;
uniform float uStRange;
uniform vec4 uXP[ ${N_EXTRA} ];
uniform vec4 uXC[ ${N_EXTRA} ];
uniform vec3 uAmb;
uniform vec4 uLoc; // local rows: axis period, y, lateral, intensity
uniform vec4 uLoc2; // local rows: from, to, range, lateral 2 (second strip, 0 = none)
uniform vec3 uLocC;
uniform float uLit; // 0..1 own lights on (train lights off in the depot, tunnel lamps always on)
`;
// helper after the physical BRDF is defined
const FN_FRAG = `
void metroPoint( vec3 lp, vec3 col, float range, vec3 gp, vec3 gn, vec3 vd, vec3 cn, PhysicalMaterial mat, inout ReflectedLight rl ) {
	vec3 lv = lp - gp;
	float d = length( lv );
	IncidentLight il;
	il.direction = lv / max( d, 1e-3 );
	il.color = col * getDistanceAttenuation( d, range, 2.0 );
	il.visible = true;
	RE_Direct( il, gp, gn, vd, cn, mat, rl );
}
vec3 metroLocalToView( vec3 p ) {
	return vec3( dot( vec4( p, 1.0 ), vec4( vMV0.x, vMV1.x, vMV2.x, vMV0.w ) ),
		dot( vec4( p, 1.0 ), vec4( vMV0.y, vMV1.y, vMV2.y, vMV1.w ) ),
		dot( vec4( p, 1.0 ), vec4( vMV0.z, vMV1.z, vMV2.z, vMV2.w ) ) );
}
`;
function lightsChunk(localAxis) {
  // localAxis: 0 none, 1 rows along local z (train car), 2 along local x (tunnel segment)
  let loc = '';
  if (localAxis) {
    const along = localAxis === 1 ? 'z' : 'x';
    const mk =
      localAxis === 1
        ? '( uLoc.z + lat, uLoc.y, la )' // car: x = lateral, z = along
        : '( la, uLoc.y, uLoc.z + lat )'; // tunnel: x = along, z = lateral
    loc = `
	if ( uLoc.w * uLit > 0.0 ) {
		float base = clamp( floor( vMLoc.${along} / uLoc.x + 0.5 ) * uLoc.x, uLoc2.x, uLoc2.y );
		for ( int k = -1; k <= 1; k ++ ) {
			float la = base + float( k ) * uLoc.x;
			if ( la < uLoc2.x - 0.01 || la > uLoc2.y + 0.01 ) continue;
			for ( int s = 0; s < 2; s ++ ) {
				float lat = s == 0 ? 0.0 : uLoc2.w;
				if ( s == 1 && uLoc2.w == 0.0 ) continue;
				vec3 lp = metroLocalToView( vec3${mk} );
				metroPoint( lp, uLocC * uLoc.w * uLit, uLoc2.z, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
			}
		}
	}`;
  }
  return `
vec3 geometryPosition = - vViewPosition;
vec3 geometryNormal = normal;
vec3 geometryViewDir = ( isOrthographic ) ? vec3( 0, 0, 1 ) : normalize( vViewPosition );
vec3 geometryClearcoatNormal = vec3( 0.0 );
#ifdef USE_CLEARCOAT
	geometryClearcoatNormal = clearcoatNormal;
#endif
{
	for ( int r = 0; r < ${N_ROWS}; r ++ ) {
		vec4 R = uStRow[ r ];
		vec4 C = uStRowC[ r ];
		if ( C.w <= 0.0 ) continue;
		float bx = clamp( floor( vMSt.x / uStPeriod + 0.5 ) * uStPeriod, R.z, R.w );
		for ( int k = -1; k <= 1; k ++ ) {
			float lx = bx + float( k ) * uStPeriod;
			if ( lx < R.z - 0.01 || lx > R.w + 0.01 ) continue;
			vec3 lp = ( uStView * vec4( lx, R.x, R.y, 1.0 ) ).xyz;
			metroPoint( lp, C.rgb * C.w, uStRange, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
		}
	}
	${loc}
	for ( int i = 0; i < ${N_EXTRA}; i ++ ) {
		if ( uXC[ i ].w <= 0.0 ) continue;
		metroPoint( uXP[ i ].xyz, uXC[ i ].rgb * uXC[ i ].w, uXP[ i ].w, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
}
#if defined( RE_IndirectDiffuse )
	vec3 iblIrradiance = vec3( 0.0 );
	vec3 irradiance = uAmb;
#endif
#if defined( RE_IndirectSpecular )
	vec3 radiance = vec3( 0.0 );
	vec3 clearcoatRadiance = vec3( 0.0 );
#endif
`;
}

// o.local: { axis: 1 car | 2 tunnel, period, y, lat, lat2, from, to, range, color, intensity }
export function metroMaterial(params = {}, o = {}) {
  const m = new THREE.MeshStandardMaterial({
    envMapIntensity: 0.35,
    ...params,
  });
  m.fog = false;
  m.envMap = ENV || null;
  const L = o.local;
  const uLoc = {
    value: new THREE.Vector4(
      L?.period || 1,
      L?.y || 0,
      L?.lat || 0,
      L ? L.intensity : 0,
    ),
  };
  const uLoc2 = {
    value: new THREE.Vector4(
      L?.from ?? -1,
      L?.to ?? 1,
      L?.range || 6,
      L?.lat2 || 0,
    ),
  };
  const uLocC = { value: new THREE.Color(L?.color ?? 0xfff3e2) };
  const uLit = o.lit || { value: 1 };
  m.userData.metro = { uLoc, uLoc2, uLocC, uLit };
  const axis = L ? L.axis : 0;
  m.customProgramCacheKey = () => 'metro' + axis;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, RIG, { uLoc, uLoc2, uLocC, uLit });
    sh.vertexShader =
      HEAD_VERT +
      sh.vertexShader.replace(
        '#include <project_vertex>',
        '#include <project_vertex>\n' + BODY_VERT,
      );
    sh.fragmentShader =
      HEAD_FRAG +
      sh.fragmentShader
        .replace(
          '#include <lights_physical_pars_fragment>',
          '#include <lights_physical_pars_fragment>\n' + FN_FRAG,
        )
        .replace('#include <lights_fragment_begin>', lightsChunk(axis));
  };
  return m;
}

// convert a loaded glTF material into a metro material (keeps every map)
export function fromGltf(src, o = {}) {
  const p = {
    name: src.name,
    color: src.color?.clone(),
    map: src.map || null,
    normalMap: src.normalMap || null,
    roughnessMap: src.roughnessMap || null,
    metalnessMap: src.metalnessMap || null,
    roughness: src.roughness ?? 1,
    metalness: src.metalness ?? 0,
    emissive: src.emissive?.clone(),
    emissiveMap: src.emissiveMap || null,
    emissiveIntensity: src.emissiveIntensity ?? 1,
    transparent: !!src.transparent,
    opacity: src.opacity ?? 1,
    side: src.side ?? THREE.FrontSide,
    depthWrite: src.depthWrite ?? true,
    alphaTest: src.alphaTest || 0,
  };
  if (src.normalScale) p.normalScale = src.normalScale.clone();
  return metroMaterial(p, o);
}

// keep the RoomEnvironment probe on materials made before the renderer was known
export function attachEnv(root) {
  if (!ENV) return;
  root.traverse((n) => {
    const m = n.material;
    if (!m) return;
    for (const mm of Array.isArray(m) ? m : [m]) {
      if (mm.userData?.metro && mm.envMap !== ENV) {
        mm.envMap = ENV;
        mm.needsUpdate = true;
      }
    }
  });
}
