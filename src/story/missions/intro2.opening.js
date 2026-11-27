// Intro v2, step 1 (storyboard panel 1, FIRST ENCOUNTER): the opening cinematic. Night, rain on a palm-lined street,
// police lights working the next block. Mari is boosting a car; Nico walks up: it is the car he was hired to take.
// Then the cut to two years later: the women's prison, Mari awake in her cell (intro2.prisonCell plays from there).
import * as THREE from 'three';
import { defineMission } from '../runner.js';
import { getCinema } from '../../ui/menu/cinema.js';
import { PRISON, prisonSpot, talkPose } from '../sets/prison.js';
import {
  CAST2,
  enterPrison,
  loadPeople,
  playAsMari,
  prisonActor,
  placeCard,
} from './lib/intro2Prison.js';
import {
  lensRain,
  lensRainRemove,
  openingLook,
  openingSound,
  performers,
  placeTimeCard,
} from './lib/openingFx.js';

// The street: the car at the curb, `heading` along the street (frame forward), the sidewalk on the frame's right.
// Little Havana, a palm-lined side street (County Road 846), picked in game at night.
const STREET = { x: -762.7, z: -232.9, heading: -3.107 };
const HOUR = 23.6;

// staging in the street frame: [right, up, forward, heading offset]
// they face each other across the frame (both read in profile from the wide shots), Mari by the driver's door
const MARI_AT = [-1.25, 0, 0.6, 1.79];
const NICO_AT = [-2.6, 0, 0.3, -1.35];
const POLICE_AT = [-3.2, 0, 27, Math.PI / 2];

// frame-local [right, forward] -> world { x, z, heading }
function local(r, f, dh = 0) {
  const s = Math.sin(STREET.heading);
  const c = Math.cos(STREET.heading);
  return {
    x: STREET.x - r * c + f * s,
    z: STREET.z + r * s + f * c,
    heading: STREET.heading + dh,
  };
}

// police strobes that light the wet street and faces (the car's own light bar only glows)
function policeLights(ctx) {
  const red = new THREE.PointLight(0xff2a2a, 0, 26, 2);
  const blue = new THREE.PointLight(0x2a5bff, 0, 26, 2);
  const near = new THREE.PointLight(0x4a6bff, 0, 9, 2);
  const p = local(-2.6, 24);
  const q = local(-0.4, 6);
  const gy = ctx.game.city?.groundHeightAt?.(p.x, p.z) ?? 0;
  red.position.set(p.x - 0.4, gy + 2.2, p.z);
  blue.position.set(p.x + 0.4, gy + 2.2, p.z);
  near.position.set(q.x, gy + 2.6, q.z);
  for (const l of [red, blue, near]) ctx.game.scene.add(l);
  let t = 0;
  const tick = (dt) => {
    t += dt;
    const ph = (t * 2.6) % 1;
    const on = (x) => (x < 0.1 || (x > 0.18 && x < 0.28) ? 1 : 0);
    red.intensity = 260 * on(ph);
    blue.intensity = 300 * on((ph + 0.5) % 1);
    near.intensity = 14 * (0.3 + on((ph + 0.5) % 1)) + 9 * on(ph);
    near.color.setHex(on(ph) ? 0xff4040 : 0x4a6bff);
  };
  ctx.game.updaters.push(tick);
  ctx.track(tick, () => {
    const i = ctx.game.updaters.indexOf(tick);
    if (i >= 0) ctx.game.updaters.splice(i, 1);
    for (const l of [red, blue, near]) {
      ctx.game.scene.remove(l);
      l.dispose?.();
    }
  });
  // the rain and splashes are lit by these too (openingFx: color x intensity x k)
  return [
    { light: red, k: 0.12 },
    { light: blue, k: 0.12 },
    { light: near, k: 0.5 },
  ];
}

// The storyboard's Nico wears a plain white tee that night: his scanned palm shirt is repainted plain white for the
// scene (the hero material's 'plain garment' tint, alpha > 1, on the top region), put back on cleanup
function whiteTee(ctx, root) {
  let u = null;
  root.traverse((o) => {
    if (!u && o.isMesh && o.material?.userData?.u?.uTint)
      u = o.material.userData.u;
  });
  if (!u) return;
  const top = u.uTint.value[0];
  const was = top.clone();
  const white = new THREE.Color(0xf2f0ea).convertSRGBToLinear();
  top.set(white.r, white.g, white.b, 1.5);
  ctx.track(top, () => top.copy(was));
}

