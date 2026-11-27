// Small effects for the intro v2 robbery flashback (storyboard panels 5-7): the cash bag, the dye pack burst, red/pink
// dye on Mari and the bag, the handcuffed (hands behind the back) arm pose, and police cars with their light bars on.
// Everything here is made for one mission and disposed by it (ctx.track): nothing stays in memory afterwards.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { gripObject, handPoint, releaseHands } from '../../gameplay/gunHold.js';

const DYE = new THREE.Color('#e0245e');

// ---------------------------------------------------------------- the cash bag: a canvas bank deposit bag
// Heavy oatmeal canvas with a brass zip along the top, a stitched hem, the (made-up) bank's name stenciled on it
function bagTexture(stained) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#b8ad94';
  g.fillRect(0, 0, 512, 256);
  // canvas weave
  for (let y = 0; y < 256; y += 2) {
    g.fillStyle = `rgba(80, 70, 50, ${0.05 + ((y * 7) % 5) * 0.012})`;
    g.fillRect(0, y, 512, 1);
  }
  for (let x = 0; x < 512; x += 2) {
    g.fillStyle = 'rgba(255, 250, 235, 0.05)';
    g.fillRect(x, 0, 1, 256);
  }
  // grime toward the bottom, the zip and its tape along the top, stitched hems
  const gr = g.createLinearGradient(0, 120, 0, 256);
  gr.addColorStop(0, 'rgba(60, 50, 35, 0)');
  gr.addColorStop(1, 'rgba(60, 50, 35, 0.35)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 512, 256);
  g.fillStyle = '#4a4436';
  g.fillRect(0, 8, 512, 14);
  g.fillStyle = '#c8a24a';
  for (let x = 2; x < 512; x += 5) g.fillRect(x, 12, 3, 6);
  g.strokeStyle = 'rgba(70, 60, 42, 0.8)';
  g.setLineDash([6, 4]);
  g.lineWidth = 2;
  g.strokeRect(10, 28, 492, 216);
  g.setLineDash([]);
  g.fillStyle = 'rgba(40, 52, 80, 0.85)';
  g.font = 'bold 34px Arial, sans-serif';
  g.textAlign = 'center';
  g.fillText('BISCAYNE TRUST', 256, 130);
  g.font = 'bold 22px Arial, sans-serif';
  g.fillText('DEPOSIT', 256, 166);
  if (stained) {
    paintDye(g, 512, 256, 7);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// red / pink dye blots: dense in the middle of each blot, thin spatter around it
function paintDye(g, w, h, seed) {
  let s = seed;
  const rnd = () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
  for (let k = 0; k < 9; k++) {
    const x = rnd() * w;
    const y = rnd() * h;
    const r = 10 + rnd() * h * 0.35;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, 'rgba(214, 22, 78, 0.95)');
    gr.addColorStop(0.6, 'rgba(232, 60, 120, 0.7)');
    gr.addColorStop(1, 'rgba(240, 90, 150, 0)');
    g.fillStyle = gr;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
    for (let i = 0; i < 18; i++) {
      const a = rnd() * Math.PI * 2;
      const d = r * (0.8 + rnd() * 0.9);
      g.fillStyle = 'rgba(220, 30, 90, 0.85)';
      g.beginPath();
      g.arc(
        x + Math.cos(a) * d,
        y + Math.sin(a) * d,
        1 + rnd() * 3,
        0,
        Math.PI * 2,
      );
      g.fill();
    }
  }
}

export function makeCashBag() {
  const root = new THREE.Group();
  root.name = 'intro2:cashBag';
  const cloth = new THREE.MeshStandardMaterial({
    map: bagTexture(false),
    roughness: 0.92,
  });
  // a soft pouch: a rounded slab, bulging in the middle where the cash is, flat at the seams
  const geo = new RoundedBoxGeometry(0.34, 0.23, 0.08, 5, 0.03);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const ex = p.getX(i) / 0.17;
    const ey = p.getY(i) / 0.115;
    const bulge =
      Math.max(0, 1 - ex * ex * ex * ex) * Math.max(0, 1 - ey * ey * ey * ey);
    p.setZ(i, p.getZ(i) * (0.55 + 0.75 * bulge));
  }
  geo.computeVertexNormals();
  const body = new THREE.Mesh(geo, cloth);
  body.position.y = 0.115;
  root.add(body);
  // a webbing handle loop at the top, the zip pull
  const strap = new THREE.Mesh(
    new THREE.TorusGeometry(0.06, 0.008, 6, 16, Math.PI),
    new THREE.MeshStandardMaterial({ color: '#3b3628', roughness: 0.8 }),
  );
  strap.position.set(-0.06, 0.23, 0);
  root.add(strap);
  const pull = new THREE.Mesh(
    new THREE.BoxGeometry(0.012, 0.03, 0.006),
    new THREE.MeshStandardMaterial({
      color: '#b8923e',
      roughness: 0.35,
      metalness: 0.8,
    }),
  );
  pull.position.set(0.12, 0.215, 0.025);
  root.add(pull);
  // a few bills sticking out of the half-open zip
  const bill = new THREE.MeshStandardMaterial({
    color: '#86a074',
    roughness: 0.9,
  });
  for (let i = 0; i < 3; i++) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.004, 0.065), bill);
    b.position.set(0.02 + i * 0.03, 0.235, (i - 1) * 0.008);
    b.rotation.set(Math.PI / 2 - 0.2, 0, 0.15 * (i - 1));
    root.add(b);
  }
  root.userData.cloth = cloth;
  root.userData.bill = bill;
  root.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
    }
  });
  return root;
}

