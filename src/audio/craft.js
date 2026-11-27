// Boats and aircraft engine sound (sfx Nov 20 pass). Cars keep their engine voices in src/core/audio.js; boats and
// aircraft used to borrow a car voice (a V6 for every boat, a synthesized whine for the fighters) and the autopiloted
// planes (the drop plane, the seaplane script) had none. Here each gets real recordings from the vehicles bank:
//   - outboard boats and jet skis: outboard_low (motor and water from on board) and outboard_high (a small boat motor
//     at speed), crossfaded and pitched by rpm / throttle;
//   - prop planes and the floatplane: prop_cruise, pitched and opened up by rpm; prop_start when the engine starts;
//   - fighters: jet_idle (turbine whine), jet_mid (roar), jet_high (full power), crossfaded by rpm; jet_start
//     (spool, light-off) and jet_stop (spool down) when the engine starts or stops.
// AI and autopiloted craft are positional (distance rolloff, a low-pass that closes with distance, Doppler from the
// craft's and the camera's speed). The player's craft plays through the car bus like the player's car.
// Ambient: near the air base a fighter now and then takes off or flies over (jet_takeoff, jet_flyby), as a moving
// positional source.
//
//   const craft = createCraftAudio(api); craft.handles(v); craft.update(dt, t, playerVehicle, muted)

// what kind of craft voice a vehicle gets (null = a car, or a helicopter with its own rotor sound)
export function craftKind(v) {
  if (!v) return null;
  const m = v.model || {};
  if (v.spec?.air) {
    if (m.class === 'jet') return 'jet';
    if (/heli/.test(m.class || '')) return null;
    return 'prop';
  }
  if (m.class === 'boat') {
    if (m.engine === 'airboat') return null; // car V8 voice + its own fan layer (src/vehicles/boats/airboat.js)
    return m.engine === 'jetski' ? 'jetski' : 'outboard';
  }
  return null;
}

// layer sets: [bank key, rpm fraction where it is loudest, playback rate at r = 0 and r = 1]
const SETS = {
  outboard: [
    ['outboard_low', 0.0, 0.72, 1.25],
    ['outboard_high', 0.75, 0.78, 1.18],
  ],
  jetski: [
    ['outboard_low', 0.0, 0.85, 1.35],
    ['outboard_high', 0.7, 0.95, 1.42],
  ],
  prop: [['prop_cruise', 0.6, 0.55, 1.08]],
  jet: [
    ['jet_idle', 0.0, 0.92, 1.12],
    ['jet_mid', 0.5, 0.9, 1.08],
    ['jet_high', 1.0, 0.94, 1.06],
  ],
};
// scene level of each kind (linear, before the bus), tuned with offline renders (src/audio/mixtest.html)
const LEVEL = { outboard: 0.42, jetski: 0.38, prop: 0.5, jet: 0.55 };
// how far each kind is heard (m) and its panner reference distance (full level inside it). Aircraft are far louder
// sources than cars: with a 14 m reference the drop plane passing 60 m overhead rendered 8 dB under the sea bed
// (mixtest 'drop'); at 40 m it clears the bed by a few dB, as a low single-engine plane does
const RANGE = { outboard: 160, jetski: 140, prop: 1600, jet: 2400 };
const REF = { outboard: 6, jetski: 5, prop: 40, jet: 70 };
const MAX_AI = 3;

const clamp01 = (x) => Math.max(0, Math.min(1, x));
const rnd = (a, b) => a + Math.random() * (b - a);

