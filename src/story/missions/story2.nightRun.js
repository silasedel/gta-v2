// Story after the intro, 8: NIGHT RUN (Cisco; the boat job in the Keys, the last of this arc). Thanks to Lou's binder
// they know the customs cutter is in port tonight: one police boat on the water. Run ten bales across Florida Bay to
// the fish house in Marathon. The police boat sweeps its searchlight over the open water off Long Key: kill the
// lights and slip past outside the beam, or open her up and outrun him (wanted, lose it before the drop). Ines takes
// the bales on her pier; Vale calls.
import * as THREE from 'three';
import { defineMission } from '../runner.js';
import {
  loadCast,
  setHour,
  useMarina,
  PLACES,
  CAST,
  placeBoat,
  boardBoat,
} from './lib/intro.js';
import { buildMarina } from './lib/marina.js';
import {
  CAST2,
  HOURS2,
  PLACES2,
  playAs,
  pierScene,
  statusPill,
  setWanted,
  clearWanted,
  wantedLevel,
  inVehicle,
  gated,
} from './lib/story2.js';
import { line, say, sayAll } from './lib/story2Lines.js';

const BOAT = { color: 0x2b3038 }; // the job's boat
const ID = 'story2.nightRun';
const PAY = 5000;
const BEAM_R = 90; // m the searchlight reaches
const BEAM_A = 0.2; // rad half-width of the beam
const NEAR_R = 30; // m: he hears an engine this close, lights or not (half with the lights off)
const PATROL_LEG = 220; // m the police boat runs each way

// The police boat: a scripted patrol across the open water with a sweeping searchlight (a point light on the bow and
// an additive cone; no spot light, which would recompile every material in view).
function createPatrol(ctx) {
  const game = ctx.game;
  const c = PLACES2.patrol;
  const boat = ctx.spawnBoat('police', 'police', {
    x: c.x,
    z: c.z,
    heading: Math.PI / 2,
  });
  const beamGeo = new THREE.ConeGeometry(
    BEAM_R * Math.tan(BEAM_A),
    BEAM_R,
    20,
    1,
    true,
  );
  beamGeo.translate(0, -BEAM_R / 2, 0);
  beamGeo.rotateX(-Math.PI / 2);
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xfff2d0,
    transparent: true,
    opacity: 0.09,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const beam = new THREE.Mesh(beamGeo, beamMat);
  beam.frustumCulled = false;
  const lamp = new THREE.PointLight(0xfff0d0, 60, 40, 2);
  game.scene.add(beam, lamp);
  ctx.track(beam, () => {
    game.scene.remove(beam, lamp);
    beamGeo.dispose();
    beamMat.dispose();
    lamp.dispose?.();
  });
  const S = {
    t: 0,
    sweep: 0,
    dir: 1,
    x: c.x - PATROL_LEG / 2,
    z: c.z,
    beamYaw: 0,
    boat,
    chasing: false,
  };
  S.update = (dt) => {
    S.t += dt;
    if (!S.chasing) {
      // back and forth across the channel at a slow troll
      S.x += S.dir * 4.5 * dt;
      if (S.x > c.x + PATROL_LEG / 2) S.dir = -1;
      if (S.x < c.x - PATROL_LEG / 2) S.dir = 1;
      placeBoat(
        boat,
        { x: S.x, z: S.z },
        S.dir > 0 ? Math.PI / 2 : -Math.PI / 2,
      );
    }
    const hd = S.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
    S.beamYaw = hd + Math.sin(S.t * 0.45) * 1.25;
    const y = (game.city?.seaLevel ?? -0.12) + 2.4;
    beam.position.set(S.x, y, S.z);
    beam.rotation.set(0, S.beamYaw, 0);
    beam.rotateX(0.06);
    lamp.position.set(
      S.x + Math.sin(S.beamYaw) * 22,
      y,
      S.z + Math.cos(S.beamYaw) * 22,
    );
  };
  // does the light (or the ear) find the player's boat?
  S.sees = (p, dark) => {
    const dx = p.x - S.x;
    const dz = p.z - S.z;
    const d = Math.hypot(dx, dz);
    if (d < NEAR_R * (dark ? 0.5 : 1)) return true;
    if (d > BEAM_R * (dark ? 1 : 1.6)) return false;
    const a = Math.atan2(dx, dz) - S.beamYaw;
    return (
      Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < BEAM_A * (dark ? 1 : 1.8)
    );
  };
  return S;
}