export function stainBag(bag) {
  const cloth = bag.userData.cloth;
  if (!cloth || bag.userData.stained) return;
  bag.userData.stained = true;
  cloth.map.dispose();
  cloth.map = bagTexture(true);
  cloth.needsUpdate = true;
  bag.userData.bill.color.set('#d8507e');
}

export function disposeObject(obj) {
  obj.parent?.remove(obj);
  obj.traverse((o) => {
    if (!o.isMesh && !o.isPoints) return;
    o.geometry?.dispose();
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) {
      m?.map?.dispose?.();
      m?.dispose?.();
    }
  });
}

// ---------------------------------------------------------------- carrying: the bag hangs from Mari's right hand
function findBone(root, re) {
  let hit = null;
  root?.traverse((o) => {
    if (!hit && o.isBone && re.test(o.name)) hit = o;
  });
  return hit;
}

// anything small in Mari's right hand (a coffee cup): `at` = offset in meters in the hand bone's frame
export function holdInHand(game, obj, at = [0, -0.08, 0.04], rot = [0, 0, 0]) {
  const root = game.playerCharacter?.root;
  const hand = findBone(root, /RightHand$/i) || findBone(root, /hand_?r$/i);
  if (!hand) return () => {};
  hand.updateWorldMatrix(true, false);
  const s = new THREE.Vector3();
  hand.matrixWorld.decompose(new THREE.Vector3(), new THREE.Quaternion(), s);
  const k = 1 / Math.max(1e-3, s.x);
  obj.scale.setScalar(k);
  obj.position.set(at[0] * k, at[1] * k, at[2] * k);
  obj.rotation.set(rot[0], rot[1], rot[2]);
  hand.add(obj);
  return () => hand.remove(obj);
}

