// Police radio chatter (sfx Nov 20 pass): the dispatch scanner heard inside a police car the player drives, and from
// a police car parked or idling close by. Very low, band-limited (the recording is already cut to 350-3200 Hz with
// the squelch closed between transmissions) and intermittent: the set talks for a while, then stays quiet, with a
// key-up click (radio_click) whenever it comes back. Three long variants (vehicles: police_radio), each a seamless
// loop that starts at a random point.
//
//   const radio = createPoliceRadio(api); radio.update(dt, t, playerVehicle, muted)

const NEAR = 11; // m: a police car this close is heard on foot
const ON = [14, 32]; // s of chatter
const OFF = [9, 26]; // s of silence
// scene levels (linear, before the bus), tuned with offline renders: about 14 dB under the idling engine inside,
// a murmur through the window outside
const IN_CAR = 0.16;
const OUTSIDE = 0.24;

const rnd = (a, b) => a + Math.random() * (b - a);

export function isPoliceCar(v) {
  if (!v) return false;
  return (
    v.police === true || v.typeKey === 'police' || v.model?.class === 'police'
  );
}

export function createPoliceRadio(A) {
  const { game } = A;
  let cur = null; // { v, src, g, lp, pan, inside }
  let talking = false;
  let phaseT = rnd(2, 6);
  let scanT = 0;
  let near = null;

  const ctx = () => A.ctx;

  function nearestPolice() {
    const cam = game.camera?.position;
    if (!cam) return null;
    let best = null;
    let bd = NEAR;
    for (const v of game.vehicles?.list || []) {
      if (!isPoliceCar(v) || v.destroyed || v.wrecked) continue;
      const p = v.mesh?.position;
      if (!p) continue;
      const d = cam.distanceTo(p);
      if (d < bd) {
        bd = d;
        best = v;
      }
    }
    return best;
  }

  function stop(fadeS = 0.4) {
    if (!cur) return;
    const x = cur;
    cur = null;
    x.g.gain.setTargetAtTime(0, ctx().currentTime, fadeS / 3);
    setTimeout(
      () => {
        try {
          x.src.stop();
          x.g.disconnect();
        } catch (e) {
          /* already gone */
        }
      },
      fadeS * 1000 + 300,
    );
  }

  function begin(v, inside) {
    const c = ctx();
    const x = A.getVar('vehicles', 'police_radio');
    if (!x) return;
    const src = c.createBufferSource();
    src.buffer = x.buf;
    src.loop = true;
    // through the closed car from outside: duller
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = inside ? 3400 : 2200;
    const g = c.createGain();
    g.gain.value = 0;
    src.connect(lp).connect(g);
    let pan = null;
    if (inside) g.connect(A.carBus._fx);
    else {
      pan = A.panner(1.6, 1.6, 30);
      g.connect(pan).connect(A.vehBus);
    }
    src.start(c.currentTime, Math.random() * x.buf.duration);
    cur = {
      v,
      src,
      g,
      lp,
      pan,
      inside,
      k: (x.e.gain ?? 1) * (x.e.norm?.[x.i] ?? 1),
    };
  }

  // the key-up click on its own path (the chatter gain is still opening)
  function click(level) {
    const d = ctx().createGain();
    d.gain.value = level;
    d.connect(cur.pan || A.carBus._fx);
    A.real(d, ctx().currentTime + 0.01, 'vehicles', 'radio_click', {
      rate: rnd(0.95, 1.05),
    });
  }

  function update(dt, t, pc, muted) {
    if (!ctx()) return;
    scanT -= dt;
    if (scanT <= 0) {
      scanT = 0.5;
      near = isPoliceCar(pc) ? null : nearestPolice();
    }
    const inside = isPoliceCar(pc);
    const v = inside ? pc : near;
    if (!v || muted) {
      stop();
      return;
    }
    if (cur && (cur.v !== v || cur.inside !== inside)) stop(0.2);
    if (!cur) {
      begin(v, inside);
      if (!cur) return;
      talking = false;
      phaseT = rnd(1.5, 4);
    }
    // the set talks, then goes quiet
    phaseT -= dt;
    if (phaseT <= 0) {
      talking = !talking;
      phaseT = talking ? rnd(ON[0], ON[1]) : rnd(OFF[0], OFF[1]);
      if (talking) click((inside ? IN_CAR : OUTSIDE) * 0.8);
    }
    const level = (inside ? IN_CAR : OUTSIDE) * cur.k * (talking ? 1 : 0);
    cur.g.gain.setTargetAtTime(level, t, talking ? 0.05 : 0.25);
    if (cur.pan) {
      const p = v.mesh.position;
      A.setPos(cur.pan, { x: p.x, y: p.y + 1.1, z: p.z });
    }
  }

  return { update };
}
