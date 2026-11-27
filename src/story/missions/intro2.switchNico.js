// Intro v2, step 4 (docs/v2/plan/INTRO_V2_PLAN.md): the story switches from Mari in the counselor's office to Nico on
// the Keys the same afternoon. Cutscene: Nico with his associates Dex and Lou on the employer's dock on the Florida
// Bay side of Key Largo, the white center-console motorboat tied up, the drop plane circling low over the flats.
// Then Nico takes the helm (the smuggling run, intro2.smuggling, starts from there).
import * as THREE from 'three';
import { defineMission } from '../runner.js';
import {
  PLACES,
  CAST,
  HOURS,
  loadCast,
  asNico,
  setHour,
  useMarina,
  shared,
  dropOldBoats,
  boardBoat,
  standAt,
} from './lib/intro.js';
import { createDropPlane } from './lib/dropPlane.js';

// the plane's track: in over the island from the ocean side, then the drop line (bales at points 1..6)
export function dropPath() {
  return PLACES.dropLine.map((p) => ({ x: p.x, z: p.z }));
}

// the drop plane, already flying (it circles over the dock while the crew talks); intro2.smuggling takes it over
async function launchPlane(game) {
  if (shared.plane && !shared.plane.A.disposed) return shared.plane;
  const plane = await createDropPlane(game, {
    path: dropPath(),
    start: PLACES.planeIn,
    drops: [1, 2, 3, 4, 5, 6],
    alt: 18,
  });
  if (!plane) return null;
  plane.hold = true;
  shared.plane = plane;
  return plane;
}

// The pier runs out to the south-west and the 15:00 sun stands over the bay, almost straight down the pier (src/world/
// environment.js sunDirectionAt). Every shot looked out to sea, into that sun, so the cast and the pier were black
// silhouettes against a bright sky (user, Nov 25: "why is he so dark"). Now the crew faces the water (the radio out
// toward the flats, waiting for the plane) and the cameras stand seaward of them, looking back at the shore: the sun
// lights faces and clothes from over the camera's shoulder, and the shore, the boathouse and the palms are the backdrop.
function meeting(ctx) {
  const m = ctx.data.marina.spots;
  return {
    id: 'intro2.switchNico.dock',
    frame: m.meet,
    actors: {
      lou: {
        person: CAST.lou,
        at: [-0.9, 0.05, 1.6, 0.45],
        pose: 'phone_text',
      },
      dex: {
        person: CAST.dex,
        at: [1.1, 0.05, 0.3, 0.35],
        pose: 'cross_arms',
      },
    },
    setup: (cs) => {
      standAt(ctx.game, { ...cs.at([0.2, 0.05, -2.4, 0]), y: m.deckY + 0.05 });
      cs.fill = fillLight(ctx, cs);
    },
    shots: [
      // wide from the water: the pier, the boat, the boathouse and the beach in the afternoon sun; a slow crane down
      {
        dur: 5,
        mm: 24,
        from: { pos: [6.5, 5.5, 19], look: [0, 1, -4] },
        to: { pos: [4.5, 3, 12.5], look: [0, 1.2, -2.5] },
        ease: 'inOut',
      },
      // (music, Nov 21: 4.67 s = 7 beats of the user's Dragonfly at 90 BPM, so every cut lands on a beat)
      // Nov 25: Lou's and Dex's lines are recorded now and the spacing (cutscene.js spaceVoicedLines) holds this shot
      // 1.86 s and the next 0.39 s longer; written 4.81 s and 4.94 s, they last 10 and 8 beats once spaced, so the cuts
      // land on Dragonfly's beats again (11.67 s and 17.0 s; they fell 0.13 s and 0.25 s off at 4.67 s)
      // Lou with the radio, three-quarter front from the water side, Nico on the pier behind him
      {
        dur: 4.81,
        mm: 50,
        from: { pos: [-0.55, 1.7, 4.6], look: 'actor:lou' },
        aperture: 1.8,
      },
      // Dex at the rail, from in front of him (clear of Lou: he is 50 degrees off this lens's axis)
      {
        dur: 4.94,
        mm: 60,
        from: { pos: [1.4, 1.62, 3.5], look: 'actor:dex' },
        aperture: 1.8,
      },
      // the plane passes low over the dock
      {
        dur: 4.67,
        mm: 28,
        from: { pos: [1.4, 1.3, 1.8], look: () => planeLook(ctx) },
        handheld: 0.8,
      },
      // Nico
      // (in front of him, clear of Dex: it stood inside Dex before)
      {
        dur: 3.5,
        mm: 75,
        cut: 'dissolve',
        from: { pos: [-0.45, 1.68, -1.25], look: 'player' },
      },
    ],
    lines: [
      {
        at: 5.3,
        who: 'Lou',
        text: 'Plane’s up. Six bales, one pass, low over the flats.',
        ms: 3300,
      },
      {
        at: 8.7,
        who: 'Lou',
        text: 'Cutter’s down at Marathon all afternoon.',
        ms: 2600,
      },
      {
        at: 11.4,
        who: 'Dex',
        text: 'We follow it, fish them out, home before dark.',
        ms: 3100,
      },
      { at: 15.0, who: 'Lou', text: 'There’s your bird.', ms: 1800 },
      { at: 19.6, who: 'Nico', text: 'Keep the coffee hot.', ms: 1800 },
    ],
    onEnd: (cs) => {
      cs.fill?.parent?.remove(cs.fill);
      standAt(ctx.game, { ...m.pierEnd, y: m.deckY + 0.05 });
    },
  };
}

