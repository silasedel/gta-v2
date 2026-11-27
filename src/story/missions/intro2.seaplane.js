// Intro v2, storyboard panel 12 (SEAPLANE ESCAPE): the gang's white and blue floatplane at the far dock of the swamp
// camp. Nico climbs in, takes off from the water down the open slough (spray behind the floats), flies back across the
// islands of Florida Bay to the employer's dock on Key Largo, lands on the water and taxis in. Cutscene: Vale pays,
// the job is done, and the day ends at Nico's house.
import { defineMission } from '../runner.js';
import {
  PLACES,
  CAST,
  HOURS,
  loadCast,
  asNico,
  setHour,
  shared,
  spawnPlane,
  useMarina,
  playerVehicle,
  house,
  standAt,
  redLivery,
  holdMood,
} from './lib/intro.js';
import { buildSwampCamp } from './lib/swampCamp.js';

const SEA = -0.12;
const AIRBORNE = 25; // m over the water counts as off
const TAKEOFF_KMH = 40; // on the floats this fast, the takeoff scene takes over (was 70; user Nov 26: take off sooner)
const NEAR_MARINA = 450; // m: start the landing

function aircraft(ctx) {
  return ctx.h.plane || null;
}

function speedKmh(ctx) {
  const A = aircraft(ctx);
  return Math.abs(A?.speedKmh ?? 0);
}

// the camp is left behind: drop it once the plane is well away (or when the mission ends)
function dropCampWhenFar(ctx) {
  const c = ctx.data.camp;
  if (!c || ctx.dist(PLACES.camp) < 900) return;
  c.dispose();
  ctx.data.camp = null;
  if (shared.camp === c) shared.camp = null;
}

// dev auto-play: put the plane somewhere (a flight state: position, heading, speed)
function placePlane(ctx, at, y, speed, heading) {
  const A = aircraft(ctx);
  const S = A?.S;
  if (!S) return;
  S.pos.set(at.x, y, at.z);
  S.q.setFromAxisAngle(S.pos.clone().set(0, 1, 0), heading);
  S.vel.set(Math.sin(heading) * speed, 0, Math.cos(heading) * speed);
  S.w.set(0, 0, 0);
  S.ctl.throttle = speed > 20 ? 0.75 : 0.1;
}

// Storyboard panel 12: the takeoff run filmed from the water. The player starts the run; once she is fast on the floats
// the scene takes over from exactly where she is (same spot, heading and speed): full throttle, spray off the floats,
// she unsticks and climbs out over the slough. The plane flies on a script during the scene (A.ap, the hook the drop
// plane uses too); a skip jumps the script to its end, so the player always gets her back climbing at a safe height.
const LIFT_V = 31; // m/s on the floats when she unsticks
const LIFT_ACC = 4.2; // m/s2 down the run
const LIFT_VMAX = 40; // m/s climbing out
const LIFT_T = 7.2; // s the script runs (the scene's length)
const DOCK_CREW = [CAST.vale, CAST.lou, CAST.dex, CAST.cisco, CAST.guards[0]];
const SAFE_ALT = 32; // m over the water before the player takes her (snags and cypress around the slough)

function planeHeading(S) {
  const q = S.q;
  return Math.atan2(
    2 * (q.w * q.y + q.x * q.z),
    1 - 2 * (q.x * q.x + q.y * q.y),
  );
}

// the takeoff as a function of time from its start state: on the water until LIFT_V, then a rotation and a climb
function takeoffScript(s0) {
  const T = s0.T;
  const st = { t: 0, d: 0, v: s0.v, y: s0.y, vy: 0, pitch: 0 };
  return {
    st,
    step(h) {
      st.t += h;
      st.v = Math.min(LIFT_VMAX, st.v + LIFT_ACC * h);
      st.d += st.v * h;
      if (st.v >= LIFT_V) {
        // rotate, then climb (about 7 m/s once established)
        st.pitch = Math.min(0.15, st.pitch + h * 0.12);
        st.vy = Math.min(7, st.vy + h * 3.2);
        st.y += st.vy * h;
      } else {
        // nose a touch down on the step, the floats planing
        st.pitch = -0.015;
      }
    },
    apply(S) {
      const fx = Math.sin(s0.h);
      const fz = Math.cos(s0.h);
      T.e.set(-st.pitch, s0.h, 0, 'YXZ');
      S.q.setFromEuler(T.e);
      S.pos.set(s0.x + fx * st.d, st.y, s0.z + fz * st.d);
      S.vel.set(fx * st.v, st.vy, fz * st.v);
      S.w.set(0, 0, 0);
      S.ctl.throttle = 1;
      S.ctl.brake = 0;
      S.ctl.pitch = st.vy > 0 ? 0.25 : 0;
      S.ctl.roll = 0;
      S.ctl.yaw = 0;
    },
  };
}

