// Store counters: what E at the register of a V2 store opens when you have nothing to pay for (store.counter, set by the
// type's fixtures). GTA-style menus (shopMenu.js) with prices, stats and a turning preview:
//   'guns'    gun counter: handguns, SMGs, rifles, shotguns, melee, throwables, ammo, body armor. Respects the carry limit
//             (weapons.js CARRY_LIMIT): a full group trades in the oldest weapon for 25 % of its price.
//   'clothes' clothing counter: hats and masks (game.headwear), shirts and shorts (game.wardrobe)
//   'shoes'   shoe counter: every pair of game.wardrobe 'shoes' (the hero's shoes change), kept at home too
// Money goes through the ledger (game.wallet.pay: cash, then card) when it exists.
import { openShopMenu } from './shopMenu.js';
import { sneakerPair } from './items/sneaker.js';

const fmt = (v) => '$' + Math.round(v).toLocaleString('en-US');

export function counterLabel(s) {
  if (s.counter === 'guns') return 'Browse the gun counter';
  if (s.counter === 'shoes') return 'Shop shoes';
  if (s.counter === 'clothes') return 'Shop hats, masks and clothes';
  return 'Shop';
}

// pay `price` for `what` at store s; true when paid
function pay(game, s, price, what) {
  const P = game.player;
  if (price <= 0) return true;
  if (game.wallet?.pay) {
    const r = game.wallet.pay(price, {
      category: 'purchase',
      memo: what,
      place: s.name,
      to: s.name,
    });
    if (r?.ok) {
      game.audio?.play?.('cash', { position: s.center });
      game.emit?.('purchase', {
        store: s,
        items: [what],
        total: price,
        method: r.method,
      });
      return true;
    }
    return false;
  }
  if ((P.money || 0) < price) return false;
  P.money -= price;
  game.audio?.play?.('cash', { position: s.center });
  game.emit?.('purchase', {
    store: s,
    items: [what],
    total: price,
    method: 'cash',
  });
  return true;
}
function canAfford(game, price) {
  if (game.wallet?.canPay) return !!game.wallet.canPay(price)?.ok;
  return (game.player.money || 0) >= price;
}

export function openCounter(game, s) {
  if (game.ui?.shopOpen) return null;
  if (s.counter === 'guns') return gunCounter(game, s);
  if (s.counter === 'shoes') return shoeCounter(game, s);
  if (s.counter === 'clothes') return clothingCounter(game, s);
  return null;
}

