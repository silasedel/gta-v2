// Car lighting v2 (Nov 22, user: "be thoughtful of the lights ... realistic to the age and model of car").
//
// Every car gets a lighting profile from its model year, class and price tier (lightProfile): the headlight technology
// (sealed beam, halogen, HID / xenon, LED), its color temperature and strength, daytime running lights, automatic
// headlights, LED or bulb tail lamps (LEDs snap on, bulbs glow up in ~0.1 s), the third brake light, the blinker rate and
// the instrument cluster color. vehicles.js calls into this module once per car per frame (wantLights, apply) and once per
// frame (beginFrame, endFrame); the lamp faces themselves are the GLB lamp channels (model/body/mats.js LAMP).
//
// Light that reaches the road stays on a budget: the player's car keeps its two spot lights, the two nearest traffic cars
// with their lights on get one spot each (render/perfGuards.v2.js pads spot lights to a constant 4, so no shader changes),
// one point light serves the player's dash glow and dome light, and every other lamp glow is one shared Points draw.
// ?carlights=0 = the old lamp logic.
import * as THREE from 'three';

export const CAR_LIGHTS_V2 = !(
  typeof location !== 'undefined' && /[?&]carlights=0/.test(location.search)
);

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

function hash01(n, salt) {
  let h =
    (Math.imul((n | 0) + 0x9e37, 0x85ebca6b) ^ Math.imul(salt, 0xc2b2ae35)) >>>
    0;
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0;
  h = (h ^ (h >>> 12)) >>> 0;
  return (h % 10000) / 10000;
}

function strHash(s) {
  let h = 7;
  for (let i = 0; i < s.length; i++)
    h = (Math.imul(h, 31) + s.charCodeAt(i)) | 0;
  return h;
}

// color temperatures (approximate): sealed beam ~2900 K, halogen ~3200 K, HID ~4500 K, LED ~5800 K
const HEAD_COLOR = {
  sealed: 0xffcf8e,
  halogen: 0xffe0b4,
  hid: 0xe4ecff,
  led: 0xf3f7ff,
};
const HEAD_K = { sealed: 0.72, halogen: 0.9, hid: 1.12, led: 1.25 };

/**
 * The lighting profile of a car spec (cached on the spec). Real-world anchors:
 *  - sealed-beam lamps until the mid 1980s in the US, replaceable halogen after; HID on luxury cars from the late 1990s,
 *    mid-range from ~2005; LED low beams on luxury cars from ~2010 and on most new cars from ~2016.
 *  - daytime running lights: none on old US cars; dimmed bulbs from the mid 1990s (GM, Canada); LED strips from ~2012.
 *  - automatic headlights: luxury cars for decades (light sensor on the dash), most mid-range cars from ~2010, nearly all
 *    new cars from ~2016; auto high beams on upscale cars from ~2016.
 *  - third (center high-mounted) brake light: cars from 1986, light trucks and vans from 1994.
 *  - LED tail lamps on luxury cars from the mid 2000s, mainstream from ~2012; bulbs before.
 *  - instrument cluster: warm bulbs before 1990, green 1990s, blue or amber 2000s, white / screens from ~2014.
 */
export function lightProfile(spec) {
  if (spec._lightProfile) return spec._lightProfile;
  const year = spec.year ?? 2015;
  const tier = spec.tier ?? 2;
  const cls = spec.cls || '';
  const arch = spec.arch || '';
  const truck =
    !!spec.heavy ||
    /truck|pickup|van|bus|box|ute|work/.test(cls + ' ' + arch) ||
    !!spec.van ||
    !!spec.box;
  const police = !!spec.police;
  const h = hash01(strHash(String(spec.key || spec.label || cls)), 11);
  let tech;
  if (year < 1984) tech = 'sealed';
  else if (year < 1999) tech = tier >= 4.5 && year >= 1995 ? 'hid' : 'halogen';
  else if (year < 2010)
    tech = tier >= 3.5 || (tier >= 3 && h < 0.5) ? 'hid' : 'halogen';
  else if (year < 2016) {
    if (tier >= 4) tech = 'led';
    else if (tier >= 3) tech = 'hid';
    else tech = 'halogen';
  } else if (truck && tier < 2.5 && year < 2020) tech = 'halogen';
  else tech = 'led';
  if (police && year >= 2012) tech = 'led';
  let drl = 'none';
  if (year >= 2012 && (tech === 'led' || tech === 'hid')) drl = 'led';
  else if (year >= 1995) drl = h < 0.7 || year >= 2012 ? 'bulb' : 'none';
  let auto;
  if (year >= 2016) auto = true;
  else if (year >= 2008) auto = tier >= 2.6 || h < 0.45;
  else if (year >= 1995) auto = tier >= 3.5;
  else auto = tier >= 4.5 && h < 0.6;
  if (police) auto = false; // patrol cars: the officer runs the lights
  let dash;
  if (year < 1990) dash = 0xffa85a;
  else if (year < 2003) dash = 0x6dffa0;
  else if (year < 2014) dash = tier >= 3.5 ? 0xff8a3c : 0x5aa8ff;
  else dash = 0xe6eeff;
  const p = {
    year,
    tech,
    headColor: HEAD_COLOR[tech],
    headK: HEAD_K[tech],
    drl,
    auto,
    autoHigh: year >= 2016 && tier >= 3.5,
    ledTail: year >= 2012 || (year >= 2005 && tier >= 3.5),
    ledBlink: year >= 2014 || (year >= 2008 && tier >= 4),
    thirdBrake: truck ? year >= 1994 : year >= 1986,
    fog: year >= 1990 && (tier >= 2.5 || truck),
    dash,
    dome: year >= 2012 ? 0xf2f5ff : 0xffdcaa,
    domeFade: year >= 1995 ? 1.2 : 0.05, // theater dimming vs a switch
    truck,
  };
  spec._lightProfile = p;
  return p;
}

