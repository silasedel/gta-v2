// Offline mix test for src/core/audio.js (audio-clean track).
// Runs the real audio engine against a small mock `game` inside an OfflineAudioContext, steps the
// simulation at 30 Hz with ctx.suspend()/resume(), and returns the rendered mix plus per-bus meter peaks.
// Nothing is played out loud: an OfflineAudioContext has no output device.
//   mixtest.html?sc=drive|city|walk|crash|beach|driveby&dur=30&engine=v10
//   &impl=/path/to/candidate/audio.js renders a candidate build instead of the live module.
import * as THREE from 'three';
import { createAudio as liveCreateAudio } from '../core/audio.js';

const SR = 48000;
const FPS = 30;
const q = new URLSearchParams(location.search);
const SC = q.get('sc') || 'drive';
const DUR = +(q.get('dur') || 30);
const ENGINE = q.get('engine') || 'v10';

function emitter() {
  const map = new Map();
  return {
    on(name, fn) {
      if (!map.has(name)) map.set(name, []);
      map.get(name).push(fn);
    },
    emit(name, e) {
      for (const fn of map.get(name) || []) fn(e);
    },
  };
}

function makeCar(opts) {
  const mesh = new THREE.Object3D();
  mesh.position.set(opts.x ?? 0, 0.5, opts.z ?? 0);
  const car = {
    id: opts.id,
    mesh,
    model: {
      class: opts.cls || 'sedan',
      engine: opts.engine || 'v6',
      vmax: opts.vmax || 200,
    },
    typeKey: opts.cls || 'sedan',
    ai: !opts.player,
    speedKmh: 0,
    speed: 0,
    throttle: 0,
    dir: opts.dir ?? 1,
    ctrl: { throttle: 0, brake: 0, handbrake: false },
    body: {
      linvel: () => ({ x: 0, y: 0, z: car.dir * car.speed }),
    },
  };
  return car;
}

// the engine keeps the world silent until the game is live (main-menu hook in core/audio.js: game.ready and the HUD's
// 'live' class); the mock is always in game
function markLive() {
  if (document.getElementById('ps-hud')) return;
  const hud = document.createElement('div');
  hud.id = 'ps-hud';
  hud.className = 'live';
  document.body.appendChild(hud);
}

function makeGame() {
  const ev = emitter();
  markLive();
  const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 2000);
  const game = {
    on: ev.on,
    emit: ev.emit,
    camera,
    clock: { elapsed: 0 },
    ready: true,
    timeOfDay: 13,
    ui: {},
    env: { indoor: 0 },
    interiors: { list: [] },
    vehicles: { list: [] },
    player: {
      position: new THREE.Vector3(0, 0, 0),
      state: { inVehicle: false, vehicle: null },
      waterDepth: 0,
    },
    city: {
      zone: 'downtown',
      surface: 'concrete',
      seaLevel: -0.12,
      zoneAt() {
        return game.city.zone;
      },
      surfaceAt() {
        return game.city.surface;
      },
      isWater() {
        return false;
      },
      districtAt() {
        return game.city.district || null;
      },
    },
  };
  game.vehicles.all = () => [...game.vehicles.list, ...game.vehicles.extra];
  game.vehicles.extra = [];
  return game;
}

