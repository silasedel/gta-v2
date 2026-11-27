// Ragdoll + gore bench (Nov 20): the combat range harness with game.gore and game.ragdoll installed, scripted
// scenarios rendered as frame strips plus the joint measurements of every ragdoll system:
//   shots at limbs and the torso, a car at 30 and 70 km/h, a 10 m fall, a nearby explosion, a train, 10 ragdolls at once.
// window.bench.run(name) -> { name, sheet (PNG data URL), stats (breaks, maxOver, overSteps, maxStretch, nan), ... }
// Driven by tools/v2/ragdoll_nov20.mjs through tools/v2/browser.mjs.
import * as THREE from 'three';
import { createRangeGame } from '../../gameplay/combat/rangeHarness.js';
import { createGore } from '../../fx/gore.js';
import { installRagdollApi } from '../ragdollApi.js';
import { createRagdollSystem, SYSTEMS, isMinor } from '../ragdoll.js';

const game = await createRangeGame({});
const R = game.range;
// a 10 m concrete block to fall from, and a wall behind the shooting spot (exit spatter)
const TOWER = { x: -14, z: 0, h: 10, w: 4 };
R.addBox(TOWER.x, 0, TOWER.z, TOWER.w, TOWER.h, TOWER.w, 'concrete');
R.addBox(0, 0, -2.2, 6, 3, 0.3, 'concrete');
R.finalizeGround(80);
game.teleport(-30, 0, -30, 0);
game.manual = true;
game.settings = game.settings || {};
game.settings.gore = new URLSearchParams(location.search).get('gore') || 'full';
const gore = createGore(game);
const api = installRagdollApi(game);
game.start();

