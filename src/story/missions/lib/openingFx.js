// The opening's film look (intro2.opening, Nov 22): what turns the street at night into a moving picture.
//   rain        lit streaks around the camera that catch the streetlight and the police lights (the weather's own
//               rain is unlit and reads black at night), splash rings on the asphalt
//   police      two rotating beams from the parked cruiser's light bar that sweep the wet street, the cars and the
//               faces, each with a haze shaft; the streetlight gets a mist cone
//   lens        a few drops on the lens for the handheld close-ups (CSS overlay under the letterbox)
//   card        the place-and-time card over the first shot
//   performance small head turns, nods and jaw movement on the lines, on top of the idle animation
//   sound       rain beds (close and far), thunder, distant and passing sirens, police radio, wet footsteps, the car
//               door and the engine, all on the ambience bus (ducked under the lines with the rest of the world)
// Every piece runs on the scene clock (game.cutsceneSlow divides it, so a slowed test film looks the same) and is
// cleaned up with the mission (ctx.track).
import * as THREE from 'three';

const BASE = (import.meta.env && import.meta.env.BASE_URL) || '/';
const MAX_LIGHTS = 6;

// ---------------------------------------------------------------- shared light rig for the rain shaders
// Point lights (position, color x strength) and two spot beams the rain and splashes are lit by.
function makeLightRig() {
  const pos = [];
  const col = [];
  for (let i = 0; i < MAX_LIGHTS; i++) {
    pos.push(new THREE.Vector3(0, -999, 0));
    col.push(new THREE.Vector3(0, 0, 0));
  }
  return {
    uLP: { value: pos },
    uLC: { value: col },
    uSP: { value: [new THREE.Vector3(), new THREE.Vector3()] },
    uSD: { value: [new THREE.Vector3(1, 0, 0), new THREE.Vector3(1, 0, 0)] },
    uSC: { value: [new THREE.Vector3(), new THREE.Vector3()] },
    uTime: { value: 0 },
  };
}

const LIGHT_GLSL = /* glsl */ `
  uniform vec3 uLP[${MAX_LIGHTS}];
  uniform vec3 uLC[${MAX_LIGHTS}];
  uniform vec3 uSP[2];
  uniform vec3 uSD[2];
  uniform vec3 uSC[2];
  vec3 litAt(vec3 p) {
    vec3 c = vec3(0.012, 0.016, 0.024);
    for (int i = 0; i < ${MAX_LIGHTS}; i++) {
      vec3 d = uLP[i] - p;
      c += uLC[i] / (1.0 + dot(d, d));
    }
    for (int i = 0; i < 2; i++) {
      vec3 d = p - uSP[i];
      float l = length(d);
      float k = smoothstep(0.93, 0.985, dot(d / max(l, 0.001), uSD[i]));
      c += uSC[i] * k / (1.0 + l * l * 0.004);
    }
    return c;
  }
`;