// ---- sfx Nov 20 scenes: explosions, fire, boats, aircraft, police radio, swamp ----
function standAt(g, x, z, lookX = x + 10, lookZ = z) {
  g.camera.position.set(x, 1.6, z);
  g.camera.lookAt(lookX, 1.6, lookZ);
  g.camera.updateMatrixWorld();
  g.player.position.set(x, 0, z);
}
// a boat or an aircraft as src/vehicles/boats.js / air.v2.js expose them to the audio
function makeCraft(kind, x, y, z) {
  const mesh = new THREE.Object3D();
  mesh.position.set(x, y, z);
  const v = {
    mesh,
    position: mesh.position,
    velocity: new THREE.Vector3(),
    rpm: 0,
    throttle: 0,
    load: 0,
    engineOn: true,
  };
  if (kind === 'boat') {
    v.model = { class: 'boat', engine: 'outboard', idleRpm: 700, maxRpm: 5800 };
    v.rpm = 700;
  } else {
    v.spec = { air: true };
    v.model = {
      class: kind === 'jet' ? 'jet' : 'plane',
      engine: kind === 'jet' ? 'electric' : 'flat6',
    };
    v.S = { rpm: 0 };
    v.active = true;
  }
  return v;
}
function explodeScene(dist) {
  let boomAt = 3;
  let pos = null;
  return {
    setup(g) {
      g.city.zone = 'residential';
      standAt(g, 0, 0, dist, 0);
      pos = new THREE.Vector3(dist, 0.6, 0);
    },
    step(g, t) {
      if (boomAt && t >= boomAt) {
        boomAt = 0;
        g.audio.play('car_explosion', { position: pos, volume: 1.3 });
        g.audio.play('explosion', { position: pos, volume: 1.2 });
      }
      if (t > 3.4) g.audio.fireLoop('car1', true, pos, 0.85);
    },
  };
}

// ---- scenarios: setup(game) once, step(game, t, dt) every frame ----
function traffic(game, n, x0) {
  for (let i = 0; i < n; i++) {
    const dir = i % 2 ? 1 : -1;
    const c = makeCar({
      id: 'ai' + i,
      cls: ['sedan', 'suv', 'compact', 'taxi', 'pickup', 'van'][i % 6],
      engine: ['v6', 'v6', 'i3', 'i4', 'v8', 'diesel'][i % 6],
      x: x0 + (dir > 0 ? 2 : -2),
      z: -dir * (60 + i * 45),
      dir,
    });
    c.speed = (40 + ((i * 7) % 25)) / 3.6;
    c.speedKmh = c.speed * 3.6;
    c.throttle = 0.35;
    game.vehicles.list.push(c);
  }
}
function moveTraffic(game, dt) {
  for (const c of game.vehicles.list) {
    if (!c.ai) continue;
    c.mesh.position.z += c.dir * c.speed * dt;
    if (Math.abs(c.mesh.position.z - game.camera.position.z) > 260)
      c.mesh.position.z -= c.dir * 500;
  }
}
function chase(game, car) {
  const p = car.mesh.position;
  game.camera.position.set(p.x, p.y + 2.2, p.z - 6.5);
  game.camera.lookAt(p.x, p.y + 0.8, p.z + 10);
  game.camera.updateMatrixWorld();
  game.player.position.copy(p);
}
// supercar driver: launch, upshifts, lift (overrun), cruise, brake, launch again
function driveProfile(car, t, dt) {
  let thr = 0;
  let brake = 0;
  if (t < 1.5) thr = 0;
  else if (t < 12) thr = 1;
  else if (t < 13.5) thr = 0;
  else if (t < 19) thr = 0.35;
  else if (t < 22) brake = 1;
  else if (t < 29) thr = 1;
  const a = thr * 9.5 * Math.max(0.15, 1 - car.speed / 95) - brake * 11 - 0.4;
  car.speed = Math.max(0, car.speed + a * dt);
  car.speedKmh = car.speed * 3.6;
  car.throttle = thr;
  car.ctrl.throttle = thr;
  car.ctrl.brake = brake;
  car.braking = brake > 0;
  car.mesh.position.z += car.speed * dt;
}
let pc = null;
let stepT = 0;
let craft = null;
// ---- sfx Nov 20 (night) scenes: fights, gore, body falls, metal stairs, the metro drone, a dock ----
// a timed list of [t, fn(game)] played once each
function timeline(setup, events) {
  const done = new Set();
  return {
    setup,
    step(g, t) {
      events.forEach(([at, fn], i) => {
        if (!done.has(i) && t >= at) {
          done.add(i);
          fn(g);
        }
      });
    },
  };
}
const AT = (x, y, z) => new THREE.Vector3(x, y, z);
const pedHit = (g, kind, o = {}) =>
  g.emit('hit', {
    target: 'ped',
    object: { female: false, health: o.dead ? 0 : 60, dead: !!o.dead },
    point: AT(3, 1.3, 0),
    kind,
    damage: o.damage ?? 20,
    strength: o.strength,
    zone: o.zone || 'torso',
  });
