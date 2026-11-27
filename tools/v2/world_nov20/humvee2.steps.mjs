// Humvee in a 5-star convoy (Nov 21): load through the game's car loader, go to 5 stars downtown, wait for the military
// dispatch, then report each Humvee (size, wheel contact, ground gap) and frame the nearest one
const FIND = `(() => { const T = game.THREE; const L = game.vehicles?.list || game.vehicles?.all || game.vehicles?.vehicles || []; const out = []; for (const v of L) { const k = v.typeKey || v.key || v.type?.key || v.kind || ''; const s = JSON.stringify(k); if (!/humvee|military/i.test(s + (v.role || '') + (v.police?.unit || ''))) continue; const m = v.mesh || v.group || v.root; if (!m) continue; const b = new T.Box3().setFromObject(m), sz = b.getSize(new T.Vector3()); const gy = game.city?.groundHeightAt?.(m.position.x, m.position.z) ?? 0; const w = (v.wheels || v.wheelState || []).map((x) => x?.contact ?? x?.onGround ?? x?.grounded ?? null); out.push({ k: String(k).slice(0, 30), model: v.glbKey || v.fileKey || v.modelKey || null, pos: m.position.toArray().map((a) => +a.toFixed(1)), size: sz.toArray().map((a) => +a.toFixed(2)), minY: +(b.min.y - gy).toFixed(2), wheels: w }); } window.__hv = out; return JSON.stringify({ n: L.length, hv: out.slice(0, 6) }); })()`;
export default [
  {
    name: 'load',
    eval: `(async () => { const m = await import('/src/vehicles/glb/glbCar.js'); try { const r = await m.loadCarModel('humvee1'); return 'loaded ' + !!r + ' fleet ' + !!game.vehicles?.fleet?.loaded?.('humvee1'); } catch (e) { return 'ERR ' + String(e).slice(0, 500); } })()`,
    wait: 1,
  },
  {
    name: 'tp',
    eval: `(() => { game.timeOfDay = 13; game.weather?.set?.('clear', { instant: true }); game.weather?.hold?.(true); game.teleport(600, undefined, 60, 0); return 1; })()`,
    wait: 12,
  },
  {
    name: 'stars',
    eval: `(() => { game.wanted.set(5, game.player.position, { visual: false }); game.police?.military?.warm?.(); return game.wanted.level ?? 1; })()`,
    wait: 30,
  },
  { name: 'find', eval: FIND, wait: 10 },
  { name: 'find2', eval: FIND },
  {
    name: 'frame',
    eval: `(() => { const T = game.THREE, h = (window.__hv || [])[0]; if (!h) return 'none'; const P = new T.Vector3(...h.pos); const E = P.clone().add(new T.Vector3(7, 2.2, 7)); game.cameraOverride = (dt, c) => { c.position.copy(E); c.lookAt(P.x, P.y + 0.8, P.z); return true; }; return 1; })()`,
    wait: 3,
    shot: 'humvee_convoy.png',
  },
];