// ---------------------------------------------------------------- gun counter
const GUN_CATS = [
  [
    'handgun',
    'Handguns',
    [
      'pistol',
      'compactpistol',
      'slimpistol',
      'snspistol',
      'chromepistol',
      'tacpistol',
      'heavypistol',
      'revolver',
    ],
  ],
  ['smg', 'SMGs', ['microsmg', 'smg']],
  [
    'rifle',
    'Rifles',
    [
      'rifle',
      'carbine',
      'assaultrifle',
      'specialrifle',
      'tacrifle',
      'battlerifle',
    ],
  ],
  ['shotgun', 'Shotguns', ['sawnoff', 'shotgun']],
  ['sniper', 'Sniper rifles', ['sniper']],
  ['melee', 'Melee', ['knife', 'bat', 'crowbar', 'machete']],
  ['throw', 'Throwables', ['grenade', 'molotov']],
];
const ARMOR = [
  { id: 'armor_light', name: 'Light vest (+50 armor)', price: 250, add: 50 },
  {
    id: 'armor_heavy',
    name: 'Heavy plate carrier (100 armor)',
    price: 550,
    add: 100,
  },
];
// 0..1 bars from the weapon defs (shotgun damage counts all pellets)
function gunStats(d) {
  if (!d) return null;
  if (d.melee)
    return [
      ['Damage', (d.dmg || 0) / 100],
      ['Reach', (d.range || 1) / 2.2],
    ];
  if (d.throw)
    return [
      ['Damage', Math.min(1, (d.dmg || 0) / 160)],
      ['Blast', (d.radius || 1) / 8],
    ];
  const dmg = ((d.dmg || 0) * (d.pellets || 1)) / 120;
  return [
    ['Damage', Math.min(1, dmg)],
    ['Fire rate', Math.min(1, 0.09 / Math.max(0.05, d.rate || 0.3))],
    ['Accuracy', Math.max(0.05, 1 - (d.spread || 0.01) / 0.03)],
    ['Range', Math.min(1, (d.range || 50) / 420)],
    ['Clip size', Math.min(1, (d.clip || 1) / 60)],
  ];
}
function gunCounter(game, s) {
  const W = game.weapons;
  const P = game.player;
  if (!W?.defs) return null;
  const D = W.defs;
  const preview = (k) => async () => {
    const m = await import('../../gameplay/gunModels.js');
    await m.preloadWeaponLibrary([k]).catch(() => {});
    const obj = m.buildWeaponModel(k, { lod: 0 });
    obj.rotation.y = Math.PI / 2;
    return obj;
  };
  let ammoTpl = null;
  const ammoPreview = async () => {
    const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
    ammoTpl ||= new GLTFLoader()
      .loadAsync('/assets/models/pickups/ammo_box.glb')
      .then((g) => g.scene);
    return (await ammoTpl).clone();
  };
  // the weapon of the same group you hold now, for the green "better than yours" part of the bars
  const compareWith = (k) => {
    const g = W.carryGroup?.(k);
    const mine = P.inventory.filter((x) => x !== k && W.carryGroup?.(x) === g);
    return mine.length ? gunStats(D[mine[mine.length - 1]]) : null;
  };
  function build() {
    const cats = GUN_CATS.map(([id, name, keys]) => ({
      id,
      name,
      items: keys
        .filter((k) => D[k] && D[k].price)
        .map((k) => {
          const d = D[k];
          const owned = W.has(k);
          const out = owned ? null : W.displacedBy?.(k);
          const st = gunStats(d);
          const cmp = compareWith(k);
          const pack = d.ammoPack || 30;
          const ammoCost = Math.round((d.ammoPrice || 2) * pack);
          return {
            id: k,
            kind: 'gun',
            name: d.name,
            price: owned ? (d.melee ? 0 : ammoCost) : d.price,
            owned,
            ownedLabel: d.melee ? 'Owned' : `Ammo ${fmt(ammoCost)}`,
            action: owned ? (d.melee ? 'Owned' : `Buy ${pack} rounds`) : 'Buy',
            disabled: owned && d.melee,
            desc: describe(d),
            note: out
              ? `Carry limit: trades in your ${D[out].name} (+${fmt(D[out].price * 0.25)})`
              : owned && !d.melee
                ? `${P.ammo?.[k] || 0} rounds carried`
                : null,
            stats:
              st && cmp
                ? st.map(([l, v], i) => [l, Math.min(v, cmp[i]?.[1] ?? v), v])
                : st,
            preview: preview(k),
          };
        }),
    }));
    // ammo for every gun you own
    const ammo = P.inventory
      .filter((k) => D[k] && !D[k].melee && !D[k].throw && k !== 'fist')
      .map((k) => {
        const d = D[k];
        const pack = d.ammoPack || 30;
        return {
          id: 'ammo:' + k,
          kind: 'ammo',
          key: k,
          name: `${d.name} rounds x${pack}`,
          price: Math.round((d.ammoPrice || 2) * pack),
          desc: `${pack} rounds for your ${d.name}. You carry ${P.ammo?.[k] || 0}.`,
          preview: ammoPreview,
        };
      });
    cats.push({
      id: 'ammo',
      name: 'Ammunition',
      items: ammo.length
        ? ammo
        : [
            {
              id: 'none',
              name: 'No guns to load',
              disabled: true,
              desc: 'Buy a gun first.',
            },
          ],
    });
    cats.push({
      id: 'armor',
      name: 'Body armor',
      items: ARMOR.map((a) => ({
        ...a,
        kind: 'armor',
        desc: `Soft armor panels; soaks most of a bullet's damage. You have ${Math.round(P.armor || 0)} armor.`,
        disabled: (P.armor || 0) >= a.add,
        note:
          (P.armor || 0) >= a.add ? 'You already wear this much armor' : null,
      })),
    });
    return cats;
  }
  const cats = build();
  const menu = openShopMenu(game, {
    title: s.name,
    subtitle: 'Gun counter',
    accent: '#7a1f1f',
    tag: 'Departments',
    blurb: 'Florida law: cash and a smile. Pick a department.',
    categories: cats,
    onBuy(item) {
      const r = buyGun(item);
      // owned flags, ammo counts and trade-in notes change: rebuild the rows in place (the menu holds these objects)
      const fresh = build();
      cats.forEach((c, i) => {
        c.items = fresh[i]?.items || c.items;
      });
      return r;
    },
  });
  function describe(d) {
    if (d.melee) return `${d.name}. Close quarters; quiet.`;
    if (d.throw) return `${d.name}. Thrown; blast radius ${d.radius} m.`;
    return `${d.name}. ${d.clip}-round magazine, effective to about ${d.range} m.`;
  }
  function buyGun(item) {
    if (item.kind === 'armor') {
      if (!pay(game, s, item.price, item.name))
        return { ok: false, msg: 'Not enough money' };
      P.armor = Math.max(P.armor || 0, item.add);
      return { ok: true, msg: `${item.name}: armor ${Math.round(P.armor)}` };
    }
    if (item.kind === 'ammo') {
      const d = D[item.key];
      if (!pay(game, s, item.price, item.name))
        return { ok: false, msg: 'Not enough money' };
      W.buyAmmo(item.key, d.ammoPack || 30);
      return { ok: true, msg: `+${d.ammoPack || 30} rounds` };
    }
    const k = item.id;
    const d = D[k];
    if (W.has(k)) {
      if (d.melee) return { ok: false, msg: 'Already owned' };
      if (!pay(game, s, item.price, `${d.name} ammo`))
        return { ok: false, msg: 'Not enough money' };
      W.buyAmmo(k, d.ammoPack || 30);
      return { ok: true, msg: `+${d.ammoPack || 30} rounds` };
    }
    const out = W.displacedBy?.(k);
    const credit = out ? Math.round(D[out].price * 0.25) : 0;
    const net = Math.max(0, d.price - credit);
    if (!canAfford(game, net)) return { ok: false, msg: 'Not enough money' };
    if (!pay(game, s, net, d.name))
      return { ok: false, msg: 'Not enough money' };
    W.give(k, d.melee ? 0 : (d.ammoPick ?? 30), { tradeIn: true });
    game.emit?.('weaponPurchase', {
      weapon: k,
      store: s,
      price: net,
      tradeIn: out || null,
    });
    return {
      ok: true,
      msg: out
        ? `Bought ${d.name}, traded in the ${D[out].name}`
        : `Bought ${d.name}`,
    };
  }
  return menu;
}