function quiet(g, zone = 'residential') {
  g.city.zone = zone;
  standAt(g, 0, 0, 4, 0);
}
const SCENES_B = {
  // fists: two light punches, a heavy third (whoosh, crack-and-boom), a knockout; then the grapple sounds
  fight: timeline(quiet, [
    [2.0, (g) => g.emit('punch', { position: AT(1, 0, 0) })],
    [2.12, (g) => pedHit(g, 'punch', { damage: 14, strength: 0.45 })],
    [2.5, (g) => g.emit('punch', { position: AT(1, 0, 0) })],
    [
      2.62,
      (g) => pedHit(g, 'punch', { damage: 14, strength: 0.45, zone: 'head' }),
    ],
    [3.0, (g) => g.emit('punch', { position: AT(1, 0, 0) })],
    [3.15, (g) => pedHit(g, 'punch', { damage: 32, strength: 1 })],
    [6.0, (g) => g.emit('punch', { position: AT(1, 0, 0) })],
    [6.4, (g) => g.emit('punch', { position: AT(1, 0, 0) })],
    [6.8, (g) => g.emit('punch', { position: AT(1, 0, 0) })],
    [
      6.95,
      (g) =>
        pedHit(g, 'punch', {
          damage: 51,
          strength: 1,
          zone: 'head',
          dead: true,
        }),
    ],
    [
      7.6,
      (g) =>
        g.emit('bodyfall', {
          position: AT(3, 0, 0),
          surface: 'concrete',
          speed: 5,
        }),
    ],
    // grapple: grab, knees, shove, tackle
    [
      11,
      (g) =>
        g.audio.play('punch_light', { position: AT(2, 1.3, 0), volume: 0.5 }),
    ],
    [
      12,
      (g) =>
        g.audio.play('punch_heavy', { position: AT(2, 1, 0), volume: 0.95 }),
    ],
    [
      12.6,
      (g) =>
        g.audio.play('punch_heavy', { position: AT(2, 1, 0), volume: 0.95 }),
    ],
    [
      14,
      (g) =>
        g.audio.play('punch_light', { position: AT(2, 1.3, 0), volume: 0.7 }),
    ],
    [
      17,
      (g) =>
        g.audio.play('swing_heavy', { position: AT(0, 1.3, 0), volume: 0.6 }),
    ],
    [
      17.5,
      (g) => g.audio.play('punch_hard', { position: AT(2, 1, 0), volume: 0.9 }),
    ],
    [
      17.5,
      (g) =>
        g.audio.play('punch_heavy', { position: AT(2, 1, 0), volume: 0.7 }),
    ],
    [
      18.3,
      (g) =>
        g.emit('bodyfall', {
          position: AT(3, 0, 0),
          surface: 'grass',
          speed: 6,
        }),
    ],
  ]),
  // gore, full: bone snaps and crunches, wet sounds, a car hit at speed, the rip, the rare scream
  gore: timeline(quiet, [
    [
      2,
      (g) =>
        g.audio.play('bone_snap', { position: AT(3, 0.8, 0), volume: 0.95 }),
    ],
    [
      3.5,
      (g) =>
        g.audio.play('bone_snap', { position: AT(3, 0.8, 0), volume: 0.95 }),
    ],
    [
      5,
      (g) =>
        g.audio.play('bone_crack', { position: AT(3, 1, 0), volume: 0.95 }),
    ],
    [
      6.5,
      (g) =>
        g.audio.play('gore_squish', { position: AT(3, 1, 0), volume: 0.45 }),
    ],
    [
      8,
      (g) =>
        g.audio.play('blood_spatter', { position: AT(4, 0.2, 0), volume: 0.5 }),
    ],
    [
      9,
      (g) =>
        g.audio.play('blood_spatter', { position: AT(4, 0.2, 0), volume: 0.7 }),
    ],
    // a car into a pedestrian at 75 km/h: gore.js plays these three on its 'hit' (body, fatal layer, crush)
    [
      11,
      (g) => g.audio.play('body_car_hit', { position: AT(4, 1, 0), volume: 1 }),
    ],
    [
      11,
      (g) => g.audio.play('fatal_hit', { position: AT(4, 1, 0), volume: 0.85 }),
    ],
    [
      11.03,
      (g) =>
        g.audio.play('gore_squish', { position: AT(4, 1, 0), volume: 0.8 }),
    ],
    [
      11,
      (g) =>
        g.emit('hit', {
          target: 'ped',
          object: {},
          point: AT(4, 1, 0),
          kind: 'car',
          damage: 112,
        }),
    ],
    [
      12.2,
      (g) =>
        g.emit('bodyfall', {
          position: AT(9, 0, 0),
          surface: 'asphalt',
          speed: 16,
        }),
    ],
    [
      15,
      (g) => g.audio.play('gore_rip', { position: AT(4, 1, 0), volume: 0.9 }),
    ],
    [
      15,
      (g) => g.audio.play('fatal_hit', { position: AT(4, 1, 0), volume: 1 }),
    ],
    [
      19,
      (g) =>
        g.audio.play('bone_snap', { position: AT(3, 0.8, 0), volume: 0.95 }),
    ],
    [
      19.15,
      (g) =>
        g.audio.play('gore_scream', { position: AT(3, 1.2, 0), volume: 0.8 }),
    ],
    // a body onto a car roof
    [
      23,
      (g) =>
        g.emit('bodyfall', {
          position: AT(3, 1.4, 0),
          surface: 'metal',
          speed: 9,
        }),
    ],
  ]),
  // guns: three pistol shots, three suppressed (pistol, smg, rifle), a sniper shot, a shotgun
  guns: timeline(quiet, [
    ...[2, 2.6, 3.2].map((t) => [
      t,
      (g) => g.audio.play('pistol', { position: AT(0.5, 1.4, 0) }),
    ]),
    ...[6, 6.6, 7.2].map((t, i) => [
      t,
      (g) =>
        g.audio.play('gun_suppressed', {
          position: AT(0.5, 1.4, 0),
          volume: 0.25,
          cls: ['handgun', 'smg', 'rifle'][i],
          nodedupe: true,
        }),
    ]),
    [10, (g) => g.audio.play('sniper', { position: AT(0.5, 1.4, 0) })],
    // six shotguns: the new deep take (gun_shotgun_06) among the old five
    ...[14, 16, 18, 20, 22, 24].map((t) => [
      t,
      (g) => g.audio.play('shotgun', { position: AT(0.5, 1.4, 0) }),
    ]),
  ]),
  // a truck goes up 18 m away (the big blast and its debris), then a car (the normal one) for comparison
  explode_big: timeline(quiet, [
    [
      2,
      (g) =>
        g.audio.play('car_explosion', {
          position: AT(18, 0.6, 0),
          volume: 1.3,
          big: true,
        }),
    ],
    [
      14,
      (g) =>
        g.audio.play('car_explosion', {
          position: AT(18, 0.6, 0),
          volume: 1.3,
        }),
    ],
  ]),
  // up a steel fire escape (rising steps), then along a raised catwalk, then back on the street
  stairs: {
    setup(g) {
      quiet(g, 'downtown');
      g.city.surface = 'metal';
      g.city.groundHeightAt = () => 0;
    },
    step(g, t, dt) {
      stepT -= dt;
      if (stepT > 0 || t < 1) return;
      stepT = t < 20 ? 0.55 : 0.36;
      const y = t < 12 ? (t - 1) * 0.32 : t < 20 ? 3.5 : 0;
      g.player.position.set(0.2 * Math.sin(t), y, (t * 1.2) % 6);
      g.camera.position.set(-3, y + 1.6, g.player.position.z);
      g.camera.updateMatrixWorld();
      g.emit('footstep', {
        position: g.player.position.clone(),
        surface: t < 24 ? 'metal' : 'concrete',
        run: t >= 20,
        resolved: true,
      });
    },
  },
  // the metro: in the tunnels (industrial drone), the street beds faded
  metro: {
    setup(g) {
      quiet(g, 'downtown');
      g.metro = { cameraInside: true, inMetro: true };
      traffic(g, 4, 30);
    },
    step(g, t, dt) {
      if (t > 20) g.metro.cameraInside = false; // back up the stairs
      moveTraffic(g, dt);
    },
  },
  // the industrial district by day (the drone under the port bed)
  industrial: {
    setup(g) {
      quiet(g, 'industrial');
    },
    step() {},
  },
  // on a dock: the water is 2 m to the east; walk 20 m inland from 15 s
  dock: {
    setup(g) {
      quiet(g, 'port');
      g.city.isWater = (x) => x > 2;
    },
    step(g, t) {
      const x = t < 15 ? 0 : -Math.min(26, (t - 15) * 2.5);
      g.player.position.set(x, 0.6, 0);
      g.camera.position.set(x - 3, 2, 0);
      g.camera.lookAt(x + 5, 1, 0);
      g.camera.updateMatrixWorld();
    },
  },
};