// Spray and wake off the floats for the takeoff run (the air fx only puff a little at the step): sheets of water
// from both float steps while she planes, rings of wake behind, and one burst when the floats break the water. It
// runs as an updater from the start of the run until she is well up, then removes itself.
function floatSpray(game, A, restY) {
  const fx = game.fx;
  const S = A?.S;
  if (!fx?.splash || !S) return null;
  // the water line: the floats' bottom at rest (cg height over the float keel, minus the draft the spawn uses)
  const waterY = restY - ((A.T?.cg?.[1] ?? 1.8) - 0.28);
  const THREE = game.THREE;
  const _p = new THREE.Vector3();
  const local = (x, y, z) => _p.set(x, y, z).applyQuaternion(S.q).add(S.pos);
  let acc = 0;
  let wakeAcc = 0;
  let wasOn = true;
  let left = 0;
  const tick = (dt) => {
    if (A.disposed) {
      stop();
      return;
    }
    const h = S.pos.y - restY;
    const v = S.vel.length();
    const planing = h < 0.7 && v > 6;
    acc += dt;
    wakeAcc += dt;
    if (planing && acc > 0.035) {
      acc = 0;
      // the two float steps, a little aft of them where the sheet leaves the water
      const k = Math.min(1.1, 0.25 + v / 45);
      for (const side of [0.95, -0.95]) {
        const p = local(side, 0, -0.1);
        p.y = waterY;
        fx.splash(p, k * 0.85);
      }
    }
    if (planing && wakeAcc > 0.12 && fx.ripple) {
      wakeAcc = 0;
      for (const side of [1.3, -1.3]) {
        const p = local(side, 0, -2.6);
        p.y = waterY;
        fx.ripple(p);
      }
    }
    // the moment the floats come free: a burst of water off both floats, then drips for a second
    if (wasOn && h > 0.7) {
      for (const z of [1.6, -0.6]) {
        for (const side of [0.95, -0.95]) {
          const p = local(side, 0, z);
          p.y = waterY;
          fx.splash(p, 1.3);
        }
      }
      left = 1.2;
    }
    wasOn = h <= 0.7;
    if (left > 0) {
      left -= dt;
      if (Math.random() < 0.5) {
        const p = local(
          (Math.random() - 0.5) * 2,
          -1,
          (Math.random() - 0.5) * 3,
        );
        p.y = waterY;
        fx.splash(p, 0.3);
      }
    }
    if (h > 12 && left <= 0) stop();
  };
  function stop() {
    const i = game.updaters.indexOf(tick);
    if (i >= 0) game.updaters.splice(i, 1);
  }
  game.updaters.push(tick);
  return { stop };
}

