// Car security by age and value (plan §6c, §6d): older and cheaper cars have none, mid-range cars have an alarm that
// goes off when they are broken into (horn warble, flashing lights, people nearby turn and some call it in), expensive
// cars also carry a tracker. A tracked car that the player takes adds a wanted star after TRACKER_S seconds unless the
// tracker is pulled at a garage (the home garage, garage.js). Tiers are fixed per car (model year, price, wear).
//   security.tierOf(v) -> 'none' | 'alarm' | 'tracker'
//   security.trackerLive(v) -> seconds left, or null
//   security.disableTracker(v)
import { carPos, distXZ, isCar, notify, now, playerCar } from './common.js';

const ALARM_S = 22; // how long an alarm sounds
const TRACKER_S = 75; // seconds of driving before the tracker brings the police
const ALARM_PRICE = 26000; // at or above (and newer than OLD_YEAR): alarm
const TRACKER_PRICE = 85000; // at or above: alarm + tracker
const OLD_YEAR = 2000;

export function tierOf(v) {
  if (!v) return 'none';
  if (v._secTier) return v._secTier;
  const m = v.model || {};
  const year = Number(m.year) || 2012;
  const price = Number(m.price) || 30000;
  let tier = 'none';
  if (v.police || v.svcRole || v.playerOwned || v.derelict || v.old)
    tier = 'none';
  else if (year < OLD_YEAR) tier = 'none';
  else if (price >= TRACKER_PRICE) tier = 'tracker';
  else if (price >= ALARM_PRICE) tier = 'alarm';
  v._secTier = tier;
  return tier;
}