// ---------------------------------------------------------------- rain streaks
function rainStreaks(rig, count = 14000) {
  const B = 16;
  const H = 12;
  const quad = new THREE.PlaneGeometry(1, 1);
  quad.translate(0, 0.5, 0);
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = quad.index;
  geo.setAttribute('position', quad.getAttribute('position'));
  geo.setAttribute('uv', quad.getAttribute('uv'));
  const seed = new Float32Array(count * 4);
  for (let i = 0; i < seed.length; i++) seed[i] = Math.random();
  geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4));
  geo.instanceCount = count;
  const uniforms = {
    ...rig,
    uCam: { value: new THREE.Vector3() },
    uWind: { value: new THREE.Vector2(0.9, 0.4) },
    uGain: { value: 1 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
    vertexShader: /* glsl */ `
      attribute vec4 aSeed;
      uniform float uTime;
      uniform vec3 uCam;
      uniform vec2 uWind;
      varying float vA;
      varying vec2 vUv;
      varying vec3 vCol;
      ${LIGHT_GLSL}
      void main() {
        float speed = 9.0 + 3.5 * aSeed.w;
        vec3 box = vec3(${B * 2}.0, ${H}.0, ${B * 2}.0);
        vec3 vel = vec3(uWind.x, -speed, uWind.y);
        vec3 p = aSeed.xyz * box + vel * uTime;
        vec3 org = uCam - vec3(${B}.0, ${H * 0.45}, ${B}.0);
        p = mod(p - org, box) + org;
        vec3 dir = normalize(vel);
        vec3 toCam = normalize(uCam - p);
        float w = 0.005 + 0.007 * aSeed.x;
        vec3 side = normalize(cross(dir, toCam)) * w;
        float len = 0.3 + 0.45 * aSeed.w;
        vec3 wp = p + side * position.x + dir * position.y * len;
        float dc = length(uCam - p);
        vA = (1.0 - smoothstep(${B * 0.55}, ${B}.0, length(uCam.xz - p.xz))) * smoothstep(0.3, 1.4, dc);
        vCol = litAt(p);
        vUv = uv;
        gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uGain;
      varying float vA;
      varying vec2 vUv;
      varying vec3 vCol;
      void main() {
        float e = 1.0 - abs(vUv.x * 2.0 - 1.0);
        float a = vA * e * smoothstep(0.0, 0.35, vUv.y) * smoothstep(1.0, 0.55, vUv.y);
        if (a < 0.002) discard;
        gl_FragColor = vec4(vCol * uGain, a);
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'opening:rain';
  mesh.frustumCulled = false;
  mesh.renderOrder = 11;
  mesh.userData.noDetailCull = true;
  return { mesh, uniforms };
}

// ---------------------------------------------------------------- splash rings on a flat rectangle
// area: { org (corner, world), ax (world vector along one side), az (the other side), y }
function splashes(rig, area, count, size = 0.2) {
  const quad = new THREE.PlaneGeometry(1, 1);
  quad.rotateX(-Math.PI / 2);
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = quad.index;
  geo.setAttribute('position', quad.getAttribute('position'));
  geo.setAttribute('uv', quad.getAttribute('uv'));
  const seed = new Float32Array(count * 4);
  for (let i = 0; i < seed.length; i++) seed[i] = Math.random();
  geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4));
  geo.instanceCount = count;
  const uniforms = {
    ...rig,
    uOrg: { value: area.org.clone() },
    uAx: { value: area.ax.clone() },
    uAz: { value: area.az.clone() },
    uSize: { value: size },
    uGain: { value: 1 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    fog: false,
    vertexShader: /* glsl */ `
      attribute vec4 aSeed;
      uniform float uTime;
      uniform vec3 uOrg;
      uniform vec3 uAx;
      uniform vec3 uAz;
      uniform float uSize;
      varying vec2 vUv;
      varying float vPh;
      varying vec3 vCol;
      ${LIGHT_GLSL}
      float h(float n) { return fract(sin(n) * 43758.5453); }
      void main() {
        float T = 0.45 + 0.5 * aSeed.w;
        float tt = uTime + aSeed.z * T;
        float cyc = floor(tt / T);
        vPh = fract(tt / T);
        float n = aSeed.x * 91.7 + aSeed.y * 13.1 + cyc * 7.3;
        vec3 c = uOrg + uAx * h(n) + uAz * h(n + 3.1);
        float s = uSize * (0.6 + 0.8 * aSeed.y);
        vec3 wp = c + position * s;
        vCol = litAt(c + vec3(0.0, 0.25, 0.0));
        vUv = uv;
        gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uGain;
      varying vec2 vUv;
      varying float vPh;
      varying vec3 vCol;
      void main() {
        float d = length(vUv * 2.0 - 1.0);
        float ring = exp(-pow((d - vPh) * 7.0, 2.0)) * pow(1.0 - vPh, 2.0) * 0.9;
        float dot0 = exp(-d * d * 90.0) * max(0.0, 1.0 - vPh * 5.0) * 2.5;
        float a = (ring + dot0) * smoothstep(1.0, 0.85, d);
        if (a < 0.003) discard;
        gl_FragColor = vec4(vCol * uGain * 1.1, a);
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'opening:splashes';
  mesh.frustumCulled = false;
  mesh.renderOrder = 9;
  return { mesh, uniforms };
}

// ---------------------------------------------------------------- haze shaft (a soft cone of lit mist)
function hazeCone(color, length, radius, gain) {
  const geo = new THREE.ConeGeometry(radius, length, 28, 1, true);
  // apex at the origin, opening along +Y
  geo.translate(0, -length / 2, 0);
  geo.rotateX(Math.PI);
  const uniforms = {
    uCol: { value: new THREE.Color(color) },
    uGain: { value: gain },
    uLen: { value: length },
    uTime: { value: 0 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    fog: false,
    vertexShader: /* glsl */ `
      uniform float uLen;
      varying float vK;
      varying vec3 vN;
      varying vec3 vV;
      varying vec3 vW;
      void main() {
        vK = clamp(position.y / uLen, 0.0, 1.0);
        vec4 w = modelMatrix * vec4(position, 1.0);
        vW = w.xyz;
        vN = normalize(mat3(modelMatrix) * normal);
        vV = normalize(cameraPosition - w.xyz);
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uCol;
      uniform float uGain;
      uniform float uTime;
      varying float vK;
      varying vec3 vN;
      varying vec3 vV;
      varying vec3 vW;
      void main() {
        float edge = pow(abs(dot(normalize(vN), vV)), 1.6);
        float fall = pow(1.0 - vK, 1.4) * smoothstep(0.0, 0.06, vK);
        float n = 0.75 + 0.25 * sin(vW.x * 1.7 + vW.z * 1.3 + uTime * 0.9) * sin(vW.y * 2.3 - uTime * 0.6);
        float a = edge * fall * n * uGain;
        if (a < 0.002) discard;
        gl_FragColor = vec4(uCol * a, a);
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 8;
  return { mesh, uniforms };
}

// ---------------------------------------------------------------- the look, built and run
// o: { frame: (r, f) => {x, z, heading}, ground: y at the frame, key: THREE.PointLight, cop: vehicle,
//      strobes: [{ light, color, k }] }
export function openingLook(ctx, o) {
  const game = ctx.game;
  const scene = game.scene;
  const rig = makeLightRig();
  const added = [];
  const add = (m) => {
    scene.add(m);
    added.push(m);
    return m;
  };

  const rain = rainStreaks(rig);
  add(rain.mesh);

  // splash rings: the street around the two of them and the car
  const gy = o.ground;
  const W = (r, f, y = 0) => {
    const p = o.frame(r, f);
    return new THREE.Vector3(p.x, gy + y + 0.02, p.z);
  };
  const vec = (a, b) => b.clone().sub(a);
  const street0 = W(-7, -14);
  const street = splashes(
    rig,
    {
      org: street0,
      ax: vec(street0, W(5, -14)),
      az: vec(street0, W(-7, 22)),
    },
    1100,
    0.17,
  );
  add(street.mesh);
  // (no rings on the car: the sports car's open top and spoiler made a roof box float rings over the seats)

  // the parked cruiser's light bar: two rotating beams (red, blue) with haze shafts
  const bar = new THREE.Vector3();
  if (o.cop?.mesh) {
    const box = new THREE.Box3().setFromObject(o.cop.mesh);
    box.getCenter(bar);
    bar.y = box.max.y + 0.05;
  }
  const beams = [0xff2020, 0x2a50ff].map((c) => {
    const s = new THREE.SpotLight(c, 0, 60, 0.2, 0.5, 1.4);
    s.position.copy(bar);
    s.castShadow = false;
    add(s);
    add(s.target);
    const h = hazeCone(c, 22, 22 * Math.tan(0.2), 0.3);
    h.mesh.position.copy(bar);
    add(h.mesh);
    return { s, h, c: new THREE.Color(c) };
  });

  // the streetlight: a warm mist cone under the lamp
  let lampCone = null;
  if (o.key) {
    lampCone = hazeCone(0xffb46a, 5.2, 2.6, 0.12);
    lampCone.mesh.position
      .copy(o.key.position)
      .add(new THREE.Vector3(0, 0.6, 0));
    lampCone.mesh.lookAt(
      lampCone.mesh.position.clone().add(new THREE.Vector3(0, -1, 0)),
    );
    lampCone.mesh.rotateX(Math.PI / 2);
    add(lampCone.mesh);
  }

  const up = new THREE.Vector3(0, 1, 0);
  const dir = new THREE.Vector3();
  let t = 0;
  const tick = (dt) => {
    const slow = Math.max(1, game.cutsceneSlow || 1);
    t += dt / slow;
    rig.uTime.value = t;
    rain.uniforms.uCam.value.copy(game.camera.position);
    const w = game.wind;
    rain.uniforms.uWind.value.set(
      0.6 + (w?.vx ?? 0) * 0.5,
      0.3 + (w?.vz ?? 0) * 0.5,
    );
    // lights the rain sees: the streetlight, the strobes (their live intensity), the lamp spill
    let i = 0;
    const put = (p, c, k) => {
      if (i >= MAX_LIGHTS) return;
      rig.uLP.value[i].copy(p);
      rig.uLC.value[i].set(c.r * k, c.g * k, c.b * k);
      i++;
    };
    if (o.key) put(o.key.position, o.key.color, 3.2);
    for (const s of o.strobes || [])
      put(s.light.position, s.light.color, s.light.intensity * s.k);
    while (i < MAX_LIGHTS) {
      rig.uLC.value[i].set(0, 0, 0);
      i++;
    }
    // the beams turn (about 0.8 rev/s, opposite phase), tilted a little down so they cross the street and faces
    beams.forEach((b, k) => {
      const a = t * 5.2 + k * Math.PI;
      dir.set(Math.cos(a), -0.07, Math.sin(a)).normalize();
      b.s.position.copy(bar);
      b.s.target.position.copy(bar).addScaledVector(dir, 10);
      b.s.intensity = 900;
      b.h.mesh.position.copy(bar);
      b.h.mesh.quaternion.setFromUnitVectors(up, dir);
      b.h.uniforms.uTime.value = t;
      rig.uSP.value[k].copy(bar);
      rig.uSD.value[k].copy(dir);
      rig.uSC.value[k].set(b.c.r * 9, b.c.g * 9, b.c.b * 9);
    });
    if (lampCone) lampCone.uniforms.uTime.value = t;
  };
  game.updaters.push(tick);
  ctx.track(tick, () => {
    const k = game.updaters.indexOf(tick);
    if (k >= 0) game.updaters.splice(k, 1);
    for (const m of added) {
      scene.remove(m);
      m.geometry?.dispose?.();
      m.material?.dispose?.();
      m.dispose?.();
    }
  });
  return { rain, street, beams };
}

// ---------------------------------------------------------------- rain on the lens (close-ups)
let lensEl = null;
export function lensRain(on) {
  if (typeof document === 'undefined') return;
  if (!lensEl) {
    lensEl = document.createElement('div');
    lensEl.className = 'op-lens';
    lensEl.style.cssText =
      'position:fixed;inset:0;z-index:44;pointer-events:none;opacity:0;transition:opacity .6s';
    for (let i = 0; i < 26; i++) {
      const d = document.createElement('i');
      const s = 6 + Math.random() * Math.random() * 30;
      // keep the drops off the middle of the frame (the faces)
      let x = Math.random() * 100;
      if (x > 28 && x < 72) x = x < 50 ? x - 26 : x + 26;
      const y = 8 + Math.random() * 84;
      d.style.cssText =
        `position:absolute;left:${x}vw;top:${y}vh;width:${s}px;height:${s * (1 + Math.random() * 0.25)}px;` +
        'border-radius:50%;backdrop-filter:blur(2.5px) brightness(1.25);' +
        'background:radial-gradient(circle at 38% 32%,rgba(255,255,255,.38),rgba(255,255,255,.06) 38%,' +
        'rgba(0,0,0,.18) 68%,rgba(255,255,255,.12) 74%,transparent 78%);' +
        `opacity:${(0.45 + Math.random() * 0.5).toFixed(2)}`;
      lensEl.appendChild(d);
    }
    document.body.appendChild(lensEl);
  }
  lensEl.style.opacity = on ? '1' : '0';
}
export function lensRainRemove() {
  lensEl?.remove();
  lensEl = null;
}

// ---------------------------------------------------------------- place and time card
const CARD_CSS = `
.op-card{position:fixed;left:6vw;bottom:17vh;z-index:60;pointer-events:none;color:#f1ece2;
  font-family:'Helvetica Neue',Arial,sans-serif;text-transform:uppercase;opacity:0;transition:opacity 1.2s ease}
.op-card.on{opacity:1}
.op-card b{display:block;font-weight:600;font-size:clamp(15px,1.55vw,26px);letter-spacing:.42em;
  text-shadow:0 2px 16px rgba(0,0,0,.7)}
.op-card small{display:block;margin-top:.7em;font-size:clamp(11px,1vw,16px);letter-spacing:.5em;color:#cfd6e6;
  text-shadow:0 2px 12px rgba(0,0,0,.7)}
.op-card i{display:block;height:2px;width:0;margin:.8em 0 0;transition:width 2.2s cubic-bezier(.2,.7,.2,1);
  background:linear-gradient(90deg,#ff2b3a 0 50%,#2f5bff 50% 100%);box-shadow:0 0 14px rgba(120,80,255,.6)}
.op-card.on i{width:12em}
`;
export function placeTimeCard(place, time, ms = 4800) {
  if (typeof document === 'undefined') return;
  if (!document.getElementById('op-card-css')) {
    const st = document.createElement('style');
    st.id = 'op-card-css';
    st.textContent = CARD_CSS;
    document.head.appendChild(st);
  }
  const el = document.createElement('div');
  el.className = 'op-card';
  const b = document.createElement('b');
  const s = document.createElement('small');
  el.append(b, document.createElement('i'), s);
  document.body.appendChild(el);
  requestAnimationFrame(() => el.classList.add('on'));
  // typed in, a letter at a time
  const type = (node, text, at) => {
    for (let k = 1; k <= text.length; k++)
      setTimeout(() => (node.textContent = text.slice(0, k)), at + k * 55);
  };
  type(b, place, 150);
  type(s, time, 300 + place.length * 55);
  setTimeout(() => el.classList.remove('on'), ms);
  setTimeout(() => el.remove(), ms + 1400);
}

// ---------------------------------------------------------------- performance: heads, nods, jaws
// people: { name: { getBone(name) -> Bone|null } }. speak(name, sec) and look(name, yaw, pitch, sec) drive it.
export function performers(ctx, people) {
  const game = ctx.game;
  const S = {};
  for (const [name, ch] of Object.entries(people)) {
    if (!ch) continue;
    const bone = (n) => {
      try {
        return ch.getBone?.(n) || null;
      } catch (e) {
        return null;
      }
    };
    let jaw = null;
    ch.root?.traverse?.((b) => {
      if (!jaw && b.isBone && /jaw/i.test(b.name)) jaw = b;
    });
    S[name] = {
      head: bone('Head'),
      neck: bone('Neck'),
      chest: bone('Spine2'),
      jaw,
      speakUntil: 0,
      yaw: 0,
      pitch: 0,
      wantYaw: 0,
      wantPitch: 0,
      lookUntil: 0,
      seed: Math.random() * 10,
      saved: new Map(),
    };
  }
  let t = 0;
  let frame = 0;
  let applied = -1;
  const tick = (dt) => {
    const slow = Math.max(1, game.cutsceneSlow || 1);
    t += dt / slow;
    frame++;
    for (const p of Object.values(S)) {
      if (t > p.lookUntil) {
        p.wantYaw = 0;
        p.wantPitch = 0;
      }
      const k = Math.min(1, (dt / slow) * 3.2);
      p.yaw += (p.wantYaw - p.yaw) * k;
      p.pitch += (p.wantPitch - p.pitch) * k;
    }
  };
  // offsets go on after the animation pose, once per frame: a bone the mixer did not rewrite since last time (the
  // jaw) is put back first so nothing accumulates
  const rot = (b, x, y, z) => {
    if (!b) return;
    const was = b.userData.opAfter;
    if (was && b.quaternion.equals(was)) b.quaternion.copy(b.userData.opBefore);
    b.userData.opBefore = (b.userData.opBefore || new THREE.Quaternion()).copy(
      b.quaternion,
    );
    b.rotateX(x);
    b.rotateY(y);
    b.rotateZ(z);
    b.userData.opAfter = (b.userData.opAfter || new THREE.Quaternion()).copy(
      b.quaternion,
    );
  };
  const prev = game.scene.onBeforeRender;
  const hook = function (...args) {
    if (applied !== frame) {
      applied = frame;
      try {
        for (const p of Object.values(S)) {
          const s = t + p.seed;
          const talking = t < p.speakUntil;
          const open = talking
            ? Math.abs(Math.sin(s * 12.5)) * (0.55 + 0.45 * Math.sin(s * 3.3))
            : 0;
          // breathing and a slow weight shift in the chest, a living head
          rot(p.chest, Math.sin(s * 1.6) * 0.012, Math.sin(s * 0.37) * 0.02, 0);
          rot(
            p.neck,
            p.pitch * 0.4 + (talking ? Math.sin(s * 2.1) * 0.03 : 0),
            p.yaw * 0.4 + Math.sin(s * 0.53) * 0.025,
            0,
          );
          rot(
            p.head,
            p.pitch * 0.6 +
              open * 0.04 +
              (talking ? Math.sin(s * 4.2) * 0.025 : 0),
            p.yaw * 0.6 + Math.sin(s * 0.71 + 1) * 0.03,
            Math.sin(s * 0.41) * 0.02,
          );
          rot(p.jaw, open * 0.2, 0, 0);
          (p.chest || p.neck || p.head)?.updateMatrixWorld(true);
        }
      } catch (e) {
        /* never break rendering */
      }
    }
    if (prev) return prev.apply(this, args);
  };
  game.scene.onBeforeRender = hook;
  game.updaters.push(tick);
  ctx.track(tick, () => {
    const k = game.updaters.indexOf(tick);
    if (k >= 0) game.updaters.splice(k, 1);
    if (game.scene.onBeforeRender === hook) game.scene.onBeforeRender = prev;
  });
  return {
    speak(name, sec) {
      if (S[name]) S[name].speakUntil = t + sec;
    },
    look(name, yaw, pitch, sec) {
      const p = S[name];
      if (!p) return;
      p.wantYaw = yaw;
      p.wantPitch = pitch;
      p.lookUntil = t + sec;
    },
  };
}

// ---------------------------------------------------------------- sound design
// Samples from public/assets/audio/<cat>/<file>, decoded once, played on the ambience bus.
const bufs = new Map();
async function loadBuf(ac, cat, file) {
  const key = cat + '/' + file;
  if (!bufs.has(key))
    bufs.set(
      key,
      fetch(BASE + 'assets/audio/' + key)
        .then((r) => (r.ok ? r.arrayBuffer() : null))
        .then((a) => (a ? ac.decodeAudioData(a) : null))
        .catch(() => null),
    );
  return bufs.get(key);
}

export function openingSound(ctx) {
  const game = ctx.game;
  const A = game.audio;
  const ac = A?.ctx;
  const bus = A?.ambienceBus;
  const live = [];
  const api = { cue() {}, bed() {}, stopAll() {} };
  if (!ac || !bus) return api;
  const slow = () => Math.max(1, game.cutsceneSlow || 1);

  // a one-shot: gain, stereo pan (-1..1), lowpass (Hz), playback rate
  api.cue = async (cat, file, o = {}) => {
    const b = await loadBuf(ac, cat, file);
    if (!b || ac.state === 'closed') return null;
    const src = ac.createBufferSource();
    src.buffer = b;
    src.playbackRate.value = o.rate ?? 1;
    src.loop = !!o.loop;
    const g = ac.createGain();
    const t0 = ac.currentTime;
    const vol = o.gain ?? 0.5;
    if (o.fadeIn) {
      g.gain.setValueAtTime(0, t0);
      g.gain.linearRampToValueAtTime(vol, t0 + o.fadeIn * slow());
    } else g.gain.value = vol;
    let node = src;
    if (o.lp) {
      const f = ac.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = o.lp;
      node.connect(f);
      node = f;
    }
    if (o.hp) {
      const f = ac.createBiquadFilter();
      f.type = 'highpass';
      f.frequency.value = o.hp;
      node.connect(f);
      node = f;
    }
    const pan = ac.createStereoPanner();
    pan.pan.value = o.pan ?? 0;
    node.connect(g).connect(pan).connect(bus);
    src.start(t0, o.offset ? o.offset % b.duration : 0);
    const h = { src, g, pan, vol };
    live.push(h);
    src.onended = () => {
      const i = live.indexOf(h);
      if (i >= 0) live.splice(i, 1);
    };
    return h;
  };
  // fade a playing cue to `to` over `sec` (scene seconds)
  api.fade = (h, to, sec) => {
    if (!h) return;
    const t0 = ac.currentTime;
    h.g.gain.cancelScheduledValues(t0);
    h.g.gain.setValueAtTime(h.g.gain.value, t0);
    h.g.gain.linearRampToValueAtTime(to, t0 + Math.max(0.02, sec * slow()));
    if (to <= 0)
      setTimeout(
        () => {
          try {
            h.src.stop();
          } catch (e) {
            /* already stopped */
          }
        },
        sec * slow() * 1000 + 100,
      );
  };
  api.pan = (h, p, sec = 0.5) => {
    if (!h) return;
    h.pan.pan.setTargetAtTime(p, ac.currentTime, sec * slow() * 0.35);
  };
  api.stopAll = (sec = 1.2) => {
    for (const h of [...live]) api.fade(h, 0, sec);
  };
  ctx.track(api, () => api.stopAll(0.8));
  // warm the buffers while the scene loads under the black
  for (const [c, f] of [
    ['ambience', 'bed_rain_01.ogg'],
    ['ambience', 'bed_rain_02.ogg'],
    ['ambience', 'bed_residential_02.ogg'],
    ['ambience', 'thunder_01.ogg'],
    ['ambience', 'thunder_03.ogg'],
    ['ambience', 'distant_siren_02.ogg'],
    ['ambience', 'distant_siren_03.ogg'],
    ['ambience', 'dog_bark_03.ogg'],
    ['vehicles', 'police_radio_02.ogg'],
    ['vehicles', 'radio_click_01.ogg'],
    ['vehicles', 'siren_wail_01.ogg'],
    ['vehicles', 'door_open_02.ogg'],
    ['vehicles', 'door_close_03.ogg'],
    ['vehicles', 'v8_idle.ogg'],
    ['footsteps', 'step_asphalt_walk_02.ogg'],
    ['footsteps', 'step_asphalt_walk_05.ogg'],
    ['footsteps', 'step_sand_wet_walk_01.ogg'],
  ])
    loadBuf(ac, c, f);
  return api;
}
