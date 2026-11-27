// Fuel and EV charging (plan §6c), kept forgiving the GTA way: a full tank lasts a long drive, the HUD ring shows what is
// left, a warning comes at 15 %, and an empty car does not die: it sputters and limps at walking pace to the next pump.
// Gas stations (stations.js) have pumps: stop beside one and hold E, the tank fills over a few seconds and the bill is
// paid at the end (cash or card). Electric cars charge at the chargers in the same way (cheaper, a little slower).
//   v.fuel / v.fuelCap: liters, or kWh for an EV (v.ev); the HUD reads them, the garage saves them.
import {
  canAct,
  carPos,
  fmt$,
  help,
  isCar,
  notify,
  now,
  playerCar,
} from './common.js';

const RANGE_M = 34000; // meters on a full tank at a steady cruise (the island is ~10 x 15 km)
const EV_RANGE_M = 30000;
const LOW = 0.15;
const PUMP_RATE = 10; // liters a second (a big tank in about 9 s)
const CHARGE_RATE = 5; // kWh a second
const GAS_PER_L = 3.45 / 3.785; // the economy's $3.45 a gallon
const KWH_PRICE = 0.42;
const REACH = 4.2; // car center within this of a pump / charger spot

// tank (liters) or battery (kWh) by class
const CAP = {
  compact: 45,
  sedan: 55,
  taxi: 55,
  sports: 62,
  super: 70,
  muscle: 66,
  suv: 75,
  pickup: 90,
  van: 80,
  truck: 150,
  bus: 200,
  police: 70,
};

export function isEV(v) {
  const e = v?.model?.engine;
  return e === 'electric' || e?.engine === 'electric';
}

const hash01 = (s) => {
  let h = 2166136261;
  for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return ((h >>> 0) % 10000) / 10000;
};

// Give a car a tank the first time it matters. Nico's and garage cars start full; a car off the street has whatever its
// owner left in it (25-95 %, fixed per car).
export function ensureFuel(v) {
  if (Number.isFinite(v.fuel) && v.fuelCap > 0) return;
  v.ev = isEV(v);
  v.fuelCap = v.ev ? 75 : CAP[v.spec?.cls] || CAP[v.model?.class] || 60;
  if (Number.isFinite(v.fuel)) {
    v.fuel = Math.min(v.fuel, v.fuelCap); // restored from a save
    return;
  }
  const full = v.playerOwned || v.ownedId;
  const f = full ? 1 : 0.25 + 0.7 * hash01(v.uid || v.id || v.plate || 'car');
  v.fuel = Math.round(v.fuelCap * f * 10) / 10;
}

