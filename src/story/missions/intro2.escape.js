// Intro v2, step 3b (storyboard panel 6, ESCAPE): dusk, two stars, patrol cars round the block. After the police pull
// up at the payday shop (intro2.robbery) Mari is on the roofs: she crosses three roofs (AC units, parapets, plank
// bridges over the gaps) and goes down through the stair house, and wherever she gets to, the police take her (22-38 s
// on the roofs, or the foot of the stairs). Then intro2.arrest.
// The route (fire escape, planks, stair house, rooftop units) is built for this mission only and disposed with it:
// src/story/sets/robberyBlock.js buildEscapeRoute.
import { defineMission } from '../runner.js';
import { buildEscapeRoute, dressRoute, spot, P } from '../sets/robberyBlock.js';
import {
  flashbackSetup,
  arm,
  giveBag,
  alarm,
  policeCar,
  dressBlock,
} from './lib/intro2Robbery.js';

const ROOF_A = 9.1;
const ROOF_C = 8.2;

// a block spot with a height (the objective ring floats on the roof)
const high = (name, y) => ({ ...spot(name), y });
const above = (ctx, y) => ctx.game.player.position.y > y;

// ground), facing along it
function hop(ctx, name, y = null) {
  const p = spot(name);
  ctx.game.teleport(p.x, y, p.z, p.heading ?? ctx.game.player.heading);
}

async function scene(ctx) {
  const route = buildEscapeRoute(ctx.game);
  ctx.track(route, () => route.dispose());
  const props = await dressRoute(ctx.game);
  ctx.track(props, () => props.dispose());
  await dressBlock(ctx, { cafe: true });
}

// However far she gets, they take her (user, Nov 25: "whether it's after 5 seconds or 30 seconds, you'll get caught
// by the police because they'll just have enough people"): a time on the roofs between 22 and 38 s, or the bottom of
// the stair house, whichever comes first. The officers' shout, a beat, then the arrest (the mission passes into
// intro2.arrest, which plays the arrest itself).
function catchTick(ctx, dt) {
  if (ctx.data.caughtT != null) return;
  if (ctx.data.catchAt == null) ctx.data.catchAt = 22 + Math.random() * 16;
  ctx.data.roofT = (ctx.data.roofT || 0) + dt;
  if (ctx.data.roofT > ctx.data.catchAt) caught(ctx);
}

// the units come over the parapet / up the stairs: a short shot of her stopped, flashlights and the shout, then the
// arrest scene
async function caught(ctx) {
  if (ctx.data.caughtT != null) return;
  ctx.data.caughtT = 0;
  const P0 = ctx.game.player;
  const pp = P0.position;
  try {
    await ctx.game.story.playCutscene(
      {
        id: 'escape.caught',
        frame: { x: pp.x, y: pp.y, z: pp.z, heading: P0.heading },
        fadeIn: false,
        shots: [
          {
            dur: 3.4,
            mm: 32,
            from: { pos: [1.1, 1.75, 3.4], look: 'player' },
            to: { pos: [0.9, 1.7, 2.8] },
            handheld: 1,
            aperture: 1.4,
          },
        ],
        lines: [
          {
            at: 0.2,
            who: 'Police',
            text: 'Police! Don’t move! Hands where I can see them!',
            ms: 2600,
          },
        ],
      },
      { handles: ctx.h },
    );
  } catch (e) {
    console.warn('[escape] caught scene', e);
  }
  ctx.pass?.();
}

