// Marathon gas station: is the library entry there, is it drawn
const LIBQ = `(() => { const L = globalThis.__libBuildings; return { tick: window.__tkCalls, cam: window.__tkCam, kids: L?.group?.children?.map((m) => m.name + ':' + (m.count ?? '') + (m.visible ? '' : '(h)')).slice(0, 30), stats: L?.stats?.() }; })()`;
export default [
  {
    name: 'tp',
    eval: `(() => { game.timeOfDay = 11; game.teleport(-2880, undefined, 6650, 0); return 1; })()`,
    wait: 4,
  },
  {
    name: 'hook',
    eval: `(() => { const L = globalThis.__libBuildings; const tk = L.group.children.find((c) => c.name === 'library-buildings-ticker'); const f = tk.onBeforeRender; window.__tkCalls = 0; tk.onBeforeRender = function (r, s, c) { window.__tkCalls++; window.__tkCam = [Math.round(c.position.x), Math.round(c.position.z), c.type]; return f.call(this, r, s, c); }; return !!f; })()`,
  },
  {
    name: 'gas',
    until: `(() => { const t = game.towns?.list?.find((t) => t.name === 'Marathon'); return t && t.state === 'built'; })()`,
    max: 60,
    eval: LIBQ,
    wait: 6,
  },
  { name: 'gas later', eval: LIBQ },
  {
    name: 'add near',
    eval: `(() => { const p = game.player.position; globalThis.__libBuildings.addFixed('dbg-gas', 'gas_station', p.x + 40, 0, p.z, 0, 1); return 1; })()`,
    wait: 6,
  },
  { name: 'after add', eval: LIBQ },
  {
    name: 'tp city',
    eval: `(() => { game.teleport(407, undefined, -110, 0); return 1; })()`,
    wait: 12,
  },
  { name: 'city', eval: LIBQ },
];
