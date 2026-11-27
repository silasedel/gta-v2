// Optional missions (Nov 22): THE SOUTHLINE CUP, three boat races run by Benny Marlin. Each starts at its own dock
// marker (the next one appears once the one before is on the podium): Biscayne Bay in center consoles, the Key Largo
// channel in offshore boats, the Everglades in airboats from Gator Gus's pier. A short briefing on the dock, the boats
// on the grid, a countdown, then every gate in order against four AI boats (lib/story5Race.js). First place pays the
// prize, second and third a share; fourth or worse fails (Retry puts the grid back).
import { defineMission } from '../runner.js';
import { loadCast, setHour, boardBoat } from './lib/intro.js';
import {
  playAs,
  holster,
  clearWanted,
  statusPill,
  inVehicle,
} from './lib/story2.js';
import {
  gated5,
  line5,
  say5,
  textOnce,
  countdown,
  onGusPier,
  CAST5,
} from './lib/story5.js';
import { COURSES, createRace } from './lib/story5Race.js';

const ORDINAL = ['', '1st', '2nd', '3rd', '4th', '5th', '6th'];

// The briefing on the dock: Benny and Nico face each other at the water's edge, the grid out on the water behind.
// The lines are timed to their recordings (a new line cut the one before it short) and the cuts follow the speaker:
// the wide over Benny's first line, then whoever talks, cut 0.2 s before he starts.
function briefScene(course, lines, len, game) {
  // the briefing spot: the course's own (Gus's pier), else the marker
  const m = resolve(course.brief || course.marker, game);
  const L = lines.map(([id, at]) => line5(id, at));
  const wide = course.brief
    ? {
        // on Gus's pier: from the water back at the two of them
        mm: 30,
        from: { pos: [3.4, 1.9, 5.2], look: [0, 1.35, 0] },
        to: { pos: [2.6, 1.8, 4.2] },
        aperture: 0.8,
      }
    : {
        // over the water to the grid
        mm: 28,
        from: { pos: [3.2, 2.6, -5.5], look: [0, 1.2, 30] },
        to: { pos: [2.2, 2.2, -4.2] },
        aperture: 0.6,
      };
  const close = {
    Benny: {
      mm: 55,
      from: { pos: [-1.5, 1.66, -0.7], look: 'actor:benny' },
      aperture: 1.8,
    },
    Nico: {
      mm: 60,
      from: { pos: [1.4, 1.62, -0.6], look: 'player' },
      aperture: 1.8,
    },
  };
  const shots = [{ ...wide }];
  const starts = [0];
  for (let i = 1; i < L.length; i++) {
    if (i > 1 && L[i].who === L[i - 1].who) continue;
    shots.push({ ...(close[L[i].who] || close.Benny) });
    starts.push(L[i].at - 0.2);
  }
  starts.push(len);
  shots.forEach((sh, i) => {
    sh.dur = starts[i + 1] - starts[i];
  });
  return {
    id: `s5.race.${course.key}.brief`,
    frame: m,
    player: {
      at: course.brief
        ? onGusPier(-1.1, 0.4, -Math.PI / 2)
        : [-1.1, 0, 0.4, -Math.PI / 2],
    },
    actors: {
      benny: {
        person: CAST5.benny,
        at: [1.1, 0, 0.4, Math.PI / 2],
        pose: 'talk_g',
      },
    },
    readyMaxMs: 10000,
    shots,
    lines: L,
  };
}

function resolve(at, game) {
  return typeof at === 'function' ? at(game) : at;
}

