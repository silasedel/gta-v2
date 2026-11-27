// FSR 1-style upscale (Nov 19, user: "resolution still really high while a gazillion times more efficient").
// The scene and every post pass run at the internal resolution (post.js renderScale); this last pass brings the graded
// picture to the canvas in two steps:
//   EASU (edge-adaptive spatial upsampling): a 12-tap, direction- and edge-aware Lanczos-like filter, clamped to the
//   local 2x2 range so it never rings;
//   RCAS (robust contrast-adaptive sharpening): a 5-tap sharpen at output resolution, limited so it cannot clip.
// Port of AMD FidelityFX FSR 1 (MIT licence) EASU / RCAS math to GLSL. Input and output are display-referred (0..1).
// When the internal and output sizes match the pass is disabled and the grade pass draws to the canvas as before.
import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4( position.xy, 0.0, 1.0 );
  }
`;

const EASU_FRAG = /* glsl */ `
  uniform sampler2D tDiffuse;
  uniform vec4 uCon0;
  uniform vec4 uCon1;
  uniform vec4 uCon2;
  uniform vec4 uCon3;

  vec3 easuLoad( vec2 p ) {
    return texture2D( tDiffuse, p ).rgb;
  }

  void easuSet( inout vec2 dir, inout float len, float w, float lA, float lB, float lC, float lD, float lE ) {
    float lenX = max( abs( lD - lC ), abs( lC - lB ) );
    float dirX = lD - lB;
    dir.x += dirX * w;
    lenX = clamp( abs( dirX ) / max( lenX, 1e-5 ), 0.0, 1.0 );
    lenX *= lenX;
    len += lenX * w;
    float lenY = max( abs( lE - lC ), abs( lC - lA ) );
    float dirY = lE - lA;
    dir.y += dirY * w;
    lenY = clamp( abs( dirY ) / max( lenY, 1e-5 ), 0.0, 1.0 );
    lenY *= lenY;
    len += lenY * w;
  }

  void easuTap( inout vec3 aC, inout float aW, vec2 off, vec2 dir, vec2 len, float lob, float clp, vec3 c ) {
    vec2 v = vec2( dot( off, dir ), dot( off, vec2( -dir.y, dir.x ) ) );
    v *= len;
    float d2 = min( dot( v, v ), clp );
    float wB = 0.4 * d2 - 1.0;
    float wA = lob * d2 - 1.0;
    wB *= wB;
    wA *= wA;
    wB = 1.5625 * wB - 0.5625;
    float w = wB * wA;
    aC += c * w;
    aW += w;
  }

  float lumaOf( vec3 c ) {
    return c.g + 0.5 * ( c.r + c.b );
  }

  void main() {
    vec2 pp = floor( gl_FragCoord.xy ) * uCon0.xy + uCon0.zw;
    vec2 fp = floor( pp );
    pp -= fp;
    vec2 p0 = fp * uCon1.xy + uCon1.zw;
    vec2 p1 = p0 + uCon2.xy;
    vec2 p2 = p0 + uCon2.zw;
    vec2 p3 = p0 + uCon3.xy;
    vec4 off = vec4( -0.5, 0.5, -0.5, 0.5 ) * uCon1.xxyy;
    vec3 bC = easuLoad( p0 + off.xw );
    vec3 cC = easuLoad( p0 + off.yw );
    vec3 iC = easuLoad( p1 + off.xw );
    vec3 jC = easuLoad( p1 + off.yw );
    vec3 fC = easuLoad( p1 + off.yz );
    vec3 eC = easuLoad( p1 + off.xz );
    vec3 kC = easuLoad( p2 + off.xw );
    vec3 lC = easuLoad( p2 + off.yw );
    vec3 hC = easuLoad( p2 + off.yz );
    vec3 gC = easuLoad( p2 + off.xz );
    vec3 oC = easuLoad( p3 + off.yz );
    vec3 nC = easuLoad( p3 + off.xz );
    float bL = lumaOf( bC );
    float cL = lumaOf( cC );
    float iL = lumaOf( iC );
    float jL = lumaOf( jC );
    float fL = lumaOf( fC );
    float eL = lumaOf( eC );
    float kL = lumaOf( kC );
    float lL = lumaOf( lC );
    float hL = lumaOf( hC );
    float gL = lumaOf( gC );
    float oL = lumaOf( oC );
    float nL = lumaOf( nC );
    vec2 dir = vec2( 0.0 );
    float len = 0.0;
    easuSet( dir, len, ( 1.0 - pp.x ) * ( 1.0 - pp.y ), bL, eL, fL, gL, jL );
    easuSet( dir, len, pp.x * ( 1.0 - pp.y ), cL, fL, gL, hL, kL );
    easuSet( dir, len, ( 1.0 - pp.x ) * pp.y, fL, iL, jL, kL, nL );
    easuSet( dir, len, pp.x * pp.y, gL, jL, kL, lL, oL );
    vec2 dir2 = dir * dir;
    float dirR = dir2.x + dir2.y;
    bool zro = dirR < ( 1.0 / 32768.0 );
    dirR = inversesqrt( max( dirR, 1e-12 ) );
    dirR = zro ? 1.0 : dirR;
    dir.x = zro ? 1.0 : dir.x;
    dir *= dirR;
    len = len * 0.5;
    len *= len;
    float stretch = dot( dir, dir ) / max( max( abs( dir.x ), abs( dir.y ) ), 1e-5 );
    vec2 len2 = vec2( 1.0 + ( stretch - 1.0 ) * len, 1.0 - 0.5 * len );
    float lob = 0.5 - 0.29 * len;
    float clp = 1.0 / lob;
    vec3 min4 = min( min( fC, gC ), min( jC, kC ) );
    vec3 max4 = max( max( fC, gC ), max( jC, kC ) );
    vec3 aC = vec3( 0.0 );
    float aW = 0.0;
    easuTap( aC, aW, vec2( 0.0, -1.0 ) - pp, dir, len2, lob, clp, bC );
    easuTap( aC, aW, vec2( 1.0, -1.0 ) - pp, dir, len2, lob, clp, cC );
    easuTap( aC, aW, vec2( -1.0, 1.0 ) - pp, dir, len2, lob, clp, iC );
    easuTap( aC, aW, vec2( 0.0, 1.0 ) - pp, dir, len2, lob, clp, jC );
    easuTap( aC, aW, vec2( 0.0, 0.0 ) - pp, dir, len2, lob, clp, fC );
    easuTap( aC, aW, vec2( -1.0, 0.0 ) - pp, dir, len2, lob, clp, eC );
    easuTap( aC, aW, vec2( 1.0, 1.0 ) - pp, dir, len2, lob, clp, kC );
    easuTap( aC, aW, vec2( 2.0, 1.0 ) - pp, dir, len2, lob, clp, lC );
    easuTap( aC, aW, vec2( 2.0, 0.0 ) - pp, dir, len2, lob, clp, hC );
    easuTap( aC, aW, vec2( 1.0, 0.0 ) - pp, dir, len2, lob, clp, gC );
    easuTap( aC, aW, vec2( 1.0, 2.0 ) - pp, dir, len2, lob, clp, oC );
    easuTap( aC, aW, vec2( 0.0, 2.0 ) - pp, dir, len2, lob, clp, nC );
    vec3 pix = min( max4, max( min4, aC / max( aW, 1e-5 ) ) );
    gl_FragColor = vec4( pix, 1.0 );
  }
