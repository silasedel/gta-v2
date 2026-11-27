// Look pass 3 (overnight Nov 17, "look" helper): global lighting upgrades that need a shader patch.
//   - Soft sun shadows (PCSS-style): a blocker search estimates how far the occluder is, and the filter radius grows
//     with that distance (contact shadows stay crisp, a palm's shadow 8 m away gets a wide soft penumbra). The disk is
//     rotated per pixel with interleaved gradient noise advanced every frame (uFrameN), so TAA resolves it: no fixed
//     dot pattern, no grain. A receiver-plane depth gradient keeps sloped ground free of acne inside the wider kernel.
// Runtime A/B (only in a page loaded with ?look3): game.look3 = false restores the old look without a reload.
// LOOK_U is shared by reference with every lit built-in material (same mechanism as WEATHER_U in wetSurfaces.js):
//   x = frame index (0..15, from frameNoise.js), y = soft shadows (0 off, 1 overnight look3, 2 r2-look sampling), z = penumbra meters per meter of
//   occluder distance, w = minimum filter radius in shadow-map texels.
// ShaderMaterials that include the shadow chunk get the declaration but no value (all zero): they keep the stock filter.
import * as THREE from 'three';

// ON by default since 05:10 Nov 17 (console clean on both paths, frame A/B within noise, lead OK). Rollback: ?look3=0
// (no look3 shader patch installed at all: the previous, stable picture). In a look3 page game.look3 = false switches the
// look back at run time for in-session A/B.
export const LOOK3_ENABLED = !(
  typeof location !== 'undefined' && /[?&]look3=0\b/.test(location.search)
);
export const LOOK3_DEFAULT = LOOK3_ENABLED;
export const LOOK_U = new Float32Array([0, LOOK3_DEFAULT ? 1 : 0, 0.022, 1.6]);
// LOOK_V (fog): x = aerial-perspective density cap for clear weather (0 = the old fixed cap), y = haze density
// floor (cine.js: golden-hour haze, 1/m), z = 1 while post.js renders the main scene (ambient share -> alpha), w = debug view. Shared with every fogged built-in material (and ShaderMaterials that merge
// UniformsLib.fog after this module loaded).
export const LOOK_V = new Float32Array([0, 0, 0, 0]);
// LOOK_W (r2-look): x = how much of the sky / env light a point in the sun's cast shadow loses (0..1, by day), yzw = the
// bounce irradiance (linear RGB) it gains from the sunlit ground and walls around it (shadows.js lights_fragment_end patch).
export const LOOK_W = new Float32Array([0, 0, 0, 0]);
export const LOOKU_DECL =
  '#ifndef PS_LOOKU\n#define PS_LOOKU\nuniform vec4 uLookU;\nuniform vec4 uLookV;\nuniform vec4 uLookW;\n#endif\n';
// depth range of the sun shadow cameras (environment.js: near 1, far 900): converts a shadow-depth difference to meters
const SUN_DEPTH_M = 899.0;