// The cash bag carried by its handle in her right hand and hanging from it (user, Nov 22: parented to the hand bone it
// took the hand's twist and lay along her forearm). It lives in the scene: every frame its handle goes to her fist,
// it stays upright under gravity with its flat side along her body, and it swings back when she starts and trails as
// she runs. Nov 25 (user: "her hand's not properly matched to the thing she's holding of money"): the handle hung
// from the wrist joint, 5 cm out to her side, with her hand open beside it. Now the top of the handle loop lies across
// her palm where her fingers hook it, the bar along her knuckle line, and her fingers close around it (gunHold.js
// gripObject, the gun grip's fitter). Returns the drop function (removes it and its updater, opens the hand).
const HANDLE_TOP = new THREE.Vector3(-0.06, 0.285, 0); // the loop's top, bag frame (makeCashBag's strap)
// the strap's top run for the fingers to close around (bag frame)
const HANDLE_PART = { a: [-0.09, 0.285, 0], b: [-0.03, 0.285, 0], r: 0.009 };
// where the strap sits in the hand frame: just past the knuckles, against the palm side of the fingers
const HOOK = { along: 0.088, palm: 0.03 };
const OUT_ROLL = 0.1; // the bag's bottom tipped out from her side (rad), so it clears her thigh

export function carryBag(game, bag) {
  const root = game.playerCharacter?.root;
  const hand = findBone(root, /RightHand$/i) || findBone(root, /hand_?r$/i);
  game.scene.add(bag);
  bag.scale.setScalar(1);
  bag.rotation.order = 'YXZ';
  if (!hand) {
    const P0 = game.player.position;
    bag.position.set(P0.x, P0.y + 0.55, P0.z);
    return () => game.scene.remove(bag);
  }
  const grip = new THREE.Vector3();
  const across = new THREE.Vector3();
  const top = new THREE.Vector3();
  const last = new THREE.Vector3();
  let ready = false;
  let swingF = 0; // lean along her heading (rad)
  let swingS = 0; // lean sideways
  const tick = function cashBagCarry(dt) {
    if (!bag.parent) return;
    dt = Math.min(dt || 0.016, 0.05);
    const h = game.player.heading || 0;
    const fx = Math.sin(h);
    const fz = Math.cos(h);
    // the hook point in her fist (the wrist joint when the rig has no hand frame)
    if (!handPoint(root, 'R', HOOK.along, HOOK.palm, 0, grip, across)) {
      hand.getWorldPosition(grip);
      across.set(fx, 0, fz);
    }
    // her right (the bag side) in the world
    const rx = -fz;
    const rz = fx;
    // the hand's speed along / across her heading drives the swing (it trails, then settles)
    let vf = 0;
    let vs = 0;
    if (ready && dt > 0) {
      const vx = (grip.x - last.x) / dt;
      const vz = (grip.z - last.z) / dt;
      vf = vx * fx + vz * fz;
      vs = vx * rx + vz * rz;
    }
    last.copy(grip);
    ready = true;
    const clamp = (v, m) => Math.max(-m, Math.min(m, v));
    const k = 1 - Math.exp(-dt * 6);
    swingF += (clamp(vf * 0.07, 0.45) - swingF) * k;
    swingS += (clamp(vs * 0.05, 0.25) - swingS) * k;
    bag.rotation.set(-swingF, handleYaw(across, fx, fz), swingS + OUT_ROLL);
    // hang from the handle: the loop's top in her fist, the bag below it
    top.copy(HANDLE_TOP).applyEuler(bag.rotation);
    bag.position.copy(grip).sub(top);
    bag.updateMatrixWorld(true);
    gripObject(root, bag, HANDLE_PART, 'R', performance.now() / 1000);
  };
  // after the character's animation (the hand at its final place for the frame)
  game.updaters.push(tick);
  tick(0);
  return () => {
    const i = game.updaters.indexOf(tick);
    if (i >= 0) game.updaters.splice(i, 1);
    game.scene.remove(bag);
    releaseHands(root);
  };
}

// the bag's yaw that lays the handle bar (bag +X) along her knuckle line, turned to face her heading (bag +X is
// forward at yaw h - PI / 2); her heading alone when the hand points straight down the bar's other axis
function handleYaw(across, fx, fz) {
  let ax = across.x;
  let az = across.z;
  const len = Math.sqrt(ax * ax + az * az);
  if (len < 0.3) return Math.atan2(fx, fz) - Math.PI / 2;
  if (ax * fx + az * fz < 0) {
    ax = -ax;
    az = -az;
  }
  return Math.atan2(-az, ax);
}