function inesScene(ctx) {
  const m = ctx.data.fishHouse.spots;
  return {
    id: 's2.nightRun.ines',
    frame: m.meet,
    actors: {
      ines: {
        person: CAST2.ines,
        at: [-1.3, 0.05, 0.4, -Math.PI / 2],
        pose: 'cross_arms',
      },
    },
    props: {
      b1: { prop: 'package_waterproof', at: [-0.4, 0.05, 1.5, 0.3] },
      b2: { prop: 'package_waterproof', at: [-0.1, 0.05, 1.9, 1.2] },
      b3: { prop: 'crate_mossy', at: [-1.8, 0.05, 2.2, 0.2] },
    },
    readyMaxMs: 10000,
    setup(cs) {
      const p = cs.at([0.4, 0.05, 0.2, Math.PI / 2]);
      ctx.game.teleport(p.x, m.deckY + 0.05, p.z, p.heading ?? 0);
      // the fish house lamp over the planks
      const T = ctx.game.THREE;
      const lp = cs.at([0, 0, 1.2, 0]);
      cs.lamp = new T.PointLight(0xffc27a, 26, 12, 2);
      cs.lamp.position.set(lp.x, m.deckY + 3.2, lp.z);
      ctx.game.scene.add(cs.lamp);
    },
    // the fish house pier goes with the mission: he ends on the beach
    end: { player: { at: { ...m.shore } } },
    onEnd(cs) {
      cs.lamp?.parent?.remove(cs.lamp);
      cs.lamp?.dispose?.();
    },
    shots: [
      {
        dur: 4.4,
        mm: 32,
        from: { pos: [1.2, 2.2, -7.5], look: [-0.4, 1.3, 1.0] },
        to: { pos: [0.8, 1.9, -5.4] },
        aperture: 0.9,
      },
      {
        dur: 6,
        mm: 55,
        from: { pos: [1.2, 1.68, -0.9], look: 'actor:ines' },
        aperture: 1.8,
      },
      {
        dur: 4.4,
        mm: 60,
        from: { pos: [-1.9, 1.6, -0.8], look: 'player' },
        aperture: 1.8,
      },
      {
        dur: 6.4,
        mm: 75,
        cut: 'dissolve',
        from: { pos: [0.9, 1.65, 1.3], look: 'player' },
        aperture: 2,
      },
    ],
    phone: { who: 'Vale', from: 14.6, to: 21 },
    lines: [
      line('s2.nightRun.ines.01', 4.6, 3400),
      line('s2.nightRun.ines.02', 8.4, 3000),
      line('s2.nightRun.vale.01', 15.0, 3000),
      line('s2.nightRun.vale.02', 18.2, 3600),
    ],
  };
}

