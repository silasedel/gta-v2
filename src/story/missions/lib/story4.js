// Shared helpers for the repeatable jobs after the story (story4.* missions: car theft orders, the small money jobs,
// the swamp run, the air base tracker): picking a random variant, places from the live map, phone texts from the
// job givers, and the job lines (stable ids, voiced through the story subtitle like every other story line).
// Not a mission file (the loader only reads src/story/missions/*.js).
import { subtitle } from '../../ui.js';

// ---------------------------------------------------------------- variants
// A variant for this run of a repeatable job: never the same one twice in a row (remembered in the story state).
export function pickVariant(ctx, key, list) {
  const S = ctx.story.state;
  const last = S.get(`${key}.last`, -1);
  let i = Math.floor(Math.random() * list.length);
  if (list.length > 1 && i === last) i = (i + 1) % list.length;
  S.set(`${key}.last`, i);
  return { i, v: list[i] };
}

// How many times a job has been passed (its payouts grow a little with the reputation)
export const timesDone = (ctx, id) => ctx.story.state.done[id] || 0;

// ---------------------------------------------------------------- places
// Storefronts on the live map near a point, `min`..`max` m away, optionally of some kinds; each comes back as the spot
// on the street `out` m in front of its door: { x, z, heading (facing the street), name, kind, id }.
export function storefronts(game, at, min, max, kinds = null, out = 5) {
  const list = [];
  for (const sf of game.city?.storefronts || []) {
    if (kinds && !kinds.includes(sf.kind)) continue;
    const d = Math.hypot(sf.x - at.x, sf.z - at.z);
    if (d < min || d > max) continue;
    const fx = Math.sin(sf.facing);
    const fz = Math.cos(sf.facing);
    list.push({
      x: sf.fx + fx * out,
      z: sf.fz + fz * out,
      heading: sf.facing,
      name: sf.street || sf.kind,
      kind: sf.kind,
      id: sf.id,
      d,
    });
  }
  return list;
}

export function pickOne(list) {
  return list.length ? list[Math.floor(Math.random() * list.length)] : null;
}

// ---------------------------------------------------------------- phone
// A text from a job giver: it lands in the phone's Messages (thread `id`) and shows as a toast.
export function textFrom(game, id, who, text) {
  try {
    game.phone?.data?.addMessage?.(id, text);
  } catch (e) {
    /* the phone is optional */
  }
  game.audio?.play?.('phoneText');
  game.hud?.notify?.(`${who}: ${text}`, 7000);
}

// The car's make and model as the game names it (catalog label), else its class
export function carLabel(v) {
  return v?.spec?.label || v?.typeKey || 'car';
}

// ---------------------------------------------------------------- lines
export const LINES4 = {
  // car theft orders (Gus, the chop shop)
  's4.carOrder.brief.01': {
    who: 'Gus',
    text: 'Got an order for you. Details are on your phone. Clean, no dents, no cops behind you.',
  },
  's4.carOrder.drop.01': {
    who: 'Gus',
    text: 'Not a scratch. You know, you might be good at this.',
  },
  's4.carOrder.dented.01': {
    who: 'Gus',
    text: 'What did you do, drive it through a fence? I’m taking that out of your end.',
  },
  's4.carOrder.hot.01': {
    who: 'Gus',
    text: 'Not with the cops on you. Lose them, then come back.',
  },
  // the small jobs (Pearl: deliveries and repos; Hal: boat runs; Tito: races)
  's4.delivery.pickup.01': {
    who: 'Pearl',
    text: 'Box is on the counter. Don’t shake it, don’t open it, don’t be late.',
  },
  's4.delivery.done.01': {
    who: 'Customer',
    text: 'About time. Here. Tell Pearl thanks.',
  },
  's4.repo.brief.01': {
    who: 'Pearl',
    text: 'Guy stopped paying on his car three months ago. Bring it to my lot.',
  },
  's4.repo.owner.01': {
    who: 'Owner',
    text: 'Hey! HEY! That’s my car! I’m calling the cops!',
  },
  's4.repo.done.01': {
    who: 'Pearl',
    text: 'Repossessed and parked. That’s the easiest money in the Keys.',
  },
  's4.delivery.brief.01': {
    who: 'Pearl',
    text: 'You want work? I’ve always got work. Today it’s a box across town. Tomorrow, who knows.',
  },
  's4.repo.home.01': {
    who: 'Owner',
    text: 'You can’t just take it! I was going to pay!',
  },
  's4.boatRun.brief.01': {
    who: 'Hal',
    text: 'Cooler’s full of fish, the restaurant wants it cold. Clock’s running.',
  },
  's4.boatRun.done.01': {
    who: 'Hal',
    text: 'Still cold. You’ve got a future in seafood.',
  },
  's4.race.brief.01': {
    who: 'Tito',
    text: 'Highway, my route, my rules. Beat me to the line and the pot is yours.',
  },
  's4.race.win.01': { who: 'Tito', text: 'Okay, okay. Rematch. Not today.' },
  's4.race.lose.01': {
    who: 'Tito',
    text: 'Too slow, my friend. Pay up next time.',
  },
  // the swamp (Earl's moonshine)
  's4.moonshine.brief.01': {
    who: 'Earl',
    text: 'Six jugs in the shack on the hammock. The fish camp pays cash on delivery.',
  },
  's4.moonshine.brief.02': {
    who: 'Earl',
    text: 'Game warden runs the main slough at dusk. Take the back water if you’re smart.',
  },
  's4.moonshine.warden.01': {
    who: 'Warden',
    text: 'Airboat, cut your engine! Florida Fish and Wildlife!',
  },
  's4.moonshine.done.01': {
    who: 'Buyer',
    text: 'Earl’s finest. Here’s your money. Tell him the next batch is spoken for.',
  },
  // the air base (Lou: the tracker)
  's4.tracker.brief.01': {
    who: 'Lou',
    text: 'The base sends a Humvee down the highway every time customs gets a tip. I want to know where it goes.',
  },
  's4.tracker.brief.02': {
    who: 'Lou',
    text: 'Tracker goes under the back bumper. Same rules as last time: nobody sees you.',
  },
  's4.tracker.done.01': {
    who: 'Lou',
    text: 'Signal’s up. Now we know when they’re coming. Out you go.',
  },
};

// Same shapes as story2Lines.js: a cutscene line, and a line during play (subtitle + event; the subtitle plays the
// recorded voice when one exists)
export function line4(id, at, ms) {
  const l = LINES4[id];
  return {
    id,
    at,
    who: l.who,
    text: l.text,
    ms: ms ?? Math.max(1800, 900 + l.text.length * 48),
  };
}

export function say4(ctx, id) {
  const l = LINES4[id];
  if (!l) return 0;
  const ms = Math.max(1800, 900 + l.text.length * 48);
  subtitle(l.who, l.text, ms);
  ctx.game.emit?.('story:line', { id, who: l.who, text: l.text });
  return ms / 1000;
}
