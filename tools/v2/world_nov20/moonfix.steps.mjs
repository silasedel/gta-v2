// Moon glint cap: Brickell round tower and the striped tower at 22:30 (compare streak_a_default.png, taken before)
import b from './nightwin2.steps.mjs';
export default [
  ...b.map((s) => (s.shot ? { ...s, shot: 'moonfix_brickell_2230.png' } : s)),
];