// ---------------------------------------------------------------- dye pack burst (a pink cloud that blooms and settles)
export function dyeBurst(game, at) {
  const N = 260;
  const pos = new Float32Array(N * 3);
  const vel = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    pos[i * 3] = at.x;
    pos[i * 3 + 1] = at.y;
    pos[i * 3 + 2] = at.z;
    const a = Math.random() * Math.PI * 2;
    const up = Math.random() * 1.6 + 0.3;
    const sp = Math.random() * 1.8 + 0.4;
    vel[i * 3] = Math.cos(a) * sp;
    vel[i * 3 + 1] = up;
    vel[i * 3 + 2] = Math.sin(a) * sp;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255, 255, 255, 1)');
  gr.addColorStop(1, 'rgba(255, 255, 255, 0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  const mat = new THREE.PointsMaterial({
    color: DYE,
    map: tex,
    size: 0.5,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  pts.name = 'intro2:dye';
  pts.userData.noDetailCull = true;
  game.scene.add(pts);
  let t = 0;
  const tick = (dt) => {
    t += dt;
    const drag = Math.exp(-dt * 2.2);
    for (let i = 0; i < N; i++) {
      vel[i * 3] *= drag;
      vel[i * 3 + 1] = vel[i * 3 + 1] * drag - dt * 0.25;
      vel[i * 3 + 2] *= drag;
      pos[i * 3] += vel[i * 3] * dt;
      pos[i * 3 + 1] += vel[i * 3 + 1] * dt;
      pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
    }
    geo.attributes.position.needsUpdate = true;
    mat.size = 0.45 + t * 0.35;
    mat.opacity = Math.max(0, 0.7 - t * 0.22);
    if (t > 3.4) stop();
  };
  game.updaters.push(tick);
  function stop() {
    const i = game.updaters.indexOf(tick);
    if (i >= 0) game.updaters.splice(i, 1);
    tex.dispose();
    disposeObject(pts);
  }
  return stop;
}

// ---------------------------------------------------------------- dye on Mari: her outfit takes a pink cast (restored after)
export function dyeOnHero(game, k = 0.42) {
  const root = game.playerCharacter?.root;
  const saved = [];
  root?.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) {
      if (!m.color || saved.some((s) => s.m === m)) continue;
      saved.push({ m, c: m.color.clone() });
      m.color.lerp(DYE, k);
    }
  });
  return () => {
    for (const s of saved) s.m.color.copy(s.c);
  };
}

// ---------------------------------------------------------------- bone poses on top of the animation
// poseBones(game, root, table): every frame, after the character's animation, each named bone (Mixamo names, with or
// without the "mixamorig:" prefix) is turned by its Euler (local axes) and its matrices refreshed. Returns stop().
// Runs from scene.onBeforeRender, so it also covers the player model inside cutscenes.
// (measured on the people rig: Arm about +x swings back, about -x forward; ForeArm about -z / +z bends the left / right
// hand in toward the body's middle)
// (story polish Nov 21: the old values bent her forearms forward, hands at her belly; these roll the upper arms
// back and bend the forearms in behind her, the wrists meeting at the small of her back; checked from behind)
export const CUFFED = {
  LeftArm: [-0.7, 0.25, 0],
  LeftForeArm: [0, 0, 1.6],
  RightArm: [-0.7, -0.25, 0],
  RightForeArm: [0, 0, -1.6],
};
// the customer's grab from behind: both arms forward round her waist
export const BEAR_HUG = {
  LeftArm: [-0.95, 0, 0.15],
  LeftForeArm: [0, 0, -1.45],
  RightArm: [-0.95, 0, -0.15],
  RightForeArm: [0, 0, 1.45],
};