// The street to themselves: no new traffic while the scene runs and the cars already driving near the corner taken
// away (a passing car drove through the close-ups), restored on cleanup
function quietStreet(ctx) {
  const V = ctx.game.vehicles;
  if (!V?.trafficDebug) return;
  const was = V.trafficDebug.target;
  V.trafficDebug.target = 0;
  ctx.track(V.trafficDebug, () => {
    V.trafficDebug.target = was ?? null;
  });
  const c = local(0, 10);
  for (const v of [...(V.list || [])]) {
    if (!v.ai || v.playerDriven || v.external) continue;
    const t = v.body?.translation?.();
    if (!t || Math.hypot(t.x - c.x, t.z - c.z) > 140) continue;
    try {
      V.remove(v);
    } catch (e) {
      /* a car the traffic system is still building */
    }
  }
}

// The streetlight over the sidewalk behind Mari: a warm key on both faces (the world's lamps light the road, not
// faces at 1.6 m), cleaned up with the mission
function keyLight(ctx) {
  const lamp = new THREE.PointLight(0xffc98f, 26, 11, 2);
  const at = local(1.3, 2.4);
  const gy = ctx.game.city?.groundHeightAt?.(at.x, at.z) ?? 0;
  lamp.position.set(at.x, gy + 4.4, at.z);
  lamp.name = 'intro2:streetKey';
  ctx.game.scene.add(lamp);
  ctx.track(lamp, () => {
    ctx.game.scene.remove(lamp);
    lamp.dispose?.();
  });
  return lamp;
}

// night, light rain, the clock held for the scene
function nightAndRain(ctx) {
  const g = ctx.game;
  const saved = { external: g.timeExternal };
  g.timeExternal = true;
  g.timeOfDay = HOUR;
  g.weather?.set?.('rain', { instant: true });
  g.weather?.hold?.(true);
  ctx.track(saved, () => {
    g.timeExternal = saved.external || false;
    g.weather?.hold?.(false);
  });
}

// the street, 7 shots (STREET_T seconds). Every shot moves (a dolly, a slider, a crane or an operator's hand), the
// wide racks from the police lights to the two of them, the over-the-shoulder racks from Nico to Mari for her answer.
// The shot boundaries stay where the score expects them (Brown Plains lands on the two-shot at 22.7 s,
// src/audio/score.v2.js 'opening.meet').
function streetShots() {
  const mari = [-1.25, 1.58, 0.6];
  const nico = [-2.6, 1.66, 0.3];
  const pair = [-1.9, 1.2, 0.45];
  return [
    // low on the wet asphalt, pushing in: the lights a block up in soft focus, then the focus finds the two of them
    {
      dur: 6.5,
      mm: 30,
      mm1: 35,
      from: { pos: [-4.9, 0.42, -8.8], look: [-1.7, 1.05, 1.8] },
      to: { pos: [-4.1, 0.8, -5.0], look: [-1.8, 1.2, 1.2] },
      focus: [-3.2, 1.4, 27],
      focus1: pair,
      aperture: 1.1,
      handheld: 0.25,
      ease: 'inOut',
    },
    // over Nico's shoulder onto Mari, creeping in; the focus pulls from him to her for her answer
    {
      dur: 6.2,
      mm: 50,
      from: { pos: [-3.45, 1.72, 0.6], look: mari },
      to: { pos: [-3.18, 1.7, 0.66] },
      focus: nico,
      focus1: mari,
      aperture: 2.4,
      handheld: 0.7,
    },
    // reverse: over Mari's shoulder onto Nico, pushing in
    {
      dur: 5.4,
      mm: 50,
      mm1: 58,
      from: { pos: [-0.4, 1.66, 1.6], look: nico },
      to: { pos: [-0.55, 1.65, 1.45] },
      focus: nico,
      aperture: 2.4,
      handheld: 0.8,
    },
    // Mari, close and handheld: she looks up the street at the lights
    {
      dur: 4.6,
      mm: 85,
      from: { pos: [-2.2, 1.55, 1.5], look: mari },
      to: { pos: [-2.05, 1.57, 1.64] },
      focus: mari,
      aperture: 3,
      handheld: 1.1,
    },
    // two-shot across the car roof from the sidewalk, a slider along the car (rain bouncing off the roof)
    {
      dur: 6.0,
      mm: 35,
      from: { pos: [2.7, 1.95, -1.4], look: [-1.9, 1.42, 0.35] },
      to: { pos: [2.5, 1.86, 0.9], look: [-1.9, 1.45, 0.6] },
      focus: [-1.9, 1.5, 0.45],
      aperture: 1.6,
      handheld: 0.3,
    },
    // Nico, close and handheld
    {
      dur: 4.2,
      mm: 85,
      mm1: 95,
      from: { pos: [-1.62, 1.62, 1.22], look: nico },
      to: { pos: [-1.72, 1.63, 1.08] },
      focus: nico,
      aperture: 3,
      handheld: 1.1,
    },
    // crane up and away: the car, the two of them, the police lights sweeping the street
    {
      dur: 6.5,
      mm: 28,
      mm1: 24,
      from: { pos: [-7.0, 2.2, -12], look: [-1.6, 1.0, 1.5] },
      to: { pos: [-8.0, 7.5, -17], look: [-1.8, 0.8, 4] },
      focus: [-1.9, 1.0, 0.45],
      aperture: 0.8,
      ease: 'inOut',
    },
  ];
}
const STREET_T = 6.5 + 6.2 + 5.4 + 4.6 + 6.0 + 4.2 + 6.5;
const SHOT_AT = [0, 6.5, 12.7, 18.1, 22.7, 28.7, 32.9];