const peds = game.peds;
let ped = null;
const _d = new THREE.Vector3();
function wp(name, p = ped) {
  const b = p.char.getBone(name);
  return b ? b.getWorldPosition(new THREE.Vector3()) : null;
}
function resetStats() {
  for (const s of SYSTEMS)
    for (const k of [
      'breaks',
      'maxOver',
      'overSteps',
      'maxStretch',
      'nan',
      'blowups',
    ])
      s.stats[k] = 0;
}
function clearScene() {
  for (const p of peds.list) {
    p.active = false;
    if (p.rag) {
      try {
        p.rag.sys.remove(p.rag);
      } catch (e) {
        /* */
      }
    }
    game.scene.remove(p.root);
    try {
      game.world.removeRigidBody(p.body);
    } catch (e) {
      /* */
    }
  }
  peds.list.length = 0;
  for (const v of game.vehicles.list) {
    game.scene.remove(v.mesh);
    try {
      game.world.removeRigidBody(v.body);
    } catch (e) {
      /* */
    }
  }
  game.vehicles.list.length = 0;
  hooks.length = 0;
  gore.reset();
}
// gore tests use an adult man (lead, Nov 20): seeds are tried until the person is a man and not a minor
function spawnAdult(at, heading, seed0 = 2053) {
  for (let i = 0; i < 40; i++) {
    const p = peds.spawnAt(at, {
      heading,
      seed: seed0 + i * 13,
      outfit: 'business',
    });
    const h = p.char.human;
    if (i === 39 || (h && h.gender === 'm' && !isMinor(p.char))) return p;
    p.active = false;
    game.scene.remove(p.root);
    game.world.removeRigidBody(p.body);
    peds.list.splice(peds.list.indexOf(p), 1);
  }
  return null;
}
const hooks = [];
game.fixedHooks.push((h) => {
  for (const f of hooks) f(h);
});
// a bullet the way weapons.js lands it: damage + the hit event (wounds) + the impact spray
function shoot(p, bone, dmg, weapon, zone, limb) {
  const at = wp(bone, p);
  const dir = new THREE.Vector3(0, -0.05, -1).normalize();
  game.emit('hit', {
    target: 'ped',
    object: p,
    point: at,
    normal: dir.clone().negate(),
    damage: dmg,
    kind: 'bullet',
    zone,
    limb,
    weapon,
  });
  gore.spray(at, dir, 0.5 + Math.min(1, dmg / 100));
  p.health -= dmg;
  if (p.health <= 0)
    peds.knockDown(p, dir, {
      kind: 'bullet',
      strength: 0.7,
      lethal: true,
      vel: { x: 0, y: 0, z: -0.6 },
      point: at,
      impulse: new THREE.Vector3(0, 2, -18),
    });
}
function carHit(kmh) {
  const v = kmh / 3.6;
  const car = game.vehicles.spawn(
    'sedan',
    { x: ped.pos.x, y: 0, z: 9 },
    Math.PI,
    {
      color: 0x2a6fdb,
    },
  );
  car.mesh.name = 'car-body';
  let hitDone = false;
  let t = 0;
  hooks.push((dt) => {
    t += dt;
    const lv = car.body.linvel();
    const tr = car.body.translation();
    const target = hitDone && t > 0.4 ? Math.min(0, lv.z + 9 * dt) : -v;
    car.body.setLinvel({ x: lv.x, y: lv.y, z: target }, true);
    if (!hitDone && tr.z - 2.25 <= ped.pos.z + 0.3) {
      hitDone = true;
      t = 0;
      const pt = wp('LeftLeg');
      game.emit('hit', {
        target: 'ped',
        object: ped,
        point: pt,
        normal: new THREE.Vector3(0, 0, 1),
        damage: kmh * 1.5,
        kind: 'car',
        vehicle: car,
      });
      api.hit(ped, { x: 0, y: 0, z: -v * 6 }, pt, {
        kind: 'car',
        vel: { x: 0, y: Math.min(3.2, kmh / 22), z: -v * 0.8 },
        spin: Math.min(3, kmh / 20),
        strength: Math.min(1, kmh / 60),
        lethal: kmh > 32,
      });
    }
  });
  for (let i = 0; i < 160 && !hitDone; i++) game.step(1);
  return car;
}
const SC = {
  limbs: {
    cam: [3.2, 0.6, 1.2],
    lethal: false,
    fire() {
      shoot(ped, 'LeftForeArm', 18, 'pistol', 'arm', 'forearm_l');
      shoot(ped, 'RightUpLeg', 24, 'carbine', 'leg', 'thigh_r');
      shoot(ped, 'RightArm', 18, 'pistol', 'arm', 'upperarm_r');
    },
  },
  torso: {
    cam: [3.2, 0.6, 1.2],
    fire() {
      shoot(ped, 'Spine2', 60, 'carbine', 'torso', 'chest');
      shoot(ped, 'Spine1', 60, 'carbine', 'torso', 'stomach');
    },
  },
  head: {
    cam: [2.6, 0.5, 1.0],
    fire() {
      shoot(ped, 'Head', 150, 'pistol', 'head', 'head');
    },
  },
  car30: { pos: [20, 0, 0], cam: [4.6, 1.0, -0.6], car: 30 },
  car70: { pos: [20, 0, 0], cam: [6.5, 1.6, -3.5], car: 70 },
  fall10: {
    pos: [TOWER.x + TOWER.w / 2 - 0.25, TOWER.h, TOWER.z],
    heading: Math.PI / 2,
    cam: [6, 1.6, 6],
    fire() {
      api.hit(ped, { x: 18, y: 0, z: 0 }, wp('Spine2'), {
        kind: 'fall',
        vel: { x: 1.6, y: 0.4, z: 0 },
        lethal: false,
        strength: 0.4,
      });
    },
  },
  explosion: {
    cam: [5, 1.4, 3],
    fire() {
      const at = new THREE.Vector3(1.6, 0.2, 1.2);
      const d = ped.pos.clone().setY(1).sub(at).normalize();
      game.emit('hit', {
        target: 'ped',
        object: ped,
        point: wp('Spine1'),
        normal: d.clone().negate(),
        damage: 200,
        kind: 'explosion',
      });
      gore.spray(wp('Spine1'), d, 1.2);
      api.hit(ped, d.clone().multiplyScalar(110).setY(60), wp('Spine1'), {
        kind: 'explosion',
        vel: { x: d.x * 5, y: 4.5, z: d.z * 5 },
        spin: 2,
        lethal: true,
        damage: 200,
      });
    },
  },
  train: {
    heading: -Math.PI / 2,
    cam: [7, 2, 5],
    fire() {
      // what the subway calls: 50 km/h, the train's flat front over the whole body
      const v = 50 / 3.6;
      game.emit('hit', {
        target: 'ped',
        object: ped,
        point: wp('Spine1'),
        normal: new THREE.Vector3(-1, 0, 0),
        damage: 500,
        kind: 'train',
      });
      api.hit(ped, { x: v * 75 * 0.3, y: 30, z: 0 }, wp('Spine2'), {
        kind: 'train',
        vel: { x: v * 0.9, y: 1.5, z: 0 },
        lethal: true,
        damage: 500,
      });
    },
  },
};
function camFollow(off, lift) {
  const look = new THREE.Vector3();
  let first = true;
  game.cameraOverride = (dt, c) => {
    const h = wp('Hips');
    if (h) {
      _d.set(h.x, Math.max(h.y, 0.55), h.z);
      if (first) look.copy(_d);
      else look.lerp(_d, Math.min(1, dt * 5));
      first = false;
    }
    c.position.copy(look).add(off);
    c.lookAt(look.x, look.y + (lift || 0), look.z);
    c.fov = 50;
    c.updateProjectionMatrix();
    return true;
  };
}
let sheet = null;
let sctx = null;
window.bench = {
  run(
    name,
    frames = [0, 0.1, 0.25, 0.45, 0.7, 1.0, 1.5, 2.2, 4.0, 9.0],
    tile = [380, 380],
  ) {
    const s = SC[name];
    clearScene();
    resetStats();
    const pos = s.pos || [0, 0, 0];
    ped = spawnAdult({ x: pos[0], y: pos[1], z: pos[2] }, s.heading ?? Math.PI);
    ped.speed = 0;
    gore.clear(ped.char);
    ped.char.injuries = null;
    camFollow(new THREE.Vector3(...s.cam), 0);
    game.step(45);
    const t0 = performance.now();
    if (s.car) carHit(s.car);
    else s.fire();
    const W = tile[0];
    const H = tile[1];
    sheet = document.createElement('canvas');
    const COLS = 5;
    sheet.width = W * COLS;
    sheet.height = H * Math.ceil(frames.length / COLS);
    sctx = sheet.getContext('2d');
    const cvs = game.renderer.domElement;
    let t = 0;
    let fi = 0;
    const end = frames[frames.length - 1];
    const trace = [];
    let topView = false;
    while (t <= end + 1e-6) {
      game.step(1);
      t += 1 / 60;
      // the last frame looks down on the body: the wound and the pool under it
      if (fi === frames.length - 1 && t >= frames[fi] - 0.5 && !topView) {
        topView = true;
        camFollow(new THREE.Vector3(1.0, 2.8, 0.8), 0);
      }
      if (fi < frames.length && t >= frames[fi] - 1e-6) {
        const sw = cvs.width;
        const sh = cvs.height;
        const sc = Math.min(sw / W, sh / H) * 0.98;
        const X = (fi % COLS) * W;
        const Y = Math.floor(fi / COLS) * H;
        sctx.drawImage(
          cvs,
          (sw - W * sc) / 2,
          (sh - H * sc) / 2,
          W * sc,
          H * sc,
          X,
          Y,
          W,
          H,
        );
        sctx.fillStyle = 'rgba(0,0,0,.55)';
        sctx.fillRect(X, Y, 120, 20);
        sctx.fillStyle = '#fff';
        sctx.font = '600 13px system-ui';
        sctx.fillText(name + ' ' + frames[fi].toFixed(2) + ' s', X + 6, Y + 15);
        trace.push({
          t: frames[fi],
          state: ped.state,
          hipsY: +wp('Hips').y.toFixed(2),
        });
        fi++;
      }
    }
    const rd = ped.rag;
    return {
      name,
      ms: Math.round(performance.now() - t0),
      state: ped.state,
      breaks: rd ? rd.breaks : [],
      peakE: rd ? rd.peakE : null,
      overBy: rd ? rd.overBy : null,
      stretchBy: rd ? rd.stretchBy : null,
      injuries: ped.char.injuries || null,
      wounds: gore.woundCount(ped.char),
      victim: ped.char.human
        ? { id: ped.char.human.id, gender: ped.char.human.gender }
        : null,
      pools: gore._decals
        .filter((d) => d.alive && d.grow)
        .map((d) => {
          const h = wp('Hips');
          return [
            +d.s.toFixed(2),
            +(d.p.x - h.x).toFixed(2),
            +(d.p.y - h.y).toFixed(2),
            +(d.p.z - h.z).toFixed(2),
          ];
        }),
      gore: { ...gore.stats },
      stats: api.stats(),
      trace,
      sheet: sheet.toDataURL('image/jpeg', 0.85),
    };
  },
  // kids and teens: a person flagged teen is shot and thrown with a forced arm break -> no wound, blood or break
  minor() {
    clearScene();
    resetStats();
    ped = spawnAdult({ x: 0, y: 0, z: 0 }, Math.PI);
    ped.char.human = { ...ped.char.human, age: 'teen', years: 15 };
    game.step(30);
    const sprays0 = gore.stats.sprays;
    const splats0 = gore.stats.splats;
    shoot(ped, 'Spine2', 150, 'carbine', 'torso', 'chest');
    const rd = api.hit(ped, { x: 0, y: 40, z: -260 }, wp('Spine2'), {
      kind: 'car',
      vel: { x: 0, y: 3, z: -15 },
      lethal: true,
      break: ['lArmR', 'shinL'],
    });
    for (let i = 0; i < 240; i++) game.step(1);
    return {
      isMinor: isMinor(ped.char),
      wounds: gore.woundCount(ped.char),
      sprays: gore.stats.sprays - sprays0,
      splats: gore.stats.splats - splats0,
      breaks: rd ? rd.breaks.length : null,
      canBreak: rd ? rd.canBreak : null,
      pools: gore._decals.filter((d) => d.alive && d.grow).length,
    };
  },
  // ten lethal ragdolls at once: physics cost per fixed step (all ragdoll hooks) and per frame update
  ten() {
    clearScene();
    resetStats();
    const sys = createRagdollSystem(game, 12);
    const list = [];
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const p = spawnAdult(
        { x: 20 + Math.cos(a) * 3.5, y: 0, z: Math.sin(a) * 3.5 },
        0,
        900 + i * 7,
      );
      p.speed = 0;
      list.push(p);
    }
    ped = list[0];
    camFollow(new THREE.Vector3(6, 6, 6), 0);
    game.step(30);
    const hookCost = [];
    const fx = game.fixedHooks
      .map((f, i) => [f, i])
      .filter(([f]) => f.name === 'ragdollFixed');
    for (const [f, i] of fx)
      game.fixedHooks[i] = function ragdollFixed(h) {
        const t = performance.now();
        f(h);
        hookCost.push(performance.now() - t);
      };
    const upd = [];
    for (const p of list) {
      p.dead = true;
      p.state = 'dead';
      p.collider.setEnabled(false);
      p.rag = sys.start(p.char, {
        kind: 'bullet',
        lethal: true,
        vel: { x: -(p.pos.x - 20) * 0.3, y: 0.5, z: -p.pos.z * 0.3 },
        hit: {
          impulse: new THREE.Vector3(-(p.pos.x - 20) * 6, 4, -p.pos.z * 6),
          point: wp('Spine2', p),
        },
      });
    }
    const frame = [];
    for (let i = 0; i < 90; i++) {
      const t = performance.now();
      game.step(1);
      const t2 = performance.now();
      sys.update(1 / 60);
      upd.push(performance.now() - t2);
      frame.push(performance.now() - t);
    }
    for (const [f, i] of fx) game.fixedHooks[i] = f;
    const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
    const out = {
      started: list.filter((p) => p.rag).length,
      active: sys.active.length,
      hookMsAvg: +avg(hookCost).toFixed(3),
      hookMsMax: +Math.max(...hookCost).toFixed(3),
      updateMsAvg: +avg(upd).toFixed(3),
      frameMsAvg: +avg(frame).toFixed(2),
      stats: api.stats(),
    };
    const cvs = game.renderer.domElement;
    out.shot = cvs.toDataURL('image/jpeg', 0.85);
    return out;
  },
};
window.benchReady = true;
