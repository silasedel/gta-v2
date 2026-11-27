// Everglades nov20: airboats out on the waterways. Up to two NPC airboats (a local at the stick) cruise the glades'
// open water around the player: they follow the channels (vehicles/boats/airboatPilot.js wander steering), throw
// their wake and fan roar like the player's boat, and can be stolen: swim or wade up, F at the boat pulls the driver
// over the side (the shared carjack flow in gameplay.js uses b.driver / b.ai / b.ejectDriver).
// Spawned 150-260 m out on water away from the camera's view, dropped past ~300 m (the boat system freezes boats
// beyond 320 m). Stolen / jacked boats leave the traffic and stay in the world like any other boat.
// ?glairboats=0 = none.
import {
  createPilot,
  seatCaptain,
  removeCaptain,
} from '../../vehicles/boats/airboatPilot.js';

const MAX = 2,
  DROP = 300;

export function createAirboats(game, G) {
  const off = /[?&]glairboats=0\b/.test(globalThis.location?.search || '');
  const list = []; // { b, pilot, born }
  const stats = { boats: 0, spawned: 0, jacked: 0 };
  let spawnT = 4;

  function spawnOne(p) {
    const B = game.boatSystem;
    if (!B?.spawn) return;
    const cam = game.camera;
    // facing of the camera: spawn behind or beside it, so boats do not pop into view
    const camH = Math.atan2(
      cam ? cam.matrixWorld.elements[8] * -1 : 0,
      cam ? cam.matrixWorld.elements[10] * -1 : 1,
    );
    for (let tries = 0; tries < 16; tries++) {
      const a = camH + Math.PI * (0.45 + Math.random() * 1.1),
        d = 150 + Math.random() * 110;
      const x = p.x + Math.sin(a) * d,
        z = p.z + Math.cos(a) * d;
      if (!G.isWater(x, z) || !G.inGlades(x, z) || G.waterRing(x, z, 12, 8) < 7)
        continue;
      let h = Math.random() * Math.PI * 2;
      for (let k = 0; k < 8; k++) {
        const hk = (k / 8) * Math.PI * 2;
        if (G.isWater(x + Math.sin(hk) * 40, z + Math.cos(hk) * 40)) {
          h = hk;
          break;
        }
      }
      let b = null;
      try {
        b = B.spawn('airboat', { x, z }, h);
      } catch (e) {
        b = null;
      }
      if (!b) return;
      b.glTraffic = true;
      const pilot = createPilot(b, {
        isWater: G.isWater,
        cruise: 8 + Math.random() * 6,
      });
      list.push({ b, pilot, captain: false, t: 0 });
      stats.spawned++;
      return;
    }
  }
  function release(e, remove) {
    const i = list.indexOf(e);
    if (i >= 0) list.splice(i, 1);
    if (remove) {
      removeCaptain(e.b);
      try {
        game.boatSystem?.remove?.(e.b);
      } catch (err) {
        /* */
      }
    }
  }
  function update(dt, cam, active, p) {
    if (off) return;
    for (let i = list.length - 1; i >= 0; i--) {
      const e = list[i],
        b = e.b;
      if (b.disposed) {
        list.splice(i, 1);
        continue;
      }
      // the player took it (jacked or found empty): it is his now
      if (b.playerDriven || b.everDriven) {
        if (b.driverHandle) removeCaptain(b);
        stats.jacked++;
        release(e, false);
        continue;
      }
      // captain on board as soon as the cast can give one (it may still be loading)
      if (!e.captain && (e.t += dt) > 0.3) {
        e.t = 0;
        if (seatCaptain(game, b)) e.captain = true;
      }
      // the captain was pulled off: the boat drifts, no more steering
      if (e.captain && !b.driver) {
        b.ai = null;
        release(e, false);
        continue;
      }
      e.pilot.update(dt);
      const tr = b.body.translation();
      if (Math.hypot(tr.x - p.x, tr.z - p.z) > DROP || !active)
        release(e, true);
    }
    stats.boats = list.length;
    if (!active) return;
    if ((spawnT -= dt) > 0) return;
    spawnT = 6 + Math.random() * 6;
    if (list.length < MAX && G.inGlades(p.x, p.z) && !game.airboatTour?.busy)
      spawnOne(p);
  }
  return { update, stats, list };
}
