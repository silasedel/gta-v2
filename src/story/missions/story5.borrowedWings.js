// Optional mission (Nov 22): BORROWED WINGS. Rusty, a broker for things that fly (and some that drive), meets Nico
// outside the Key West air station gate. His buyer takes a fighter off the flight line or a Humvee from the motor pool:
// no menu, the choice is whichever one Nico climbs into (the base's own stealable jets and Humvees,
// src/world/airport/base.js). Taking it puts the base on alert with three stars. The jet goes to Miami International
// (land it and stop); the Humvee goes up the highway to Rusty's hangar in Marathon once the heat is gone.
import { defineMission } from '../runner.js';
import { loadCast, setHour } from './lib/intro.js';
import {
  playAs,
  clearWanted,
  setWanted,
  wantedLevel,
  inVehicle,
  statusPill,
  placeCar,
  holster,
} from './lib/story2.js';
import { gated5, line5, say5, sayAll5, textOnce } from './lib/story5.js';
import { prepareInterceptors } from './lib/story5Pursuit.js';

const ID = 'story5.borrowedWings';
const RUSTY = 'p183'; // rural pilot in a denim shirt, ball cap and headset
const PAY = { jet: 15000, hum: 6000 };
const MIA = { x: -1434, z: 1102 }; // Miami International (airports.json center)
// the waypoint: the west end of runway 09/27 (airports.json), the end he reaches first coming up from Key West, so the
// blip lines him up for a landing to the east; the airport center put it over the terminal, between the runways
const RUNWAY_09 = { x: -2000, z: 530 };
// the briefing spot gateSpot() works out from the built gate (measured Nov 24): used until the base has built. It was
// the gate itself, inside the perimeter: a mission started from code put him there and the gate guards shot him
const FALLBACK_SPOT = { x: -4541.4, z: 5994.9, heading: 0.24 };
const FLIGHT_LINE = { x: -4594, z: 6023 }; // the F-16's stand on the GA apron (base.js jet spots)

// outside the main gate, out on the approach road (55 m: at 30 m the perimeter fence ran between the two of them),
// facing the gate
function gateSpot(game) {
  const g = game.base?.built?.gate;
  if (g && Number.isFinite(g.ox)) {
    const h = Math.atan2(-g.ox, -g.oz);
    // and 5 m to the right of the road's line: the fence on the left side cut through the close-ups
    return {
      x: g.x + g.ox * 55 - Math.cos(h) * 5,
      z: g.z + g.oz * 55 + Math.sin(h) * 5,
      heading: h,
    };
  }
  return { ...FALLBACK_SPOT };
}

// the base's stealable fighters (game.air aircraft; base.built.jets also lists their parking spots) and Humvees
const jets = (game) => (game.base?.built?.jets || []).filter((j) => j?.S);
const humvees = (game) => game.base?.built?.humvees || [];

// Rusty's hangar: on the road at the east end of Marathon
function hangar(game) {
  const at = { x: -2650, z: 6620 };
  try {
    const e = game.city?.roadGraph?.nearestEdge?.(at.x, at.z, {}, 400);
    if (e?.point) return { x: e.point.x, z: e.point.z };
  } catch (e) {
    /* the map has no road graph yet */
  }
  return at;
}

function landedAtMia(ctx) {
  const A = ctx.h.jet;
  if (!A || ctx.dist(MIA) > 1100) return false;
  const P = ctx.game.player.position;
  const ground = ctx.game.city?.groundHeightAt?.(P.x, P.z) ?? 0;
  return Math.abs(A.speedKmh ?? 99) < 25 && P.y < ground + 5;
}

