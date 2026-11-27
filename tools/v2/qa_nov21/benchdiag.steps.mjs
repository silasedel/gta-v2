// QA Nov 21: what kills the benchmark's driver? Traps every write of player.health <= 0 and every playerHit, with stacks.
const TRAP = `(() => { const P = game.player; let h = P.health; window.__kills = []; window.__hits = [];
  Object.defineProperty(P, 'health', { configurable: true, get() { return h; }, set(v) { if (v <= 0 && h > 0) window.__kills.push({ from: h, to: v, seg: game.bench?.seg?.id, stack: new Error().stack.split('\\n').slice(1, 9).map((s) => s.trim().replace(/https?:\\/\\/[^/]+\\//, '').replace(/\\?[^:]*/, '')).join(' | ') }); h = v; } });
  game.on?.('playerHit', (e) => { if (window.__hits.length < 40) window.__hits.push({ d: Math.round(e?.damage ?? -1), from: String(e?.from?.name || e?.from?.id || e?.from || '').slice(0, 40), seg: game.bench?.seg?.id }); });
  game.on?.('vehicle:destroyed', (e) => { (window.__vd ||= []).push({ mine: e?.vehicle === game.player.state.vehicle, cause: e?.cause, seg: game.bench?.seg?.id }); });
  return 1; })()`;
const steps = [{ name: 'trap', eval: TRAP }];
for (let i = 0; i < 16; i++) {
  steps.push({
    name: 't' + i,
    eval: `JSON.stringify({ seg: game.bench?.seg?.id, kills: window.__kills, hits: window.__hits.slice(-6), vd: window.__vd })`,
    wait: 5,
  });
}
export default steps;
