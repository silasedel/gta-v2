// The night watch at Edgewater Senior High ("Hall Pass", story3.school): one security guard who walks a beat round the
// courtyard with a flashlight, and wall cameras that sweep the corridors. Skill-based stealth by line of sight:
//   - each watcher has a view cone and a range (the flashlight beam reaches further, a camera's cone is narrow), and
//     sees you only if no static collider (the school's walls, columns, stair blocks) is between his eyes and you;
//   - he notices you over time (the HUD eye meter): faster up close and when you run, slower when you crouch (C) and
//     move slowly; from right behind him he hears you within a step or two;
//   - at a full meter you are SPOTTED: the guard calls out and comes at you, a camera beeps and tracks. You then have a
//     short window to break line of sight (the countdown pauses while he cannot see you). Stay hidden for a moment and
//     he loses you (he searches where he last saw you, then goes back to his beat); let the window run out, or let him
//     reach you, and the mission fails;
//   - from behind, unseen, you can choke him out (G): he stays down for the rest of the night. The cameras still watch.
//
//   const W = createSchoolWatch(ctx, { route, cams, floorAt, onFail })
//   W.update(dt)   every frame of the stealth steps        W.reset()   calm everyone (a retry, a cutscene)
//   W.state        { mode, sus, spotted, window, by, spottedCount, maxSus, guardOut }
// The guard is the user's security guard person (p123, staged through ctx.spawnActor); the cameras are the library
// wall camera (public/assets/models/story/prison_wall_camera.glb), the flashlight the library torch
// (public/assets/models/school/flashlight.glb). Events: school:spotted { by }, school:lost { by }, school:takedown.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { meter } from '../../../gameplay/stealth/hud.js';
import { boneOf } from '../../../gameplay/grapple/actors.js';
import { subtitle } from '../../ui.js';

const BASE = (import.meta.env && import.meta.env.BASE_URL) || '/';

// perception (meters, radians, seconds)
const GUARD_RANGE = 15; // in the dark, at a walk
const BEAM_RANGE = 24; // inside the flashlight beam
const BEAM_HALF = 0.3;
const GUARD_FOV = 1.75;
const HEAR = 2.2; // any side, at a walk (crouched: 1.1)
const CAM_RANGE = 15;
const CAM_FOV = 0.9;
const WINDOW_GUARD = 3.5; // s of being seen after SPOTTED before it fails
const WINDOW_CAM = 3.0;
const LOSE_AFTER = 1.6; // s unseen and he has lost you
const CATCH_R = 1.3;
const TAKEDOWN_R = 1.5;

export const WATCH_LINES = {
  spotted: [
    'Hey! Who’s there?',
    'Hey! Stop right there!',
    'Who’s in here? Show yourself!',
  ],
  lost: [
    'Huh. Must be the raccoons again.',
    'Nobody. I need more coffee.',
    'Probably nothing.',
  ],
  cam: 'Camera’s picking something up…',
  fail: 'Dispatch, this is Edgewater High. I’ve got an intruder.',
};

const loader = new GLTFLoader();
const cache = {};
function loadGlb(path) {
  cache[path] ||= loader
    .loadAsync(BASE + 'assets/models/' + path)
    .then((g) => g.scene);
  return cache[path];
}