// a second cruiser comes up the street toward the camera through the first shot, lights going, and pulls up behind
// the one parked across the road. Driven on rails (a kinematic body moved along the lane with an ease-out), not by
// the traffic AI: a parked car out at 78 m is frozen by the vehicle manager and its chase drive never got it rolling.
async function arrivingCruiser(ctx) {
  try {
    const v = await ctx.spawnVehicle(
      'cruiser',
      'police',
      local(-5.6, 78, Math.PI),
      { keepOnPass: false },
    );
    return v || null;
  } catch (e) {
    return null;
  }
}
const KINEMATIC = 2; // RAPIER.RigidBodyType.KinematicPositionBased
function rollCruiser(ctx) {
  const v = ctx.h.cruiser;
  const body = v?.body;
  if (!body) return;
  const game = ctx.game;
  const from = local(-5.6, 78, Math.PI);
  const to = local(-5.4, 35, Math.PI);
  const y = body.translation().y;
  const q = new THREE.Quaternion().setFromAxisAngle(
    new THREE.Vector3(0, 1, 0),
    from.heading,
  );
  const DUR = 7.5;
  let t = 0;
  v.siren?.(true);
  const tick = (dt) => {
    t += dt / Math.max(1, game.cutsceneSlow || 1);
    const k = Math.min(1, t / DUR);
    const e = 1 - Math.pow(1 - k, 2.2); // rolls in, brakes to a stop
    const x = from.x + (to.x - from.x) * e;
    const z = from.z + (to.z - from.z) * e;
    try {
      if (body.bodyType?.() !== KINEMATIC) body.setBodyType(KINEMATIC, true);
      body.setNextKinematicTranslation({ x, y, z });
      body.setNextKinematicRotation({ x: q.x, y: q.y, z: q.z, w: q.w });
    } catch (err) {
      /* the car was removed */
    }
  };
  game.updaters.push(tick);
  ctx.track(tick, () => {
    const i = game.updaters.indexOf(tick);
    if (i >= 0) game.updaters.splice(i, 1);
  });
}

// a bone getter over a model root (Nico's double: names like 'mixamorig:Head')
function rigOf(root) {
  if (!root) return null;
  const cache = {};
  return {
    root,
    getBone(n) {
      if (n in cache) return cache[n];
      const re = new RegExp('(^|[:_]|mixamorig)' + n + '$', 'i');
      let hit = null;
      root.traverse((o) => {
        if (!hit && o.isBone && re.test(o.name)) hit = o;
      });
      cache[n] = hit;
      return hit;
    },
  };
}