(function patch() {
  const C = THREE.ShaderChunk;
  if (!LOOK3_ENABLED || C.shadowmap_pars_fragment.includes('psPCSS')) return;
  for (const k of Object.keys(THREE.ShaderLib)) {
    const L = THREE.ShaderLib[k];
    if (L && L.uniforms && !L.uniforms.uLookU) {
      L.uniforms.uLookU = { value: LOOK_U };
      L.uniforms.uLookV = { value: LOOK_V };
      L.uniforms.uLookW = { value: LOOK_W };
    }
  }
  for (const k of ['fog', 'lights']) {
    const U = THREE.UniformsLib[k];
    if (U && !U.uLookU) {
      U.uLookU = { value: LOOK_U };
      U.uLookV = { value: LOOK_V };
      U.uLookW = { value: LOOK_W };
    }
  }
  C.fog_pars_fragment = LOOKU_DECL + C.fog_pars_fragment;
  // r2-look (lead / outside critique: "specular glare on sand and paint"; r2-art: keep a soft sheen): very rough
  // dielectrics (roughness > 0.8: dry sand, dirt, raw concrete) lose up to 28% of their grazing-angle Fresnel boost
  // (microshadowing); wet roads, paint and glass are untouched. Env specular in cast shadow is already cut (shadows.js).
  // Active in round 2 only (uLookW.x > 0 by day).
  {
    const f = 'material.roughness = min( material.roughness, 1.0 );';
    if (
      C.lights_physical_fragment.includes(f) &&
      !C.lights_physical_fragment.includes('psGlare')
    ) {
      C.lights_physical_fragment = C.lights_physical_fragment.replace(
        f,
        `${f}
#ifdef PS_LOOKU
{ float psGlare = step( 1e-4, uLookW.x ) * smoothstep( 0.78, 0.95, material.roughness ) * ( 1.0 - metalnessFactor ); material.specularF90 *= 1.0 - 0.28 * psGlare; }
#endif`,
      );
    }
  }
  // r2-look material debug views (LOOK_V.w = 1: lit materials output their base color / albedo; 2: roughness, metalness in R, G
  // for MeshStandard / Physical), used by
  // tools/v2/look/albedo-view.page.js to measure what is on screen. One uniform branch; 0 in the game.
  C.opaque_fragment =
    `#if defined( PS_LOOKU ) && ( defined( STANDARD ) || defined( LAMBERT ) || defined( PHONG ) )
if ( uLookV.w > 0.5 ) outgoingLight = diffuseColor.rgb;
#endif
#if defined( PS_LOOKU ) && defined( STANDARD )
if ( uLookV.w > 1.5 ) outgoingLight = vec3( material.roughness, metalnessFactor, 0.0 ); // r2-art audit: final roughness (after maps, patches and specular AA), metalness
#endif
` +
    C.opaque_fragment +
    `
#if defined( PS_LOOKU ) && defined( OPAQUE ) && ( defined( STANDARD ) || defined( LAMBERT ) || defined( PHONG ) )
// r2-look: the ambient share of this pixel's light goes to alpha (opaque lit materials only). The screen-space AO
// (post.js) darkens only that share: AO occludes sky / bounce light, never the sun (sunlit ground next to a car or a
// wall had a dark halo). Other materials keep alpha 1 = full AO, as before.
if ( uLookV.z > 0.5 ) { // only inside the main scene pass (post.js sets it): impostor bakes and masks keep real alpha
	vec3 psInd = reflectedLight.indirectDiffuse + reflectedLight.indirectSpecular;
	gl_FragColor.a = clamp( dot( psInd, vec3( 0.2126, 0.7152, 0.0722 ) ) / max( dot( outgoingLight, vec3( 0.2126, 0.7152, 0.0722 ) ), 1e-5 ), 0.0, 1.0 );
}
#endif
`;
  const head = '#elif defined( SHADOWMAP_TYPE_PCF_SOFT )';
  const tail = '#elif defined( SHADOWMAP_TYPE_VSM )';
  let s = C.shadowmap_pars_fragment;
  const a = s.indexOf(head),
    b = s.indexOf(tail);
  if (a < 0 || b < a) {
    console.warn('[look3] PCF soft branch not found: soft shadows off');
    return;
  }
  const fn =
    LOOKU_DECL +
    /* glsl */ `
	// r2-look: per-pixel IGN (fixed) + a golden-ratio step per frame: every pixel walks evenly through the rotations over
	// TAA's history, so all pixels converge to the same soft value (the frame-offset IGN left a stable per-pixel bias: grain)
	float psIgn( vec2 p ) { return uLookU.y > 1.5 ? fract( fract( 52.9829189 * fract( dot( p, vec2( 0.06711056, 0.00583715 ) ) ) ) + 0.61803399 * uLookU.x ) : fract( 52.9829189 * fract( dot( p + 5.588238 * uLookU.x, vec2( 0.06711056, 0.00583715 ) ) ) ); }
	// sc: projected + biased shadow coord; mPerUv: shadow frustum width in meters (passed through shadow.radius)
	float psPCSS( sampler2D shadowMap, vec2 shadowMapSize, float mPerUv, vec3 sc ) {
		float texel = 1.0 / shadowMapSize.x;
		// receiver plane depth gradient (dz per shadow uv): the wider kernel would otherwise hit the receiver itself
		vec3 dx = dFdx( sc ), dy = dFdy( sc );
		float det = dx.x * dy.y - dx.y * dy.x;
		vec2 dz = abs( det ) > 1e-12 ? vec2( dy.y * dx.z - dx.y * dy.z, dx.x * dy.z - dy.x * dx.z ) / det : vec2( 0.0 );
		float dzMax = 40.0 * mPerUv / ${SUN_DEPTH_M.toFixed(1)}; // slopes up to ~88.5 degrees to the light (low sun, moon)
		dz = clamp( dz, vec2( -dzMax ), vec2( dzMax ) );
		float minR = uLookU.w * texel;
		float searchR = max( 0.55 / mPerUv, minR * 2.0 ); // finds occluders up to ~25 m away
		float a0 = psIgn( gl_FragCoord.xy ) * 6.2831853;
		float bSum = 0.0, bN = 0.0;
		for ( int i = 0; i < 6; i ++ ) {
			float fi = float( i );
			float a = a0 + fi * 2.39996323;
			vec2 o = vec2( cos( a ), sin( a ) ) * sqrt( ( fi + 0.5 ) / 6.0 ) * searchR;
			float d = unpackRGBAToDepth( texture2D( shadowMap, sc.xy + o ) );
			float zr = sc.z + dot( dz, o ) - ( 0.06 + 0.2 * length( o ) * mPerUv ) / ${SUN_DEPTH_M.toFixed(1)}; // + slope tolerance (bumpy ground)
			if ( d < zr ) { bSum += d; bN += 1.0; }
		}
		if ( bN < 0.5 ) return 1.0;
		if ( bN > 5.5 ) return 0.0; // every search tap blocked: inside the umbra (the filter disk is never wider than the search)
		float dzM = max( sc.z - bSum / bN, 0.0 ) * ${SUN_DEPTH_M.toFixed(1)};
		float penR = clamp( dzM * uLookU.z * 0.5 / mPerUv, minR, searchR );
		// r2-render (uLookU.y == 3): a narrow penumbra (contact shadows, the near cascade's crisp edges) is filtered with four
		// bilinear comparison taps on a fixed grid: a smooth, noise-free edge that is the same every frame. A dozen hard
		// point taps rotated per pixel over a 1.6-3 texel disk drew those edges as dots that TAA never fully averaged.
		float bilW = uLookU.y > 2.5 ? 1.0 - smoothstep( 3.0, 4.5, penR / texel ) : 0.0;
		float bil = 0.0;
		if ( bilW > 0.0 ) {
			vec2 sz = shadowMapSize;
			for ( int k = 0; k < 4; k ++ ) {
				vec2 o = vec2( k == 0 || k == 2 ? -0.5 : 0.5, k < 2 ? -0.5 : 0.5 ) * penR;
				vec2 p = ( sc.xy + o ) * sz - 0.5, f = fract( p ), b = ( floor( p ) + 0.5 ) / sz;
				float z = sc.z + dot( dz, o );
				float s00 = step( z, unpackRGBAToDepth( texture2D( shadowMap, b ) ) );
				float s10 = step( z, unpackRGBAToDepth( texture2D( shadowMap, b + vec2( texel, 0.0 ) ) ) );
				float s01 = step( z, unpackRGBAToDepth( texture2D( shadowMap, b + vec2( 0.0, texel ) ) ) );
				float s11 = step( z, unpackRGBAToDepth( texture2D( shadowMap, b + vec2( texel, texel ) ) ) );
				bil += mix( mix( s00, s10, f.x ), mix( s01, s11, f.x ), f.y );
			}
			bil *= 0.25;
			if ( bilW > 0.999 ) return bil;
		}
		float sum = 0.0;
		float nT = uLookU.y > 1.5 ? 12.0 : 10.0; // r2-look: 12 taps (overnight look3: 10)
		for ( int i = 0; i < 12; i ++ ) {
			float fi = float( i );
			if ( fi >= nT ) break;
			float a = a0 + 1.1 + fi * 2.39996323;
			vec2 o = vec2( cos( a ), sin( a ) ) * sqrt( ( fi + 0.5 ) / nT ) * penR;
			sum += step( sc.z + dot( dz, o ), unpackRGBAToDepth( texture2D( shadowMap, sc.xy + o ) ) );
		}
		return mix( sum / nT, bil, bilW );
	}
`;
  // the helper must sit before getShadow (same #ifdef USE_SHADOWMAP block)
  const gs = s.indexOf('float getShadow(');
  if (gs < 0) {
    console.warn('[look3] getShadow not found');
    return;
  }
  s = s.slice(0, gs) + fn + '\n\t' + s.slice(gs);
  const a2 = s.indexOf(head),
    b2 = s.indexOf(tail);
  const body = s.slice(a2 + head.length, b2);
  s =
    s.slice(0, a2) +
    head +
    `
			if ( uLookU.y > 0.5 && shadowRadius > 20.0 ) {
				shadow = psPCSS( shadowMap, shadowMapSize, shadowRadius, shadowCoord.xyz );
			} else {
` +
    body +
    `
			}
		` +
    s.slice(b2);
  C.shadowmap_pars_fragment = s;
})();