function briefScene() {
  return {
    id: 's5.wings.brief',
    frame: gateSpot,
    player: { at: [-1.1, 0, 0.4, -Math.PI / 2] },
    actors: {
      rusty: { person: RUSTY, at: [1.1, 0, 0.4, Math.PI / 2], pose: 'talk_g' },
    },
    readyMaxMs: 10000,
    // close-ups from the gate side: from the road side a fence panel stood right behind the camera.
    // (Nov 24: the lines start 0.2 s after the recording before them ends, and the cuts follow them: each new line
    // cut the one before it short, and the scene ended in the middle of Rusty's last line)
    shots: [
      {
        dur: 6.0,
        mm: 30,
        from: { pos: [3.8, 2.0, 5.6], look: [0, 1.35, 0] },
        to: { pos: [3.0, 1.85, 4.6] },
        aperture: 0.8,
      },
      {
        dur: 6.9,
        mm: 55,
        from: { pos: [-0.6, 1.66, 2.3], look: 'actor:rusty' },
        aperture: 1.8,
      },
      {
        dur: 1.9,
        mm: 50,
        from: { pos: [0.6, 1.62, 2.2], look: 'player' },
        aperture: 1.8,
      },
      {
        dur: 5.6,
        mm: 60,
        from: { pos: [-0.5, 1.64, 2.2], look: 'actor:rusty' },
        aperture: 2,
      },
    ],
    lines: [
      line5('s5.wings.brief.01', 0.6),
      line5('s5.wings.brief.02', 6.1),
      line5('s5.wings.brief.03', 13.5),
      line5('s5.wings.brief.04', 14.7),
    ],
  };
}