// A soft fill over the water in front of the crew, so the shadow side of a face is not black next to the bright bay.
// A point light on purpose: point lights come from the scene's fixed pool, one more directional light would
// recompile every material in view (see intro2.home.js).
function fillLight(ctx, cs) {
  const p = cs.at([2.5, 4.2, 4.5]);
  const lamp = new THREE.PointLight(0xfff1dc, 26, 22, 2);
  lamp.position.set(p.x, p.y, p.z);
  lamp.name = 'intro2:dockFill';
  ctx.game.scene.add(lamp);
  ctx.track(lamp, () => lamp.parent?.remove(lamp));
  return lamp;
}

// where the camera looks for the fly-by: the plane if it is in the air, else the sky over the water
function planeLook(ctx) {
  const p = shared.plane?.A?.mesh?.position;
  if (p) return [p.x, p.y, p.z];
  const m = ctx.data.marina.spots.boat;
  return [m.x, 30, m.z];
}

export default defineMission({
  id: 'intro2.switchNico',
  title: 'Nico',
  giver: 'Lou',
  intro: true,
  requires: ['intro2.counselor2'],
  start: { teleport: true, at: PLACES.marina },
  end: { at: PLACES.marina },
  async setup(ctx) {
    await asNico(ctx.game);
    setHour(ctx.game, HOURS.marina);
    dropOldBoats(ctx.game);
    ctx.data.marina = await useMarina(ctx, true);
    await loadCast([CAST.lou, CAST.dex]);
  },
  steps: [
    {
      id: 'dock',
      async enter(ctx) {
        // the boat waits at the end of the pier (it stays: Nico drives it in the next mission)
        const b = ctx.spawnBoat('boat', 'console', ctx.data.marina.spots.boat, {
          color: 0xf4f4f0,
          keepOnPass: true,
        });
        if (b) b.intro2 = true;
        const plane = await launchPlane(ctx.game);
        if (plane) {
          plane.follow = () => ctx.pos('boat');
          // it flies on into the next mission; a fail or quit drops it
          ctx.track(
            plane,
            () => {
              plane.dispose();
              if (shared.plane === plane) shared.plane = null;
            },
            { keepOnPass: true },
          );
        }
      },
      cutscene: meeting,
    },
    {
      id: 'board',
      text: 'Get in the boat.',
      trigger: { enterVehicle: 'boat' },
      waypoint: 'boat',
      auto: (ctx) => boardBoat(ctx.game, ctx.h.boat),
    },
  ],
});