// ------------------------------------------------------------------ lamp anchors (for the glow sprites)
// The lamp faces of a GLB car carry their channel per vertex (aLamp). Averaging them per group gives where each lamp
// really is, so the glow sits on the lens, not on a guessed box. Groups: head / tail / reverse / blink, per side and end.
const anchorCache = new WeakMap();
const GROUP_OF = {
  1: 'head',
  2: 'head',
  3: 'head',
  4: 'fog',
  5: 'tail',
  6: 'tail',
  7: 'rev',
  8: 'blink',
  9: 'blink',
};

function geometryAnchors(geo) {
  if (anchorCache.has(geo)) return anchorCache.get(geo);
  const pos = geo.getAttribute('position');
  const ch = geo.getAttribute('aLamp');
  if (!pos || !ch) {
    anchorCache.set(geo, null);
    return null;
  }
  geo.computeBoundingBox?.();
  const bb = geo.boundingBox;
  const halfW = Math.max(0.3, (bb.max.x - bb.min.x) / 2);
  const cx = (bb.max.x + bb.min.x) / 2;
  const cz = (bb.max.z + bb.min.z) / 2;
  const acc = new Map();
  let topY = -1e9;
  for (let i = 0; i < pos.count; i++) {
    const c = Math.round(ch.getX(i));
    if ((c === 5 || c === 6) && pos.getY(i) > topY) topY = pos.getY(i);
  }
  const center = [];
  for (let i = 0; i < pos.count; i++) {
    const c = Math.round(ch.getX(i));
    const g = GROUP_OF[c];
    if (!g) continue;
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const end = z > cz ? 'F' : 'R';
    if (g === 'tail' && Math.abs(x - cx) < halfW * 0.22) {
      center.push(x, y, z);
      continue;
    }
    // the blinkers keep their channel's side (blinkL = +x); everything else splits at the car's center line
    const side = c === 8 ? 'L' : c === 9 ? 'R' : x > cx ? 'L' : 'R';
    const k = g + end + side;
    let a = acc.get(k);
    if (!a) acc.set(k, (a = { x: 0, y: 0, z: 0, n: 0, ext: 0 }));
    a.x += x;
    a.y += y;
    a.z += z;
    a.n++;
    a.ext = end === 'F' ? Math.max(a.ext, z) : Math.min(a.ext, z);
  }
  const out = {};
  for (const [k, a] of acc) {
    if (a.n < 3) continue;
    // the averaged point sits inside the lamp housing: bring it out to the lens surface (the outermost z of the group)
    out[k] = new THREE.Vector3(a.x / a.n, a.y / a.n, a.ext);
  }
  // a third brake light: tail-channel faces on the center line, high up (not the plate lamp area low down)
  if (center.length >= 9) {
    let sx = 0;
    let sy = 0;
    let sz = 0;
    let n = 0;
    let ext = 0;
    for (let i = 0; i < center.length; i += 3) {
      if (center[i + 1] < topY - 0.35) continue;
      sx += center[i];
      sy += center[i + 1];
      sz += center[i + 2];
      ext = Math.min(ext, center[i + 2]);
      n++;
    }
    if (n >= 3) out.chmsl = new THREE.Vector3(sx / n, sy / n, ext);
  }
  anchorCache.set(geo, out);
  return out;
}

function findLampMesh(car) {
  const lv0 = car.lod?.levels?.[0]?.object;
  if (!lv0) return null;
  for (const c of lv0.children) {
    if (c.isMesh && c.material?.name === 'car-lamp') return c;
  }
  return null;
}

/** lamp anchors in the car root's local space: { headFL, headFR, tailRL, tailRR, blinkFL, ..., chmsl } */
function carAnchors(v) {
  const car = v.car;
  const root = car.root;
  const spec = v.spec;
  const lampMesh = car.glb ? findLampMesh(car) : null;
  const res = {};
  if (lampMesh) {
    const local = geometryAnchors(lampMesh.geometry);
    if (local) {
      root.updateMatrixWorld(true);
      const m = new THREE.Matrix4()
        .copy(root.matrixWorld)
        .invert()
        .multiply(lampMesh.matrixWorld);
      for (const k in local) res[k] = local[k].clone().applyMatrix4(m);
    }
  }
  // fallbacks from the body dimensions (procedural cars, models without a group)
  const yb = -(v.groundOff ?? 0.5);
  const hx = (spec.W || 1.85) / 2 - 0.32;
  const hz = (spec.L || 4.6) / 2;
  const noseY = yb + (spec.noseY ?? spec.belt ?? 0.95) - 0.12;
  const tailY = yb + (spec.tailY ?? spec.belt ?? 1.0) - 0.1;
  const def = (k, x, y, z) => {
    if (!res[k]) res[k] = new THREE.Vector3(x, y, z);
  };
  def('headFL', hx, noseY, hz);
  def('headFR', -hx, noseY, hz);
  def('tailRL', hx + 0.08, tailY, -hz);
  def('tailRR', -hx - 0.08, tailY, -hz);
  if (!res.blinkFL) res.blinkFL = res.headFL.clone().setX(res.headFL.x + 0.08);
  if (!res.blinkFR) res.blinkFR = res.headFR.clone().setX(res.headFR.x - 0.08);
  // no rear blinker faces: the tail lamp blinks red (the US combined stop / turn lamp of older and many domestic cars)
  res.redRear = !res.blinkRL && !res.blinkRR;
  if (!res.blinkRL) res.blinkRL = res.tailRL.clone();
  if (!res.blinkRR) res.blinkRR = res.tailRR.clone();
  return res;
}

