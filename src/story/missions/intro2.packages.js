// Intro v2, storyboard panel 9 (THE DROP): the bales are aboard (Nico hauled them in under the plane in
// intro2.smuggling: following the plane and collecting are one step since Nov 25). Lou on the radio: Cisco, the crew's
// man in the Glades, was grabbed by the Sawgrass Boys and is held at their island camp. Nico heads for the Glades.
import { defineMission } from '../runner.js';
import {
  PLACES,
  HOURS,
  asNico,
  setHour,
  takeBoat,
  placeBoat,
  playerVehicle,
} from './lib/intro.js';

function radioCall(ctx) {
  const p = ctx.game.player.position;
  const h = ctx.game.player.heading || 0;
  const fx = Math.sin(h);
  const fz = Math.cos(h);
  // the boat runs on under the call (the player is held, it coasts): the cameras ride with him. Fixed points made at
  // the start had drifted 10 m astern by the second shot, which then filmed the empty T-top (story polish Nov 21)
  const back = () => [p.x - fx * 10, p.y + 3.6, p.z - fz * 10];
  // low on the water off the quarter, the boat and the bay ahead of it (a camera beside the helm only found the
  // console and the T-top)
  const sea = ctx.game.city?.seaLevel ?? -0.12;
  const side = () => [
    p.x - fx * 8 + fz * 3.2,
    sea + 0.9,
    p.z - fz * 8 - fx * 3.2,
  ];
  const head = () => [p.x + fx * 5, p.y + 1.6, p.z + fz * 5];
  return {
    id: 'intro2.packages.radio',
    letterbox: false,
    fadeIn: false,
    fadeOut: false,
    shots: [
      {
        dur: 6,
        mm: 35,
        from: { pos: back, look: () => [p.x, p.y + 1.2, p.z] },
        handheld: 0.6,
      },
      {
        dur: 7.5,
        mm: 45,
        from: { pos: side, look: head },
        aperture: 0.6,
        handheld: 0.5,
      },
    ],
    phone: { who: 'Lou', from: 0, to: 13.5 },
    lines: [
      {
        at: 0.4,
        who: 'Lou',
        text: 'Nico. Cisco’s not answering. Our man in the Glades.',
        ms: 2900,
      },
      {
        at: 3.5,
        who: 'Lou',
        text: 'His last call said airboats. The Sawgrass Boys took him off his skiff.',
        ms: 3700,
      },
      {
        at: 7.3,
        who: 'Lou',
        text: 'They’ve got a camp out in the sloughs. They want what’s in your boat.',
        ms: 3500,
      },
      {
        at: 11.2,
        who: 'Nico',
        text: 'Then they can come get it. Send me the spot.',
        ms: 2300,
      },
    ],
  };
}

export default defineMission({
  id: 'intro2.packages',
  title: 'The Drop',
  giver: 'Lou',
  intro: true,
  requires: ['intro2.smuggling'],
  start: { teleport: false, at: PLACES.dropLine[PLACES.dropLine.length - 1] },
  end: { at: PLACES.gladesMouth },
  async setup(ctx) {
    await asNico(ctx.game);
    setHour(ctx.game, HOURS.marina + 0.4);
    // a resumed save or a replay starts at the end of the drop line, in the boat
    const end = PLACES.dropLine[PLACES.dropLine.length - 1];
    if (!playerVehicle(ctx.game)) {
      const at = { x: end.x, z: end.z, heading: end.heading ?? Math.PI };
      ctx.game.teleport(at.x, null, at.z, at.heading);
      takeBoat(ctx, 'boat', at);
    } else takeBoat(ctx, 'boat', end);
  },
  steps: [
    { id: 'radio', cutscene: radioCall },
    {
      id: 'glades',
      text: 'Head for the Glades.',
      gps: false,
      trigger: { reach: { at: PLACES.gladesMouth, r: 60, inVehicle: 'boat' } },
      fail: { vehicleDestroyed: 'boat' },
      auto: (ctx) => placeBoat(ctx.h.boat, PLACES.gladesMouth, Math.PI),
    },
  ],
});
