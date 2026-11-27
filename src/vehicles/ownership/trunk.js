// Trunk storage (plan §6c: "trunks that hold weapons and equipment", "extra weapons stored in vehicles"): stand at the
// back of a car on foot and press E to open the trunk. Weapons move between Nico and the trunk with their ammo (the
// carry limit still applies when taking one out), inventory items through a core-systems container.
// A car in the registry (garage.js) keeps its trunk in the save: weapons on the garage record (record.trunkWeapons),
// items in the inventory container 'trunk:<record id>'. Any other car's trunk lives as long as the car does; storing it
// in the garage moves the contents to its record (adoptTrunk).
import { getPanel } from '../../jobs/kit.js';
import {
  canAct,
  carPoint,
  carPos,
  distXZ,
  help,
  isCar,
  toCarLocal,
} from './common.js';

const TRUNK_UNITS = 24; // container size (a medium item is 2 units)
const MAX_ROWS = 9; // number keys 1..9

export function createTrunk(game, own) {
  const panel = getPanel(game);
  let near = null;
  let openV = null;

  function weaponsOf(v) {
    const r = game.garage?.of?.(v);
    if (r) return (r.trunkWeapons ||= []);
    return (v._trunkWeapons ||= []);
  }
  function containerOf(v) {
    const inv = game.inventory;
    if (!inv?.container) return null;
    const r = game.garage?.of?.(v);
    const id = r ? 'trunk:' + r.id : 'trunk:u:' + (v.uid || v.id);
    return inv.container(id, { units: TRUNK_UNITS, label: 'Trunk' });
  }
  // a car that just joined the registry keeps what was in its trunk
  function adoptTrunk(v, record) {
    if (!v || !record) return;
    record.trunkWeapons ||= [];
    if (v._trunkWeapons?.length) record.trunkWeapons.push(...v._trunkWeapons);
    v._trunkWeapons = [];
    const inv = game.inventory;
    if (!inv?.container) return;
    const from = inv.containers?.get?.('trunk:u:' + (v.uid || v.id));
    if (!from || !from.items.length) return;
    const to = inv.container('trunk:' + record.id, {
      units: TRUNK_UNITS,
      label: 'Trunk',
    });
    for (const it of from.items.slice()) to.add(it);
    from.clear();
  }

  // the car whose trunk Nico stands at: behind the rear bumper, roughly centered, car at rest
  function trunkAt(pp) {
    let best = null;
    let bd = 1e9;
    for (const v of game.vehicles?.list || []) {
      if (
        !isCar(v) ||
        v.playerDriven ||
        v.police ||
        v.typeKey === 'police' ||
        v.svcRole
      )
        continue;
      if (v.ai && !v.parked && Math.abs(v.speed || 0) > 0.5) continue;
      const t = carPos(v);
      if (!t || distXZ(t, pp) > 8) continue;
      if (Math.abs(pp.y - t.y) > 2.5) continue;
      const L = v.spec?.L || 4.6;
      const W = v.spec?.W || 1.9;
      const l = toCarLocal(v, pp.x, pp.z);
      const back = -L / 2;
      if (l.z > back + 0.5 || l.z < back - 1.7 || Math.abs(l.x) > W / 2 + 0.2)
        continue;
      const d = Math.abs(l.z - (back - 0.6)) + Math.abs(l.x) * 0.5;
      if (d < bd) {
        bd = d;
        best = v;
      }
    }
    return best;
  }

  function weaponName(k) {
    return game.weapons?.defs?.[k]?.name || k;
  }
  function itemName(it) {
    return game.items?.def?.(it.id)?.name || it.id;
  }

  // ---------------------------------------------------------------- moving things
  function storeWeapon(v, k) {
    const W = game.weapons;
    const P = game.player;
    if (!W || !W.has(k) || k === 'fist') return false;
    const d = W.defs?.[k] || {};
    const ammo = d.melee ? 0 : (P.ammo?.[k] || 0) + 0;
    W.take(k);
    if (!d.melee && P.ammo) {
      P.ammo[k] = 0;
      if (P.clip) P.clip[k] = 0;
    }
    weaponsOf(v).push({ k, ammo });
    return true;
  }
  function takeWeapon(v, i) {
    const W = game.weapons;
    const list = weaponsOf(v);
    const w = list[i];
    if (!W || !w) return false;
    // the carry limit: a weapon pushed out of Nico's hands goes into the trunk instead of onto the ground
    const out = W.displacedBy?.(w.k);
    if (out) storeWeapon(v, out);
    list.splice(i, 1);
    W.give(w.k, w.ammo, { noLimit: true });
    return true;
  }
  function storeItem(v, uid) {
    const inv = game.inventory;
    const c = containerOf(v);
    if (!inv || !c) return 0;
    const f = inv.find(uid);
    if (!f) return 0;
    return inv.transfer(uid, c, f.item.qty);
  }
  function takeItem(v, uid) {
    const inv = game.inventory;
    const c = containerOf(v);
    if (!inv || !c) return 0;
    const it = c.find(uid);
    if (!it) return 0;
    return inv.takeFrom(c, uid, it.qty);
  }

  // ---------------------------------------------------------------- the panel
  function rows(v) {
    const out = [];
    const tw = weaponsOf(v);
    tw.forEach((w, i) => {
      const ammo = w.ammo > 0 ? ` (${w.ammo})` : '';
      out.push({
        label: `Take ${weaponName(w.k)}${ammo}`,
        fn: () => takeWeapon(v, i),
      });
    });
    const c = containerOf(v);
    for (const it of c ? c.list() : []) {
      out.push({
        label: `Take ${itemName(it)}${it.qty > 1 ? ' x' + it.qty : ''}`,
        fn: () => takeItem(v, it.uid),
      });
    }
    const P = game.player;
    for (const k of P?.inventory || []) {
      if (k === 'fist') continue;
      out.push({
        label: `Store ${weaponName(k)}`,
        fn: () => storeWeapon(v, k),
      });
    }
    const inv = game.inventory;
    for (const it of inv?.list ? inv.list('all') : []) {
      if (c && c.room({ ...it, qty: 1 }) <= 0) continue;
      out.push({
        label: `Store ${itemName(it)}${it.qty > 1 ? ' x' + it.qty : ''}`,
        fn: () => storeItem(v, it.uid),
      });
    }
    return out.slice(0, MAX_ROWS);
  }
  function render(v) {
    const name = v.model?.name || v.name || 'Car';
    const tw = weaponsOf(v);
    const c = containerOf(v);
    const n = tw.length + (c ? c.list().length : 0);
    const keep = game.garage?.of?.(v)
      ? 'Kept with the car in the garage.'
      : 'Park it in your garage to keep what is inside.';
    const html =
      `<h2>Trunk</h2><div class="sub">${name} · ${n ? n + ' stored' : 'empty'} · ${keep}</div>` +
      (n ? '' : '<div class="row"><span>Nothing in here.</span></div>');
    const actions = rows(v).map((a) => ({
      label: a.label,
      fn: () => {
        a.fn();
        game.audio?.play?.('door', { position: carPos(v), volume: 0.35 });
        render(v);
      },
    }));
    panel.show('trunk', html, actions);
  }
  function open(v) {
    openV = v;
    game.audio?.play?.('door', { position: carPos(v), volume: 0.7 });
    render(v);
  }
  function close() {
    if (panel.owner === 'trunk') panel.hide();
    openV = null;
  }

  function update() {
    const P = game.player;
    if (!P?.position) return;
    if (openV) {
      // walked away, got in a car, or the panel was closed with Esc
      const gone =
        panel.owner !== 'trunk' ||
        P.state?.inVehicle ||
        !isCar(openV) ||
        distXZ(carPos(openV), P.position) > 6;
      if (gone) close();
      if (panel.owner === 'trunk' && game.input?.pressed?.('KeyE')) close();
      return;
    }
    if (P.state?.inVehicle || !canAct(game)) {
      if (near) help(game, 'trunk', null);
      near = null;
      return;
    }
    const v = trunkAt(P.position);
    near = v;
    if (!v) {
      help(game, 'trunk', null);
      return;
    }
    const mine = !!(v.playerOwned || v.ownedId);
    if (v.locked && !mine) {
      help(game, 'trunk', 'The trunk is locked. Break into the car first.');
      return;
    }
    // world prompt on the trunk lid
    help(
      game,
      'trunk',
      'Press [E] to open the trunk',
      carPoint(v, 0, 0.45, -(v.spec?.L || 4.6) / 2 + 0.15),
    );
    if (game.input?.pressed?.('KeyE')) {
      help(game, 'trunk', null);
      open(v);
    }
  }

  return {
    update,
    open,
    close,
    weaponsOf,
    containerOf,
    adoptTrunk,
    trunkAt,
    storeWeapon,
    takeWeapon,
  };
}
