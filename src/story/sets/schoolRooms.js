// The two rooms of "Hall Pass" (story3.school) you go inside: the abandoned classroom at the back of the west wing (the
// user's "Classroom 2", the way in through its broken window) and room 114 in the east wing (the user's furnished
// "Classroom 1", where the flash drive is). Both are the library rooms as they come, on a mission set that floats over
// the open Gulf like the casino floor and the jewelry store (setKit.js + floatRoom.js); the doors and windows in
// between lead out onto the real school on its lot (schoolExterior.js), through a short fade.
//
//   const R = await openSchoolRooms(ctx)    built on ctx (disposed on pass / fail / quit)
//   R.spot('abandonedIn') -> world { x, y, z, heading }      R.inside() -> 'abandoned' | 'classroom' | null
//
// Set frame: x east, z south, floor y = 0. The abandoned room is centered at x -15, the classroom at x +15 (each
// model's own origin is its footprint center on the floor).
import { createSet } from './setKit.js';
import { floatRoom } from './floatRoom.js';

const SITE = { x: -6900, y: 360, z: 3000 };
const HOUR = 23.4;
const AB = -15; // the abandoned room's center (set x)
const CL = 15; // room 114's center

// Spots in set meters (heading 0 faces +z)
const SPOTS = {
  // in through the middle of the three back windows (the room's north wall, z -3.3)
  abandonedIn: { x: AB - 0.3, z: -2.3, heading: 0 },
  abandonedWindow: { x: AB - 0.3, z: -2.75, heading: Math.PI },
  // the blue door to the corridor, in the corner by the courtyard side
  abandonedDoor: { x: AB + 3.0, z: 2.35, heading: 0 },
  abandonedFromDoor: { x: AB + 2.6, z: 1.6, heading: Math.PI },
  // room 114: in by the door in the corridor wall, the tall filing cabinet in the far corner under the windows
  classroomIn: { x: CL + 2.9, z: 2.6, heading: Math.PI },
  classroomDoor: { x: CL + 2.9, z: 3.15, heading: 0 },
  cabinet: { x: CL + 2.75, z: -2.9, heading: Math.PI / 2 },
};

// Invisible walls and the floor round each room (the models carry no colliders); `w` = room inner box
function walls(S, cx, w) {
  const t = 0.3;
  const h = 3.4;
  S.solid(cx + w.x0 - 0.5, -0.5, w.z0 - 0.5, cx + w.x1 + 0.5, 0, w.z1 + 0.5);
  S.solid(cx + w.x0 - t, 0, w.z0 - t, cx + w.x0, h, w.z1 + t);
  S.solid(cx + w.x1, 0, w.z0 - t, cx + w.x1 + t, h, w.z1 + t);
  S.solid(cx + w.x0, 0, w.z0 - t, cx + w.x1, h, w.z0);
  S.solid(cx + w.x0, 0, w.z1, cx + w.x1, h, w.z1 + t);
}

function build(game) {
  const S = createSet(game, { ...SITE, name: 'school-rooms' });
  S.model('school/classroom_abandoned', AB, 0, 0, 0);
  S.model('school/classroom', CL, 0, 0, 0);
  walls(S, AB, { x0: -5.0, x1: 3.8, z0: -3.25, z1: 2.9 });
  walls(S, CL, { x0: -4.55, x1: 4.45, z0: -3.85, z1: 3.6 });
  // the teacher's desk and the cabinet run of room 114 are solid (you walk round them, not through)
  S.solid(CL - 3.9, 0, -3.85, CL + 3.9, 0.9, -3.2);
  // night: moonlight through the windows (cool, from the window walls), the corridor's sodium light under the doors,
  // an EXIT sign's red in the classroom
  S.light(AB - 0.3, 2.2, -2.2, 0x8fa6d8, 5, 9);
  S.light(AB + 2.8, 1.2, 2.2, 0xffb36a, 2.2, 5);
  S.light(CL, 2.4, -2.6, 0x9db2e0, 6, 10);
  S.light(CL + 2.9, 2.3, 3.1, 0xff3a2a, 1.6, 4);
  S.light(CL - 2.0, 2.6, 1.0, 0x8aa0cc, 2.5, 7);
  S.build();
  return S;
}

// one set at a time: a mission started again while the last attempt's cleanup is still pending (its fail screen up)
// must not stack two indoor looks on the environment
let current = null;

export async function openSchoolRooms(ctx) {
  const game = ctx.game;
  current?.();
  const S = build(game);
  const env = floatRoom(game, {
    site: SITE,
    box: { x0: -22, x1: 22, z0: -8, z1: 8 },
    name: 'Edgewater Senior High',
    hour: HOUR,
    mood: { hemi: 0.05, envIntensity: 0.18, exposure: 1.45 },
  });
  env.start();
  let open = true;
  const close = () => {
    if (!open) return;
    open = false;
    env.stop();
    S.dispose();
    if (current === close) current = null;
  };
  current = close;
  ctx.track(S, close);
  await S.ready(12000);
  const at = (x, z, heading = 0) => ({
    x: SITE.x + x,
    y: SITE.y,
    z: SITE.z + z,
    heading,
  });
  return {
    root: S.root,
    site: SITE,
    at,
    spot(name) {
      const s = SPOTS[name];
      return at(s.x, s.z, s.heading);
    },
    // which room the player stands in, if any
    inside() {
      const p = game.player?.position;
      if (!p || Math.abs(p.y - SITE.y) > 6) return null;
      const lx = p.x - SITE.x;
      const lz = p.z - SITE.z;
      if (Math.abs(lz) > 7) return null;
      if (Math.abs(lx - AB) < 7) return 'abandoned';
      if (Math.abs(lx - CL) < 7) return 'classroom';
      return null;
    },
  };
}