// the sound of the street under the lines and the score (scene seconds)
function soundEvents(ctx) {
  const S = () => ctx.h.sound;
  const ev = (at, run) => ({ at, run });
  return [
    ev(0, () => {
      const s = S();
      if (!s) return;
      s.cue('ambience', 'bed_rain_01.ogg', {
        gain: 0.5,
        loop: true,
        fadeIn: 1.2,
      }).then((h) => (ctx.h.rainNear = h));
      s.cue('ambience', 'bed_rain_02.ogg', {
        gain: 0.32,
        loop: true,
        lp: 1400,
        fadeIn: 2,
        offset: 7,
      }).then((h) => (ctx.h.rainFar = h));
      s.cue('ambience', 'bed_residential_02.ogg', {
        gain: 0.16,
        loop: true,
        lp: 2200,
        fadeIn: 2.5,
      });
      // the cruiser's siren coming up the street, fading as it pulls up
      s.cue('vehicles', 'siren_wail_01.ogg', {
        gain: 0.05,
        loop: true,
        lp: 2600,
        pan: 0.25,
      }).then((h) => {
        ctx.h.wail = h;
        s.fade(h, 0.3, 4.2);
      });
    }),
    ev(1.6, () =>
      S()?.cue('ambience', 'thunder_03.ogg', { gain: 0.45, lp: 900 }),
    ),
    ev(4.4, () => S()?.fade(ctx.h.wail, 0, 2.2)),
    ev(5.2, () => {
      S()?.cue('vehicles', 'radio_click_01.ogg', {
        gain: 0.16,
        pan: 0.35,
        hp: 500,
      });
      S()
        ?.cue('vehicles', 'police_radio_02.ogg', {
          gain: 0.13,
          loop: true,
          hp: 450,
          lp: 3200,
          pan: 0.35,
          fadeIn: 0.3,
          offset: 20,
        })
        .then((h) => (ctx.h.radio = h));
    }),
    // Nico shifts his weight on the wet asphalt
    ev(6.9, () => {
      S()?.cue('footsteps', 'step_asphalt_walk_02.ogg', {
        gain: 0.3,
        pan: -0.2,
      });
      S()?.cue('footsteps', 'step_sand_wet_walk_01.ogg', {
        gain: 0.16,
        pan: -0.2,
      });
    }),
    ev(7.5, () => {
      S()?.cue('footsteps', 'step_asphalt_walk_05.ogg', {
        gain: 0.24,
        pan: -0.25,
      });
    }),
    ev(9.6, () =>
      S()?.cue('ambience', 'dog_bark_03.ogg', {
        gain: 0.07,
        lp: 1500,
        pan: -0.7,
      }),
    ),
    ev(14.0, () =>
      S()?.cue('ambience', 'distant_siren_02.ogg', {
        gain: 0.22,
        lp: 2200,
        pan: -0.5,
      }),
    ),
    // the radio keys up again under Mari's close-up, then lets the score have the street
    ev(18.6, () =>
      S()?.cue('vehicles', 'radio_click_01.ogg', {
        gain: 0.14,
        pan: 0.4,
        hp: 500,
      }),
    ),
    ev(21.6, () => S()?.fade(ctx.h.radio, 0.05, 1.5)),
    // the thunder rolls in on the cut to the two-shot, with the song
    ev(22.55, () =>
      S()?.cue('ambience', 'thunder_01.ogg', { gain: 0.5, lp: 1300 }),
    ),
    // a siren passes on the cross street behind the crane, left to right
    ev(26.8, () =>
      S()
        ?.cue('ambience', 'distant_siren_03.ogg', {
          gain: 0.26,
          lp: 2600,
          pan: -0.8,
        })
        .then((h) => S()?.pan(h, 0.8, 6)),
    ),
    // "Get in": the door, the door, the engine turning over in the rain
    ev(32.6, () =>
      S()?.cue('vehicles', 'door_open_02.ogg', { gain: 0.45, pan: 0.1 }),
    ),
    ev(33.9, () =>
      S()?.cue('vehicles', 'door_close_03.ogg', {
        gain: 0.5,
        lp: 5000,
        pan: 0.1,
      }),
    ),
    ev(34.7, () =>
      S()?.cue('vehicles', 'v8_idle.ogg', {
        gain: 0.34,
        loop: true,
        lp: 1600,
        fadeIn: 0.5,
        rate: 1.25,
      }),
    ),
    ev(STREET_T - 1.2, () => S()?.stopAll(1.1)),
  ];
}

