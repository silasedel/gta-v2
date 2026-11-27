// Intro v2, step 7 (FREE-ROAM UNLOCK): night at Nico's house on Key Largo after the job. The house is his first home
// base; Vale calls about more work; the intro ends, the character wheel opens (Mari and Nico) and the game is free
// from here.
import { defineMission } from '../runner.js';
import {
  HOURS,
  house,
  asNico,
  setHour,
  shared,
  dropOldBoats,
} from './lib/intro.js';
import { INTRO_DONE_FLAG, FREE_ROAM_UNLOCK } from '../intro.js';
import { MARI } from '../../player/mari/index.js';

// A house anchor in world space (game.nicoHouse.anchors), or null
function anchor(game, name) {
  const a = game.nicoHouse?.anchors?.[name];
  return a?.pos
    ? { x: a.pos.x, y: a.pos.y, z: a.pos.z, heading: a.heading || 0 }
    : null;
}

// The house at night (mission lights, gone with the scene): a warm lamp under the house by the foot of the front
// stairs, warm lamplight in the rooms upstairs (it shows in the windows), and a cool, soft moonlight over the lot.
// `door` is the foot of the front stairs, `rooms` points inside on the living floor.
function nightLights(game, door, rooms, gy) {
  const T = game.THREE;
  const lights = [];
  const point = (x, y, z, color, intensity, range) => {
    const l = new T.PointLight(color, intensity, range, 2);
    l.position.set(x, y, z);
    game.scene.add(l);
    lights.push(l);
  };
  point(door.x + 0.6, gy + 2.4, door.z + 0.3, 0xffb066, 22, 11);
  for (const r of rooms) point(r.x, r.y + 1.5, r.z, 0xffa85a, 18, 7);
  // moonlight: a cool, soft light high over the bay side of the lot. A point light on purpose: the scene's point
  // and spot lights come from a fixed pool (perfGuards), but one more directional light would recompile every
  // material in view (minutes on a software renderer, a hitch on a real one)
  point(door.x - 18, gy + 38, door.z + 22, 0x9bb2ff, 900, 140);
  return lights;
}

// The last scene of the intro: dusk has gone to night on Key Largo. A wide of the stilt house with its lights on over
// the bay, then Nico in the yard with Vale on the phone, then close on him in the lamplight.
function homeCutscene(ctx) {
  const game = ctx.game;
  const yard = house(game, 'spawnYard');
  const door = anchor(game, 'front') || { x: yard.x - 7, y: yard.y, z: yard.z };
  const c = game.nicoHouse?.center || { x: yard.x - 1.5, z: yard.z - 11 };
  const rooms = ['bed', 'sofa'].map((k) => anchor(game, k)).filter(Boolean);
  const gy = game.city?.groundHeightAt?.(yard.x, yard.z) ?? 0;
  // Nico faces the house (its lit windows and the lamp under it); f = that direction, s = his right
  let fx = c.x - yard.x;
  let fz = c.z - yard.z;
  const fl = Math.hypot(fx, fz) || 1;
  fx /= fl;
  fz /= fl;
  const sx = -fz;
  const sz = fx;
  const nico = (k, side, up) => [
    yard.x + fx * k + sx * side,
    gy + up,
    yard.z + fz * k + sz * side,
  ];
  const houseLook = [c.x - 2, gy + 3.4, c.z + 6.5];
  return {
    id: 'intro2.home.night',
    player: { at: { ...yard, heading: Math.atan2(fx, fz) } },
    setup(cs) {
      cs.lights = nightLights(game, door, rooms, gy);
    },
    onEnd(cs) {
      for (const l of cs.lights || []) l.parent?.remove(l);
      for (const l of cs.lights || []) l.dispose?.();
      cs.lights = null;
    },
    shots: [
      // the wide: across the yard at the lit stilt house, the last red of the sky over the bay; a slow push in
      {
        dur: 5.5,
        mm: 30,
        from: {
          pos: [yard.x + 18.6, gy + 6.5, yard.z + 17.3],
          look: houseLook,
        },
        to: { pos: [yard.x + 14.5, gy + 5.2, yard.z + 12.5], look: houseLook },
        ease: 'inOut',
        aperture: 0.6,
      },
      // Nico from behind his shoulder, the lamplit house ahead of him
      {
        dur: 4.5,
        mm: 40,
        from: { pos: nico(-2.3, 0.7, 1.8), look: [c.x, gy + 3.0, c.z] },
        aperture: 1.4,
      },
      // close on him from the house side, his face in the warm lamp
      {
        dur: 5,
        mm: 70,
        cut: 'dissolve',
        from: { pos: nico(1.6, -0.6, 1.66), look: 'player' },
        aperture: 1.8,
      },
    ],
    phone: { who: 'Vale', from: 4.2, to: 15 },
    lines: [
      { at: 4.6, who: 'Vale', text: 'You did good work today.', ms: 2000 },
      {
        at: 6.8,
        who: 'Vale',
        text: 'More where that came from. Boats, cargo, people who owe me.',
        ms: 3200,
      },
      {
        at: 10.2,
        who: 'Vale',
        text: 'When you’re ready, you know where the dock is.',
        ms: 2600,
      },
      { at: 13.0, who: 'Nico', text: 'Get some sleep, Vale.', ms: 1800 },
    ],
  };
}

export default defineMission({
  id: 'intro2.home',
  title: 'Home',
  giver: 'Vale',
  intro: true,
  requires: ['intro2.seaplane'],
  rewards: { unlocks: [FREE_ROAM_UNLOCK] },
  flags: { [INTRO_DONE_FLAG]: true, 'home.base': 'nicoHouse' },
  start: { teleport: true, at: (game) => house(game, 'spawnYard') },
  end: { at: (game) => house(game, 'spawnYard') },
  async setup(ctx) {
    await asNico(ctx.game);
    setHour(ctx.game, HOURS.home);
    // nothing of the job stays behind in memory
    for (const k of ['marina', 'camp']) {
      shared[k]?.dispose?.();
      shared[k] = null;
    }
    shared.plane?.dispose?.();
    shared.plane = null;
    // the boats of the job (the one left at the camp landing) go too
    dropOldBoats(ctx.game);
    // Mari is out of the story's hands too: in free roam she is back at her place above the dive shop
    ctx.game.characters?.stage?.('mari', MARI.home);
  },
  steps: [
    { id: 'night', cutscene: homeCutscene },
    {
      id: 'free',
      enter(ctx) {
        ctx.notify(
          'Free roam unlocked. The house is your home base: save, rest and change here.',
          6500,
        );
      },
    },
  ],
  // the intro is over: both characters are playable (pass and skip)
  apply(story) {
    const C = story.game.characters;
    if (C) C.locked = false;
  },
});