export default defineMission({
  id: 'intro2.escape',
  title: 'Over the Rooftops',
  giver: 'Mari',
  intro: true,
  // out on the sidewalk facing east along it toward the alley (the camera behind her has the open sidewalk, not the
  // shop front)
  // Nov 25 (user): after the police pull up she is on the roof (no alley run, no climb): she runs the rooftops, and
  // however long she lasts, the police have the block surrounded and take her (into intro2.arrest)
  start: {
    marker: false,
    teleport: true,
    at: () => ({ ...high('roofTop', ROOF_A + 0.1), heading: Math.PI / 2 }),
  },
  end: { at: () => spot('cafeDoor') },
  fail: {
    leftArea: {
      at: () => P(30, 0),
      r: 260,
      text: 'You left the neighborhood.',
    },
    // caught is the story (she is arrested at the cafe): straight into the arrest, no fail; she cannot die here
    caught: { into: 'intro2.arrest' },
    died: false,
  },
  async setup(ctx, fromStep) {
    await flashbackSetup(ctx, { people: [] });
    arm(ctx, false);
    giveBag(ctx);
    await scene(ctx);
    // onto the roof now that its colliders exist (the start teleport runs before setup builds the route, and she
    // dropped to the street)
    if (!fromStep) {
      ctx.game.teleport(
        spot('roofTop').x,
        ROOF_A + 0.1,
        spot('roofTop').z,
        Math.PI / 2,
      );
    }
    // a Retry from "Lose the police" (step 5) still has the stars to lose (it used to pass at once)
    if (!(fromStep > 5)) alarm(ctx);
    if (!(fromStep >= 5)) {
      await policeCar(ctx, 'cop1', -6, 12.2, Math.PI / 2 - 0.25);
      await policeCar(ctx, 'cop2', 15, 13.8, -Math.PI / 2);
    }
  },
  steps: [
    {
      id: 'roofs',
      text: 'Cross the rooftops.',
      checkpoint: { at: () => high('roofTop', ROOF_A + 0.1) },
      onTick: catchTick,
      enter(ctx) {
        ctx.say(
          'Police',
          'She’s on the roof! Get a unit round the back!',
          2800,
        );
      },
      trigger: (ctx) =>
        above(ctx, ROOF_C - 0.6) && ctx.dist(spot('roof3')) < 3.2,
      waypoint: (ctx) => {
        // the next roof along: No. 5955, the plank, No. 5957, the plank, No. 5956
        const pp = ctx.game.player.position;
        const onFirst =
          pp.y > ROOF_A - 0.4 &&
          ctx.dist(spot('roof1')) < 20 &&
          ctx.data.leg !== 2;
        if (onFirst && ctx.dist(spot('roof1')) > 2.5)
          return high('roof1', ROOF_A);
        ctx.data.leg =
          ctx.dist(spot('roof2')) < 3 || ctx.data.leg === 2 ? 2 : 1;
        return ctx.data.leg === 2 ? high('roof3', ROOF_C) : high('roof2', 7.4);
      },
      // across the planks in two hops: the middle roof, then the last one
      auto(ctx) {
        if (ctx.dist(spot('roof2')) > 3 && ctx.data.leg !== 2) {
          hop(ctx, 'roof2', 7.55);
          ctx.data.leg = 2;
        } else {
          hop(ctx, 'roof3', ROOF_C + 0.15);
        }
      },
    },
    {
      id: 'roofDoor',
      text: 'Take the roof door down.',
      trigger: (ctx) =>
        above(ctx, ROOF_C - 0.6) && ctx.dist(spot('bulkhead')) < 1.8,
      waypoint: () => high('bulkhead', ROOF_C),
      onTick: catchTick,
      // the door sits between the stair house's walls: a full-size ring cut through them
      ringRadius: 1.0,
      auto: (ctx) => hop(ctx, 'bulkhead', ROOF_C + 0.15),
    },
    {
      id: 'down',
      text: 'Get down to the street.',
      checkpoint: { at: () => high('bulkhead', ROOF_C + 0.1) },
      onTick: catchTick,
      // at the bottom of the stairs the units are waiting: the caught scene, then the pass (into the arrest). The step
      // never completes by itself: a step that ended here passed the mission under the caught scene, and the next part
      // could not start while that scene played (the chain stopped before intro2.arrest)
      trigger: (ctx) => {
        if (!above(ctx, 1.2) && ctx.dist(spot('towerOut')) < 2.6) caught(ctx);
        return false;
      },
      waypoint: () => spot('towerOut'),
      auto: (ctx) => hop(ctx, 'towerOut', null),
    },
  ],
});