function makeRace(o) {
  const course = { ...COURSES[o.course], key: o.course };
  const id = o.id;
  return defineMission({
    id,
    title: `Southline Cup: ${course.name}`,
    giver: 'Benny',
    color: '#3ac0ff',
    repeatable: true,
    repeatPays: true,
    requires: gated5(o.after ? [o.after] : []),
    start: {
      marker: true,
      // started from code (game.story.startMission(id), e.g. the Everglades course on its own) the player is put on
      // the course's dock under the black, wherever he was; from the marker he is already standing there
      teleport: true,
      // the marker shows once the race is open: Benny's text arrives with the first one
      at: (game) => {
        if (o.text) textOnce(game, 's5.race.texted', 'benny', o.text);
        return resolve(course.marker, game);
      },
    },
    end: { at: (game) => resolve(course.marker, game) },
    rewards: { money: o.prize[0] },
    async setup(ctx) {
      await playAs(ctx, 'nico');
      holster(ctx.game);
      // drop a free-roam GPS route (Free Roam routes to the next story marker): the minimap kept its distance,
      // '9.6 km', while the objective stood 10 m away
      ctx.game.waypoint = null;
      // start healthy (the same top-up as the story6 jobs)
      if (ctx.game.player.health < 100) ctx.game.player.health = 100;
      setHour(ctx.game, o.hour);
      clearWanted(ctx.game);
      await loadCast([CAST5.benny]);
      ctx.data.race = await createRace(ctx, course, { racers: 4 });
    },
    steps: [
      {
        id: 'brief',
        cutscene: (ctx) => briefScene(course, o.lines, o.briefLen, ctx.game),
      },
      {
        id: 'grid',
        text: 'Get in your boat on the start line.',
        enter: (ctx) => boardBoat(ctx.game, ctx.h.boat),
        trigger: { enterVehicle: 'boat' },
        waypoint: 'boat',
        onTick: (ctx, dt) => ctx.data.race.update(dt),
        auto: (ctx) => boardBoat(ctx.game, ctx.h.boat),
      },
      {
        id: 'countdown',
        text: 'Get ready.',
        gps: false,
        enter(ctx) {
          say5(ctx, 's5.race.go.01');
          const race = ctx.data.race;
          ctx.wait(2.2).then(async () => {
            if (ctx.game.story?.active?.ctx !== ctx) return;
            await countdown(ctx, 3);
            race.go();
          });
        },
        onTick: (ctx, dt) => ctx.data.race.update(dt),
        until: (ctx) => ctx.data.race.started,
      },
      {
        id: 'race',
        text: 'Win the race: every gate in order.',
        gps: false,
        waypoint: (ctx) => ctx.data.race.nextGate(),
        onTick: (ctx, dt) => ctx.data.race.update(dt),
        until: (ctx) => {
          const p = ctx.data.race.place;
          return p > 0 && p <= 3;
        },
        fail: {
          vehicleDestroyed: 'boat',
          custom(ctx) {
            const race = ctx.data.race;
            if (race.place > 3)
              return `You finished ${ORDINAL[race.place]}. Only the podium gets paid.`;
            if (race.offBoatT > 12) return 'You left your boat.';
            if (ctx.dist(race.nextGate()) > 900) return 'You left the course.';
            return null;
          },
        },
        exit(ctx) {
          const race = ctx.data.race;
          statusPill(ctx, 's5-race', null);
          ctx.mission.rewards = { money: o.prize[race.place - 1] };
          const S = ctx.state;
          if (race.place === 1) S.set(`s5.race.${course.key}.won`, true);
          const champ =
            o.final &&
            ['bay', 'keys', 'glades'].every((k) => S.has(`s5.race.${k}.won`));
          if (champ) say5(ctx, 's5.race.champ.01');
          else if (race.place === 1) say5(ctx, 's5.race.win.01');
          else say5(ctx, 's5.race.podium.01');
          ctx.objective(`Finished ${ORDINAL[race.place]}.`);
          ctx.game.audio?.play?.('cash');
        },
        // dev auto-play: through the next gate, ahead of the pack
        auto: (ctx) => ctx.data.race.auto(),
      },
      {
        id: 'cooldown',
        onTick(ctx, dt) {
          // the pack runs on through the finish line behind him
          const race = ctx.data.race;
          for (const r of race.racers) r.pilot.update(dt);
          if (inVehicle(ctx.game) === ctx.h.boat) {
            ctx.h.boat.ctrl.throttle = Math.min(ctx.h.boat.ctrl.throttle, 0.3);
          }
        },
        trigger: { wait: 4 },
      },
    ],
  });
}

const bay = makeRace({
  id: 'story5.raceBay',
  course: 'bay',
  hour: 16.4,
  prize: [5000, 2500, 1200],
  text: 's5.race.text.01',
  // each line starts 0.2 s after the recording before it ends
  lines: [
    ['s5.race.bay.brief.01', 0.6],
    ['s5.race.bay.brief.02', 7.6],
    ['s5.race.bay.brief.03', 12.8],
  ],
  briefLen: 15.4,
});

const keys = makeRace({
  id: 'story5.raceKeys',
  course: 'keys',
  after: 'story5.raceBay',
  hour: 17.6,
  prize: [8000, 4000, 2000],
  lines: [
    ['s5.race.keys.brief.01', 0.6],
    ['s5.race.keys.brief.02', 7.4],
    ['s5.race.keys.brief.03', 14.4],
    ['s5.race.keys.brief.04', 16.8],
  ],
  briefLen: 19.9,
});

const glades = makeRace({
  id: 'story5.raceGlades',
  course: 'glades',
  after: 'story5.raceKeys',
  hour: 18.0,
  prize: [12000, 6000, 3000],
  final: true,
  // (no 's5.race.glades.brief.02', "the course cuts the sawgrass": the course runs on open water since Nov 24)
  lines: [
    ['s5.race.glades.brief.01', 0.6],
    ['s5.race.glades.brief.03', 6.1],
    ['s5.race.glades.brief.04', 7.4],
  ],
  briefLen: 9.9,
});

export default [bay, keys, glades];