// ------------------------------------------------------------------ glow sprites (one draw call for every car)
const MAX_GLOWS = 768;

function glowMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uScale: { value: 600 } },
    vertexShader: /* glsl */ `
      attribute vec3 aColor;
      attribute vec4 aDir; // xyz: the way the lamp faces (world), w: size in m
      varying vec3 vColor;
      uniform float uScale;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vec3 toCam = normalize(cameraPosition - wp.xyz);
        // a lamp glows toward where it points: seen from the side it is a sliver, from behind nothing
        float facing = smoothstep(-0.15, 0.6, dot(toCam, aDir.xyz));
        // pulled toward the camera so the lens and its housing do not hide the glow
        wp.xyz += toCam * 0.12;
        vec4 mv = viewMatrix * wp;
        float d = max(0.5, -mv.z);
        vColor = aColor * facing * clamp(d / 6.0, 0.25, 1.0);
        gl_PointSize = clamp(aDir.w * uScale / d, 0.0, 96.0) * step(0.004, facing);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      void main() {
        vec2 q = gl_PointCoord * 2.0 - 1.0;
        float r2 = dot(q, q);
        if (r2 > 1.0) discard;
        float core = exp(-r2 * 9.0);
        float halo = exp(-r2 * 3.0) * 0.35;
        gl_FragColor = vec4(vColor * (core + halo), 1.0);
      }
    `,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
}