// the cashier's "don't shoot": upper arms out to the sides, forearms straight up, palms forward
export const HANDS_UP = {
  LeftArm: [-0.25, 0, 1.3],
  LeftForeArm: [0, 0, 1.55],
  RightArm: [-0.25, 0, -1.3],
  RightForeArm: [0, 0, -1.55],
};

const hooks = new Set();
let hookScene = null;
function runHooks() {
  for (const h of hooks) h();
}

export function poseBones(game, root, table) {
  if (!root) return () => {};
  const items = [];
  for (const [name, e] of Object.entries(table)) {
    const b = findBone(root, new RegExp(`(^|:|mixamorig)${name}$`));
    if (!b) continue;
    items.push({
      b,
      q: new THREE.Quaternion().setFromEuler(new THREE.Euler(e[0], e[1], e[2])),
      done: null,
    });
  }
  const apply = () => {
    for (const it of items) {
      // the scene may render more than once a frame: turn only a freshly animated bone
      if (it.done && it.b.quaternion.equals(it.done)) continue;
      it.b.quaternion.multiply(it.q);
      it.done = (it.done || new THREE.Quaternion()).copy(it.b.quaternion);
      it.b.updateMatrixWorld(true);
    }
  };
  return onPoseFrame(game, apply);
}

// fn() every render, after the characters' animation (the same chain as poseBones). Returns stop().
export function onPoseFrame(game, fn) {
  hooks.add(fn);
  const scene = game.scene;
  if (hookScene !== scene) {
    const prev = scene.onBeforeRender;
    scene.onBeforeRender = function (...a) {
      prev?.apply(this, a);
      runHooks();
    };
    hookScene = scene;
  }
  return () => hooks.delete(fn);
}

// Mari handcuffed: both hands behind her back
export function cuffPose(game) {
  return poseBones(game, game.playerCharacter?.root, CUFFED);
}

// ---------------------------------------------------------------- police cars with the light bar on
export function lightsOn(v) {
  try {
    v.police = true;
    v.siren?.(true);
    v.sirenOn = true;
  } catch (e) {
    /* a car without a light bar */
  }
}

// Real red / blue light from a patrol car's light bar: two point lights over the roof that strobe out of phase, so the
// colors sweep over the walls, the wet street and the faces nearby. Returns stop(). (Two per car: the scene's light
// budget fades extras instead of popping, see CONVENTIONS "Lights".)
export function policeGlow(game, v) {
  const red = new THREE.PointLight('#ff2a2a', 0, 16, 2);
  const blue = new THREE.PointLight('#2a5aff', 0, 16, 2);
  red.name = 'intro2:copRed';
  blue.name = 'intro2:copBlue';
  game.scene.add(red, blue);
  let t = Math.random();
  const side = new THREE.Vector3();
  const tick = (dt) => {
    t += dt;
    const p = v.body?.translation?.() || v.mesh?.position;
    if (!p) return;
    const r = v.body?.rotation?.();
    const h = r ? 2 * Math.atan2(r.y, r.w) : 0;
    side.set(Math.cos(h) * 0.45, 0, -Math.sin(h) * 0.45);
    red.position.set(p.x - side.x, p.y + 1.75, p.z - side.z);
    blue.position.set(p.x + side.x, p.y + 1.75, p.z + side.z);
    // double flash, then the other color: 0.7 s per cycle
    const ph = (t / 0.7) % 1;
    const flash = (a) => (a < 0.12 || (a > 0.2 && a < 0.32) ? 1 : 0);
    red.intensity = 38 * flash(ph);
    blue.intensity = 42 * flash((ph + 0.5) % 1);
  };
  game.updaters.push(tick);
  return () => {
    const i = game.updaters.indexOf(tick);
    if (i >= 0) game.updaters.splice(i, 1);
    game.scene.remove(red, blue);
    red.dispose();
    blue.dispose();
  };
}