export function createSecurity(game, own) {
  const alarms = new Map(); // vehicle -> { t, pulse }
  const trackers = new Map(); // vehicle -> { left, pinged }
  let actx = null;
  let chipWas = false;

  // the classic two-tone car alarm warble, louder near the car (WebAudio, no file)
  function alarmBeep(v) {
    if (game.muted || /[?&]mute=1\b/.test(location.search)) return;
    const pp = game.player?.position;
    const t = carPos(v);
    if (!pp || !t) return;
    const d = distXZ(pp, t);
    const vol = Math.max(0, 0.16 * (1 - d / 120));
    if (vol <= 0.004) return;
    try {
      actx ||= new (window.AudioContext || window.webkitAudioContext)();
      const t0 = actx.currentTime;
      const o = actx.createOscillator();
      const g = actx.createGain();
      o.type = 'square';
      o.frequency.setValueAtTime(880, t0);
      o.frequency.linearRampToValueAtTime(1320, t0 + 0.22);
      o.frequency.linearRampToValueAtTime(880, t0 + 0.44);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(vol, t0 + 0.03);
      g.gain.setValueAtTime(vol, t0 + 0.4);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.46);
      const f = actx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 2600;
      o.connect(g);
      g.connect(f);
      f.connect(actx.destination);
      o.start(t0);
      o.stop(t0 + 0.5);
    } catch (e) {
      /* no audio */
    }
  }

  function startAlarm(v) {
    if (alarms.has(v)) return;
    alarms.set(v, { t: ALARM_S, pulse: 0, called: false });
    v.alarmOn = true;
    notify(game, 'The car alarm went off.', 2200);
    game.emit?.('vehicle:alarm', { vehicle: v, on: true });
  }
  function stopAlarm(v) {
    if (!alarms.has(v)) return;
    alarms.delete(v);
    v.alarmOn = false;
    game.emit?.('vehicle:alarm', { vehicle: v, on: false });
  }

  function armTracker(v) {
    if (trackers.has(v) || v.trackerOff) return;
    trackers.set(v, { left: TRACKER_S, pinged: false });
    notify(
      game,
      'This car has a GPS tracker. Lose it at your garage before the police get the ping.',
      4200,
    );
  }
  function disableTracker(v) {
    const had = trackers.has(v) && !trackers.get(v).pinged;
    trackers.delete(v);
    v.trackerOff = true;
    if (had) notify(game, 'Tracker pulled. The car is off the grid.', 2600);
    return had;
  }

  // A locked car broken into: the vehicle core's own break-in runs first (glass, crime report), this adds the alarm.
  // An unlocked car or a carjacking: no alarm, but a tracker still arms once the player drives off in it.
  function onEnter(e) {
    const v = e?.vehicle;
    if (!isCar(v) || v.playerOwned || v.ownedId) return;
    const tier = tierOf(v);
    if (tier === 'none') return;
    // the core's listener ran first: it set breakingIn and unlocks the car 1.2 s later
    if (v.locked) startAlarm(v);
    if (tier === 'tracker') v._trackerPending = true;
  }

  // expensive cars are always locked when parked: a tracker car is never one you just open
  function onSpawned(e) {
    const v = e?.vehicle;
    if (!isCar(v) || v.ai || v.playerOwned) return;
    if (tierOf(v) === 'tracker') v.locked = true;
  }

  function alarmTick(v, a, dt) {
    if (v.disposed || v.alive === false) {
      alarms.delete(v);
      return;
    }
    a.t -= dt;
    // a running engine started by the owner's key would silence it; a hotwired car keeps blaring until it times out
    if (a.t <= 0) {
      stopAlarm(v);
      return;
    }
    a.pulse -= dt;
    if (a.pulse <= 0) {
      a.pulse = 0.5;
      alarmBeep(v);
    }
    // flashing lights: the vehicle core set the lamps this frame already; this updater runs after it and overrides
    const lm = v.car?.lightMats;
    if (lm) {
      const on = (now(game) * 2) % 1 < 0.5 ? 1 : 0;
      lm.blinkL.emissiveIntensity = on * 7;
      lm.blinkR.emissiveIntensity = on * 7;
      if (lm.head) lm.head.emissiveIntensity = on ? 6 : 0.05;
      if (lm.lens) lm.lens.emissiveIntensity = on ? 9 : 0;
    }
    // people nearby turn to look (the honk reaction); after a few seconds someone may call it in
    a.react = (a.react || 0) - dt;
    if (a.react <= 0) {
      a.react = 2.5;
      const p = carPos(v);
      game.emit?.('honk', { position: { x: p.x, y: p.y, z: p.z } });
    }
    if (!a.called && ALARM_S - a.t > 4) {
      a.called = true;
      const p = carPos(v);
      game.emit?.('crime', {
        type: 'vehicle_theft',
        position: game.player.position.clone(),
        severity: 1,
        alarm: { x: p.x, z: p.z },
      });
    }
  }

  function trackerTick(v, k, dt) {
    if (v.disposed || v.alive === false || v.trackerOff) {
      trackers.delete(v);
      return;
    }
    if (k.pinged) return;
    // counts while the player is in it or it moves (a tracked car parked and left is the owner's problem)
    if (playerCar(game) === v || Math.abs(v.speed || 0) > 1) k.left -= dt;
    if (k.left > 0) return;
    k.pinged = true;
    v.reportedStolen = true;
    const p = carPos(v);
    const W = game.wanted;
    if (W && playerCar(game) === v) W.add?.(1, { x: p.x, y: p.y, z: p.z });
    notify(game, 'Tracker ping: the police know where the car is.', 3600);
    game.emit?.('vehicle:trackerPing', {
      vehicle: v,
      position: { x: p.x, z: p.z },
    });
  }

  function update(dt) {
    for (const [v, a] of alarms) alarmTick(v, a, dt);
    const car = playerCar(game);
    if (car && car._trackerPending && car.engineOn) {
      car._trackerPending = false;
      armTracker(car);
    }
    for (const [v, k] of trackers) trackerTick(v, k, dt);
    // countdown chip while driving a tracked car
    const k = car && trackers.get(car);
    if (k && !k.pinged) {
      const s = Math.max(0, Math.ceil(k.left));
      const txt = `Tracker ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
      own.chipTop.show('tracker', txt, { color: '#ff6a5a', blink: s <= 15 });
      chipWas = true;
    } else if (chipWas) {
      own.chipTop.hide('tracker');
      chipWas = false;
    }
  }

  game.on?.('enterVehicle', onEnter);
  game.on?.('vehicle:spawned', onSpawned);
  // cars already parked before this module loaded
  for (const v of game.vehicles?.list || []) onSpawned({ vehicle: v });

  return {
    tierOf,
    update,
    startAlarm,
    stopAlarm,
    disableTracker,
    armTracker,
    alarms,
    trackers,
    trackerLive: (v) => {
      const k = trackers.get(v);
      return k && !k.pinged ? k.left : null;
    },
    TRACKER_S,
    ALARM_S,
  };
}