export function createFuel(game, own) {
  const st = {
    last: null,
    car: null,
    warned: false,
    emptyWarned: false,
    fill: null,
  };

  // An empty (or nearly empty) tank stumbles: the throttle the player asks for comes through in coughs. The wrapper is
  // put on the player's car once; it only changes anything while the tank is low.
  function wrapControls(v) {
    if (v._fuelWrapped || typeof v.setControls !== 'function') return;
    const orig = v.setControls.bind(v);
    v._fuelWrapped = true;
    v.setControls = (c) => {
      const k = sputter(v);
      if (k < 1 && c && c.throttle > 0)
        return orig({ ...c, throttle: c.throttle * k });
      return orig(c);
    };
  }
  function sputter(v) {
    if (!(v.fuelCap > 0) || !v.playerDriven) return 1;
    const f = v.fuel / v.fuelCap;
    if (f > 0.03) return 1;
    const t = now(game);
    // empty: a crawl (about a quarter throttle, cutting out every second or so); on fumes: a stumble now and then
    if (f <= 0) return (t * 1.7) % 1 < 0.7 ? 0.45 : 0.05;
    return (t * 0.9) % 1 < 0.12 ? 0.15 : 1;
  }

  function burn(v, dt) {
    const p = carPos(v);
    if (!p) return;
    const last = st.last;
    st.last = { x: p.x, z: p.z };
    if (!last || st.car !== v) {
      st.car = v;
      return;
    }
    const d = Math.hypot(p.x - last.x, p.z - last.z);
    if (!(d > 0) || d > 60) return; // teleports and respawns cost nothing
    const thr = Math.abs(v.ctrl?.throttle || 0);
    const range = v.ev ? EV_RANGE_M : RANGE_M;
    const use = d * (v.fuelCap / range) * (0.65 + 0.55 * thr);
    v.fuel = Math.max(0, v.fuel - use);
    const f = v.fuel / v.fuelCap;
    if (f < LOW && !st.warned) {
      st.warned = true;
      notify(
        game,
        v.ev ? 'Battery low. Find a charger.' : 'Low fuel. Find a gas station.',
        3800,
      );
      game.emit?.('vehicle:lowFuel', { vehicle: v });
    }
    if (f >= LOW + 0.05) st.warned = false;
    if (f <= 0 && !st.emptyWarned) {
      st.emptyWarned = true;
      notify(
        game,
        v.ev
          ? 'Battery flat. The car limps along.'
          : 'Out of gas. The engine sputters.',
        3800,
      );
      game.emit?.('vehicle:outOfFuel', { vehicle: v });
    }
    if (f > 0.02) st.emptyWarned = false;
  }

  // ---------------------------------------------------------------- pumps and chargers
  // the nearest pump or charger spot the car is beside
  function nearestSpot(v) {
    const p = carPos(v);
    if (!p) return null;
    let best = null;
    let bd = REACH;
    for (const s of own.stations.near(p.x, p.z, 120)) {
      for (const q of s.spots) {
        if (Math.abs((q.y ?? p.y) - p.y) > 3) continue;
        const d = Math.hypot(q.x - p.x, q.z - p.z);
        if (d < bd) {
          bd = d;
          best = { station: s, spot: q };
        }
      }
    }
    return best;
  }

  function finishFill(v, reason) {
    const F = st.fill;
    st.fill = null;
    own.chipLow.hide('fuel');
    if (!F) return;
    const bill = Math.round(F.cost * 100) / 100;
    if (bill <= 0) {
      if (F.added > 0.5)
        notify(
          game,
          `${F.ev ? 'Charged' : 'Filled up'} at ${F.station.name}.`,
          2400,
        );
      return;
    }
    const W = game.wallet;
    let paid = true;
    if (W?.pay) {
      const r = W.pay(bill, {
        to: F.station.name,
        category: 'fuel',
        memo: F.ev ? 'Charging' : 'Gas',
        accepts: ['cash', 'card'],
        place: F.station.name,
      });
      paid = !!r?.ok;
    }
    const what = F.ev
      ? `${F.added.toFixed(1)} kWh`
      : `${(F.added / 3.785).toFixed(1)} gal`;
    if (paid)
      notify(game, `${what} · ${fmt$(bill)} paid at ${F.station.name}.`, 3200);
    else {
      // can't pay: the pump takes back what it can't bill (forgiving: the first few dollars are on the house)
      notify(
        game,
        'Card declined. The attendant lets the first few bucks slide.',
        3200,
      );
      v.fuel = Math.max(
        F.start,
        v.fuel - Math.max(0, F.added - 5 / (F.ev ? KWH_PRICE : GAS_PER_L)),
      );
    }
    game.emit?.('vehicle:refueled', {
      vehicle: v,
      amount: F.added,
      cost: bill,
      paid,
      reason,
    });
  }

  // world prompt anchor: the pump / charger head (spot height when known)
  function pumpPt(spot, v) {
    const y = spot.y ?? carPos(v)?.y ?? 0;
    return { x: spot.x, y: y + 1.2, z: spot.z };
  }
  function pumpTick(v, dt) {
    const at = nearestSpot(v);
    const still = Math.abs(v.speed || 0) < 0.8;
    if (!at || !still || !canAct(game)) {
      if (st.fill) finishFill(v, 'left');
      help(game, 'fuel', null);
      return;
    }
    const { station, spot } = at;
    const ev = !!v.ev;
    if (spot.ev !== ev) {
      help(
        game,
        'fuel',
        ev
          ? 'Electric car: use a charger.'
          : 'This is an EV charger. Gas cars use the pumps.',
      );
      return;
    }
    const full = v.fuel >= v.fuelCap - 0.05;
    const price = station.free ? 0 : ev ? KWH_PRICE : GAS_PER_L;
    if (full && !st.fill) {
      help(game, 'fuel', ev ? 'Battery full.' : 'Tank full.');
      return;
    }
    const holding = game.input?.down?.('KeyE');
    if (!holding) {
      if (st.fill) finishFill(v, 'released');
      const need = (v.fuelCap - v.fuel) * price;
      const verb = ev ? 'charge' : 'fill up';
      const cost = need > 0 ? ` · about ${fmt$(need)}` : ' · free';
      help(game, 'fuel', `Hold [E] to ${verb}${cost}`, pumpPt(spot, v));
      return;
    }
    if (!st.fill) {
      st.fill = { station, ev, added: 0, cost: 0, start: v.fuel };
      game.audio?.play?.('door', { position: carPos(v), volume: 0.4 });
    }
    const F = st.fill;
    const add = Math.min(
      (ev ? CHARGE_RATE : PUMP_RATE) * dt,
      v.fuelCap - v.fuel,
    );
    v.fuel += add;
    F.added += add;
    F.cost += add * price;
    const f = v.fuel / v.fuelCap;
    const label = `${ev ? 'Charging' : 'Fueling'} ${Math.round(f * 100)}% · ${fmt$(F.cost)}`;
    own.chipLow.show('fuel', label, {
      frac: f,
      color: ev ? '#5ad7ff' : '#7fe08c',
    });
    help(
      game,
      'fuel',
      ev ? 'Hold [E] to charge' : 'Hold [E] to pump',
      // the ring around E fills with the tank / battery
      { anchor: pumpPt(spot, v), hold: f },
    );
    if (v.fuel >= v.fuelCap - 0.01) finishFill(v, 'full');
  }

  let carWas = null;
  function update(dt) {
    const v = playerCar(game);
    if (v !== carWas) {
      if (carWas && st.fill) finishFill(carWas, 'exit');
      help(game, 'fuel', null);
      carWas = v;
      st.last = null;
    }
    if (!isCar(v)) return;
    ensureFuel(v);
    wrapControls(v);
    burn(v, dt);
    pumpTick(v, dt);
  }

  return {
    update,
    ensureFuel,
    isEV,
    nearestSpot,
    state: st,
    RANGE_M,
    LOW,
  };
}
