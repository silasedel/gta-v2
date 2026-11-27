// Mari's errand 1: SOMETHING THAT SHINES. Three months since the night they met (the stolen car, intro2.opening):
// Nico buys Mari a necklace at Coral Coast Jewelers on the Overseas Highway. He picks one of three pieces in the
// counter (pearls, an emerald drop, a sand-dollar charm), then solid or plated (pricey or cheap: plated is forced
// when the wallet can't take solid), and gives it to her in front of the dive shop at golden hour. Her reaction
// follows the price. Opened by Mari's call (lib/story3.js) or straight from its marker (M).
import * as THREE from 'three';
import { defineMission } from '../runner.js';
import { loadCast, setHour } from './lib/intro.js';
import { playAs } from './lib/story2.js';
import { choose } from './lib/story2Ui.js';
import {
  NECKLACE,
  REQUIRES,
  CAST3,
  HOURS3,
  front3,
  money,
  cash,
  pay,
  spentOnCard,
  headOf,
  goThrough,
  attachToBone,
  inHand,
} from './lib/story3.js';
import { lineRun, runLength, say } from './lib/story3Lines.js';
import { openJewelers } from '../sets/jewelers.js';
import { NECKLACES, makeNecklace, makeGiftBox } from '../sets/jewelry.js';

const door = (game) => front3(game, 'jewelers', 1.6, 0, Math.PI);
const outside = (game) => front3(game, 'jewelers', 2.4, 0.4, 0);
// Mari waits on the sidewalk in front of the dive shop; Nico stops a step in front of her
const mariSpot = (game) => front3(game, 'diveShop', 2.2, 0.3, 0);
const giveSpot = (game) => front3(game, 'diveShop', 3.25, 0.3, Math.PI);

// a world point `out` m in front of the dive shop, `right` m to its side, `up` m over the sidewalk
function shopPoint(game, out, right, up) {
  const p = front3(game, 'diveShop', out, right);
  const y = game.city?.groundHeightAt?.(p.x, p.z) ?? 0;
  return [p.x, y + up, p.z];
}

// ---------------------------------------------------------------- the scenes
function greetScene(ctx) {
  const J = ctx.data.J;
  const c = J.spot('counter');
  const k = J.spot('clerk');
  const ids = ['s3.necklace.in.01', 's3.necklace.in.02', 's3.necklace.in.03'];
  return {
    id: 's3.necklace.greet',
    player: { at: { ...c, y: c.y } },
    readyMaxMs: 9000,
    shots: [
      {
        dur: 3.4,
        mm: 24,
        from: {
          pos: [c.x + 3.2, c.y + 2.3, c.z + 3.0],
          look: [c.x - 0.4, c.y + 1.1, c.z - 1.4],
        },
        to: { pos: [c.x + 2.6, c.y + 2.0, c.z + 2.4] },
        aperture: 0.8,
      },
      {
        dur: 3.6,
        mm: 50,
        from: {
          pos: [c.x + 0.55, c.y + 1.62, c.z + 0.55],
          look: 'actor:odette',
        },
        aperture: 1.8,
      },
      {
        dur: 2.6,
        mm: 55,
        from: { pos: [k.x - 0.6, k.y + 1.55, k.z + 0.9], look: 'player' },
        aperture: 1.8,
      },
      {
        dur: 3.0,
        mm: 60,
        from: { pos: [c.x + 0.55, c.y + 1.6, c.z + 0.5], look: 'actor:odette' },
        aperture: 2,
      },
      {
        // down through the glass onto the three pieces on the velvet
        dur: 3.8,
        mm: 40,
        from: {
          pos: [c.x - 0.9, c.y + 1.45, c.z - 0.6],
          look: J.necklaceAt('pearl'),
        },
        to: {
          pos: [c.x + 0.7, c.y + 1.4, c.z - 0.6],
          look: J.necklaceAt('shell'),
        },
        aperture: 2.2,
      },
    ],
    lines: lineRun(ids, 0.6),
    end: {},
  };
}