const SCENES = {
  ...SCENES_B,
  explode_near: explodeScene(18),
  explode_far: explodeScene(320),
  // a car catches fire 8 m away and grows from a small engine fire to fully involved
  fire: {
    setup(g) {
      g.city.zone = 'residential';
      standAt(g, 0, 0, 8, 0);
    },
    step(g, t) {
      if (t > 1)
        g.audio.fireLoop(
          'car1',
          true,
          { x: 8, y: 0.6, z: 0 },
          Math.min(1, 0.2 + t / 25),
        );
    },
  },
  // driving the outboard boat: idle, throttle up, cruise, back off
  boat: {
    setup(g) {
      g.city.zone = 'water';
      pc = makeCraft('boat', 600, 0, 0);
      g.player.state = { inVehicle: true, vehicle: pc };
      chase(g, pc);
    },
    step(g, t, dt) {
      const thr = t < 3 ? 0 : t < 14 ? 1 : t < 22 ? 0.5 : 0;
      pc.throttle = thr;
      pc.load = thr;
      const target =
        700 + 5100 * Math.min(1, 0.25 * thr + (0.75 * pc.speed) / 18);
      pc.rpm += (target - pc.rpm) * Math.min(1, dt * 6);
      pc.speed =
        (pc.speed || 0) +
        (thr * 2.2 - 0.06 * (pc.speed || 0) * (pc.speed || 0) * 0.3) * dt;
      pc.speed = Math.max(0, pc.speed);
      pc.mesh.position.z += pc.speed * dt;
      pc.velocity.set(0, 0, pc.speed);
      chase(g, pc);
    },
  },
  // the player in a fighter: engine start, idle, taxi, full power
  jet: {
    setup(g) {
      g.city.zone = 'industrial';
      pc = makeCraft('jet', 0, 0, 0);
      pc.S.rpm = 0;
      g.player.state = { inVehicle: true, vehicle: pc };
      chase(g, pc);
    },
    step(g, t, dt) {
      const want = t < 1.5 ? 0 : t < 14 ? 0.28 : t < 20 ? 0.6 : 1;
      pc.S.rpm += (want - pc.S.rpm) * Math.min(1, dt * 0.8);
      pc.throttle = Math.max(0, (want - 0.28) / 0.72);
      pc.load = pc.throttle;
      chase(g, pc);
    },
  },
  // standing on a boat while the drop plane passes low overhead at 50 m/s
  drop: {
    setup(g) {
      g.city.zone = 'water';
      standAt(g, 600, 0);
      craft = makeCraft('prop', 600 - 40, 45, -700);
      craft.ap = {};
      craft.S.rpm = 0.85;
      craft.throttle = 0.7;
      craft.load = 0.7;
      g.vehicles.extra.push(craft);
    },
    step(g, t, dt) {
      craft.mesh.position.z += 50 * dt;
      craft.velocity.set(0, 0, 50);
    },
  },
  // the player sits in an idling police car with the radio on
  police: {
    setup(g) {
      g.city.zone = 'downtown';
      pc = makeCar({ id: 'player', player: true, cls: 'police', engine: 'v8' });
      pc.police = true;
      g.player.state = { inVehicle: true, vehicle: pc };
      g.vehicles.list.push(pc);
      chase(g, pc);
      g.camera.position
        .copy(pc.mesh.position)
        .add(new THREE.Vector3(0, 1.1, 0.2));
    },
    step(g) {
      g.camera.position
        .copy(pc.mesh.position)
        .add(new THREE.Vector3(0, 1.1, 0.2));
    },
  },
  // the Everglades at night
  swamp: {
    setup(g) {
      g.city.zone = 'park';
      g.city.district = 'Everglades';
      g.timeOfDay = 23;
      standAt(g, 0, 0);
    },
    step() {},
  },
  drive: {
    setup(g) {
      g.city.zone = 'downtown';
      pc = makeCar({
        id: 'player',
        player: true,
        cls: 'super',
        engine: ENGINE,
        vmax: 330,
      });
      g.player.state = { inVehicle: true, vehicle: pc };
      g.vehicles.list.push(pc);
      traffic(g, 8, 0);
      chase(g, pc);
    },
    step(g, t, dt) {
      driveProfile(pc, t, dt);
      moveTraffic(g, dt);
      chase(g, pc);
    },
  },
  crash: {
    setup(g) {
      SCENES.drive.setup(g);
    },
    step(g, t, dt) {
      if (t < 9) driveProfile(pc, t, dt);
      else if (!pc._crashed) {
        pc._crashed = true;
        g.emit('crash', {
          vehicle: pc,
          point: pc.mesh.position.clone(),
          impulse: 22000,
        });
        pc.speed = 0;
        pc.speedKmh = 0;
        pc.throttle = 0;
      }
      if (t > 15 && t < 15.05)
        g.emit('crash', {
          vehicle: pc,
          point: pc.mesh.position.clone(),
          impulse: 6000,
        });
      moveTraffic(g, dt);
      chase(g, pc);
    },
  },
  city: {
    setup(g) {
      g.city.zone = 'downtown';
      g.camera.position.set(0, 1.6, 0);
      g.camera.lookAt(10, 1.6, 0);
      g.camera.updateMatrixWorld();
      traffic(g, 8, 8);
    },
    step(g, t, dt) {
      moveTraffic(g, dt);
      stepT -= dt;
      if (stepT <= 0) {
        stepT = 7;
        g.emit('pedVoice', {
          kind: 'greet',
          position: new THREE.Vector3(3, 0, 4),
          gender: 'female',
        });
      }
    },
  },
  walk: {
    setup(g) {
      g.city.zone = 'residential';
      g.city.surface = 'concrete';
      g.camera.position.set(0, 1.8, -3);
      g.camera.updateMatrixWorld();
      traffic(g, 3, 25);
    },
    step(g, t, dt) {
      g.player.position.z += 1.4 * dt;
      g.camera.position.set(0, 1.8, g.player.position.z - 3);
      g.camera.lookAt(0, 1.2, g.player.position.z + 5);
      g.camera.updateMatrixWorld();
      moveTraffic(g, dt);
      stepT -= dt;
      if (stepT <= 0) {
        stepT = 0.55;
        g.emit('footstep', {
          position: g.player.position.clone(),
          surface: t > 15 ? 'grass' : 'concrete',
        });
      }
    },
  },
  beach: {
    setup(g) {
      g.city.zone = 'beach';
      g.city.surface = 'sand';
      g.camera.position.set(470, 1.8, -3);
      g.camera.updateMatrixWorld();
      g.player.position.set(470, 0, 0);
    },
    step(g, t, dt) {
      g.player.position.z += 1.3 * dt;
      g.camera.position.set(470, 1.8, g.player.position.z - 3);
      g.camera.lookAt(500, 1, g.player.position.z);
      g.camera.updateMatrixWorld();
      stepT -= dt;
      if (stepT <= 0) {
        stepT = 0.58;
        g.emit('footstep', {
          position: g.player.position.clone(),
          surface: 'sand',
        });
      }
    },
  },
  // fixed roadside listener, the supercar (AI-driven) passes twice at speed
  driveby: {
    setup(g) {
      g.city.zone = 'residential';
      g.camera.position.set(0, 1.6, 0);
      g.camera.lookAt(10, 1.6, 0);
      g.camera.updateMatrixWorld();
      pc = makeCar({
        id: 'super',
        cls: 'super',
        engine: ENGINE,
        vmax: 330,
        x: 6,
        z: -260,
        dir: 1,
      });
      pc.speed = 30;
      g.vehicles.list.push(pc);
    },
    step(g, t, dt) {
      const p = pc.mesh.position;
      const target = t < 15 ? 55 : 40;
      pc.speed +=
        Math.sign(target - pc.speed) *
        Math.min(Math.abs(target - pc.speed), 6 * dt);
      pc.throttle = pc.speed < target - 1 ? 1 : 0.4;
      pc.ctrl.throttle = pc.throttle;
      pc.speedKmh = pc.speed * 3.6;
      p.z += pc.dir * pc.speed * dt;
      if (t > 14.9 && t < 15 && pc.dir > 0) {
        pc.dir = -1;
        p.z = 300;
        p.x = 9;
      }
    },
  },
};