// ---------------------------------------------------------------- clothing counter
function clothingCounter(game, s) {
  const H = game.headwear;
  const Wd = game.wardrobe;
  function build() {
    const cats = [];
    if (H)
      for (const [slot, name] of [
        ['hat', 'Hats'],
        ['mask', 'Masks'],
      ]) {
        const worn = H.worn()[slot];
        cats.push({
          id: slot,
          name,
          items: H.catalog
            .filter((h) => h.slot === slot)
            .map((h) => ({
              id: h.id,
              kind: 'headwear',
              name: h.name,
              price: h.price,
              owned: H.owns(h.id),
              equipped: worn === h.id,
              action: !H.owns(h.id)
                ? 'Buy and wear'
                : worn === h.id
                  ? 'Take off'
                  : 'Wear',
              desc: h.desc,
              note:
                slot === 'mask'
                  ? 'Masks hide your face from witnesses and cameras. Wearing one in public makes people look.'
                  : null,
              preview: () => H.model(h.id),
            })),
        });
      }
    if (Wd?.list)
      for (const [slot, name] of [
        ['top', 'Shirts'],
        ['bottom', 'Shorts and pants'],
      ]) {
        const cur = Wd.current?.()[slot];
        cats.push({
          id: slot,
          name,
          items: Wd.list(slot)
            .filter((p) => p.price > 0 && !p.disguise)
            .map((p) => ({
              id: p.id,
              kind: 'wardrobe',
              name: p.name,
              price: p.price,
              owned: p.owned,
              equipped: cur === p.id,
              action: !p.owned
                ? 'Buy and wear'
                : cur === p.id
                  ? 'Wearing'
                  : 'Wear',
              desc: `${p.name}. Changes what witnesses describe.`,
            })),
        });
      }
    return cats;
  }
  const cats = build();
  return openShopMenu(game, {
    title: s.name,
    subtitle: 'Hats, masks and clothes',
    accent: '#1f6f6a',
    tag: 'Sections',
    categories: cats,
    onBuy(item) {
      const r = buyWear(game, s, item);
      const fresh = build();
      cats.forEach((c, i) => {
        c.items = fresh[i]?.items || c.items;
      });
      return r;
    },
  });
}
function buyWear(game, s, item) {
  const H = game.headwear;
  const Wd = game.wardrobe;
  if (item.kind === 'headwear') {
    if (!H.owns(item.id)) {
      if (!pay(game, s, item.price, item.name))
        return { ok: false, msg: 'Not enough money' };
      H.give(item.id);
      H.wear(item.id);
      return { ok: true, msg: `Bought the ${item.name.toLowerCase()}` };
    }
    H.toggle(item.id);
    return {
      ok: true,
      msg:
        H.worn()[H.get(item.id).slot] === item.id ? 'Wearing it' : 'Taken off',
    };
  }
  if (item.kind === 'wardrobe' || item.kind === 'shoes') {
    if (!Wd.owns(item.id)) {
      if (!pay(game, s, item.price, item.name))
        return { ok: false, msg: 'Not enough money' };
      Wd.give(item.id);
      Wd.wear(item.id);
      game.emit?.(
        'shoesBought',
        item.kind === 'shoes' ? { id: item.id, store: s } : undefined,
      );
      return { ok: true, msg: `Bought: ${item.name}` };
    }
    Wd.wear(item.id);
    return { ok: true, msg: `Wearing: ${item.name}` };
  }
  return { ok: false };
}

