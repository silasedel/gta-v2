// The floor safe in Nico's bedroom (r8, user Nov 21): where the hatch, the pit and the safe sit, in the house frame B
// (r4/plan4.js). Shared by the parts that cut around it: r8_10_house.js (a hole in the plywood subfloor) and
// r8_70_interior.js (the plank hatch, the poured pit and the safe; src/world/props/floorSafe.js runs it).
//
// The pit sits between two floor joists (r8_10_house.js: joists along Z at x = -7.84 + k * 0.406, 45 mm thick), so no
// joist is cut: the bay between k = 10 and k = 11 is 0.361 m clear and the safe, laid on its back, is 0.30 m across that
// way (its height) and 0.42 m along the joists (its width). That bay is the free floor by the hall wall between the
// sisal rug (its edge is 1 cm past the hatch) and the shoe shelf (src/world/interiors/homeShoes.v2.js). Concrete is poured around it from joist face to joist face,
// flush with the top of the subfloor, and hangs below the joists as a small cast box (seen from under the house).
// The hatch is four floor-plank rows (the 0.142 m plank grid from the bedroom's NW wall) cut square over the pit.
import { P4 } from './plan4.js';

const JOIST_X0 = -7.84; // first joist line (P4.walk.x0 - P4.post / 2 + 0.03)
const JOIST_OC = 0.406;
const JOIST_T = 0.045;
const ROW = 0.142; // interior plank pitch (r8_70_interior.js floor loop)

export function safePit() {
  const F = P4.F;
  const ja = JOIST_X0 + 10 * JOIST_OC + JOIST_T / 2; // the bay's joist faces
  const jb = JOIST_X0 + 11 * JOIST_OC - JOIST_T / 2;
  const cx = (ja + jb) / 2;
  const rowZ0 = P4.body.z0 + P4.wallT; // the plank grid starts at the bedroom's NW wall lining
  const k0 = 12; // first hatch row (4 rows: k0 .. k0 + 3)
  const hz0 = rowZ0 + k0 * ROW;
  const hz1 = rowZ0 + (k0 + 4) * ROW;
  const cz = (hz0 + hz1) / 2;
  const safeW = 0.42; // along Z
  const safeH = 0.297; // along X (the safe's height, it lies on its back)
  const conc = 0.04; // concrete at the safe's two ends
  return {
    F,
    cx,
    cz,
    // the hole in the subfloor and the concrete pour (joist face to joist face, 1 mm clear)
    pit: {
      x0: ja + 0.001,
      x1: jb - 0.001,
      z0: cz - safeW / 2 - conc,
      z1: cz + safeW / 2 + conc,
      top: F - 0.017, // concrete top = the subfloor's top face, 1 mm down
      bottom: F - 0.36,
    },
    // the plank hatch (4 rows, 0.54 m across the joists; its ends rest on the two joists; the NW end stops short of the rug)
    hatch: {
      x0: cx - 0.253,
      x1: cx + 0.287,
      z0: hz0,
      z1: hz1,
      rows: [k0, k0 + 3],
      row: ROW,
      rowZ0,
    },
    safe: { w: safeW, h: safeH, top: F - 0.017 },
    // the joist lines on either side (for the blocking at the pit's ends)
    joists: [ja - JOIST_T / 2, jb + JOIST_T / 2],
  };
}