function toB64(buf) {
  const n = buf.length;
  const L = buf.getChannelData(0);
  const R = buf.numberOfChannels > 1 ? buf.getChannelData(1) : L;
  const out = new Int16Array(n * 2);
  for (let i = 0; i < n; i++) {
    out[2 * i] = Math.max(-32768, Math.min(32767, Math.round(L[i] * 32767)));
    out[2 * i + 1] = Math.max(
      -32768,
      Math.min(32767, Math.round(R[i] * 32767)),
    );
  }
  const bytes = new Uint8Array(out.buffer);
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000)
    s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

// deterministic randomness so before / after renders compare like for like
function seedRandom(seed) {
  let a = seed >>> 0;
  Math.random = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

async function run() {
  seedRandom(+(q.get('seed') || 7));
  const off = new OfflineAudioContext(2, Math.round(SR * DUR), SR);
  window.AudioContext = function FakeAudioContext() {
    return off;
  };
  window.webkitAudioContext = window.AudioContext;
  const game = makeGame();
  const scene = SCENES[SC];
  scene.setup(game);
  const createAudio = q.get('impl')
    ? (await import(/* @vite-ignore */ q.get('impl'))).createAudio
    : liveCreateAudio;
  const audio = createAudio(game);
  game.audio = audio;
  // the freeze watchdog (core/audio.js) mutes the world when animation frames stop; an offline render runs far ahead
  // of the page's frames, so it would chop the mix into silent gaps: off here
  if (audio.freeze) audio.freeze.on = false;
  if (q.has('vol')) audio.setVolume(+q.get('vol'));
  else audio.setVolume(0.9);
  if (q.get('bus')) {
    const [bus, v] = q.get('bus').split(':');
    audio.setBusVolume?.(bus, +v);
  }
  dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyQ' }));
  // warm-up: let the banks and lazily-loaded loops decode before time starts
  for (let i = 0; i < 80; i++) {
    audio.update(0.001);
    await new Promise((r) => setTimeout(r, 50));
  }
  const peaks = {};
  const dt = 1 / FPS;
  const frames = Math.floor(DUR * FPS) - 1;
  for (let i = 1; i <= frames; i++) {
    const t = i * dt;
    off.suspend(t).then(() => {
      game.clock.elapsed = t;
      scene.step(game, t, dt);
      audio.update(dt);
      if (i % 3 === 0) {
        const m = audio.meter();
        for (const [k, v] of Object.entries(m))
          peaks[k] = Math.max(peaks[k] ?? -200, v);
      }
      off.resume();
    });
  }
  const buf = await off.startRendering();
  let pk = 0;
  let s2 = 0;
  let clip = 0;
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    for (let i = 0; i < d.length; i++) {
      const a = Math.abs(d[i]);
      if (a > pk) pk = a;
      if (a >= 0.999) clip++;
      s2 += d[i] * d[i];
    }
  }
  window.result = {
    sc: SC,
    engine: ENGINE,
    peakDb: +(20 * Math.log10(pk + 1e-9)).toFixed(2),
    rmsDb: +(10 * Math.log10(s2 / (2 * buf.length) + 1e-12)).toFixed(2),
    clippedSamples: clip,
    busPeaks: peaks,
    debug: audio.debug,
  };
  window.wav = toB64(buf);
  window.ready = true;
}
run().catch((e) => {
  window.failed = String((e && e.stack) || e);
});