export default defineMission({
  id: ID,
  title: 'Night Run',
  giver: 'Cisco',
  requires: gated(['story2.cleanSweep']),
  start: {
    marker: true,
    at: { x: PLACES.marina.x - 6, z: PLACES.marina.z + 6 },
  },
  end: { at: PLACES2.marathon },
  rewards: { money: PAY },
  flags: { 'story2.done': true, 'ines.contact': true },
  fail: { vehicleDestroyed: 'boat' },
  async setup(ctx) {
    await playAs(ctx, 'nico');
    setHour(ctx.game, HOURS2.nightRun);
    clearWanted(ctx.game);
    ctx.data.marina = await useMarina(ctx, false);
    await loadCast([CAST.cisco, CAST2.ines]);
    const fh = await buildMarina(ctx.game, PLACES2.marathon);
    ctx.data.fishHouse = fh;
    ctx.track(fh, () => fh.dispose());
  },
  steps: [
    {
      id: 'brief',
      cutscene: (ctx) =>
        pierScene(ctx, {
          id: 's2.nightRun.brief',
          who: 'cisco',
          person: CAST.cisco,
          guard: false,
          props: {
            b1: { prop: 'package_waterproof', at: [-0.5, 0.05, 1.3, 0.2] },
            b2: { prop: 'package_waterproof', at: [-0.2, 0.05, 1.7, 1.4] },
          },
          lines: [
            line('s2.nightRun.brief.01', 4.4, 4000),
            line('s2.nightRun.brief.02', 8.6, 3600),
            line('s2.nightRun.brief.03', 12.4, 2400),
            line('s2.nightRun.brief.04', 15.0, 2800),
          ],
        }),
    },
    {
      id: 'board',
      text: 'Get in the boat.',
      enter(ctx) {
        const b = ctx.spawnBoat(
          'boat',
          'console',
          ctx.data.marina.spots.boat,
          BOAT,
        );
        if (b) b.intro2 = true; // the pier keeps its own boats (lib/marina.js clears the rest)
      },
      trigger: { enterVehicle: 'boat' },
      waypoint: 'boat',
      auto: (ctx) => boardBoat(ctx.game, ctx.h.boat),
    },
    {
      id: 'cross',
      text: 'Take the bales to Marathon.',
      gps: false,
      waypoint: (ctx) => ctx.data.fishHouse.spots.boat,
      checkpoint: {
        at: () => PLACES.marina,
        restore(ctx) {
          const b = ctx.spawnBoat(
            'boat',
            'console',
            ctx.data.marina.spots.boat,
            BOAT,
          );
          if (b) b.intro2 = true;
          boardBoat(ctx.game, b);
        },
      },
      enter(ctx) {
        ctx.data.patrol = createPatrol(ctx);
      },
      onTick(ctx, dt) {
        ctx.data.patrol?.update(dt);
      },
      until: (ctx) => ctx.dist(PLACES2.patrol) < 480,
      auto(ctx) {
        const p = PLACES2.patrol;
        placeBoat(ctx.h.boat, { x: p.x + 380, z: p.z - 200 }, -2.2);
      },
    },
    {
      id: 'patrol',
      text: 'Get past the police boat.',
      gps: false,
      waypoint: (ctx) => ctx.data.fishHouse.spots.boat,
      async enter(ctx) {
        await sayAll(ctx, ['s2.nightRun.patrol.01']);
        // No menu: slipping past in the dark is the default; caught in the beam (or flooring it into the light)
        // turns it into the run
        ctx.data.how = 'dark';
        ctx.story.state.set('story2.nightRun.how', 'dark');
        ctx.objective(
          'Get past the police boat: slip by out of the searchlight, or outrun him.',
        );
        say(ctx, 's2.nightRun.dark.01');
      },
      onTick(ctx, dt) {
        const S = ctx.data.patrol;
        S?.update(dt);
        if (!S || ctx.data.seen || !ctx.data.how) return;
        const p = ctx.game.player.position;
        const lit = S.sees(p, true);
        statusPill(ctx, 's2-beam', lit ? 'In the light!' : null, true);
        if (lit) {
          ctx.data.litT = (ctx.data.litT || 0) + dt;
          if (ctx.data.litT > 1.2) {
            ctx.data.seen = true;
            ctx.data.how = 'run';
            ctx.story.state.set('story2.nightRun.how', 'run');
            statusPill(ctx, 's2-beam', null);
            say(ctx, 's2.nightRun.seen.01');
            setWanted(ctx.game, 2);
          }
        } else ctx.data.litT = 0;
        if (
          !ctx.data.slipped &&
          Math.hypot(p.x - S.x, p.z - S.z) > 260 &&
          p.x < S.x - 150
        ) {
          ctx.data.slipped = true;
          say(ctx, 's2.nightRun.slipped.01');
        }
      },
      until(ctx) {
        if (!ctx.data.how) return false;
        const fh = ctx.data.fishHouse.spots.boat;
        return (
          ctx.dist(fh) < 140 ||
          (ctx.dist(PLACES2.patrol) > 520 && ctx.dist(fh) < 900)
        );
      },
      exit: (ctx) => statusPill(ctx, 's2-beam', null),
      auto(ctx) {
        const fh = ctx.data.fishHouse.spots.boat;
        placeBoat(ctx.h.boat, { x: fh.x + 60, z: fh.z - 90 }, -2.2);
      },
    },
    {
      id: 'drop',
      text: 'Bring the boat to Ines’s pier.',
      gps: false,
      onTick(ctx, dt) {
        ctx.data.patrol?.update(dt);
        const hot = wantedLevel(ctx.game) > 0;
        if (hot && ctx.dist(ctx.data.fishHouse.spots.boat) < 40)
          ctx.help('Lose the police first.');
        else ctx.help(null);
      },
      until: (ctx) =>
        ctx.dist(ctx.data.fishHouse.spots.boat) < 14 &&
        wantedLevel(ctx.game) === 0 &&
        inVehicle(ctx.game) === ctx.h.boat,
      exit(ctx) {
        ctx.help(null);
        if (inVehicle(ctx.game)) ctx.game.exitVehicle?.();
      },
      auto(ctx) {
        clearWanted(ctx.game, 'test');
        const b = ctx.data.fishHouse.spots.boat;
        placeBoat(ctx.h.boat, b, b.heading);
      },
    },
    { id: 'ines', cutscene: inesScene },
  ],
});