// ------------------------------------------------------------------ light on the road (cheap decals, one per car)
// Low beam: a trapezoid that widens away from the car, faint at the bumper, brightest ~5-20 m ahead, with a defined cutoff
// at the far end; the right side (curb side) reaches further, as a real US low beam does. Canvas top = at the car.
function lowBeamTexture() {
  const W = 128;
  const H = 256;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const c = cv.getContext('2d');
  const img = c.createImageData(W, H);
  for (let j = 0; j < H; j++) {
    const t = j / (H - 1); // 0 at the car, 1 at the far end
    // half width of the beam at this distance (fraction of the plane width)
    const half = 0.16 + 0.34 * Math.pow(t, 0.7);
    for (let i = 0; i < W; i++) {
      const x = (i + 0.5) / W - 0.5; // canvas left = the car's right side
      // the cutoff: ~78 % of the plane on the left side, ~94 % on the curb side
      const cut = 0.78 + 0.16 * smooth(0.1, -0.25, x);
      const along = smooth(0.0, 0.2, t) * (1 - smooth(cut - 0.06, cut, t));
      const peak = 0.55 + 0.45 * (1 - Math.abs(t - 0.4) / 0.6);
      const across = 1 - smooth(half * 0.55, half, Math.abs(x));
      const a = clamp(along * across * peak, 0, 1);
      const k = (j * W + i) * 4;
      img.data[k] = 255;
      img.data[k + 1] = 255;
      img.data[k + 2] = 255;
      img.data[k + 3] = Math.round(a * 255);
    }
  }
  c.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// brake lights: only a faint red wash right behind the bumper, wider than long
function brakeWashTexture() {
  const cv = document.createElement('canvas');
  cv.width = 128;
  cv.height = 32;
  const c = cv.getContext('2d');
  c.translate(64, 4);
  c.scale(1, 0.3);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, 62);
  g.addColorStop(0, 'rgba(255,30,15,0.8)');
  g.addColorStop(0.5, 'rgba(255,20,10,0.25)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = g;
  c.fillRect(-64, -16, 128, 120);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const POOL_LEN = 24;
let roadMats = null;
function roadDecals() {
  if (roadMats) return roadMats;
  const base = {
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    fog: true,
  };
  const beam = lowBeamTexture();
  roadMats = {
    // halogen / sealed beams: warmer and weaker; HID / LED: whiter and stronger
    warm: new THREE.MeshBasicMaterial({
      ...base,
      map: beam,
      color: 0xffd9a8,
      opacity: 0.18,
    }),
    cool: new THREE.MeshBasicMaterial({
      ...base,
      map: beam,
      color: 0xf2f5ff,
      opacity: 0.24,
    }),
    brake: new THREE.MeshBasicMaterial({
      ...base,
      map: brakeWashTexture(),
      opacity: 0.16,
    }),
    poolGeo: new THREE.PlaneGeometry(7.5, POOL_LEN).rotateX(-Math.PI / 2),
    washGeo: new THREE.PlaneGeometry(2.2, 1.3).rotateX(-Math.PI / 2),
  };
  return roadMats;
}

/** swap the car's old round road pools for the shaped ones (once per car) */
function fitRoadDecals(v, p) {
  const car = v.car;
  if (!car.pool || car.pool.userData.v2) return;
  const R = roadDecals();
  car.pool.geometry = R.poolGeo;
  car.pool.material =
    p.tech === 'sealed' || p.tech === 'halogen' ? R.warm : R.cool;
  car.pool.position.z = (v.spec.L || 4.6) / 2 + 0.2 + POOL_LEN / 2;
  car.pool.userData.v2 = true;
  if (car.tailPool) {
    car.tailPool.geometry = R.washGeo;
    car.tailPool.material = R.brake;
    car.tailPool.position.z = -(v.spec.L || 4.6) / 2 - 0.55;
  }
}

// ------------------------------------------------------------------ the module
export function createCarLights(scene, game) {
  const S = {
    dark: 0, // 0 broad daylight .. 1 night (what a light sensor reads)
    rain: 0,
    et: 0,
    dt: 0,
    tod: 12,
  };

  // traffic spots: the two nearest traffic cars with lights on
  const aiSpots = [];
  for (let i = 0; i < 2; i++) {
    const s = new THREE.SpotLight(0xfff0dc, 0, 42, 0.6, 0.6, 1.3);
    s.castShadow = false;
    scene.add(s);
    scene.add(s.target);
    aiSpots.push(s);
  }
  // the player's cabin: dash glow at night, dome light when getting in or out
  const cabin = new THREE.PointLight(0xffffff, 0, 1.2, 2);
  cabin.castShadow = false;
  scene.add(cabin);

  const glowGeo = new THREE.BufferGeometry();
  const gPos = new Float32Array(MAX_GLOWS * 3);
  const gCol = new Float32Array(MAX_GLOWS * 3);
  const gDir = new Float32Array(MAX_GLOWS * 4);
  glowGeo.setAttribute(
    'position',
    new THREE.BufferAttribute(gPos, 3).setUsage(THREE.DynamicDrawUsage),
  );
  glowGeo.setAttribute(
    'aColor',
    new THREE.BufferAttribute(gCol, 3).setUsage(THREE.DynamicDrawUsage),
  );
  glowGeo.setAttribute(
    'aDir',
    new THREE.BufferAttribute(gDir, 4).setUsage(THREE.DynamicDrawUsage),
  );
  glowGeo.setDrawRange(0, 0);
  const glowMat = glowMaterial();
  const glows = new THREE.Points(glowGeo, glowMat);
  glows.frustumCulled = false;
  glows.renderOrder = 3;
  glows.name = 'car-lamp-glows';
  scene.add(glows);
  let nGlow = 0;

  const _p = new THREE.Vector3();
  const _d = new THREE.Vector3();
  const _q = new THREE.Quaternion();
  const _c = new THREE.Color();
  const aiCands = [];
  let lastHint = -1e9;

  function readRain() {
    const w = game.weather;
    if (typeof w?.rain === 'number') return w.rain;
    const kind = String(
      typeof w === 'string'
        ? w
        : w?.kind || w?.type || w?.current || w?.state || '',
    ).toLowerCase();
    return /storm|hurricane|rain|shower/.test(kind) ? 1 : 0;
  }

  /** once per frame, before the car loop */
  function beginFrame(tod, et, dt) {
    S.tod = tod;
    S.et = et;
    S.dt = dt > 0 && dt < 0.5 ? dt : 0;
    // how dark it reads to a light sensor: dusk from ~18:00 (sunset ~19:15 here), full night by ~19:30; dawn the reverse
    const dusk = smooth(17.9, 19.4, tod);
    const dawn = 1 - smooth(5.8, 7.2, tod);
    S.dark = Math.max(dusk, dawn);
    S.rain = readRain();
    S.camera = game.camera;
    nGlow = 0;
    aiCands.length = 0;
    // the player's light switch: L taps cycle the modes, a long press toggles high beams (as in GTA)
    S.lPressed = !!game.input?.pressed?.('KeyL');
    S.lDown = !!game.input?.down?.('KeyL');
  }

  function state(v) {
    if (v._lt) return v._lt;
    const p = lightProfile(v.spec);
    const id = typeof v.id === 'number' ? v.id : strHash(String(v.id || ''));
    v._lt = {
      p,
      // per car: blinker relay rate (1.3-1.7 Hz, so a row of cars never blinks in step), when this driver switches on
      rate: 1.3 + hash01(id, 3) * 0.4,
      phase: hash01(id, 5),
      thr: 0.3 + hash01(id, 7) * 0.4, // manual-light drivers: some switch on early, some late
      rainOn: hash01(id, 9) < 0.85, // Florida: lights with wipers (most do)
      fogUser: hash01(id, 13) < 0.25, // leaves the fog lamps on at night
      head: 0,
      tail: 0,
      brake: 0,
      rev: 0,
      bl: 0,
      br: 0,
      sensorOn: false,
      mode: null, // player: 'auto' | 'on' | 'off'
      high: false,
      wasDriven: false,
      domeT: 0,
      sigDir: 0,
      sigHold: 0,
      lDownT: -1,
      anchors: null,
    };
    return v._lt;
  }

  function sensor(L) {
    // light sensor with hysteresis; heavy rain switches on with the wipers
    if (L.sensorOn) {
      if (S.dark < 0.32 && S.rain < 0.2) L.sensorOn = false;
    } else if (S.dark > 0.4 || S.rain > 0.35) L.sensorOn = true;
    return L.sensorOn;
  }

  function playerSwitch(v, L) {
    const p = L.p;
    if (!L.wasDriven) {
      // getting in: an auto car stays on auto; an old car's switch is where its last driver left it (on after dark)
      L.mode = p.auto ? 'auto' : S.dark > 0.4 || S.rain > 0.35 ? 'on' : 'off';
      L.high = false;
    }
    if (S.lPressed) L.lDownT = S.et;
    if (L.lDownT >= 0) {
      const held = S.et - L.lDownT;
      if (S.lDown && held > 0.45 && !L.highDone) {
        L.high = !L.high;
        L.highDone = true;
        if (L.high && L.mode === 'off') L.mode = 'on';
        game.hud?.notify?.(L.high ? 'High beams on' : 'High beams off', 1200);
      } else if (!S.lDown) {
        if (!L.highDone) {
          const modes = p.auto ? ['auto', 'on', 'off'] : ['on', 'off'];
          L.mode = modes[(modes.indexOf(L.mode) + 1) % modes.length];
          if (L.mode === 'off') L.high = false;
          const label = { auto: 'Auto', on: 'On', off: 'Off' }[L.mode];
          game.hud?.notify?.('Headlights: ' + label, 1200);
        }
        L.lDownT = -1;
        L.highDone = false;
      }
    }
    if (L.mode === 'auto') return sensor(L);
    if (L.mode === 'off' && S.dark > 0.55 && S.et - lastHint > 120) {
      lastHint = S.et;
      game.hud?.notify?.('Headlights off: press L', 2500);
    }
    return L.mode === 'on';
  }

  /** whether this car's headlights are on (vehicles.js assigns v.lightsOn) */
  function wantLights(v) {
    const L = state(v);
    if (v.disabled) return false;
    if (v.playerDriven) {
      const on = playerSwitch(v, L);
      return on;
    }
    if (!v.ai && !v.lampTest) return false; // parked, nobody inside
    if (L.p.auto) return sensor(L);
    // the driver decides: on when it gets dark enough for them, or in the rain
    return S.dark > L.thr || (L.rainOn && S.rain > 0.35);
  }

  /** whether the car is a hazard: broken down, stalled, crashed */
  function hazards(v) {
    if (v.disabled) return false; // burnt out: the electrics are gone
    const slow = Math.abs(v.speed || 0) < 0.6;
    if (slow && (v.health ?? 1000) < 320) return true;
    if (v.ai && slow && (v.ai.stuckT || 0) > 3) return true;
    if (v.flooded) return false;
    return false;
  }

  function approach(cur, target, up, down) {
    const r = target > cur ? up : down;
    if (!S.dt) return target;
    const k = 1 - Math.exp(-r * S.dt);
    return cur + (target - cur) * k;
  }

  function blinkWave(L, p) {
    const ph = (S.et * L.rate + L.phase) % 1;
    if (p.ledBlink) return ph < 0.5 ? 1 : 0;
    // a bulb on a thermal flasher: ~60 ms to glow up, ~90 ms to fade
    if (ph < 0.5) return smooth(0, 0.09, ph);
    return 1 - smooth(0.5, 0.64, ph);
  }

  /** the player's turn signals without a key: on when the car turns at low speed, off once the wheel returns */
  function playerSignal(v, L) {
    const steer = v.ctrl?.steer || 0;
    const spd = Math.abs(v.speed || 0);
    if (spd < 14 && Math.abs(steer) > 0.4) {
      L.sigHold += S.dt;
      if (L.sigHold > 0.2) L.sigDir = steer > 0 ? 1 : -1;
    } else {
      L.sigHold = 0;
      // self-cancel: the wheel coming back to center
      if (L.sigDir && Math.abs(steer) < 0.15) {
        L.sigCancel = (L.sigCancel || 0) + S.dt;
        if (L.sigCancel > 0.7) {
          L.sigDir = 0;
          L.sigCancel = 0;
        }
      } else L.sigCancel = 0;
    }
    if (spd > 22) L.sigDir = 0;
    return L.sigDir;
  }

  /** set the car's lamp channels (lightMats) for this frame */
  function apply(v) {
    const L = state(v);
    const p = L.p;
    const lm = v.car.lightMats;
    if (!lm) return;
    // v.lampTest (tools/v2/cars/lights_v2.mjs): a parked car shown as if someone were driving it
    const driven = !!(v.ai || v.playerDriven || v.lampTest);
    const alive = driven && !v.disabled && (!v.flooded || v.lightsOn);
    const on = !!v.lightsOn;
    const broken = !!v.headBroken;
    // enter / exit: the dome light comes on
    if (v.playerDriven !== L.wasDriven) {
      if (v.playerDriven || L.wasDriven) L.domeT = v.playerDriven ? 3.5 : 6;
      L.wasDriven = !!v.playerDriven;
      if (!v.playerDriven) L.high = false;
    }
    if (L.domeT > 0) L.domeT -= S.dt;
    // auto high beams: dip for oncoming traffic within ~150 m (upscale cars), done once per frame for the player
    const high = on && L.high && !(p.autoHigh && L.oncoming);
    // headlights
    let headT = 0;
    if (broken) headT = 0;
    else if (on) headT = 7 * p.headK * (high ? 1.3 : 1);
    else if (alive && p.drl === 'bulb') headT = 0.9;
    else if (alive && p.drl === 'led' && !lm.drl) headT = 1.4;
    else if (!driven) headT = 0.05;
    // halogen and sealed beams glow up over ~0.15 s; HID ramps (a bit slower to full); LED snaps
    const headRate = p.tech === 'led' ? 40 : p.tech === 'hid' ? 6 : 14;
    L.head = approach(L.head, headT, headRate, 18);
    if (v.flooded && !on) L.head = 0;
    lm.head.emissiveIntensity = L.head;
    lm.head.emissive.setHex(p.headColor);
    if (high && p.tech !== 'led') lm.head.emissive.offsetHSL(0, -0.05, 0.03);
    if (lm.lens) {
      lm.lens.emissiveIntensity = broken
        ? 0
        : on
          ? 12 * p.headK * (high ? 1.25 : 1)
          : 0;
      lm.lens.emissive.setHex(p.headColor);
    }
    if (lm.drl) {
      // LED strips: full by day, dimmed to position-light level with the headlights on; bulb-era cars have none
      const drlT =
        broken || !alive ? 0 : p.drl === 'none' ? (on ? 2 : 0) : on ? 3 : 6;
      lm.drl.emissiveIntensity = drlT;
    }
    // tail / brake: the pedal lights them (AI and player), any pressure; a car held at a red light shows them
    const pedal = (v.ctrl?.brake || 0) > 0.08 && Math.abs(v.speed || 0) > 0.05;
    const braking =
      alive && (v.braking || pedal || (v.ai && (v.ctrl?.brake || 0) > 0.5));
    const tailRateUp = p.ledTail ? 60 : 16;
    const tailRateDown = p.ledTail ? 60 : 10;
    L.brake = approach(L.brake, braking ? 1 : 0, tailRateUp, tailRateDown);
    L.tail = approach(L.tail, on ? 1 : 0, 20, 12);
    if (lm.tailLed) {
      const base = v.disabled ? 0 : on ? 2.2 : alive ? 1.4 : 0.2;
      lm.tailLed.emissiveIntensity = v.disabled
        ? 0
        : base + (3.4 - base) * L.brake;
    }
    {
      const base = v.disabled
        ? 0
        : on || L.tail > 0.5
          ? 0.9
          : driven
            ? 0.15
            : 0.12;
      lm.tail.emissiveIntensity = v.disabled
        ? 0
        : base + (1.9 - base) * L.brake;
    }
    if (lm.plate) {
      lm.plate.driven = true;
      lm.plate.emissiveIntensity = on && !v.disabled ? 0.25 : 0;
    }
    // reverse: white (bulbs a touch warm), with the gear in reverse
    L.rev = approach(
      L.rev,
      v.reversing && !v.disabled ? 1 : 0,
      p.ledTail ? 60 : 16,
      12,
    );
    lm.reverse.emissiveIntensity = L.rev * (p.ledTail ? 4.2 : 3.4);
    lm.reverse.emissive.setHex(p.ledTail ? 0xffffff : 0xfff1dc);
    // fog lamps: in rain at night, or the drivers who always leave them on
    lm.fog.emissiveIntensity =
      on && p.fog && (S.rain > 0.3 || (L.fogUser && S.dark > 0.6)) ? 4 : 0;
    lm.fog.emissive.setHex(p.tech === 'led' ? 0xf6f8ff : 0xffe6b8);
    // turn signals and hazards
    let sl = 0;
    let sr = 0;
    const haz = hazards(v);
    if (haz) sl = sr = 1;
    else if (v.ai && !v.playerDriven) {
      const ai = v.ai;
      if (ai.next && ai.edge && Math.abs(ai.next.ang) > 0.45) {
        const sigD =
          ai.drv?.type === 'lost' || ai.drv?.type === 'distracted'
            ? 12
            : ai.drv?.type === 'aggressive'
              ? 18
              : 40; // late signalers
        if (ai.edge.len - ai.d < sigD) {
          if (ai.next.ang > 0) sl = 1;
          else sr = 1;
        }
      } else if (ai.signal) {
        if (ai.signal > 0) sl = 1;
        else sr = 1;
      }
    } else if (v.playerDriven) {
      const d = playerSignal(v, L);
      if (d > 0) sl = 1;
      else if (d < 0) sr = 1;
    }
    if (v.disabled || !driven) sl = sr = haz ? 1 : 0;
    if (v.lampTest?.signal) {
      sl = v.lampTest.signal > 0 ? 1 : 0;
      sr = v.lampTest.signal < 0 ? 1 : 0;
    }
    const wave = sl || sr ? blinkWave(L, p) : 0;
    L.bl = sl * wave;
    L.br = sr * wave;
    lm.blinkL.emissiveIntensity = L.bl * 6;
    lm.blinkR.emissiveIntensity = L.br * 6;
    L.braking = braking;
    fitRoadDecals(v, p);
    v.car.pool.visible = on && !broken && S.dark > 0.3;
    // high beams reach further and spread a little wider
    v.car.pool.scale.set(high ? 1.15 : 1, 1, high ? 1.5 : 1);
    v.car.pool.position.z =
      (v.spec.L || 4.6) / 2 + 0.2 + (POOL_LEN * v.car.pool.scale.z) / 2;
    // tail lamps alone barely tint the road: the wash is for the brake lights only
    v.car.tailPool.visible = braking && S.dark > 0.5;
    if (v.playerDriven) S.player = v;
    else if (on && !broken && v.ai && !v.car.isFar && S.dark > 0.3)
      aiCands.push(v);
    pushGlows(v, L, on, broken, high);
  }

  function pushGlow(v, a, fz, r, g, b, size) {
    if (nGlow >= MAX_GLOWS || !a) return;
    _p.copy(a).applyQuaternion(v.mesh.quaternion).add(v.mesh.position);
    _d.set(0, 0, fz).applyQuaternion(v.mesh.quaternion);
    const i = nGlow++;
    gPos[i * 3] = _p.x;
    gPos[i * 3 + 1] = _p.y;
    gPos[i * 3 + 2] = _p.z;
    gCol[i * 3] = r;
    gCol[i * 3 + 1] = g;
    gCol[i * 3 + 2] = b;
    gDir[i * 4] = _d.x;
    gDir[i * 4 + 1] = _d.y;
    gDir[i * 4 + 2] = _d.z;
    gDir[i * 4 + 3] = size;
  }

  function pushGlows(v, L, on, broken, high) {
    // glows read only after dusk; by day the lamp faces carry it alone
    const g = S.dark;
    if (g < 0.15 || v.disabled || !S.camera) return;
    const cam = S.camera.position;
    const dx = v.mesh.position.x - cam.x;
    const dz = v.mesh.position.z - cam.z;
    if (dx * dx + dz * dz > 260 * 260) return;
    if (!L.anchors) L.anchors = carAnchors(v);
    const A = L.anchors;
    const p = L.p;
    if (on && !broken) {
      _c.setHex(p.headColor);
      const k = 0.55 * g * p.headK * (high ? 1.4 : 1);
      const s = high ? 1.0 : 0.7;
      pushGlow(v, A.headFL, 1, _c.r * k, _c.g * k, _c.b * k, s);
      pushGlow(v, A.headFR, 1, _c.r * k, _c.g * k, _c.b * k, s);
    }
    const tk = (on ? 0.22 : 0) + L.brake * 0.6;
    if (tk > 0.01) {
      pushGlow(
        v,
        A.tailRL,
        -1,
        tk * g,
        0.02 * g,
        0.01 * g,
        0.42 + L.brake * 0.2,
      );
      pushGlow(
        v,
        A.tailRR,
        -1,
        tk * g,
        0.02 * g,
        0.01 * g,
        0.42 + L.brake * 0.2,
      );
    }
    if (p.thirdBrake && L.brake > 0.01 && A.chmsl) {
      const k = L.brake * 0.55 * g;
      pushGlow(v, A.chmsl, -1, k, 0.015 * k, 0, 0.45);
    }
    if (L.rev > 0.05) {
      const k = L.rev * 0.45 * g;
      pushGlow(v, A.revRL || A.tailRL, -1, k, k, k * 0.95, 0.5);
      pushGlow(v, A.revRR || A.tailRR, -1, k, k, k * 0.95, 0.5);
    }
    // turn signals have to read from a distance: a little stronger and larger than the tail glow
    const ak = 1.0 * g;
    const rg = A.redRear ? 0.03 : 0.45; // rear: amber, or red on a combined stop / turn lamp
    // a red turn lamp has to stand out from the lit tail lamp next to it: it flashes to brake-light strength
    const rk = A.redRear ? 1.5 : 1;
    const rs = A.redRear ? 0.75 : 0.6;
    if (L.bl > 0.02) {
      pushGlow(v, A.blinkFL, 1, ak * L.bl, ak * L.bl * 0.45, 0, 0.6);
      pushGlow(v, A.blinkRL, -1, ak * L.bl * rk, ak * L.bl * rg, 0, rs);
    }
    if (L.br > 0.02) {
      pushGlow(v, A.blinkFR, 1, ak * L.br, ak * L.br * 0.45, 0, 0.6);
      pushGlow(v, A.blinkRR, -1, ak * L.br * rk, ak * L.br * rg, 0, rs);
    }
  }

  function aimSpot(s, v, len, drop, range) {
    _p.set(0, 0.1, v.spec.L / 2 + 0.2);
    v.mesh.localToWorld(_p);
    s.position.copy(_p);
    _p.set(0, drop, range);
    v.mesh.localToWorld(_p);
    s.target.position.copy(_p);
    s.distance = len;
  }

  /** once per frame, after the car loop: the spot lights, the cabin light, the glow buffer */
  function endFrame(spot, spot2, list) {
    const pv = S.player;
    S.player = null;
    // the player's beams
    if (pv && pv.lightsOn && !pv.disabled && !pv.headBroken && pv.mesh) {
      const L = state(pv);
      const p = L.p;
      // auto high beam assist: an oncoming car with its lights on within ~150 m ahead dips the beams
      if (p.autoHigh && L.high) {
        L.oncoming = false;
        _d.set(0, 0, 1).applyQuaternion(pv.mesh.quaternion);
        for (const o of list) {
          if (o === pv || !o.lightsOn) continue;
          const dx = o.mesh.position.x - pv.mesh.position.x;
          const dz = o.mesh.position.z - pv.mesh.position.z;
          const d2 = dx * dx + dz * dz;
          if (d2 > 150 * 150 || d2 < 1) continue;
          if ((dx * _d.x + dz * _d.z) / Math.sqrt(d2) < 0.85) continue;
          _p.set(0, 0, 1).applyQuaternion(o.mesh.quaternion);
          if (_p.x * _d.x + _p.z * _d.z < -0.6) {
            L.oncoming = true;
            break;
          }
        }
      }
      const high = L.high && !(p.autoHigh && L.oncoming);
      const dk = clamp(S.dark * 1.4 - 0.2, 0, 1);
      spot.color.setHex(p.headColor);
      spot2.color.setHex(p.headColor);
      const reach = p.tech === 'sealed' ? 0.7 : p.tech === 'halogen' ? 0.85 : 1;
      aimSpot(
        spot,
        pv,
        high ? 150 : 80 * reach + 10,
        high ? -0.6 : -1.2,
        high ? 60 : 30,
      );
      spot.angle = high ? 0.5 : 0.62;
      aimSpot(spot2, pv, 45, -1.5, 10);
      spot.intensity = 320 * p.headK * (high ? 1.5 : 1) * dk;
      spot2.intensity = 60 * p.headK * dk;
    } else {
      spot.intensity = 0;
      spot2.intensity = 0;
    }
    // traffic beams: the two nearest lit cars to the camera
    const cam = S.camera?.position;
    if (cam && aiCands.length) {
      for (const v of aiCands)
        v._ltD =
          (v.mesh.position.x - cam.x) ** 2 + (v.mesh.position.z - cam.z) ** 2;
      aiCands.sort((a, b) => a._ltD - b._ltD);
    }
    for (let i = 0; i < aiSpots.length; i++) {
      const s = aiSpots[i];
      const v = aiCands[i];
      if (!v || v._ltD > 70 * 70) {
        s.intensity = 0;
        continue;
      }
      const p = state(v).p;
      const fade = 1 - smooth(45, 70, Math.sqrt(v._ltD));
      s.color.setHex(p.headColor);
      aimSpot(s, v, 40, -1.3, 22);
      s.intensity = 200 * p.headK * fade * clamp(S.dark * 1.4 - 0.2, 0, 1);
    }
    // the cabin: dome light after getting in / out, else the instrument glow at night
    const cv = pv || lastCabinCar(list);
    if (cv && cv.car?.seats?.[0] && cv.mesh) {
      const L = state(cv);
      const p = L.p;
      const seat = cv.car.seats[0];
      const shell = cv.car.shell;
      if (L.domeT > 0) {
        const k = p.domeFade > 0.1 ? smooth(0, p.domeFade, L.domeT) : 1;
        _p.set(0, seat.y + 0.62, seat.z + 0.1);
        shell.updateMatrix();
        _p.applyMatrix4(shell.matrix);
        cabin.position
          .copy(_p)
          .applyQuaternion(cv.mesh.quaternion)
          .add(cv.mesh.position);
        cabin.color.setHex(p.dome);
        cabin.distance = 2.4;
        cabin.intensity = 1.6 * k * (0.35 + 0.65 * S.dark);
      } else if (pv && S.dark > 0.3 && !pv.disabled) {
        _p.set(seat.x, seat.y + 0.32, seat.z + 0.62);
        shell.updateMatrix();
        _p.applyMatrix4(shell.matrix);
        cabin.position
          .copy(_p)
          .applyQuaternion(pv.mesh.quaternion)
          .add(pv.mesh.position);
        cabin.color.setHex(p.dash);
        cabin.distance = 0.9;
        cabin.intensity = 0.35 * smooth(0.3, 0.8, S.dark);
      } else cabin.intensity = 0;
    } else cabin.intensity = 0;
    // glow buffer
    glowGeo.setDrawRange(0, nGlow);
    if (nGlow) {
      glowGeo.attributes.position.needsUpdate = true;
      glowGeo.attributes.aColor.needsUpdate = true;
      glowGeo.attributes.aDir.needsUpdate = true;
      const h = game.renderer?.domElement?.height || 800;
      const fov = S.camera?.fov || 60;
      glowMat.uniforms.uScale.value = h / (2 * Math.tan((fov * Math.PI) / 360));
    }
    glows.visible = nGlow > 0 && !globalThis.__glowOff; // __glowOff: A/B in tools/v2/cars/lights_v2.mjs
  }

  // the car the player just got out of keeps its dome light for a few seconds
  let lastCabin = null;
  function lastCabinCar(list) {
    if (lastCabin && lastCabin._lt?.domeT > 0 && list.includes(lastCabin))
      return lastCabin;
    lastCabin = null;
    for (const v of list) {
      if (v._lt?.domeT > 0) {
        lastCabin = v;
        return v;
      }
    }
    return null;
  }

  return {
    beginFrame,
    wantLights,
    apply,
    endFrame,
    profile: lightProfile,
    state: S,
    objects: { aiSpots, cabin, glows },
  };
}
