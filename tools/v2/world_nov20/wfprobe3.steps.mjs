// Waterfront dusk: which aircraft are active and smoking (the dark puff trail)
import n from './nightwin.steps.mjs';
const i = n.findIndex((s) => s.name === 'tp waterfront');
const AIR = `(() => JSON.stringify({ fx: game.air?.fx?.stats?.(), a: (game.air?.list || []).filter((A) => A.active).map((A) => ({ type: A.T?.id || A.type, pos: A.S.pos.toArray().map((v) => Math.round(v)), sp: +A.S.vel.length().toFixed(1), dmg: +(A.S.damage || 0).toFixed(2), rpm: +(A.S.rpm || 0).toFixed(2), ap: !!A.ap, apMode: A.ap?.mode || A.ap?.state, destroyed: !!A.S.destroyed, onWater: !!A.S.onWater, ex: A.T.exhaust?.length })) }))()`;
export default [
  ...n.slice(0, 1),
  ...n.slice(i, i + 2).map((s) => ({ ...s, shot: undefined })),
  { name: 'air0', eval: AIR, wait: 8 },
  { name: 'air1', eval: AIR, wait: 8, shot: 'wfprobe3.png' },
  { name: 'air2', eval: AIR },
];