// the box: close on the counter while she wraps it, then on Nico
function wrapScene(ctx) {
  const J = ctx.data.J;
  const c = J.spot('counter');
  const box = makeGiftBox();
  box.position.set(c.x, c.y + 1.0, c.z - 0.75);
  box.rotation.y = 0.4;
  ctx.data.box = box;
  ctx.game.scene.add(box);
  ctx.track(box, () => box.parent?.remove(box));
  const first = ctx.data.solid
    ? 's3.necklace.solid.01'
    : ctx.data.forced
      ? 's3.necklace.broke.01'
      : 's3.necklace.plated.01';
  const ids = [first, 's3.necklace.wrap.01'];
  return {
    id: 's3.necklace.wrap',
    readyMaxMs: 6000,
    shots: [
      {
        dur: 3.2,
        mm: 85,
        from: {
          pos: [c.x + 0.45, c.y + 1.35, c.z - 0.25],
          look: [c.x, c.y + 1.02, c.z - 0.75],
        },
        to: { pos: [c.x + 0.35, c.y + 1.3, c.z - 0.3] },
        aperture: 2.4,
      },
      {
        dur: 3.4,
        mm: 50,
        from: { pos: [c.x - 0.6, c.y + 1.6, c.z - 1.6], look: 'player' },
        aperture: 1.8,
      },
    ],
    lines: lineRun(ids, 0.4),
    events: [{ at: 1.0, run: () => ctx.game.audio?.play?.('register') }],
    end: {},
  };
}

// The gift on the sidewalk at golden hour: a wide on the two of them, Nico's line, the box opening, her face
function giveScene(ctx) {
  const game = ctx.game;
  const solid = !!ctx.data.solid;
  const mari = game.characters?.stage?.('mari', mariSpot(game));
  ctx.data.mariRoot = mari;
  const mariHead = headOf(mari, 1.5);
  const g = giveSpot(game);
  const react = solid
    ? [
        's3.necklace.pricey.01',
        's3.necklace.pricey.02',
        's3.necklace.pricey.03',
        's3.necklace.pricey.04',
        's3.necklace.pricey.05',
      ]
    : [
        's3.necklace.cheap.01',
        's3.necklace.cheap.02',
        's3.necklace.cheap.03',
        's3.necklace.cheap.04',
      ];
  const ids = [
    's3.necklace.give.01',
    's3.necklace.give.02',
    ...react,
    's3.necklace.end.01',
  ];
  const run = lineRun(ids, 0.8, 0.35);
  const total = runLength(ids, 0.8, 0.35) + 1.4;
  // shots split over the lines: wide, Nico, the box, her (reaction), the two
  const cut = [3.2, 2.8, 2.4, Math.max(4, total - 3.2 - 2.8 - 2.4 - 3.4), 3.4];
  return {
    id: 's3.necklace.give',
    player: { at: g },
    readyMaxMs: 9000,
    shots: [
      {
        dur: cut[0],
        mm: 28,
        from: {
          pos: shopPoint(game, 6.5, -4.5, 1.9),
          look: shopPoint(game, 2.7, 0.3, 1.3),
        },
        to: { pos: shopPoint(game, 5.8, -3.6, 1.75) },
        aperture: 1.0,
      },
      {
        dur: cut[1],
        mm: 55,
        from: { pos: shopPoint(game, 1.4, 1.0, 1.62), look: 'player' },
        aperture: 1.9,
      },
      {
        dur: cut[2],
        mm: 90,
        from: {
          pos: shopPoint(game, 2.35, 1.25, 1.35),
          look: () => boxPoint(ctx),
        },
        aperture: 2.6,
      },
      {
        dur: cut[3],
        mm: 60,
        from: { pos: shopPoint(game, 3.6, -0.6, 1.62), look: mariHead },
        aperture: 2.0,
      },
      {
        dur: cut[4],
        mm: 35,
        cut: 'dissolve',
        from: {
          pos: shopPoint(game, 3.0, 3.2, 1.6),
          look: shopPoint(game, 2.7, 0.3, 1.4),
        },
        to: { pos: shopPoint(game, 3.6, 3.8, 1.7) },
        aperture: 1.4,
      },
    ],
    lines: run,
    events: [
      { at: 0.2, run: () => holdBox(ctx) },
      { at: cut[0] + cut[1] + 0.6, run: () => openBox(ctx) },
      {
        at: cut[0] + cut[1] + cut[2] + 1.0,
        run: () => necklaceOnMari(ctx),
        always: true,
      },
    ],
    end: { player: { at: g } },
  };
}

