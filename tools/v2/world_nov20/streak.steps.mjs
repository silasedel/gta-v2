// The white streak on the round Brickell tower: default, the moon light (sun object) at 0, the environment map off
import b from './nightwin2.steps.mjs';
export default [
  ...b.map((s) => (s.shot ? { ...s, shot: 'streak_a_default.png' } : s)),
  {
    name: 'no moon light',
    eval: `(() => { const s = game.env?.sun; if (!s) return 'no sun'; window.__si = Object.getOwnPropertyDescriptor(s, 'intensity'); let v = s.intensity; Object.defineProperty(s, 'intensity', { configurable: true, get: () => 0, set: (x) => { v = x; } }); return 1; })()`,
    wait: 3,
    shot: 'streak_b_nomoonlight.png',
  },
  {
    name: 'no env map',
    eval: `(() => { const s = game.env.sun; delete s.intensity; s.intensity = 1; window.__env = game.scene.environment; game.scene.environment = null; const upd = () => { game.scene.environment = null; }; game.updaters.push(upd); return 1; })()`,
    wait: 3,
    shot: 'streak_c_noenv.png',
  },
];