function liftoff(ctx) {
  const game = ctx.game;
  const A = aircraft(ctx);
  const S = A?.S;
  const T = { e: new game.THREE.Euler() };
  // start state: where she is now (the run the player began), on the water
  const s0 = S
    ? {
        T,
        x: S.pos.x,
        z: S.pos.z,
        y: S.onWater ? S.pos.y : (ctx.data.restY ?? S.pos.y),
        h: planeHeading(S),
        v: Math.max(14, Math.min(LIFT_V - 6, S.vel.length())),
      }
    : null;
  const script = s0 ? takeoffScript(s0) : null;
  const fx = s0 ? Math.sin(s0.h) : 0;
  const fz = s0 ? Math.cos(s0.h) : 1;
  // shot 1: low on the water ahead and left of her, running with her: she comes at the lens in her own spray
  // the side of the run the camera boat takes: the one that keeps the low sun off the lens (behind or to the side
  // of the camera, never behind the plane)
  const sun = game.env?.sunDir;
  const sx0 = fz;
  const sz0 = -fx;
  const side = sun && sx0 * sun.x + sz0 * sun.z < 0 ? -1 : 1;
  const ahead = () => {
    // a camera boat running right beside her on the water, a little ahead: she fills the frame in side light,
    // the same framing however fast the run
    const p = A?.mesh?.position;
    if (!p) return [0, 1, 0];
    return [
      p.x + fx * 6 + sx0 * side * 15,
      SEA + 1.0,
      p.z + fz * 6 + sz0 * side * 15,
    ];
  };
  // shot 2: tracking alongside her right wing, a little behind, as the floats leave the water
  const beside = () => {
    const p = A?.mesh?.position;
    if (!p) return [0, 0, 0];
    // the same side as the first shot (the one that keeps the sun off the lens), whatever her heading
    return [
      p.x - fx * 10 + sx0 * side * 19,
      SEA + 2.2 + (p.y - SEA) * 0.45,
      p.z - fz * 10 + sz0 * side * 19,
    ];
  };
  const besideLook = () => {
    const p = A?.mesh?.position;
    if (!p) return [0, 0, 0];
    return [p.x + fx * 8, p.y + 0.8, p.z + fz * 8];
  };
  return {
    id: 'intro2.seaplane.liftoff',
    fadeIn: false,
    fadeOut: false,
    setup(cs) {
      // the flight HUD's throttle bar is not part of the game HUD the cutscenes hide
      cs.thr =
        typeof document !== 'undefined'
          ? document.querySelector('.ps-thr')
          : null;
      if (cs.thr) cs.thr.style.visibility = 'hidden';
      if (!A || !script) return;
      // The script flies her until the scene is over AND she is a safe height over the slough (the snags and the
      // tree line): the climb-out goes on for a few seconds after the last shot, then the player has her. If
      // anything else moves the plane (a checkpoint, the dev auto-play), the script lets go at once.
      const last = { x: NaN, z: NaN };
      const release = (SS) => {
        if (A.ap === cs.ap) A.ap = null;
        SS.ctl.throttle = 0.85;
        SS.ctl.pitch = 0;
      };
      cs.ap = (AA, SS, h) => {
        if (
          Number.isFinite(last.x) &&
          Math.hypot(SS.pos.x - last.x, SS.pos.z - last.z) > 20
        ) {
          release(SS);
          return;
        }
        script.step(h);
        script.apply(SS);
        last.x = SS.pos.x;
        last.z = SS.pos.z;
        if (cs.over && script.st.y > SEA + SAFE_ALT) release(SS);
      };
      A.ap = cs.ap;
      // nobody else's boat in the takeoff lane (the fleet spawns jet skis near the player)
      const B = game.boatSystem;
      for (const b of (B?.list || []).slice()) {
        const t = b.body?.translation?.();
        if (!b.intro2 && t && Math.hypot(t.x - s0.x, t.z - s0.z) < 260)
          B.remove(b);
      }
      ctx.data.spray?.stop();
      ctx.data.spray = floatSpray(game, A, s0.y);
      if (ctx.data.spray)
        ctx.track(ctx.data.spray, () => ctx.data.spray?.stop());
    },
    onEnd(cs, { skipped } = {}) {
      if (cs.thr) cs.thr.style.visibility = '';
      if (!A || !script) return;
      // a skip: jump the script to the end of the scene (she leaves it climbing); the shots run on real time and
      // the script on game time, so a watched scene just hands over to the climb-out
      if (skipped) {
        while (script.st.t < LIFT_T) script.step(1 / 60);
        script.apply(A.S);
      }
      cs.over = true;
    },
    shots: [
      {
        dur: 3.2,
        mm: 32,
        from: { pos: ahead, look: 'vehicle:plane' },
        handheld: 0.5,
        aperture: 0.3,
      },
      {
        dur: 4,
        mm: 35,
        from: { pos: beside, look: besideLook },
        handheld: 0.6,
        aperture: 0.3,
      },
    ],
    lines: [
      {
        at: 0.4,
        who: 'Cisco',
        text: 'She flies! Head south-east, Key Largo.',
        ms: 2600,
      },
    ],
  };
}