function boxPoint(ctx) {
  const b = ctx.data.box;
  if (!b) return [0, 0, 0];
  const v = new THREE.Vector3();
  b.getWorldPosition(v);
  return [v.x, v.y, v.z];
}

function holdBox(ctx) {
  const b = ctx.data.box || makeGiftBox();
  ctx.data.box = b;
  b.parent?.remove(b);
  b.position.set(0, 0, 0);
  b.scale.setScalar(1);
  inHand(ctx, b, [0.03, -0.08, 0.06], [0, 0, Math.PI / 2]);
}

function openBox(ctx) {
  const lid = ctx.data.box?.userData?.lid;
  if (!lid) return;
  let t = 0;
  const tick = (dt) => {
    t = Math.min(1, t + dt * 1.6);
    lid.rotation.x = -1.9 * t * t * (3 - 2 * t);
    if (t >= 1) {
      const i = ctx.game.updaters.indexOf(tick);
      if (i >= 0) ctx.game.updaters.splice(i, 1);
    }
  };
  ctx.game.updaters.push(tick);
  ctx.game.audio?.play?.('pickup');
}

// the necklace round her neck for the last shots (taken off again with the mission)
function necklaceOnMari(ctx) {
  if (ctx.data.onMari || !ctx.data.mariRoot) return;
  const n = makeNecklace(ctx.data.kind || 'pearl', { solid: !!ctx.data.solid });
  n.scale.setScalar(0.62);
  const off = attachToBone(
    ctx.data.mariRoot,
    /Neck$/i,
    n,
    [0, -0.02, 0.06],
    [-0.2, 0, 0],
  );
  ctx.data.onMari = n;
  ctx.track(n, off);
}

// ---------------------------------------------------------------- the choice
async function pickNecklace(ctx) {
  const game = ctx.game;
  const kinds = Object.keys(NECKLACES);
  const kind =
    (await choose(ctx, {
      kicker: 'Coral Coast Jewelers',
      title: 'Necklaces',
      options: kinds.map((k) => ({
        key: k,
        label: NECKLACES[k].label,
        hint: `${NECKLACES[k].hint}  Solid ${money(NECKLACES[k].price.solid)} · plated ${money(NECKLACES[k].price.plated)}`,
      })),
    })) || 'pearl';
  ctx.data.kind = kind;
  say(ctx, 's3.necklace.metal.01');
  await ctx.wait(1.6);
  const P = NECKLACES[kind].price;
  const canSolid = cash(game) >= P.solid;
  const finish =
    (await choose(ctx, {
      kicker: NECKLACES[kind].label,
      title: 'Solid or plated?',
      options: [
        {
          key: 'solid',
          label: `Solid gold · ${money(P.solid)}`,
          hint: canSolid
            ? 'Pricey. It lasts.'
            : `Not enough cash (${money(cash(game))}).`,
          off: !canSolid,
        },
        {
          key: 'plated',
          label: `Gold plated · ${money(P.plated)}`,
          hint: 'Cheap. Looks the same for a year.',
        },
      ],
    })) || 'plated';
  let solid = finish === 'solid' && canSolid;
  let price = solid ? P.solid : P.plated;
  if (!pay(game, price, NECKLACES[kind].label, 'Coral Coast Jewelers')) {
    // not even the plated one: she lets him have it for what he has
    solid = false;
    price = Math.min(P.plated, cash(game));
    if (price > 0)
      pay(game, price, NECKLACES[kind].label, 'Coral Coast Jewelers');
    ctx.data.forced = true;
  }
  ctx.data.solid = solid;
  ctx.data.spent = price;
  ctx.story.state.set('mari.necklace', { kind, solid });
  // the piece leaves the counter
  const shown = ctx.data.J.shown[kind];
  if (shown) shown.visible = false;
}