// two years later: the cell block corridor, along the doors to hers, Mari under the barred window
const UNDER_WINDOW = { x: 2.3, z: 5.85, heading: 0 };
function prisonShots() {
  const S = PRISON.site;
  const W = (x, y, z) => ({ x: S.x + x, y: S.y + y, z: S.z + z });
  return [
    // (behind the black) the corridor, empty, the strips humming
    {
      dur: 2.8,
      mm: 28,
      from: { pos: W(-2.6, 1.75, -0.7), look: W(29, 1.35, 0.4) },
      to: { pos: W(-2.3, 1.74, -0.66) },
    },
    {
      dur: 5.0,
      mm: 28,
      from: { pos: W(-2.3, 1.74, -0.66), look: W(29, 1.35, 0.4) },
      to: { pos: W(-1.0, 1.7, -0.5) },
      focus: W(8, 1.4, 0),
      aperture: 0.7,
    },
    // along the doors to hers
    {
      dur: 4.5,
      mm: 40,
      from: { pos: W(6.2, 1.6, 0.2), look: W(2.4, 1.6, 1.6) },
      to: { pos: W(4.4, 1.6, 0.6) },
      focus: W(2.4, 1.6, 1.55),
      aperture: 1.4,
    },
    // inside: Mari under the barred window, Dolores sitting up on the lower bunk
    {
      dur: 6.0,
      mm: 30,
      from: { pos: W(3.1, 0.95, 2.35), look: W(2.25, 2.25, 6.3) },
      to: { pos: W(2.95, 1.05, 2.65) },
      focus: W(2.3, 1.55, 5.85),
      aperture: 1.6,
    },
  ];
}

const LINES = [
  { at: 3.2, who: 'Nico', text: 'That’s not your car.', ms: 1800 },
  { at: 5.4, who: 'Mari', text: 'It’s not yours either.', ms: 1800 },
  {
    at: 7.4,
    who: 'Nico',
    text: 'I’ve been sitting on it two hours. The guy who wants it pays me.',
    ms: 3000,
  },
  { at: 11.0, who: 'Mari', text: 'Then you picked a bad night.', ms: 1900 },
  {
    at: 13.2,
    who: 'Mari',
    text: 'Cops are running plates up on Seventh.',
    ms: 2300,
  },
  {
    at: 17.4,
    who: 'Nico',
    text: 'So we’ve got a minute. Maybe.',
    ms: 2100,
  },
  {
    at: 19.8,
    who: 'Mari',
    text: 'Then get in, or get out of my way.',
    ms: 2400,
  },
  { at: 23.4, who: 'Nico', text: 'You drive like you talk?', ms: 1800 },
  { at: 25.4, who: 'Mari', text: 'Worse.', ms: 1300 },
  { at: 27.6, who: 'Nico', text: 'Nico.', ms: 1100 },
  { at: 29.0, who: 'Mari', text: 'Didn’t ask.', ms: 1300 },
  { at: 31.6, who: 'Mari', text: '...Mari. Get in.', ms: 2000 },
];