export function createCraftAudio(A) {
  const { game } = A;
  const voices = new Map(); // vehicle -> voice
  const running = new WeakMap(); // aircraft -> engine running last frame (start / stop one-shots)
  let pool = [];
  let poolT = 0;
  let ambT = 40;

  const ctx = () => A.ctx;

  // 0..1 engine speed and load of a craft
  function engineOf(v, kind) {
    const m = v.model || {};
    if (kind === 'prop' || kind === 'jet') {
      const S = v.S;
      const on = (S?.rpm ?? (v.rpm > 0 ? 1 : 0)) > 0.05;
      // S.rpm: 0 off, ~0.28 idle, 1 full; v.rpm is the gauge
      const r = S
        ? clamp01((S.rpm - 0.28) / 0.72)
        : clamp01(((v.rpm || 0) - 700) / 2000);
      return {
        on,
        r,
        load: clamp01(v.load ?? v.throttle ?? 0),
        spool: S ? clamp01(S.rpm / 0.28) : 1,
      };
    }
    const idle = m.idleRpm || 700;
    const max = m.maxRpm || 5500;
    const r = clamp01(((v.rpm || idle) - idle) / Math.max(1, max - idle));
    return {
      on: v.engineOn !== false && !v.disabled,
      r,
      load: clamp01(v.load ?? 0),
      spool: 1,
    };
  }

  function isAir(kind) {
    return kind === 'prop' || kind === 'jet';
  }

  // the bank's decoded loops for a kind, or null while loading
  function layersFor(kind) {
    const out = [];
    for (const [key, at, r0, r1] of SETS[kind]) {
      const x = A.getVar('vehicles', key);
      if (!x) return null;
      out.push({
        buf: x.buf,
        k: (x.e.gain ?? 1) * (x.e.norm?.[x.i] ?? 1),
        at,
        r0,
        r1,
      });
    }
    return out;
  }

  function makeVoice(v, kind, isPlayer) {
    const c = ctx();
    const L = layersFor(kind);
    if (!L) return null;
    const sum = c.createGain();
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 3000;
    lp.Q.value = 0.5;
    const out = c.createGain();
    out.gain.value = 0;
    sum.connect(lp).connect(out);
    let pan = null;
    if (isPlayer) out.connect(A.carBus._engine);
    else {
      pan = A.panner(REF[kind], 1.15, RANGE[kind] * 1.5);
      out.connect(pan).connect(A.vehBus);
    }
    const layers = L.map((l) => {
      const s = c.createBufferSource();
      s.buffer = l.buf;
      s.loop = true;
      const g = c.createGain();
      g.gain.value = 0;
      s.connect(g).connect(sum);
      s.start(c.currentTime, Math.random() * l.buf.duration);
      return { ...l, s, g };
    });
    return {
      v,
      kind,
      isPlayer,
      sum,
      lp,
      out,
      pan,
      layers,
      quietT: 0,
      dead: false,
    };
  }

  function killVoice(x, fadeS = 0.25) {
    if (x.dead) return;
    x.dead = true;
    const c = ctx();
    x.out.gain.setTargetAtTime(0, c.currentTime, fadeS / 3);
    setTimeout(
      () => {
        try {
          for (const l of x.layers) l.s.stop();
          x.out.disconnect();
        } catch (e) {
          /* already gone */
        }
      },
      fadeS * 1000 + 400,
    );
  }

  // Doppler ratio along the camera -> craft line (clamped like the car voices)
  function doppler(v) {
    const cam = game.camera?.position;
    const p = v.mesh?.position || v.position;
    const vel = v.velocity || v.body?.linvel?.();
    if (!cam || !p || !vel) return 1;
    const dx = p.x - cam.x;
    const dy = p.y - cam.y;
    const dz = p.z - cam.z;
    const d = Math.hypot(dx, dy, dz) || 1;
    const vs = (vel.x * dx + vel.y * dy + vel.z * dz) / d;
    const cv = A.camVel;
    const vl = (cv.x * dx + cv.y * dy + cv.z * dz) / d;
    return Math.max(0.7, Math.min(1.35, (343 + vl) / (343 + vs)));
  }

  function updateVoice(x, dt, t) {
    const v = x.v;
    const e = engineOf(v, x.kind);
    const dop = x.isPlayer ? 1 : doppler(v);
    // equal-power weights around each layer's centre
    const n = x.layers.length;
    for (let i = 0; i < n; i++) {
      const l = x.layers[i];
      let w = 1;
      if (n > 1) {
        const prev = x.layers[i - 1]?.at;
        const next = x.layers[i + 1]?.at;
        if (e.r <= l.at)
          w = prev === undefined ? 1 : clamp01((e.r - prev) / (l.at - prev));
        else w = next === undefined ? 1 : clamp01((next - e.r) / (next - l.at));
        w = Math.sin((w * Math.PI) / 2);
      }
      l.g.gain.setTargetAtTime(w * l.k, t, 0.08);
      const rate = (l.r0 + (l.r1 - l.r0) * e.r) * dop;
      l.s.playbackRate.setTargetAtTime(
        Math.max(0.4, Math.min(2.2, rate)),
        t,
        0.06,
      );
    }
    // brightness opens with rpm and load; far craft lose their top end (air absorption)
    let lpHz = 1400 + 9000 * (0.3 + 0.7 * e.r) * (0.6 + 0.4 * e.load);
    let dist = 0;
    const p = v.mesh?.position || v.position;
    if (!x.isPlayer && p && game.camera) {
      dist = game.camera.position.distanceTo(p);
      lpHz *= Math.max(0.12, Math.exp(-dist / (RANGE[x.kind] * 0.6)));
      A.setPos(x.pan, { x: p.x, y: p.y + 0.6, z: p.z });
    }
    x.lp.frequency.setTargetAtTime(
      Math.max(350, Math.min(16000, lpHz)),
      t,
      0.08,
    );
    // a jet / prop that just started: the loops come up under the start one-shot (light-off first)
    const startK = x.startAt ? clamp01((t - x.startAt - 2.2) / 2.5) : 1;
    const level =
      LEVEL[x.kind] *
      (0.55 + 0.45 * e.load) *
      (0.75 + 0.25 * e.r) *
      (e.on ? e.spool * startK : 0) *
      (x.isPlayer ? 1 : 0.8);
    x.out.gain.setTargetAtTime(level, t, e.on ? 0.12 : 0.6);
  }

  // start / stop one-shots for aircraft (cars and boats use the engineStart / engineStop events)
  function airOneShots(v, kind, t) {
    const e = engineOf(v, kind);
    const was = running.get(v);
    running.set(v, e.on);
    if (was === undefined || was === e.on) return;
    const cam = game.camera?.position;
    const p = v.mesh?.position || v.position;
    if (!cam || !p || cam.distanceTo(p) > 500) return;
    const key = e.on ? `${kind}_start` : kind === 'jet' ? 'jet_stop' : null;
    if (!key || !A.hasKey('vehicles', key)) return;
    const isP = v === game.player?.state?.vehicle;
    let dst;
    if (isP) {
      dst = ctx().createGain();
      dst.gain.value = 0.9;
      dst.connect(A.carBus._fx);
    } else {
      dst = A.out({
        position: { x: p.x, y: p.y + 0.6, z: p.z },
        volume: 0.9,
        ref: REF[kind],
        bus: A.vehBus,
      });
    }
    A.real(dst, t + 0.02, 'vehicles', key, { rate: rnd(0.97, 1.03) });
    const x = voices.get(v);
    if (x && e.on) x.startAt = t;
  }

  // ---------- ambient: fighters over the air base ----------
  function baseCenter() {
    const ap = game.airport?.list?.find?.((a) => a.military);
    if (ap && Number.isFinite(ap.cx)) return { x: ap.cx, z: ap.cz };
    return null;
  }

  // a recorded pass played from a source that moves across the sky (the recording carries its own Doppler)
  function movingOneShot(key, from, to, dur, gain) {
    const c = ctx();
    const vx = A.getVar('ambience', key);
    if (!vx) return;
    const src = c.createBufferSource();
    src.buffer = vx.buf;
    src.playbackRate.value = rnd(0.95, 1.04);
    const g = c.createGain();
    g.gain.value = gain * (vx.e.gain ?? 1) * (vx.e.norm?.[vx.i] ?? 1);
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 9000;
    const pan = A.panner(60, 1.0, 6000);
    src.connect(g).connect(lp).connect(pan).connect(A.ambBus);
    const t0 = c.currentTime + 0.05;
    const steps = Math.ceil(dur / 0.25);
    for (let i = 0; i <= steps; i++) {
      const k = i / steps;
      const tt = t0 + k * dur;
      if (pan.positionX) {
        pan.positionX.linearRampToValueAtTime(from.x + (to.x - from.x) * k, tt);
        pan.positionY.linearRampToValueAtTime(from.y + (to.y - from.y) * k, tt);
        pan.positionZ.linearRampToValueAtTime(from.z + (to.z - from.z) * k, tt);
      }
    }
    if (!pan.positionX) A.setPos(pan, from);
    src.start(t0);
  }

  function ambient(dt) {
    ambT -= dt;
    if (ambT > 0) return;
    ambT = rnd(70, 160);
    const b = baseCenter();
    const cam = game.camera?.position;
    if (!b || !cam) return;
    const d = Math.hypot(cam.x - b.x, cam.z - b.z);
    if (d > 3500) return;
    const h = game.timeOfDay ?? 12;
    if (h < 7 || h > 21) return; // the flight line is quiet at night
    A.getVar('ambience', 'jet_flyby');
    A.getVar('ambience', 'jet_takeoff');
    const ang = Math.random() * Math.PI * 2;
    const dx = Math.cos(ang);
    const dz = Math.sin(ang);
    if (Math.random() < 0.45) {
      // a takeoff roll on the field, heard from wherever the player is
      const p = {
        x: b.x + dx * rnd(150, 500),
        y: 4,
        z: b.z + dz * rnd(150, 500),
      };
      movingOneShot(
        'jet_takeoff',
        p,
        { x: p.x + dz * 900, y: 80, z: p.z - dx * 900 },
        22,
        0.9,
      );
    } else {
      // a pass over the base at a few hundred meters, about 200 m/s
      const y = rnd(180, 400);
      const off = rnd(-300, 300);
      const from = {
        x: b.x - dx * 1100 + dz * off,
        y,
        z: b.z - dz * 1100 - dx * off,
      };
      const to = {
        x: b.x + dx * 1100 + dz * off,
        y,
        z: b.z + dz * 1100 - dx * off,
      };
      movingOneShot('jet_flyby', from, to, 10, 1.0);
    }
  }

  // ---------- per frame ----------
  function refreshPool(pc) {
    const all = game.vehicles?.all?.() || [];
    const cam = game.camera?.position;
    pool = [];
    if (!cam) return;
    for (const v of all) {
      if (v === pc) continue;
      const kind = craftKind(v);
      if (!kind) continue;
      const p = v.mesh?.position || v.position;
      if (!p) continue;
      const d = cam.distanceTo(p);
      if (d > RANGE[kind]) continue;
      if (isAir(kind)) {
        if (!(v.active || v.ap || v.playerDriven)) continue;
      } else if (!(
        v.engineOn &&
        (v.chaseTarget || v.ai || v.driver || v.npcDriver)
      ))
        continue;
      pool.push([d, v, kind]);
    }
    pool.sort((a, b) => a[0] - b[0]);
    pool = pool.slice(0, MAX_AI);
    // fetch the aircraft one-shots before they are needed
    if (pool.some((x) => isAir(x[2])) || isAir(craftKind(pc))) {
      for (const k of ['prop_start', 'jet_start', 'jet_stop'])
        A.getVar('vehicles', k);
    }
  }

  function update(dt, t, pc, muted) {
    if (!ctx()) return;
    poolT -= dt;
    if (poolT <= 0) {
      poolT = 0.3;
      refreshPool(pc);
    }
    const want = new Map();
    const pk = craftKind(pc);
    if (pk && !muted) want.set(pc, pk);
    if (!muted) for (const [, v, kind] of pool) want.set(v, kind);
    for (const [v, x] of voices) {
      if (!want.has(v) || x.isPlayer !== (v === pc)) {
        killVoice(x, x.isPlayer ? 0.3 : 0.8);
        voices.delete(v);
      }
    }
    for (const [v, kind] of want) {
      if (isAir(kind)) airOneShots(v, kind, t);
      let x = voices.get(v);
      if (!x) {
        x = makeVoice(v, kind, v === pc);
        if (!x) continue;
        voices.set(v, x);
      }
      updateVoice(x, dt, t);
    }
    if (!muted) ambient(dt);
  }

  return {
    handles: (v) => !!craftKind(v),
    update,
    get count() {
      return voices.size;
    },
  };
}