export default defineMission({
  id: NECKLACE,
  title: 'The Necklace',
  giver: 'Mari',
  color: '#ff7ab8',
  requires: REQUIRES[NECKLACE],
  start: { marker: true, at: (game) => door(game) },
  end: { at: (game) => giveSpot(game) },
  flags: { 'mari.gift.necklace': true },
  async setup(ctx) {
    await playAs(ctx, 'nico');
    setHour(ctx.game, HOURS3.necklace);
    await loadCast([CAST3.odette]);
    ctx.data.J = await openJewelers(ctx);
    ctx.spawnActor('odette', {
      person: CAST3.odette,
      at: ctx.data.J.spot('clerk'),
      pose: 'idle_f',
    });
    // Mari outside her shop, waiting
    ctx.game.characters?.stage?.('mari', mariSpot(ctx.game));
  },
  steps: [
    {
      id: 'enter',
      text: 'Go into Coral Coast Jewelers.',
      trigger: {
        interact: { at: (ctx) => door(ctx.game), r: 2.6, label: 'go in' },
      },
      async exit(ctx) {
        await goThrough(ctx, ctx.data.J.spot('entry'));
      },
    },
    { id: 'greet', cutscene: greetScene },
    {
      id: 'counter',
      text: 'Look at the necklaces in the counter.',
      trigger: {
        interact: {
          at: (ctx) => ctx.data.J.spot('counter'),
          r: 1.6,
          label: 'look at the necklaces',
        },
      },
      auto(ctx) {
        const c = ctx.data.J.spot('counter');
        ctx.game.teleport(c.x, c.y, c.z, c.heading);
        setTimeout(
          () =>
            dispatchEvent(
              new KeyboardEvent('keydown', { code: 'KeyE', key: 'e' }),
            ),
          400,
        );
      },
    },
    {
      id: 'pick',
      text: 'Pick a necklace for Mari.',
      waypoint: false,
      async enter(ctx) {
        await pickNecklace(ctx);
      },
      auto(ctx) {
        const open = ctx.story.choiceOpen;
        if (!open) return;
        const want = ctx.data.kind ? 'solid' : 'emerald';
        const row =
          open.rows.find((r) => r.key === want && !r.off) ||
          open.rows.find((r) => !r.off);
        open.pick(row.key);
      },
    },
    { id: 'wrap', cutscene: wrapScene },
    {
      id: 'leave',
      text: 'Take the box to Mari.',
      enter(ctx) {
        holdBox(ctx);
      },
      trigger: {
        interact: {
          at: (ctx) => ctx.data.J.spot('entry'),
          r: 1.8,
          label: 'leave the shop',
        },
      },
      async exit(ctx) {
        await goThrough(ctx, outside(ctx.game));
      },
      auto(ctx) {
        const e = ctx.data.J.spot('entry');
        ctx.game.teleport(e.x, e.y, e.z, e.heading);
        setTimeout(
          () =>
            dispatchEvent(
              new KeyboardEvent('keydown', { code: 'KeyE', key: 'e' }),
            ),
          400,
        );
      },
    },
    {
      id: 'mari',
      text: 'Bring the necklace to Mari at the dive shop.',
      checkpoint: {
        at: (game) => outside(game),
        restore(ctx) {
          ctx.data.solid = !!ctx.story.state.get('mari.necklace')?.solid;
          ctx.data.kind = ctx.story.state.get('mari.necklace')?.kind || 'pearl';
          holdBox(ctx);
        },
      },
      trigger: { reach: { at: (ctx) => giveSpot(ctx.game), r: 3.2 } },
    },
    { id: 'give', cutscene: giveScene },
  ],
  onPass(ctx) {
    spentOnCard(ctx, ctx.data.spent);
  },
});