`;

const RCAS_FRAG = /* glsl */ `
  uniform sampler2D tDiffuse;
  uniform float uCon;
  #define RCAS_LIMIT ( 0.25 - ( 1.0 / 16.0 ) )

  vec3 rcasLoad( ivec2 p ) {
    return texelFetch( tDiffuse, p, 0 ).rgb;
  }

  void main() {
    ivec2 sz = textureSize( tDiffuse, 0 ) - 1;
    ivec2 sp = ivec2( gl_FragCoord.xy );
    vec3 b = rcasLoad( clamp( sp + ivec2( 0, -1 ), ivec2( 0 ), sz ) );
    vec3 d = rcasLoad( clamp( sp + ivec2( -1, 0 ), ivec2( 0 ), sz ) );
    vec3 e = rcasLoad( clamp( sp, ivec2( 0 ), sz ) );
    vec3 f = rcasLoad( clamp( sp + ivec2( 1, 0 ), ivec2( 0 ), sz ) );
    vec3 h = rcasLoad( clamp( sp + ivec2( 0, 1 ), ivec2( 0 ), sz ) );
    vec3 mn4 = min( min( b, d ), min( f, h ) );
    vec3 mx4 = max( max( b, d ), max( f, h ) );
    vec3 hitMin = min( mn4, e ) / ( 4.0 * mx4 + 1e-5 );
    vec3 hitMax = ( 1.0 - max( mx4, e ) ) / ( 4.0 * mn4 - 4.0 - 1e-5 );
    vec3 lobeRGB = max( -hitMin, hitMax );
    float lobe = max( -RCAS_LIMIT, min( max( lobeRGB.r, max( lobeRGB.g, lobeRGB.b ) ), 0.0 ) ) * uCon;
    // noise guard (FSR_RCAS_DENOISE): less sharpening on isolated single-pixel noise
    float bL = b.g + 0.5 * ( b.b + b.r );
    float dL = d.g + 0.5 * ( d.b + d.r );
    float eL = e.g + 0.5 * ( e.b + e.r );
    float fL = f.g + 0.5 * ( f.b + f.r );
    float hL = h.g + 0.5 * ( h.b + h.r );
    float nz = 0.25 * ( bL + dL + fL + hL ) - eL;
    float rng = max( max( max( bL, dL ), max( eL, max( fL, hL ) ) ) - min( min( bL, dL ), min( eL, min( fL, hL ) ) ), 1e-5 );
    nz = clamp( abs( nz ) / rng, 0.0, 1.0 );
    lobe *= 1.0 - 0.5 * nz;
    vec3 c = ( lobe * ( b + d + h + f ) + e ) / ( 4.0 * lobe + 1.0 );
    gl_FragColor = vec4( clamp( c, 0.0, 1.0 ), 1.0 );
  }
