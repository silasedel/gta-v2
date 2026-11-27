// Keeping cars (plan §6c "register stolen vehicles to keep them", §13 "parking: a garage-like area under the house;
// cars left in the open can be reported stolen and found by police"). Built on the core-systems registry
// (src/systems/property.js garage API: register, records, adopt, syncWorld, capture), which saves with the game.
//   - The home garage: two parking bays under and beside Nico's stilt house. Drive in and press E: the car is parked in
//     a bay, joins the registry (a stolen one is now yours), its tracker comes out, and it is there again after a reload.
//     Drive it out and it is a car in the world again (still yours; where you leave it is saved).
//   - Reported stolen: a car the player took and left in the open is reported after a while (sooner once Nico walks
//     away). A police unit that sees Nico in a reported car recognizes it: one star. Swapping the plates at the garage
//     clears it.
//   - Map: a garage blip at the house and a personal-vehicle blip on the last car of Nico's he drove.
import { getPanel } from '../../jobs/kit.js';
import {
  canAct,
  carHeading,
  carPos,
  distXZ,
  fmt$,
  help,
  isCar,
  notify,
  now,
  playerCar,
} from './common.js';

const HOME_ID = 'nico_house';
const BAY_R = 5; // a car this close to a bay is in the garage
const STREAM_IN = 170; // registry cars come back into the world inside this range
const REPORT_S = 90; // a taken car left in the open is reported this long after Nico got out...
const REPORT_AWAY_S = 25; // ...or this long once he is out of sight of it (60 m)
const PLATES_PRICE = 250;
// Bays in the house's yard frame (game.nicoHouse.toWorld, +Z toward the street; yard.data.js DRIVE): the paved pad
// under the house at the end of the drive's branch, and the open sand beside it; heading in the same frame.
const BAYS_YARD = [
  { x: -4.0, z: -0.9, heading: 1.35 }, // nose in along the drive's branch, under the house
  { x: -11.2, z: -6.25, heading: 1.35 },
];
const ZONE_YARD = { x: -7.4, z: -3.9 };

