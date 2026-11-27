#!/usr/bin/env node
// Story 5 helper: checks the race courses on the live map. For each course in lib/story5Race.js COURSES: every gate
// and the water along each leg (city.isWater and shoals in city.seabed every 8 m, and 12 m to each side), the start grid slots, and the ground
// at the marker. Also prints an ASCII water map of a box (--box x0,x1,z0,z1,step).
//   node tools/v2/story/story5_water.mjs [--box -2000,-1500,-1300,-600,20] [--port 5207]
import { withBrowser, GAME_READY } from '../browser.mjs';

const args = process.argv.slice(2);
const opt = (k, d) => {
  const i = args.indexOf('--' + k);
  return i >= 0 ? args[i + 1] : d;
};
const PORT = opt('port', '5207');
const BOX = opt('box', null);

await withBrowser({ width: 800, height: 600, maxSeconds: 400 }, async (b) => {
  await b.goto(`http://127.0.0.1:${PORT}/?mute=1&intro=0`);
  await b.waitFor(GAME_READY, 600);
  const out = await b.eval(`(async () => {
    const lines = [];
    const W = (x, z) => game.city.isWater(x, z);
    // the boat system floors the bed at max(ground, city.seabed): a shoal under ~1.2 m grounds a hull
    const shallow = (x, z) => {
      const g = game.city.groundHeightAt(x, z);
      const sb = game.city.seabed?.heightAt?.(x, z);
      const bed = Number.isFinite(sb) ? Math.max(g, sb) : g;
      return bed > (game.city.seaLevel ?? -0.12) - 1.2;
    };
    const { COURSES, courseGrid } = await import('/src/story/missions/lib/story5Race.js');
    for (const [id, c] of Object.entries(COURSES)) {
      const m = typeof c.marker === 'function' ? c.marker(game) : c.marker;
      lines.push('== ' + id + ' marker ' + Math.round(m.x) + ',' + Math.round(m.z) + ' water ' + W(m.x, m.z) +
        ' y ' + game.city.groundHeightAt(m.x, m.z).toFixed(2));
      // the drawn seabed streams around the camera: stand at the course's middle first
      const st0 = c.start(game);
      const mid = c.gates(game)[Math.floor(c.gates(game).length / 2)];
      game.teleport((st0.x + mid.x) / 2, null, (st0.z + mid.z) / 2, 0);
      await new Promise((r) => setTimeout(r, 7000));
      const pts = c.gates(game);
      const bad = [];
      let len = 0;
      for (let i = 0; i < pts.length; i++) {
        const a = i ? pts[i - 1] : c.start(game);
        const p = pts[i];
        const L = Math.hypot(p.x - a.x, p.z - a.z);
        len += L;
        const nx = (p.z - a.z) / L, nz = -(p.x - a.x) / L;
        for (let s = 0; s <= L; s += 8) {
          const x = a.x + ((p.x - a.x) * s) / L, z = a.z + ((p.z - a.z) * s) / L;
          for (const k of [0, -12, 12]) {
            if (!W(x + nx * k, z + nz * k) || shallow(x + nx * k, z + nz * k)) { bad.push('leg ' + i + ' @' + Math.round(s) + ' side ' + k + ' (' + Math.round(x) + ',' + Math.round(z) + ')'); break; }
          }
        }
      }
      lines.push('  length ' + Math.round(len) + ' m, gates ' + pts.length + ', dry samples ' + bad.length);
      for (const s of bad.slice(0, 14)) lines.push('   ' + s);
      const grid = courseGrid(game, c, 5);
      lines.push('  grid ' + grid.map((g) => (W(g.x, g.z) ? '~' : '#') + Math.round(g.x) + ',' + Math.round(g.z)).join(' '));
    }
    const box = ${JSON.stringify(BOX)};
    if (box) {
      const [x0, x1, z0, z1, st] = box.split(',').map(Number);
      lines.push('== box x ' + x0 + '..' + x1 + ' step ' + st);
      for (let z = z0; z <= z1; z += st) {
        let s = '';
        for (let x = x0; x <= x1; x += st) s += W(x, z) ? '~' : '#';
        lines.push(String(z).padStart(6) + ' ' + s);
      }
    }
    const gg = game.everglades?.parts?.camps?.sites?.find((s) => s.id === 'gator_gus');
    lines.push('gator_gus live ' + JSON.stringify(gg && { x: gg.x, z: gg.z, heading: gg.heading, dW: gg.dW }));
    return lines.join('\\n');
  })()`);
  console.log(out);
});