function meetCutscene(ctx) {
  return {
    id: 'opening.meet',
    frame: STREET,
    player: { at: MARI_AT },
    setup() {
      talkPose(ctx.game, true);
      // Nico stands across from her (the character you are not playing, staged by game.characters)
      const at = local(NICO_AT[0], NICO_AT[1], NICO_AT[3]);
      const root = ctx.game.characters?.stage?.('nico', at);
      if (root) {
        ctx.h.nico = { root };
        whiteTee(ctx, root);
      }
      ctx.h.perf = performers(ctx, {
        Nico: rigOf(root),
        Mari: ctx.game.playerCharacter || null,
      });
    },
    // then black, and two years later: the prison (world positions from here on)
    shots: [...streetShots(), ...prisonShots()],
    events: [
      // the film look for the street: more bloom on the lights, a little more grain
      {
        at: 0,
        run: () => {
          const st = getCinema(ctx.game).state;
          st.bloomK = 0.85;
          st.grain = 1.9;
        },
      },
      { at: 0.1, run: () => rollCruiser(ctx) },
      {
        at: 0.9,
        run: () => placeTimeCard('Little Havana, Miami', '11:36 PM', 5200),
      },
      // rain on the lens in the handheld close-ups
      { at: SHOT_AT[3], run: () => lensRain(true) },
      { at: SHOT_AT[4], run: () => lensRain(false) },
      { at: SHOT_AT[5], run: () => lensRain(true) },
      { at: SHOT_AT[6], run: () => lensRain(false) },
      // the performances: who talks (jaw, nods), Mari glancing up the street at the lights
      ...LINES.map((l) => ({
        at: l.at,
        run: () => ctx.h.perf?.speak(l.who, (l.ms / 1000) * 0.9),
      })),
      { at: 13.0, run: () => ctx.h.perf?.look('Mari', -0.45, 0.05, 2.2) },
      { at: 20.9, run: () => ctx.h.perf?.look('Mari', -0.5, 0.06, 1.6) },
      { at: 24.6, run: () => ctx.h.perf?.look('Nico', 0.35, 0, 1.4) },
      ...soundEvents(ctx),
      {
        at: STREET_T - 0.9,
        always: true,
        run: () => {
          lensRain(false);
          const st = getCinema(ctx.game).state;
          st.bloomK = 0.65;
          st.grain = 1.4;
        },
      },
      { at: STREET_T - 0.9, run: () => getCinema(ctx.game).black(true, 800) },
      {
        at: STREET_T,
        always: true,
        run: () => {
          const at = prisonSpot(UNDER_WINDOW);
          ctx.game.teleport(at.x, at.y, at.z, at.heading);
          // alone under the window she is silent: no talk gestures (her arms were waving in the cell shot)
          talkPose(ctx.game, false);
          // the street's rain streaks follow the camera: they fell inside the prison corridor and the cell
          if (ctx.h.look?.rain?.mesh) ctx.h.look.rain.mesh.visible = false;
        },
      },
      {
        at: STREET_T + 0.4,
        run: () =>
          placeCard('Two years later', 'Women’s Correctional Facility', 5200),
      },
      { at: STREET_T + 2.6, run: () => getCinema(ctx.game).black(false, 1400) },
    ],
    end: { player: { at: prisonSpot(PRISON.cell.mariStart) } },
    lines: LINES,
  };
}

export default defineMission({
  id: 'intro2.opening',
  title: 'Southline',
  giver: 'Nico & Mari',
  intro: true,
  titleOnBlack: true, // the SOUTHLINE card on the black before the first shot (src/story/runner.js)
  start: {
    teleport: true,
    at: () => local(MARI_AT[0], MARI_AT[2], MARI_AT[3]),
  },
  async setup(ctx) {
    await loadPeople([CAST2.cellmate]);
    // the next mission's cast (the officer, the two on the bunks) loads under the street scene, so the cell plays
    // straight on from the opening's last shot instead of a loading screen (not awaited)
    loadPeople([
      CAST2.guard,
      ...(PRISON.cell.lying || []).map((b) => b.person),
    ]);
    await playAsMari(ctx);
    const at = local(MARI_AT[0], MARI_AT[2], MARI_AT[3]);
    ctx.game.teleport(at.x, null, at.z, at.heading);
    nightAndRain(ctx);
    await ctx.spawnVehicle('car', 'sports', local(0, 0, 0), {
      color: 0x6e0f16,
      keepOnPass: false,
    });
    const cop = await ctx.spawnVehicle(
      'police',
      'police',
      local(POLICE_AT[0], POLICE_AT[2], POLICE_AT[3]),
      { keepOnPass: false },
    );
    cop?.siren?.(true);
    const strobes = policeLights(ctx);
    const lamp = keyLight(ctx);
    quietStreet(ctx);
    await arrivingCruiser(ctx);
    // the film look: lit rain, splashes, the sweeping light bar, mist; the street's sound
    const gp = local(0, 0);
    ctx.h.look = openingLook(ctx, {
      frame: (r, f) => local(r, f),
      ground: ctx.game.city?.groundHeightAt?.(gp.x, gp.z) ?? 0,
      key: lamp,
      cop,
      strobes,
    });
    ctx.h.sound = openingSound(ctx);
    ctx.track(lensRain, () => lensRainRemove());
    // the prison for the cut at the end (300 m over the Gulf, nothing to see from here)
    const set = await enterPrison(ctx, null);
    set.cellDoor?.set(0);
    set.officeDoor?.set(0);
    prisonActor(ctx, 'cellmate', CAST2.cellmate, PRISON.cell.cellmate, 'sit');
  },
  steps: [{ id: 'meet', cutscene: meetCutscene }],
});