export function createGarage(game, own) {
  const G = game.garage;
  const panel = getPanel(game);
  const pending = new Set(); // record ids being spawned
  const st = {
    home: null, // { x, z, y, bays: [{ x, z, y, heading }] }
    lastCar: null,
    blipCar: null,
    blipHome: null,
    recogT: 0,
  };
  if (!G) return { update() {} };

  // the registry streams cars back with a synchronous spawner; garage cars are spawned here (async: the GLB may need to
  // load), so the registry's own streaming is off and this module does both
  if (game.systems) game.systems.streamOwnedVehicles = false;
  G.setCapture?.(captureCar);

  // ---------------------------------------------------------------- home garage geometry
  function setupHome() {
    const NH = game.nicoHouse;
    if (st.home || !NH?.toWorld) return;
    const T = NH.center?.constructor;
    if (!T) return;
    const h0 = NH.spot?.heading || 0;
    const w = (x, z) => NH.toWorld(new T(x, 0, z));
    const c = w(ZONE_YARD.x, ZONE_YARD.z);
    const bays = BAYS_YARD.map((b) => {
      const p = w(b.x, b.z);
      return { x: p.x, y: p.y, z: p.z, heading: b.heading + h0 };
    });
    st.home = { x: c.x, y: c.y, z: c.z, bays };
    try {
      game.property?.define?.({
        id: HOME_ID,
        pos: [c.x, c.y, c.z],
        spawn: {
          pos: [bays[0].x, bays[0].y, bays[0].z],
          heading: bays[0].heading,
        },
        garageSlots: bays.length,
      });
    } catch (e) {
      console.warn('[garage] home define', e);
    }
    // user (Nov 21): no EV charger at Nico's house
    st.blipHome = own.blips.add({
      x: c.x,
      z: c.z,
      icon: 'garage',
      color: '#ffb35a',
      label: 'Garage',
      prio: 70,
    });
  }

  // ---------------------------------------------------------------- capture / restore
  function captureCar(v) {
    const c = {};
    for (const k of ['health', 'fuel', 'fuelCap', 'odometer'])
      if (Number.isFinite(v[k])) c[k] = v[k];
    const col = v.paintColor ?? v.variant?.color;
    if (Number.isFinite(col)) c.color = col;
    if (v.variant?.finish) c.finish = v.variant.finish;
    if (typeof v.plate === 'string') c.plate = v.plate;
    if (v.trackerOff) c.trackerOff = true;
    return c;
  }
  function restoreCar(v, r) {
    const c = r.condition || {};
    if (Number.isFinite(c.fuel)) v.fuel = c.fuel;
    if (Number.isFinite(c.fuelCap)) v.fuelCap = c.fuelCap;
    if (Number.isFinite(c.health)) v.health = c.health;
    v.trackerOff = true; // whatever it had came out at the garage
    v.playerOwned = true;
    v.locked = false;
    v.reportedStolen = !!r.hot;
  }

  // ---------------------------------------------------------------- streaming the registry
  function wantedPos(r) {
    const L = r.location || {};
    if (L.kind === 'garage' && L.propertyId === HOME_ID && st.home) {
      const b = st.home.bays[L.slot] || st.home.bays[0];
      return { x: b.x, y: b.y, z: b.z, heading: b.heading };
    }
    if (L.kind === 'world' && Array.isArray(L.pos))
      return { x: L.pos[0], y: null, z: L.pos[2], heading: L.heading || 0 }; // body height: let the spawn find the ground
    return null;
  }
  async function spawnRecord(r, p) {
    pending.add(r.id);
    try {
      const V = game.vehicles;
      const c = r.condition || {};
      const v = await V.spawnParked(r.modelKey, {
        x: p.x,
        y: p.y === null ? undefined : p.y + 0.05,
        z: p.z,
        heading: p.heading,
        color: c.color,
        finish: c.finish,
        locked: false,
        keepSpot: true,
      });
      if (!v) return;
      if (!G.get(r.id)) {
        V.remove?.(v, { force: true });
        return;
      }
      G.adopt(r.id, v);
      restoreCar(v, r);
      removeYardTwin(r, v);
    } catch (e) {
      console.warn('[garage] spawn', r.modelKey, e);
    } finally {
      pending.delete(r.id);
    }
  }
  // Nico's own yard cars come back every boot (vehicles.js NICO_CARS); once one is in the registry, the registry's copy
  // is the real one and the yard copy goes
  function removeYardTwin(r, keep) {
    if (!r.nicoKey) return;
    for (const v of game.vehicles?.nicoCars || []) {
      if (
        !v ||
        v === keep ||
        v.ownedId ||
        v.disposed ||
        v.typeKey !== r.nicoKey
      )
        continue;
      if (v.playerDriven) continue;
      game.vehicles.remove?.(v, { force: true });
    }
  }
  function stream() {
    const pp = game.player?.position;
    if (!pp) return;
    for (const r of G.records || []) {
      if (r.kind !== 'car' || pending.has(r.id) || G.liveOf(r.id)) continue;
      const p = wantedPos(r);
      if (!p || Math.hypot(p.x - pp.x, p.z - pp.z) > STREAM_IN) continue;
      spawnRecord(r, p);
    }
    for (const r of G.records || []) {
      if (r.nicoKey && G.liveOf(r.id)) removeYardTwin(r, G.liveOf(r.id));
    }
  }

  // ---------------------------------------------------------------- the garage menu
  // in the garage: within reach of a bay (the bays are 9 m apart, one under the house and one beside it)
  function inZone(v) {
    if (!st.home) return false;
    const p = carPos(v);
    if (!p || Math.abs(p.y - st.home.y) > 3) return false;
    return st.home.bays.some((b) => Math.hypot(p.x - b.x, p.z - b.z) < BAY_R);
  }
  function freeBay(except) {
    const taken = new Set();
    for (const r of G.at?.(HOME_ID) || [])
      if (r.id !== except) taken.add(r.location.slot);
    for (let i = 0; i < st.home.bays.length; i++) if (!taken.has(i)) return i;
    return -1;
  }
  function register(v) {
    let r = G.of(v);
    if (r) return r;
    const stolen = !v.playerOwned;
    r = G.register(v, {
      how: stolen ? 'stolen' : 'owned',
      name: v.model?.name || v.name,
      price: v.model?.price,
    });
    r.hot = !!v.reportedStolen;
    if ((game.vehicles?.nicoCars || []).includes(v)) r.nicoKey = v.typeKey;
    v.playerOwned = true;
    own.trunk?.adoptTrunk?.(v, r);
    return r;
  }
  function store(v) {
    const slot = freeBay(G.of(v)?.id);
    if (slot < 0) {
      notify(
        game,
        'The garage is full. Drive one of the cars out first.',
        3000,
      );
      return false;
    }
    const r = register(v);
    own.security?.disableTracker?.(v);
    v.trackerOff = true;
    v.stolenLeft = null;
    const b = st.home.bays[slot];
    fade(() => {
      if (game.player.state?.vehicle === v) game.exitVehicle?.();
      try {
        game.vehicles.placeVehicle(
          v,
          { x: b.x, y: b.y + 0.05, z: b.z },
          b.heading,
        );
        v.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
        v.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
      } catch (e) {
        console.warn('[garage] park', e);
      }
      v.engineOn = false;
      r.condition = captureCar(v);
      r.location = { kind: 'garage', propertyId: HOME_ID, slot };
      game.emit?.('vehicleStored', { record: r, propertyId: HOME_ID, slot });
      game.save?.requestAutosave?.(1);
      const note = r.how === 'stolen' ? ' It is yours now.' : '';
      notify(game, `${r.name} stored in bay ${slot + 1}.${note}`, 3200);
    });
    return true;
  }
  function swapPlates(v) {
    const r = G.of(v);
    const W = game.wallet;
    const pay = W?.pay?.(PLATES_PRICE, {
      to: 'Plates',
      category: 'vehicles',
      accepts: ['cash'],
    });
    if (W && !pay?.ok) {
      notify(game, `New plates cost ${fmt$(PLATES_PRICE)} cash.`, 2600);
      return;
    }
    const plate = game.wanted?.changePlates?.(v) || null;
    if (plate && typeof v.plate !== 'object') v.plate = plate;
    v.reportedStolen = false;
    if (r) {
      r.hot = false;
      if (typeof v.plate === 'string') r.plate = v.plate;
    }
    notify(
      game,
      'New plates on. The stolen report no longer matches this car.',
      3200,
    );
  }
  function menu(v) {
    const r = G.of(v);
    const slot =
      r?.location?.kind === 'garage' ? r.location.slot : freeBay(r?.id);
    const used = (G.at?.(HOME_ID) || []).length;
    const actions = [];
    if (!(r?.location?.kind === 'garage'))
      actions.push({
        label:
          slot >= 0 ? `Park in bay ${slot + 1} (keep this car)` : 'Garage full',
        disabled: slot < 0,
        fn: () => {
          panel.hide();
          store(v);
        },
      });
    const trk = own.security?.trackerLive?.(v);
    if (trk !== null && trk !== undefined)
      actions.push({
        label: 'Pull the GPS tracker',
        fn: () => {
          own.security.disableTracker(v);
          menu(v);
        },
      });
    if (v.reportedStolen || r?.hot)
      actions.push({
        label: 'Swap the plates',
        price: fmt$(PLATES_PRICE),
        fn: () => {
          swapPlates(v);
          menu(v);
        },
      });
    actions.push({ label: 'Leave', fn: () => panel.hide() });
    const hot =
      v.reportedStolen || r?.hot
        ? ' · <b style="color:#ff6a5a">reported stolen</b>'
        : '';
    panel.show(
      'garage',
      `<h2>Garage</h2><div class="sub">${v.model?.name || v.name || 'Car'} · ${used}/${st.home.bays.length} bays used${hot}</div>`,
      actions,
    );
  }

  // a short fade to black around a garage move (GTA's garage door cut)
  let fadeEl = null;
  function fade(mid) {
    if (!fadeEl) {
      fadeEl = document.createElement('div');
      fadeEl.style.cssText =
        'position:fixed;inset:0;background:#000;opacity:0;pointer-events:none;z-index:70;transition:opacity .35s';
      document.body.appendChild(fadeEl);
    }
    fadeEl.style.opacity = '1';
    setTimeout(() => {
      try {
        mid();
      } finally {
        setTimeout(() => {
          fadeEl.style.opacity = '0';
        }, 250);
      }
    }, 380);
  }

  function zoneTick() {
    const v = playerCar(game);
    if (!isCar(v) || !st.home || !canAct(game)) {
      help(game, 'garage', null);
      if (panel.owner === 'garage' && !v) panel.hide();
      return;
    }
    if (panel.owner === 'garage') {
      if (!inZone(v)) panel.hide();
      return;
    }
    if (!inZone(v) || Math.abs(v.speed || 0) > 4.5) {
      help(game, 'garage', null);
      // a garage car driven out of the bays is a car in the world again
      const r = G.of(v);
      if (r && r.location?.kind === 'garage') {
        const p = carPos(v);
        r.location = {
          kind: 'world',
          pos: [p.x, p.y, p.z],
          heading: carHeading(v),
        };
      }
      return;
    }
    // an EV at the bay's charger: E charges it (fuel.js); the garage menu waits until it is full
    const at =
      v.ev && v.fuel < v.fuelCap - 0.05 ? own.fuel?.nearestSpot?.(v) : null;
    if (at?.spot?.ev) return;
    // world prompt over the car's roof (the player is in it, at the bay)
    const cp = carPos(v);
    help(
      game,
      'garage',
      'Press [E] for the garage',
      cp ? { x: cp.x, y: cp.y + 1.3, z: cp.z } : undefined,
    );
    if (game.input?.pressed?.('KeyE')) {
      help(game, 'garage', null);
      menu(v);
    }
  }

  // ---------------------------------------------------------------- reported stolen
  function onEnter(e) {
    const v = e?.vehicle;
    if (!isCar(v) || v.playerOwned || v.ownedId || v.police) return;
    v.stolenByPlayer = true;
  }
  function reportTick(dt) {
    const pp = game.player?.position;
    const cur = playerCar(game);
    const t = now(game);
    for (const v of game.vehicles?.list || []) {
      if (!v.stolenByPlayer && !(v.ownedId && G.of(v)?.how === 'stolen'))
        continue;
      if (v === cur) {
        v.stolenLeft = null;
        continue;
      }
      if (v.reportedStolen || v.disposed) continue;
      if (inZone(v)) continue; // parked in the garage: nobody sees it
      const p = carPos(v);
      if (!p || !pp) continue;
      if (!v.stolenLeft) v.stolenLeft = { t, away: 0 };
      if (distXZ(p, pp) > 60) v.stolenLeft.away += dt;
      const L = v.stolenLeft;
      if (t - L.t < REPORT_S && L.away < REPORT_AWAY_S) continue;
      v.reportedStolen = true;
      const r = G.of(v);
      if (r) r.hot = true;
      const street = game.city?.streetNameAt?.(p.x, p.z);
      const where = street ? ` on ${street}` : '';
      notify(
        game,
        `The ${v.model?.name || 'car'} you left${where} was reported stolen.`,
        3800,
      );
      game.emit?.('vehicle:reportedStolen', {
        vehicle: v,
        position: { x: p.x, z: p.z },
      });
    }
  }
  // a police unit that sees Nico driving a reported car knows it: one star (once, while he has none)
  function recognizeTick(dt) {
    const v = playerCar(game);
    if (!isCar(v) || !v.reportedStolen) return;
    st.recogT -= dt;
    if (st.recogT > 0) return;
    st.recogT = 0.5;
    const W = game.wanted;
    if (!W || (W.level || 0) > 0) return;
    const p = carPos(v);
    const sees = game.police?.copWitnessReal || game.police?.copWitness;
    let seen = false;
    try {
      seen = !!sees?.({ x: p.x, y: p.y, z: p.z });
    } catch (e) {
      seen = false;
    }
    if (!seen && !own.forceSpot) return;
    own.forceSpot = false;
    W.add?.(1, { x: p.x, y: p.y, z: p.z });
    notify(game, 'Police recognized the stolen car.', 3200);
    game.emit?.('vehicle:recognized', { vehicle: v });
  }

  // ---------------------------------------------------------------- personal vehicle blip
  function blipTick() {
    const cur = playerCar(game);
    if (cur && (cur.playerOwned || cur.ownedId)) st.lastCar = cur;
    const v = st.lastCar;
    if (!v || v.disposed || v.alive === false) {
      const rec = st.lastCar?.ownedId ? G.get(st.lastCar.ownedId) : null;
      const p = rec ? wantedPos(rec) : null;
      st.lastCar = p ? st.lastCar : null;
      if (!p) {
        own.blips.remove(st.blipCar);
        st.blipCar = null;
        return;
      }
    }
    if (cur === v) {
      own.blips.remove(st.blipCar);
      st.blipCar = null;
      return;
    }
    const p = carPos(v);
    if (!p) return;
    if (!st.blipCar)
      st.blipCar = own.blips.add({
        x: p.x,
        z: p.z,
        icon: 'car',
        color: '#5ab8ff',
        label: 'Personal vehicle',
        prio: 78,
      });
    st.blipCar.x = p.x;
    st.blipCar.z = p.z;
  }

  let slowT = 0;
  function update(dt) {
    setupHome();
    zoneTick();
    recognizeTick(dt);
    blipTick();
    slowT -= dt;
    if (slowT > 0) return;
    slowT = 1;
    stream();
    reportTick(1);
  }

  game.on?.('enterVehicle', onEnter);

  return {
    update,
    store,
    register,
    menu,
    swapPlates,
    inZone,
    get home() {
      return st.home;
    },
    state: st,
    HOME_ID,
  };
}