export default defineMission({
  id: ID,
  title: 'Borrowed Wings',
  giver: 'Rusty',
  color: '#c9a2ff',
  requires: gated5([]),
  start: {
    marker: true,
    // started from code (game.story.startMission(ID)) he is put at the gate under the black, so the base (which
    // builds when he is near) is there for the briefing; from the marker he already stands there
    teleport: true,
    at: (game) => {
      textOnce(game, 's5.wings.texted', 'rusty', 's5.wings.text.01');
      return gateSpot(game);
    },
  },
  end: { at: gateSpot },
  rewards: { money: PAY.jet },
  async setup(ctx) {
    await playAs(ctx, 'nico');
    holster(ctx.game);
    // drop a free-roam GPS route (Free Roam routes to the next story marker): the minimap kept its distance,
    // '9.6 km', while the objective stood 10 m away
    ctx.game.waypoint = null;
    // start healthy: the base guards shoot into the cockpit while he taxis (the same top-up as the story6 jobs)
    if (ctx.game.player.health < 100) ctx.game.player.health = 100;
    setHour(ctx.game, 17.0);
    clearWanted(ctx.game);
    await loadCast([RUSTY]);
    // the base builds itself when he is near (airport.v2.js): wait for its jets and Humvees
    for (let i = 0; i < 40 && !jets(ctx.game).length; i++) await ctx.wait(0.5);
    ctx.data.path = null;
    ctx.data.hangar = hangar(ctx.game);
    // the two interceptors that chase the stolen jet (made now, under the black)
    ctx.data.chase = await prepareInterceptors(ctx);
  },
  steps: [
    { id: 'brief', cutscene: briefScene },
    {
      id: 'steal',
      text: 'Steal a fighter from the flight line, or a Humvee from the motor pool next to it.',
      gps: false,
      waypoint: () => FLIGHT_LINE,
      until(ctx) {
        const v = inVehicle(ctx.game);
        if (!v) return false;
        if (jets(ctx.game).includes(v)) ctx.data.path = 'jet';
        else if (humvees(ctx.game).includes(v)) ctx.data.path = 'hum';
        return !!ctx.data.path;
      },
      exit(ctx) {
        const v = inVehicle(ctx.game);
        ctx.h[ctx.data.path === 'jet' ? 'jet' : 'hum'] = v;
        ctx.mission.rewards = { money: PAY[ctx.data.path] };
        ctx.state.set('s5.wings.how', ctx.data.path);
        // the flight line sees it go: the base locks down and the military comes
        try {
          ctx.game.base?.zone?.alert?.(null, 'stolen');
        } catch (e) {
          /* the base zone is optional */
        }
        // at least three stars; never lower what the base alert already set (4: the stars flickered 4 -> 3 -> 4)
        if (wantedLevel(ctx.game) < 3) setWanted(ctx.game, 3);
        say5(ctx, 's5.wings.alert.01');
        ctx.wait(4).then(() => {
          if (ctx.game.story?.active?.ctx !== ctx) return;
          say5(
            ctx,
            ctx.data.path === 'jet' ? 's5.wings.jet.01' : 's5.wings.hum.01',
          );
        });
      },
      // dev auto-play: the jet, unless window.__s5hum asks for the Humvee
      auto(ctx) {
        const g = ctx.game;
        const v = globalThis.__s5hum ? humvees(g)[0] : jets(g)[0];
        if (v) g.enterVehicle?.(v);
      },
    },
    {
      id: 'fly',
      enter(ctx) {
        if (ctx.data.path === 'jet')
          ctx.objective(
            'Fly the jet to Miami International and bring it to a stop on the ground.',
          );
      },
      gps: false,
      waypoint: (ctx) => (ctx.data.path === 'jet' ? RUNWAY_09 : null),
      // rolling out at Miami: show the brake key (a fighter touches down near 300 km/h and the runway is 1.3 km)
      onTick(ctx) {
        const A = ctx.h.jet;
        const rolling =
          ctx.data.path === 'jet' &&
          A?.S?.onGround &&
          Math.abs(A.speedKmh ?? 0) > 30 &&
          ctx.dist(MIA) < 1400;
        if (rolling === !!ctx.data.brakeHint) return;
        ctx.data.brakeHint = rolling;
        ctx.help(rolling ? 'Hold <b>Space</b> to brake' : null, 'player');
      },
      until: (ctx) => ctx.data.path !== 'jet' || landedAtMia(ctx),
      fail: { vehicleDestroyed: 'jet' },
      auto(ctx) {
        const S = ctx.h.jet?.S;
        if (!S) return;
        const y = (ctx.game.city?.groundHeightAt?.(MIA.x, MIA.z) ?? 0) + 2.2;
        S.pos.set(MIA.x, y, MIA.z);
        // rolling out slowly (an exact zero velocity left a trail ribbon with no direction)
        const f = new S.pos.constructor(0, 0, 1).applyQuaternion(S.q);
        S.vel.set(f.x * 0.5, 0, f.z * 0.5);
        S.w.set(0, 0, 0);
        S.ctl.throttle = 0;
      },
    },
    {
      id: 'drive',
      enter(ctx) {
        if (ctx.data.path !== 'hum') return;
        ctx.objective(
          'Lose the military, then take the Humvee to Rusty’s hangar in Marathon.',
        );
        const h = ctx.data.hangar;
        ctx.spawnActor('rusty', {
          person: RUSTY,
          at: { x: h.x + 6, z: h.z + 3, heading: -Math.PI / 2 },
          pose: 'cross_arms',
        });
      },
      waypoint: (ctx) => (ctx.data.path === 'hum' ? ctx.data.hangar : null),
      onTick(ctx) {
        if (ctx.data.path !== 'hum') return;
        const hot = wantedLevel(ctx.game) > 0;
        statusPill(
          ctx,
          's5-hot',
          hot && ctx.dist(ctx.data.hangar) < 250
            ? 'Lose the military first'
            : null,
          true,
        );
      },
      until: (ctx) =>
        ctx.data.path !== 'hum' ||
        (ctx.dist(ctx.data.hangar) < 14 &&
          inVehicle(ctx.game) === ctx.h.hum &&
          wantedLevel(ctx.game) === 0),
      fail: { vehicleDestroyed: 'hum' },
      exit: (ctx) => statusPill(ctx, 's5-hot', null),
      auto(ctx) {
        clearWanted(ctx.game, 'test');
        const v = inVehicle(ctx.game);
        if (v) placeCar(v, ctx.data.hangar);
      },
    },
    {
      id: 'paid',
      async enter(ctx) {
        // the flying objective stayed up under Rusty's last line
        ctx.objective(null);
        ctx.help(null);
        clearWanted(ctx.game);
        await sayAll5(ctx, [
          ctx.data.path === 'jet'
            ? 's5.wings.jet.done.01'
            : 's5.wings.hum.done.01',
        ]);
      },
      trigger: { wait: 1.5 },
    },
  ],
});