`;

export class FsrPass extends Pass {
  constructor() {
    super();
    this.needsSwap = false;
    // sharpness in stops (0 = strongest, 2 = mild); FSR's usual default is 0.2
    this.sharpness = 0.25;
    this.easu = new THREE.ShaderMaterial({
      name: 'FsrEasu',
      uniforms: {
        tDiffuse: { value: null },
        uCon0: { value: new THREE.Vector4() },
        uCon1: { value: new THREE.Vector4() },
        uCon2: { value: new THREE.Vector4() },
        uCon3: { value: new THREE.Vector4() },
      },
      vertexShader: VERT,
      fragmentShader: EASU_FRAG,
      depthTest: false,
      depthWrite: false,
    });
    this.rcas = new THREE.ShaderMaterial({
      name: 'FsrRcas',
      uniforms: {
        tDiffuse: { value: null },
        uCon: { value: 1 },
      },
      vertexShader: VERT,
      fragmentShader: RCAS_FRAG,
      depthTest: false,
      depthWrite: false,
    });
    this.quad = new FullScreenQuad(this.easu);
    this.rt = new THREE.WebGLRenderTarget(1, 1, {
      type: THREE.UnsignedByteType,
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      depthBuffer: false,
    });
    this.outSize = new THREE.Vector2();
  }

  // EASU constants for an input of iw x ih texels drawn over ow x oh output pixels
  setCons(iw, ih, ow, oh) {
    const u = this.easu.uniforms;
    u.uCon0.value.set(
      iw / ow,
      ih / oh,
      (0.5 * iw) / ow - 0.5,
      (0.5 * ih) / oh - 0.5,
    );
    u.uCon1.value.set(1 / iw, 1 / ih, 1 / iw, -1 / ih);
    u.uCon2.value.set(-1 / iw, 2 / ih, 1 / iw, 2 / ih);
    u.uCon3.value.set(0, 4 / ih, 0, 0);
  }

  render(renderer, writeBuffer, readBuffer) {
    renderer.getDrawingBufferSize(this.outSize);
    const ow = this.outSize.x;
    const oh = this.outSize.y;
    if (this.rt.width !== ow || this.rt.height !== oh) this.rt.setSize(ow, oh);
    const src = readBuffer.texture;
    // EASU samples the internal picture with bilinear taps at texel centres
    src.minFilter = THREE.LinearFilter;
    src.magFilter = THREE.LinearFilter;
    this.setCons(readBuffer.width, readBuffer.height, ow, oh);
    this.easu.uniforms.tDiffuse.value = src;
    this.quad.material = this.easu;
    renderer.setRenderTarget(this.rt);
    this.quad.render(renderer);
    this.rcas.uniforms.tDiffuse.value = this.rt.texture;
    this.rcas.uniforms.uCon.value = Math.pow(2, -this.sharpness);
    this.quad.material = this.rcas;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.quad.render(renderer);
  }

  dispose() {
    this.easu.dispose();
    this.rcas.dispose();
    this.rt.dispose();
    this.quad.dispose();
  }
}