function paid(ctx) {
  const m = ctx.data.marina.spots;
  // Stage the pay-off across the pier so the low sun never sits behind a face: in the pier frame (z out to sea),
  // Vale stands on the side facing the sun (his face takes it), Nico opposite, and every close camera stands on the
  // side of the pier axis away from the sun (sun behind the lens or at three-quarters). sx / sz: the sun's side.
  const sun = ctx.game.env?.sunDir;
  const H = m.meet.heading || 0;
  const hx = Math.sin(H);
  const hz = Math.cos(H);
  const sunLx = sun ? -hz * sun.x + hx * sun.z : 0;
  const sunLz = sun ? hx * sun.x + hz * sun.z : 1;
  const sx = sunLx < 0 ? -1 : 1;
  const sz = sunLz < 0 ? -1 : 1;
  // heading in the frame that faces local +x is -PI/2, -x is +PI/2
  const face = (dirX) => (dirX > 0 ? -Math.PI / 2 : Math.PI / 2);
  return {
    id: 'intro2.seaplane.paid',
    frame: m.meet,
    actors: {
      vale: {
        person: CAST.vale,
        at: [-sx * 1.4, 0.05, 0.3, face(sx)],
        pose: 'idle',
      },
      lou: {
        person: CAST.lou,
        at: [-1.0, 0.05, sz * 3.0, sz > 0 ? Math.PI : 0],
        pose: 'cross_arms',
      },
      dex: {
        person: CAST.dex,
        at: [1.0, 0.05, sz * 3.4, sz > 0 ? Math.PI : 0],
        pose: 'idle',
      },
      cisco: {
        person: CAST.cisco,
        at: [sx * 1.1, 0.05, sz * 1.5, face(-sx)],
        pose: 'cross_arms',
      },
      guard: {
        person: CAST.guards[0],
        at: [-sx * 1.3, 0.05, sz * 2.4, face(sx)],
        pose: 'cross_arms',
      },
    },
    props: { case: { prop: 'briefcase', at: [-sx * 0.7, 0.05, 0.25, 0] } },
    setup(cs) {
      standAt(cs.game, {
        ...cs.at([0, 0.05, 0, face(-sx)]),
        y: m.deckY + 0.05,
      });
      // the crew stands against the sunset: a warm bounce from the pier side so their faces read (as if off the
      // planks and the water), low and soft
      const T = cs.game.THREE;
      cs.fill = [
        [0, 1.9, -sz * 2.2, 0xffb27a, 16, 10],
        [-sx * 0.4, 1.5, -sz * 1.0, 0xffc896, 6, 6],
      ].map(([x, y, z, color, k, range]) => {
        const p = cs.at([x, 0, z, 0]);
        const l = new T.PointLight(color, k, range, 2);
        l.position.set(p.x, m.deckY + y, p.z);
        cs.game.scene.add(l);
        return l;
      });
    },
    shots: [
      // down the pier from the shore end, into the low sun: the crew waiting at the end, the floatplane on the
      // water beyond them (the camera stands on the deck, so no shore tree can get in front of it)
      {
        dur: 4.5,
        mm: 32,
        from: { pos: [-1.1, 2.1, -7.5], look: [0.2, 1.3, 3.2] },
        to: { pos: [-0.8, 1.85, -5.2], look: [0.2, 1.35, 3.2] },
        aperture: 0.9,
      },
      // over Nico's shoulder onto Vale, the sun at three-quarters behind the lens
      {
        dur: 4.5,
        mm: 50,
        from: { pos: [sx * 0.7, 1.7, -sz * 1.4], look: 'actor:vale' },
        aperture: 1.6,
      },
      // Nico, from Vale's side of the pier
      {
        dur: 3.8,
        mm: 60,
        from: { pos: [-sx * 2.1, 1.6, -sz * 1.2], look: 'player' },
        aperture: 1.8,
      },
      // the two of them in profile across the pier, the sun behind the camera
      {
        dur: 4,
        mm: 40,
        from: {
          pos: [-sx * 0.6, 1.7, -sz * 3.0],
          look: [-sx * 0.6, 1.45, 0.15],
        },
        aperture: 1.5,
      },
    ],
    lines: [
      {
        at: 0.4,
        who: 'Vale',
        text: 'Six bales, my money back, and Cisco in one piece.',
        ms: 3000,
      },
      { at: 3.6, who: 'Cisco', text: 'Mostly one piece.', ms: 1500 },
      {
        at: 5.4,
        who: 'Vale',
        text: 'Five thousand, as promised. A little more for the swamp.',
        ms: 3000,
      },
      {
        at: 8.8,
        who: 'Nico',
        text: 'Next time you need a pilot, hire a pilot.',
        ms: 2600,
      },
      {
        at: 11.6,
        who: 'Vale',
        text: 'Go home, Nico. Sleep. I’ll call.',
        ms: 2600,
      },
    ],
    // the day ends at home: under the black, nightfall at the house
    end: { player: { at: (game) => house(game, 'spawnYard') } },
    onEnd(cs) {
      for (const l of cs.fill || []) l.parent?.remove(l);
      for (const l of cs.fill || []) l.dispose?.();
      setHour(cs.game, HOURS.home);
    },
  };
}