// A soft light cone (a camera's view, the torch beam): brightest where you look into it face-on, fading to nothing at
// its silhouette edges, at the lens and toward its far end; additive, so it only ever lifts the picture a little.
// Apex at the origin, axis +z, `len` long, `rad` wide at the far end.
function softCone(len, rad, color, opacity) {
  const geo = new THREE.ConeGeometry(rad, len, 28, 6, true)
    .translate(0, -len / 2, 0)
    .rotateX(-Math.PI / 2);
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uOpacity: { value: opacity },
      uLen: { value: len },
    },
    vertexShader: `
      varying vec3 vN;
      varying vec3 vV;
      varying float vT;
      uniform float uLen;
      void main() {
        vT = position.z / uLen;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vV = -mv.xyz;
        vN = normalMatrix * normal;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      varying vec3 vN;
      varying vec3 vV;
      varying float vT;
      uniform vec3 uColor;
      uniform float uOpacity;
      void main() {
        float facing = abs(dot(normalize(vN), normalize(vV)));
        float edge = facing * facing;
        float along = smoothstep(0.0, 0.12, vT) * pow(1.0 - vT, 1.6);
        float a = uOpacity * edge * along;
        gl_FragColor = vec4(uColor * a, a);
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = 3;
  mesh.frustumCulled = false;
  return mesh;
}

const CONE_IDLE = new THREE.Color(0xfff3d8);
const CONE_WARN = new THREE.Color(0xffa040);
const CONE_RED = new THREE.Color(0xff3020);

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const _o = new THREE.Vector3();
const _d = new THREE.Vector3();

export function createSchoolWatch(ctx, o) {
  const game = ctx.game;
  const P = game.player;
  const hud = meter();
  const st = {
    mode: 'patrol', // patrol | spotted | search | return | out
    sus: 0,
    spotted: false,
    window: 0,
    by: null,
    unseen: 0,
    spottedCount: 0,
    lostCount: 0,
    maxSus: 0,
    guardOut: false,
  };

  // ---------------------------------------------------------------- the guard
  const route = o.route; // world points [{ x, z, pause }]
  const g = {
    a: ctx.h[o.guard || 'guard'],
    i: 1,
    x: route[0].x,
    z: route[0].z,
    y: route[0].y ?? 0,
    h: 0,
    pause: 0,
    look: 0,
    sus: 0,
    lkp: null,
    searchT: 0,
  };
  const beam = new THREE.SpotLight(
    0xfff1d6,
    220,
    BEAM_RANGE + 4,
    BEAM_HALF + 0.08,
    0.45,
    1.6,
  );
  beam.castShadow = false;
  beam.position.set(0.22, 1.25, 0.25);
  beam.target.position.set(0, 0.2, 8);
  // the beam you can see in the night air, from the torch forward and a little down
  const beamCone = softCone(9, Math.tan(BEAM_HALF) * 9, 0xfff0d0, 0.65);
  beamCone.position.set(0.22, 1.2, 0.3);
  beamCone.rotation.x = 0.12;
  // the torch rig follows the guard in world space (a person's root may carry its rig's own scale)
  const torchRig = new THREE.Group();
  torchRig.name = 'school:torch';
  torchRig.add(beam, beam.target, beamCone);
  game.scene.add(torchRig);
  ctx.track(torchRig, () => {
    game.scene.remove(torchRig);
    // the GPU side a moment later: the shader warm-up may still be compiling it (three's checkMaterialsReady)
    setTimeout(() => {
      beamCone.material.dispose();
      beamCone.geometry.dispose();
    }, 3000);
  });
  // the library torch in his right hand (on the root when the bone is not found)
  const attachTorch = () =>
    loadGlb('school/flashlight.glb')
      .then((src) => {
        if (!g.a?.root) return;
        const torch = src.clone(true);
        const hand = boneOf(g.a, 'RightHand');
        if (hand) {
          // bones are in centimeters on the user's rigs: undo the parent scale
          hand.updateWorldMatrix(true, false);
          const s = new THREE.Vector3();
          hand.getWorldScale(s);
          torch.scale.setScalar(1 / (s.x || 1));
          torch.position.set(0, 8 / (s.x * 100 || 1), 0);
          torch.rotation.set(Math.PI / 2, 0, 0);
          hand.add(torch);
        } else {
          torch.position.set(0.25, 1.05, 0.25);
          g.a.root.add(torch);
        }
      })
      .catch(() => null);
  attachTorch();

  function guardLook() {
    return g.h + g.look;
  }

  // ---------------------------------------------------------------- the cameras
  const cams = (o.cams || []).map((c, i) => {
    const grp = new THREE.Group();
    grp.position.set(c.x, c.y, c.z);
    game.scene.add(grp);
    const head = new THREE.Group();
    grp.add(head);
    loadGlb('story/prison_wall_camera.glb')
      .then((src) => {
        const m = src.clone(true);
        // the lens looks down the model's -z, its wall plate is the +z face
        m.rotation.y = Math.PI;
        head.add(m);
      })
      .catch(() => null);
    const len = CAM_RANGE;
    const rad = Math.tan(CAM_FOV / 2) * len;
    const cone = softCone(len, rad, 0xfff3d8, 0.1);
    const coneM = cone.material;
    // tilted down toward the floor it watches
    cone.rotation.x = Math.atan2(2.2, len * 0.6);
    head.add(cone);
    const led = new THREE.Mesh(
      new THREE.SphereGeometry(0.03, 6, 4),
      new THREE.MeshBasicMaterial({ color: 0xff2a1a }),
    );
    led.position.set(0.06, 0.06, 0.2);
    head.add(led);
    return {
      i,
      x: c.x,
      y: c.y,
      z: c.z,
      yaw0: c.yaw,
      yaw: c.yaw,
      sweep: c.sweep ?? 0.55,
      period: c.period ?? 8,
      t: i * 2.3,
      sus: 0,
      seeing: false,
      grp,
      head,
      coneM,
      led,
    };
  });
  ctx.track(cams, () => {
    for (const c of cams) {
      game.scene.remove(c.grp);
      const m = c.coneM;
      setTimeout(() => m.dispose(), 3000);
    }
    hud.set('school', 0);
  });

  // ---------------------------------------------------------------- perception
  function crouched() {
    return !!(P.state?.crouch || P.state?.crouching);
  }

  function target() {
    const p = P.position;
    return _o.set(p.x, p.y + (crouched() ? 0.8 : 1.25), p.z).clone();
  }

  // no static collider between the eye and the target
  function los(ex, ey, ez, t) {
    const R = game.RAPIER;
    const W = game.world;
    if (!R || !W) return true;
    _d.set(t.x - ex, t.y - ey, t.z - ez);
    const L = _d.length();
    if (L < 0.5) return true;
    _d.multiplyScalar(1 / L);
    try {
      const QF = R.QueryFilterFlags;
      const flags =
        QF.EXCLUDE_DYNAMIC | QF.EXCLUDE_KINEMATIC | QF.EXCLUDE_SENSORS;
      const hit = W.castRay(
        new R.Ray({ x: ex, y: ey, z: ez }, { x: _d.x, y: _d.y, z: _d.z }),
        L - 0.45,
        true,
        flags,
      );
      return !hit;
    } catch (e) {
      return true;
    }
  }

  // how the player moves right now: a factor on every range
  function stealthK() {
    const sp = P.state?.speed ?? 0;
    if (crouched()) return sp > 2.5 ? 0.75 : 0.55;
    if (P.state?.sprint || sp > 4.5) return 1.3;
    if (sp < 0.4) return 0.8;
    return 1;
  }

  // 0..1 how well the guard sees the player (0 = not at all)
  function guardSees(t) {
    if (st.guardOut || !g.a?.root || P.health <= 0 || P.state?.hidden) return 0;
    const ex = g.x;
    const ey = g.y + 1.62;
    const ez = g.z;
    const dx = t.x - ex;
    const dz = t.z - ez;
    const d = Math.sqrt(dx * dx + dz * dz);
    const k = stealthK();
    const off = Math.abs(wrap(Math.atan2(dx, dz) - guardLook()));
    const inBeam = off < BEAM_HALF;
    const R = (inBeam ? BEAM_RANGE : GUARD_RANGE) * k;
    if (d > R) return 0;
    // he hears footsteps: a player standing still or creeping crouched right behind him is not heard
    const sp = P.state?.speed ?? 0;
    const hear = crouched() || sp < 1.2 ? 0.9 : HEAR;
    if (d > hear && off > GUARD_FOV / 2) return 0;
    if (Math.abs(t.y - ey) > 4) return 0;
    if (!los(ex, ey, ez, t)) return 0;
    return Math.max(0.05, 1 - d / R);
  }

  function camSees(c, t) {
    if (P.health <= 0 || P.state?.hidden) return 0;
    const dx = t.x - c.x;
    const dz = t.z - c.z;
    const d = Math.sqrt(dx * dx + dz * dz);
    const R = CAM_RANGE * (stealthK() < 1 ? 0.85 : 1);
    if (d > R || d < 0.6) return 0;
    const off = Math.abs(wrap(Math.atan2(dx, dz) - c.yaw));
    if (off > CAM_FOV / 2) return 0;
    if (t.y > c.y + 0.5) return 0;
    if (!los(c.x, c.y - 0.15, c.z, t)) return 0;
    return Math.max(0.05, 1 - d / R);
  }

  // ---------------------------------------------------------------- spotted / lost
  function spot(by) {
    st.spotted = true;
    st.by = by;
    st.window = by === 'guard' ? WINDOW_GUARD : WINDOW_CAM;
    st.unseen = 0;
    st.spottedCount++;
    if (by === 'guard') {
      st.mode = 'spotted';
      subtitle('Guard', pick(WATCH_LINES.spotted), 2200);
    } else {
      subtitle('Guard (radio)', WATCH_LINES.cam, 2200);
    }
    game.audio?.play?.('alert');
    game.emit?.('school:spotted', { by });
  }

  function lose() {
    const by = st.by;
    st.spotted = false;
    st.by = null;
    st.lostCount++;
    if (by === 'guard') {
      st.mode = 'search';
      g.searchT = 6;
    } else {
      for (const c of cams) c.sus = Math.min(c.sus, 0.4);
    }
    g.sus = Math.min(g.sus, 0.45);
    game.emit?.('school:lost', { by });
  }

  function fail(why) {
    if (st.failed) return;
    st.failed = true;
    subtitle('Guard', WATCH_LINES.fail, 2600);
    o.onFail?.(why);
  }

  // ---------------------------------------------------------------- the guard moving
  function floorY(x, z) {
    return o.floorAt
      ? o.floorAt(x, z, g.y)
      : (game.city?.groundHeightAt?.(x, z) ?? g.y);
  }

  function walkTo(tx, tz, speed, dt) {
    const dx = tx - g.x;
    const dz = tz - g.z;
    const d = Math.sqrt(dx * dx + dz * dz);
    if (d < 0.35) return true;
    const want = Math.atan2(dx, dz);
    g.h += wrap(want - g.h) * Math.min(1, dt * 5);
    const s = Math.min(d, speed * dt);
    g.x += Math.sin(g.h) * s;
    g.z += Math.cos(g.h) * s;
    g.y = floorY(g.x, g.z);
    if (g.a) g.a.speed = speed;
    return false;
  }

  function stand() {
    if (g.a) g.a.speed = 0;
  }

  function moveGuard(dt) {
    if (st.mode === 'out') return;
    if (st.mode === 'spotted') {
      const p = P.position;
      g.lkp = { x: p.x, z: p.z };
      g.look = 0;
      if (st.unseen > 0) {
        walkTo(g.lkp.x, g.lkp.z, 2.6, dt);
      } else {
        // he steps toward you, torch on you
        const dx = p.x - g.x;
        const dz = p.z - g.z;
        if (Math.sqrt(dx * dx + dz * dz) > 1.0) walkTo(p.x, p.z, 2.2, dt);
        else stand();
      }
      return;
    }
    if (st.mode === 'search') {
      const at = g.lkp && walkTo(g.lkp.x, g.lkp.z, 1.8, dt);
      if (at || !g.lkp) {
        stand();
        g.searchT -= dt;
        g.look = Math.sin(g.searchT * 1.4) * 1.1;
        if (g.searchT <= 0) {
          subtitle('Guard', pick(WATCH_LINES.lost), 2200);
          st.mode = 'return';
          g.look = 0;
          g.i = nearestRoute();
        }
      }
      return;
    }
    // patrol (and the walk back to it)
    if (g.pause > 0) {
      g.pause -= dt;
      stand();
      g.look = Math.sin(g.pause * 1.1) * 0.9;
      return;
    }
    g.look = 0;
    const w = route[g.i];
    if (walkTo(w.x, w.z, 1.35, dt)) {
      st.mode = 'patrol';
      g.pause = w.pause || 0;
      g.i = (g.i + 1) % route.length;
    }
  }

  function nearestRoute() {
    let best = 0;
    let bd = Infinity;
    route.forEach((w, i) => {
      const d = Math.hypot(w.x - g.x, w.z - g.z);
      if (d < bd) {
        bd = d;
        best = i;
      }
    });
    return best;
  }

  function placeGuard() {
    const r = g.a?.root;
    if (!r) return;
    r.position.set(g.x, g.y, g.z);
    r.rotation.y = g.h;
    torchRig.position.set(g.x, g.y, g.z);
    torchRig.rotation.y = g.h + g.look;
  }

  // ---------------------------------------------------------------- takedown
  function canTakedown() {
    if (st.guardOut || st.spotted || g.sus > 0.6 || !g.a?.root) return false;
    const p = P.position;
    const dx = p.x - g.x;
    const dz = p.z - g.z;
    const d = Math.sqrt(dx * dx + dz * dz);
    if (d > TAKEDOWN_R || Math.abs(p.y - g.y) > 1) return false;
    // from behind: the player is outside his front half
    const off = Math.abs(wrap(Math.atan2(dx, dz) - g.h));
    return off > 2.0;
  }

  function takedown() {
    if (!canTakedown()) return false;
    st.guardOut = true;
    st.mode = 'out';
    g.sus = 0;
    stand();
    beam.intensity = 6; // the torch on the floor still glows
    beamCone.visible = false;
    try {
      g.a.setPose?.('kneel');
    } catch (e) {
      /* the pose library is optional */
    }
    setTimeout(() => {
      try {
        g.a?.setPose?.('lie');
      } catch (e) {
        /* */
      }
    }, 700);
    game.audio?.play?.('punch');
    game.emit?.('school:takedown', {});
    o.onTakedown?.();
    return true;
  }

  const onKey = (e) => {
    if (e.code !== 'KeyG' || e.repeat) return;
    if (canTakedown()) takedown();
  };
  addEventListener('keydown', onKey);
  ctx.track(onKey, () => removeEventListener('keydown', onKey));

  // ---------------------------------------------------------------- the frame
  let helpOn = false;
  function update(dt) {
    if (st.failed || game.ui?.paused) return;
    const t = target();
    // the guard
    moveGuard(dt);
    placeGuard();
    const gk = guardSees(t);
    if (gk > 0) {
      g.sus = Math.min(1, g.sus + dt * (0.45 + 2.6 * gk * gk));
    } else if (!st.spotted) {
      g.sus = Math.max(0, g.sus - dt * 0.22);
    }
    // the cameras
    let camK = 0;
    let camMax = 0;
    for (const c of cams) {
      c.t += dt;
      const track = st.spotted && st.by === 'cam' && c.seeing;
      const want = track
        ? Math.atan2(t.x - c.x, t.z - c.z)
        : c.yaw0 + Math.sin((c.t / c.period) * Math.PI * 2) * c.sweep;
      c.yaw += wrap(want - c.yaw) * Math.min(1, dt * (track ? 3 : 6));
      c.head.rotation.set(0, c.yaw, 0);
      const k = camSees(c, t);
      c.seeing = k > 0;
      if (k > 0) c.sus = Math.min(1, c.sus + dt * (0.5 + 2 * k));
      else if (!(st.spotted && st.by === 'cam'))
        c.sus = Math.max(0, c.sus - dt * 0.3);
      if (k > camK) camK = k;
      if (c.sus > camMax) camMax = c.sus;
      // barely there until it is close to spotting you, then amber, red once it has
      const u = c.coneM.uniforms;
      if (c.sus >= 1) u.uColor.value.copy(CONE_RED);
      else
        u.uColor.value
          .copy(CONE_IDLE)
          .lerp(CONE_WARN, Math.max(0, (c.sus - 0.4) / 0.6));
      u.uOpacity.value = 0.1 + Math.max(0, c.sus - 0.4) * 0.35;
      c.led.visible = (performance.now() / 500) % 1 < 0.5;
    }
    // spotted?
    if (!st.spotted) {
      if (g.sus >= 1) spot('guard');
      else if (camMax >= 1) spot('cam');
    }
    if (st.spotted) {
      const seen = st.by === 'guard' ? gk > 0 : camK > 0;
      if (seen) {
        st.unseen = 0;
        st.window -= dt;
        if (st.window <= 0) {
          fail(st.by === 'guard' ? 'guard' : 'camera');
          return;
        }
      } else {
        st.unseen += dt;
        if (st.unseen >= LOSE_AFTER) lose();
      }
      if (st.by === 'guard') {
        const d = Math.hypot(P.position.x - g.x, P.position.z - g.z);
        if (d < CATCH_R && Math.abs(P.position.y - g.y) < 1.2) {
          fail('caught');
          return;
        }
      }
    }
    // the HUD: the eye meter, and the window while spotted
    st.sus = Math.max(g.sus, camMax);
    if (st.sus > st.maxSus) st.maxSus = st.sus;
    if (st.spotted) {
      const left = Math.max(0, st.window).toFixed(1);
      const label = st.unseen > 0 ? 'HIDE' : `SPOTTED ${left}s`;
      hud.set('school', 1.01, label, st.by === 'guard' ? 'GUARD' : 'CAMERA');
    } else {
      hud.set('school', st.sus, st.sus > 0.6 ? 'SUSPICIOUS' : 'NOTICED', '');
    }
    // the takedown prompt
    const can = canTakedown();
    // world prompt on the guard's shoulders, re-sent every frame while it applies (the HUD's help line is shared)
    if (can)
      ctx.help?.('Press G to choke out the guard', {
        x: g.x,
        y: g.y + 1.45,
        z: g.z,
      });
    else if (helpOn) ctx.help?.(null);
    helpOn = can;
  }

  function reset() {
    st.spotted = false;
    st.by = null;
    st.unseen = 0;
    g.sus = 0;
    for (const c of cams) c.sus = 0;
    if (!st.guardOut) st.mode = 'patrol';
    hud.set('school', 0);
  }

  // put the guard on his beat at route point i (a retry, a test)
  function placeAt(i) {
    const w = route[i % route.length];
    g.x = w.x;
    g.z = w.z;
    g.y = floorY(w.x, w.z);
    g.i = (i + 1) % route.length;
    g.pause = 0;
    placeGuard();
  }

  placeAt(0);
  return {
    state: st,
    guard: g,
    cams,
    update,
    reset,
    placeAt,
    takedown,
    canTakedown,
    // a new body for the guard (the real person once his model is in, in place of a stand-in)
    swapActor(a) {
      if (!a?.root) return;
      g.a = a;
      try {
        a.setPose?.(st.guardOut ? 'lie' : null);
      } catch (e) {
        /* */
      }
      placeGuard();
      attachTorch();
    },
    // for tests and the auto-play: what each watcher sees right now
    sees() {
      const t = target();
      return { guard: guardSees(t), cams: cams.map((c) => camSees(c, t)) };
    },
    // would anyone see a player standing at this world point (feet at y) right now
    seesAt(x, y, z) {
      const t = new THREE.Vector3(x, y + 1.25, z);
      return Math.max(guardSees(t), ...cams.map((c) => camSees(c, t)));
    },
    quiet() {
      hud.set('school', 0);
    },
  };
}
