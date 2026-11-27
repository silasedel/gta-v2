// Mari's errand 2: SAY IT WITH FLOWERS. Mari had a bad day at the dive shop (a charter that didn't pay, the compressor
// again). Nico picks up flowers at the Bloom & Tide stand down the highway: Rosa asks what it's for, he chooses the
// bouquet (cheap geraniums, mid-price white blossoms, an armful of hibiscus), carries it to Mari and hands it over in
// a short warm scene. Opened by Mari's call (lib/story3.js) or straight from its marker (M).
import { defineMission } from '../runner.js';
import { loadCast, setHour } from './lib/intro.js';
import { playAs } from './lib/story2.js';
import { choose } from './lib/story2Ui.js';
import {
  FLOWERS,
  REQUIRES,
  CAST3,
  HOURS3,
  front3,
  money,
  cash,
  pay,
  spentOnCard,
  headOf,
  attachToBone,
  inHand,
} from './lib/story3.js';
import { lineRun, runLength } from './lib/story3Lines.js';
import { openFlorist, buildBouquet, BOUQUETS } from '../sets/florist.js';

// the stand on the sidewalk in front of the gallery two doors down from Mari's (heading faces the street)
const standAt = (game) => front3(game, 'florist', 3.2, -1.0, 0);
const mariSpot = (game) => front3(game, 'diveShop', 2.2, -0.4, 0);
const giveSpot = (game) => front3(game, 'diveShop', 3.2, -0.4, Math.PI);

function shopPoint(game, out, right, up) {
  const p = front3(game, 'diveShop', out, right);
  const y = game.city?.groundHeightAt?.(p.x, p.z) ?? 0;
  return [p.x, y + up, p.z];
}

function greetScene(ctx) {
  const F = ctx.data.F;
  const b = F.spot('buyer');
  const w = (lx, lz, up) => {
    const p = F.toWorld(lx, lz);
    return [p.x, F.y + up, p.z];
  };
  const ids = ['s3.flowers.in.01', 's3.flowers.in.02', 's3.flowers.in.03'];
  return {
    id: 's3.flowers.greet',
    player: { at: b },
    readyMaxMs: 9000,
    shots: [
      {
        dur: 3.6,
        mm: 26,
        from: { pos: w(4.2, 4.6, 1.8), look: w(0, -0.4, 1.2) },
        to: { pos: w(3.4, 4.0, 1.7) },
        aperture: 0.9,
      },
      {
        dur: 3.4,
        mm: 55,
        from: { pos: w(0.5, 1.5, 1.62), look: 'actor:rosa' },
        aperture: 1.8,
      },
      {
        dur: 2.4,
        mm: 55,
        from: { pos: w(-0.5, -0.4, 1.6), look: 'player' },
        aperture: 1.8,
      },
      {
        dur: 4.6,
        mm: 60,
        from: { pos: w(0.55, 1.45, 1.6), look: 'actor:rosa' },
        aperture: 2,
      },
    ],
    lines: lineRun(ids, 0.6),
    end: {},
  };
}

function wrapScene(ctx) {
  const F = ctx.data.F;
  const w = (lx, lz, up) => {
    const p = F.toWorld(lx, lz);
    return [p.x, F.y + up, p.z];
  };
  // the bouquet on the counter while she ties it
  const b = buildBouquet(ctx.data.kind);
  const top = F.counterTop();
  b.position.set(top[0], top[1] + 0.06, top[2]);
  b.rotation.set(0, F.spot('buyer').heading + Math.PI / 2, -Math.PI / 2);
  ctx.game.scene.add(b);
  ctx.data.bouquet = b;
  ctx.track(b, () => b.parent?.remove(b));
  return {
    id: 's3.flowers.wrap',
    readyMaxMs: 6000,
    shots: [
      {
        dur: 3.4,
        mm: 70,
        from: { pos: w(0.7, 0.7, 1.45), look: [top[0], top[1] + 0.1, top[2]] },
        to: { pos: w(0.5, 0.6, 1.4) },
        aperture: 2.4,
      },
      {
        dur: 3.2,
        mm: 50,
        from: { pos: w(-0.6, -0.5, 1.6), look: 'player' },
        aperture: 1.8,
      },
    ],
    lines: lineRun(['s3.flowers.wrap.01'], 0.5),
    events: [{ at: 0.8, run: () => ctx.game.audio?.play?.('register') }],
    end: {},
  };
}

function holdBouquet(ctx) {
  const b = ctx.data.bouquet || buildBouquet(ctx.data.kind || 'purple');
  ctx.data.bouquet = b;
  b.parent?.remove(b);
  b.position.set(0, 0, 0);
  b.scale.setScalar(1);
  inHand(ctx, b, [0.02, -0.04, 0.05], [Math.PI / 2 + 0.3, 0, 0]);
}

