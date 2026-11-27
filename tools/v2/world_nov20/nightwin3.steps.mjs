// Brickell night view at 22:30 and at 01:30 (does the white streak on the round tower follow the moon?)
import b from './nightwin2.steps.mjs';
export default [
  ...b,
  {
    name: 'late',
    eval: `(() => { game.timeOfDay = 1.5; return 1; })()`,
    wait: 5,
    shot: 'nightwin_brickell_0130.png',
  },
];