export default defineMission({
  id: 'intro2.seaplane',
  title: 'Floatplane',
  giver: 'Vale',
  intro: true,
  requires: ['intro2.swamp'],
  rewards: { money: 5000 },
  flags: { 'vale.trust': 1, 'cisco.saved': true },
  start: { teleport: false, at: PLACES.farDock },
  end: { at: (game) => house(game, 'spawnYard') },
  async setup(ctx, fromStep) {
    const game = ctx.game;
    await asNico(game);
    setHour(game, HOURS.seaplane);
    if (!fromStep) {
      // the camp and its dock (still standing from the rescue, else built again for a resumed save)
      let c = shared.camp;
      if (!c)
        c = await buildSwampCamp(game, { ...PLACES.camp, landing: [1, 0] });
      shared.camp = c;
      ctx.data.camp = c;
      ctx.track(c, () => {
        c.dispose();
        if (shared.camp === c) shared.camp = null;
      });
      if (ctx.dist(PLACES.farDock) > 30)
        game.teleport(c.spots.dockEnd.x, null, c.spots.dockEnd.z - 1, 0);
    }
    // the floatplane: the one waiting at the dock, else a new one
    const A = shared.seaplane;
    if (A && !A.disposed && !fromStep) {
      ctx.h.plane = A;
      ctx.track(A, () => {
        if (playerVehicle(game) === A) game.exitVehicle?.();
        game.air?.remove?.(A);
      });
    } else {
      await spawnPlane(ctx, 'plane', 'floatplane', PLACES.farDockWater);
      redLivery(ctx, ctx.h.plane);
    }
    shared.seaplane = null;
    ctx.data.marina = await useMarina(ctx, false);
    // the crew at the dock: loaded during the flight (the paid scene waits for it, so no street stand-ins)
    ctx.data.cast = loadCast(DOCK_CREW, 90000);
  },
  steps: [
    {
      id: 'board',
      text: 'Get in the floatplane.',
      enter(ctx) {
        const d = ctx.data.camp?.spots?.dockEnd;
        if (d)
          ctx.spawnActor('cisco', {
            person: CAST.cisco,
            at: { ...d, heading: Math.PI },
            pose: 'idle',
          });
      },
      trigger: { enterVehicle: 'plane' },
      waypoint: 'plane',
      // the Showcase's intro starts in the cockpit (src/story/showcase.js)
      onTick(ctx) {
        if (!ctx.game.showcase?.on || ctx.data.boarded) return;
        const A = aircraft(ctx);
        if (!A) return;
        ctx.data.boarded = true;
        ctx.game.enterVehicle?.(A);
      },
      exit: (ctx) => ctx.h.cisco?.remove?.(),
      auto: (ctx) => ctx.game.enterVehicle?.(aircraft(ctx)),
    },
    {
      id: 'takeoff',
      text: 'Take off.',
      enter(ctx) {
        // her height floating at the dock (the takeoff scene keeps the floats on the water)
        const S = aircraft(ctx)?.S;
        if (S?.onWater) ctx.data.restY = S.pos.y;
        // the swamp's moodier grade for the takeoff (the low sun over the slough washed the run out), until she
        // is on her way home
        ctx.data.mood = holdMood(ctx);
        ctx.say(
          'Cisco',
          'Full throttle, keep it straight, pull back when she’s light.',
          3000,
        );
        ctx.help('W: throttle up. Mouse or K: pull up. A / D: roll.');
      },
      // the run has begun (fast on the floats) or she is already up: the scene takes it from here
      until: (ctx) =>
        speedKmh(ctx) > TAKEOFF_KMH ||
        ctx.game.player.position.y > SEA + AIRBORNE,
      waypoint: false,
      exit: (ctx) => ctx.help(null),
      // dev auto-play: on the water east of the dock, already running
      auto: (ctx) => {
        const y = ctx.data.restY ?? SEA + 0.4;
        placePlane(
          ctx,
          { x: PLACES.farDockWater.x + 40, z: PLACES.farDockWater.z },
          y,
          22,
          Math.PI / 2,
        );
      },
    },
    // storyboard panel 12: she unsticks from the slough, spray off the floats
    { id: 'liftoff', cutscene: liftoff },
    {
      id: 'fly',
      text: 'Fly back to the dock on Key Largo.',
      checkpoint: {
        at: PLACES.farDock,
        // back in the floatplane on the water (a retry takes off again)
        restore: (ctx) => ctx.game.enterVehicle?.(aircraft(ctx)),
      },
      onTick: (ctx) => {
        dropCampWhenFar(ctx);
        if (ctx.data.mood && ctx.game.player.position.y > SEA + 40) {
          ctx.data.mood();
          ctx.data.mood = null;
        }
      },
      until: (ctx) => ctx.dist(ctx.data.marina.spots.plane) < NEAR_MARINA,
      waypoint: (ctx) => ctx.data.marina.spots.plane,
      gps: false,
      auto(ctx) {
        const p = ctx.data.marina.spots.planeApproach;
        placePlane(ctx, p, 40, 45, p.heading);
      },
    },
    {
      id: 'land',
      text: 'Land on the water.',
      until: (ctx) =>
        ctx.game.player.position.y < SEA + 3 && speedKmh(ctx) < 75,
      waypoint: (ctx) => ctx.data.marina.spots.plane,
      gps: false,
      fail: {
        leftArea: {
          at: (ctx) => ctx.data.marina.spots.plane,
          r: 3500,
          text: 'You flew away from Key Largo.',
        },
      },
      auto(ctx) {
        const p = ctx.data.marina.spots.planeApproach;
        const q = ctx.data.marina.spots.plane;
        placePlane(
          ctx,
          { x: (p.x + q.x) / 2, z: (p.z + q.z) / 2 },
          SEA + 1.2,
          8,
          p.heading,
        );
      },
    },
    {
      id: 'taxi',
      text: 'Taxi to the dock.',
      gps: false,
      trigger: {
        reach: {
          at: (ctx) => ctx.data.marina.spots.plane,
          r: 26,
          inVehicle: true,
        },
      },
      auto(ctx) {
        const q = ctx.data.marina.spots.plane;
        placePlane(ctx, q, SEA + 1.2, 0, q.heading);
      },
    },
    {
      id: 'paid',
      async enter(ctx) {
        if (playerVehicle(ctx.game)) {
          ctx.game.exitVehicle?.();
          // out of the plane he lands in the water: up onto the pier and a moment of play so the swim state ends
          // (the scene locks the player, and a swimmer stayed in the swim pose a metre down in the water beside the
          // crew through the whole pay-off, story polish Nov 21)
          const m = ctx.data.marina.spots;
          standAt(ctx.game, { ...m.pierEnd, y: m.deckY + 0.05 });
          await ctx.wait(0.6);
        }
        // again here: people nobody uses are unloaded when the crowd needs room (cast.js CAP), and the flight home
        // brings a new crowd, so the dock crew loaded at the start may be gone (they came back as street stand-ins)
        await ctx.data.cast;
        await loadCast(DOCK_CREW, 30000);
      },
      cutscene: paid,
    },
  ],
});