// ---------------------------------------------------------------- shoe counter
// colors of a wardrobe shoe piece for the 3D preview
export function shoeColors(piece) {
  const up = piece?.mat?.color ?? 0xf0eee8;
  const dark = (up & 0xff) + ((up >> 8) & 0xff) + ((up >> 16) & 0xff) < 200;
  return {
    upper: up,
    sole:
      piece?.sole ??
      (/dress|work/.test(piece?.noun || '') ? 0x2a1d14 : 0xf2f0ea),
    accent: dark ? 0xe8e6df : 0x1b1c20,
    leather: !!piece?.leather || /dress|work/.test(piece?.noun || ''),
  };
}
function shoeCounter(game, s) {
  const Wd = game.wardrobe;
  if (!Wd?.list) return null;
  const pieces = new Map((Wd.catalog || []).map((p) => [p.id, p]));
  function build() {
    const cur = Wd.current?.().shoes;
    const all = Wd.list('shoes');
    const mk = (p) => ({
      id: p.id,
      kind: 'shoes',
      name: p.name,
      price: p.price,
      owned: p.owned,
      equipped: cur === p.id,
      action: !p.owned ? 'Buy and wear' : cur === p.id ? 'Wearing' : 'Wear',
      desc: `${p.name}. Bought pairs wait on the shoe shelf at home.`,
      preview: async () => sneakerPair(shoeColors(pieces.get(p.id))),
    });
    return [
      {
        id: 'sneakers',
        name: 'Sneakers',
        items: all.filter((p) => /sneaker|runner/i.test(p.name)).map(mk),
      },
      {
        id: 'shoes',
        name: 'Work and dress shoes',
        items: all.filter((p) => !/sneaker|runner/i.test(p.name)).map(mk),
      },
    ];
  }
  const cats = build();
  return openShopMenu(game, {
    title: s.name,
    subtitle: 'Shoe counter',
    accent: '#c2401f',
    tag: 'Sections',
    categories: cats,
    onBuy(item) {
      const r = buyWear(game, s, item);
      const fresh = build();
      cats.forEach((c, i) => {
        c.items = fresh[i]?.items || c.items;
      });
      return r;
    },
  });
}