function giveScene(ctx) {
  const game = ctx.game;
  const kind = ctx.data.kind || 'purple';
  const mari = game.characters?.stage?.('mari', mariSpot(game));
  ctx.data.mariRoot = mari;
  const mariHead = headOf(mari, 1.5);
  const g = giveSpot(game);
  const ids = [
    's3.flowers.give.01',
    `s3.flowers.${kind}.01`,
    `s3.flowers.${kind}.02`,
    `s3.flowers.${kind}.03`,
    's3.flowers.end.01',
  ];
  const total = runLength(ids, 0.8, 0.35) + 1.4;
  const cut = [3.2, 2.6, Math.max(4, total - 3.2 - 2.6 - 3.4), 3.4];
  return {
    id: 's3.flowers.give',
    player: { at: g },
    readyMaxMs: 9000,
    shots: [
      {
        dur: cut[0],
        mm: 28,
        from: {
          pos: shopPoint(game, 6.4, 4.2, 1.9),
          look: shopPoint(game, 2.7, -0.4, 1.3),
        },
        to: { pos: shopPoint(game, 5.7, 3.4, 1.75) },
        aperture: 1.0,
      },
      {
        dur: cut[1],
        mm: 55,
        from: { pos: shopPoint(game, 1.4, -1.5, 1.62), look: 'player' },
        aperture: 1.9,
      },
      {
        dur: cut[2],
        mm: 60,
        from: { pos: shopPoint(game, 3.6, 0.5, 1.62), look: mariHead },
        aperture: 2.0,
      },
      {
        dur: cut[3],
        mm: 35,
        cut: 'dissolve',
        from: {
          pos: shopPoint(game, 3.0, -3.4, 1.6),
          look: shopPoint(game, 2.7, -0.4, 1.4),
        },
        to: { pos: shopPoint(game, 3.5, -4.0, 1.7) },
        aperture: 1.4,
      },
    ],
    lines: lineRun(ids, 0.8, 0.35),
    events: [
      { at: 0.2, run: () => holdBouquet(ctx) },
      { at: cut[0] + cut[1] + 0.3, run: () => handOver(ctx), always: true },
    ],
    end: { player: { at: g } },
  };
}

// the flowers go from his hand to hers
function handOver(ctx) {
  if (ctx.data.handed || !ctx.data.mariRoot) return;
  ctx.data.handed = true;
  const b = ctx.data.bouquet || buildBouquet(ctx.data.kind || 'purple');
  b.parent?.remove(b);
  b.position.set(0, 0, 0);
  b.scale.setScalar(1);
  const off = attachToBone(
    ctx.data.mariRoot,
    /LeftHand$/i,
    b,
    [-0.02, -0.04, 0.05],
    [Math.PI / 2 + 0.3, 0, 0],
  );
  ctx.track(b, off);
}

async function pickBouquet(ctx) {
  const game = ctx.game;
  const have = cash(game);
  const keys = Object.keys(BOUQUETS);
  const kind =
    (await choose(ctx, {
      kicker: 'Bloom & Tide Flowers',
      title: 'Bouquets',
      options: keys.map((k) => ({
        key: k,
        label: `${BOUQUETS[k].label} · ${money(BOUQUETS[k].price)}`,
        hint:
          have >= BOUQUETS[k].price
            ? BOUQUETS[k].hint
            : `Not enough cash (${money(have)}).`,
        off: have < BOUQUETS[k].price && k !== 'purple',
      })),
    })) || 'purple';
  const price = BOUQUETS[kind].price;
  // the cheapest one, she lets him have it for what he has
  const paid = pay(
    game,
    Math.min(price, cash(game)),
    BOUQUETS[kind].label,
    'Bloom & Tide Flowers',
  );
  ctx.data.kind = kind;
  ctx.data.spent = paid ? Math.min(price, have) : 0;
  ctx.story.state.set('mari.flowers', kind);
}

export default defineMission({
  id: FLOWERS,
  title: 'Flowers',
  giver: 'Mari',
  color: '#ff7ab8',
  requires: REQUIRES[FLOWERS],
  start: {
    marker: true,
    at: (game) => ({ ...front3(game, 'florist', 4.6, -1.0, Math.PI) }),
  },
  end: { at: (game) => giveSpot(game) },
  flags: { 'mari.gift.flowers': true },
  async setup(ctx) {
    await playAs(ctx, 'nico');
    setHour(ctx.game, HOURS3.flowers);
    await loadCast([CAST3.rosa]);
    ctx.data.F = await openFlorist(ctx, standAt(ctx.game));
    ctx.spawnActor('rosa', {
      person: CAST3.rosa,
      at: ctx.data.F.spot('florist'),
      pose: 'idle_f',
    });
    ctx.game.characters?.stage?.('mari', mariSpot(ctx.game));
  },
  steps: [
    {
      id: 'stand',
      text: 'Talk to the florist.',
      trigger: { talk: { at: 'rosa', name: 'Rosa', r: 2.4 } },
      auto(ctx) {
        const b = ctx.data.F.spot('buyer');
        ctx.game.teleport(b.x, null, b.z, b.heading);
        setTimeout(
          () =>
            dispatchEvent(
              new KeyboardEvent('keydown', { code: 'KeyE', key: 'e' }),
            ),
          400,
        );
      },
    },
    { id: 'greet', cutscene: greetScene },
    {
      id: 'pick',
      text: 'Choose the flowers.',
      waypoint: false,
      async enter(ctx) {
        await pickBouquet(ctx);
      },
      auto(ctx) {
        const open = ctx.story.choiceOpen;
        if (!open) return;
        const row =
          open.rows.find((r) => r.key === 'white' && !r.off) ||
          open.rows.find((r) => !r.off);
        open.pick(row.key);
      },
    },
    { id: 'wrap', cutscene: wrapScene },
    {
      id: 'mari',
      text: 'Bring the flowers to Mari at the dive shop.',
      checkpoint: {
        at: (game) => front3(game, 'florist', 4.6, -1.0, Math.PI),
        restore(ctx) {
          ctx.data.kind = ctx.story.state.get('mari.flowers') || 'purple';
        },
      },
      enter(ctx) {
        holdBouquet(ctx);
      },
      trigger: { reach: { at: (ctx) => giveSpot(ctx.game), r: 3.2 } },
    },
    { id: 'give', cutscene: giveScene },
  ],
  onPass(ctx) {
    spentOnCard(ctx, ctx.data.spent);
  },
});
