// Every subtitled line of the story3.* missions (the casino job and Mari's errands), as data with stable ids, so a
// voice pass can record and attach audio per line later without touching the missions. Ids:
// s3.<mission>.<scene>.<nn>. `who` is the speaker shown in the subtitle; the voice system keys on `id`.
// Not a mission file (the loader only reads src/story/missions/*.js).

export const LINES = {
  // ---------------------------------------------------------------- House Money (Lou; the Golden Palm casino)
  's3.casino.brief.01': {
    who: 'Lou',
    text: 'Golden Palm. Vale’s been a comped high roller here for ten years.',
  },
  's3.casino.brief.02': { who: 'Lou', text: 'Tonight he wants a refund.' },
  's3.casino.brief.03': { who: 'Nico', text: 'How big a refund?' },
  's3.casino.brief.04': {
    who: 'Lou',
    text: 'The cage float. Fridays they keep two hundred grand behind that counter.',
  },
  's3.casino.brief.05': {
    who: 'Lou',
    text: 'No crew, no drills. You walk in a guest, you walk out a guest with a heavy bag.',
  },
  's3.casino.brief.06': { who: 'Nico', text: 'And the guards?' },
  's3.casino.brief.07': {
    who: 'Lou',
    text: 'Give them something better to look at. Your call how. I’m in your ear.',
  },
  's3.casino.inside.01': {
    who: 'Lou',
    text: 'Take a walk. Cage, staff door, the fire alarm, the big slots. Don’t stare.',
  },
  's3.casino.case.cage': {
    who: 'Lou',
    text: 'That’s the cage. The count room is right behind it.',
  },
  's3.casino.case.door': {
    who: 'Lou',
    text: 'Staff door. Keypad lock, but it fails open when the fire alarm trips.',
  },
  's3.casino.case.alarm': {
    who: 'Lou',
    text: 'Pull station by the restrooms. One pull and the whole floor walks out.',
  },
  's3.casino.case.slots': {
    who: 'Lou',
    text: 'Palm Fortune bank. A big hit brings the pit boss and the cage runner with the cash.',
  },
  's3.casino.choice.01': {
    who: 'Lou',
    text: 'Seen enough. So how do you empty the floor?',
  },
  's3.casino.alarm.01': {
    who: 'PA',
    text: 'Ladies and gentlemen, please walk calmly to the nearest exit.',
  },
  's3.casino.alarm.02': {
    who: 'Lou',
    text: 'That’s the one. Staff door just clicked open. Go.',
  },
  's3.casino.jackpot.01': { who: 'Nico', text: 'Come on, come on…' },
  's3.casino.jackpot.02': {
    who: 'PA',
    text: 'Jackpot on the Palm Fortune bank! Congratulations to our lucky guest!',
  },
  's3.casino.jackpot.03': {
    who: 'Lou',
    text: 'There it goes. Pit boss is walking, and the runner propped the staff door. Go.',
  },
  's3.casino.door.01': {
    who: 'Lou',
    text: 'Count room’s at the end. Don’t run. Running looks guilty.',
  },
  's3.casino.vault.01': {
    who: 'Lou',
    text: 'Fill it. Don’t get greedy, take what fits.',
  },
  's3.casino.vault.02': { who: 'Nico', text: 'Bag’s full.' },
  's3.casino.vault.03': {
    who: 'Lou',
    text: 'Loading dock, back of the corridor. There’s a car waiting outside.',
  },
  's3.casino.out.01': {
    who: 'Lou',
    text: 'Dock door was alarmed. You’ve got company. Drive.',
  },
  's3.casino.lost.01': {
    who: 'Lou',
    text: 'Clean. Bring it to my lockup on Washington.',
  },
  's3.casino.end.01': {
    who: 'Lou',
    text: 'Two hundred and twelve thousand. Vale’s going to frame a chip.',
  },
  's3.casino.end.alarm': {
    who: 'Lou',
    text: 'A fire alarm. Old school. I like old school.',
  },
  's3.casino.end.jackpot': {
    who: 'Lou',
    text: 'Some grandma from Hialeah is going to tell that jackpot story for the rest of her life.',
  },
  's3.casino.end.02': { who: 'Nico', text: 'The house always wins.' },
  's3.casino.end.03': {
    who: 'Lou',
    text: 'Not tonight it didn’t. Here’s your cut.',
  },
  's3.casino.timeup.alarm': {
    who: 'Lou',
    text: 'Fire trucks are out front. Staff are coming back in!',
  },
  's3.casino.timeup.jackpot': {
    who: 'Lou',
    text: 'The pit boss is heading back. Get out of there!',
  },

  // ---------------------------------------------------------------- Something That Shines (Mari; the necklace)
  's3.necklace.call.01': { who: 'Mari', text: 'You know what today is?' },
  's3.necklace.call.02': { who: 'Nico', text: '…Thursday?' },
  's3.necklace.call.03': {
    who: 'Mari',
    text: 'Three months since you stole the wrong car with me in the back seat.',
  },
  's3.necklace.call.04': { who: 'Nico', text: 'Best mistake I ever made.' },
  's3.necklace.call.05': {
    who: 'Mari',
    text: 'Smooth. Prove it. I’m at the shop.',
  },
  's3.necklace.in.01': {
    who: 'Odette',
    text: 'Welcome to Coral Coast Jewelers. Something for someone special?',
  },
  's3.necklace.in.02': {
    who: 'Nico',
    text: 'For someone who notices everything.',
  },
  's3.necklace.in.03': {
    who: 'Odette',
    text: 'Then let’s not get it wrong. Take a look.',
  },
  's3.necklace.metal.01': {
    who: 'Odette',
    text: 'Good eye. Solid, or plated? Plated looks the same for about a year.',
  },
  's3.necklace.solid.01': {
    who: 'Odette',
    text: 'Solid. She’s a lucky woman.',
  },
  's3.necklace.plated.01': {
    who: 'Odette',
    text: 'Plated. It’s the thought, I always say.',
  },
  's3.necklace.broke.01': {
    who: 'Odette',
    text: 'Plated it is, then. Nobody has to know.',
  },
  's3.necklace.wrap.01': {
    who: 'Odette',
    text: 'I’ll wrap it. Give it to her somewhere with good light.',
  },
  's3.necklace.give.01': { who: 'Nico', text: 'Close your eyes.' },
  's3.necklace.give.02': {
    who: 'Mari',
    text: 'If this is a fish, I swear to God…',
  },
  's3.necklace.pricey.01': {
    who: 'Mari',
    text: 'Nico. This is… this is way too much.',
  },
  's3.necklace.pricey.02': {
    who: 'Nico',
    text: 'Then wear it twice as often.',
  },
  's3.necklace.pricey.03': { who: 'Mari', text: 'Tell me you paid for it.' },
  's3.necklace.pricey.04': { who: 'Nico', text: 'Receipt and everything.' },
  's3.necklace.pricey.05': {
    who: 'Mari',
    text: 'That might be the most romantic thing you’ve ever said to me.',
  },
  's3.necklace.cheap.01': { who: 'Mari', text: 'It’s… gold. Ish.' },
  's3.necklace.cheap.02': {
    who: 'Nico',
    text: 'Gold-ish. For a girl who’s trouble-ish.',
  },
  's3.necklace.cheap.03': {
    who: 'Mari',
    text: 'It’s perfect. It’s so completely us.',
  },
  's3.necklace.cheap.04': {
    who: 'Mari',
    text: 'Don’t ever buy me anything expensive. I’d lose it in a week.',
  },
  's3.necklace.end.01': { who: 'Mari', text: 'Help me with the clasp?' },

  // ---------------------------------------------------------------- Say It With Flowers (Mari; the florist)
  's3.flowers.call.01': {
    who: 'Mari',
    text: 'Worst day. A charter stiffed me and the compressor died again.',
  },
  's3.flowers.call.02': { who: 'Nico', text: 'Want me to come by?' },
  's3.flowers.call.03': {
    who: 'Mari',
    text: 'Only if you bring something nicer to look at than your face.',
  },
  's3.flowers.in.01': {
    who: 'Rosa',
    text: 'Bloom and Tide! What’s the occasion, honey?',
  },
  's3.flowers.in.02': { who: 'Nico', text: 'Bad day. Not mine.' },
  's3.flowers.in.03': {
    who: 'Rosa',
    text: 'Ah. Then we want cheerful, not sorry. Sorry is a different bucket.',
  },
  's3.flowers.wrap.01': {
    who: 'Rosa',
    text: 'Keep them out of the sun, and hold them like you mean it.',
  },
  's3.flowers.give.01': {
    who: 'Nico',
    text: 'Delivery for the lady with the bad day.',
  },
  's3.flowers.hibiscus.01': {
    who: 'Mari',
    text: 'Hibiscus? That’s half a tree, Nico.',
  },
  's3.flowers.hibiscus.02': {
    who: 'Nico',
    text: 'The lady said go big or go home.',
  },
  's3.flowers.hibiscus.03': {
    who: 'Mari',
    text: 'They’re beautiful. Thank you. Really.',
  },
  's3.flowers.purple.01': { who: 'Mari', text: 'Purple. You remembered.' },
  's3.flowers.purple.02': {
    who: 'Nico',
    text: 'You said purple’s the only color that doesn’t try too hard.',
  },
  's3.flowers.purple.03': { who: 'Mari', text: 'It doesn’t. I love them.' },
  's3.flowers.white.01': {
    who: 'Mari',
    text: 'White blossoms. Look at you, fancy.',
  },
  's3.flowers.white.02': {
    who: 'Nico',
    text: 'The lady said they smell like a vacation.',
  },
  's3.flowers.white.03': {
    who: 'Mari',
    text: 'Then let’s take one. Soon. I mean it.',
  },
  's3.flowers.end.01': { who: 'Mari', text: 'Okay. Day officially fixed.' },
};

// A cutscene line from the table: { at, who, text, ms, id } (cutscene.js passes the whole line to the voice hook)
export function line(id, at, ms) {
  const l = LINES[id];
  if (!l) {
    console.warn('[story3] no line', id);
    return { at, who: '', text: '', ms: 1 };
  }
  return { id, at, who: l.who, text: l.text, ms: ms ?? lineMs(l.text) };
}

// how long a line stays up
export function lineMs(text) {
  return Math.max(1800, 900 + text.length * 48);
}

// Lines back to back from `at` (s), each `gap` s after the one before ends: a list of cutscene lines
export function lineRun(ids, at = 0.5, gap = 0.3) {
  const out = [];
  let t = at;
  for (const id of ids) {
    const l = line(id, t);
    out.push(l);
    t += l.ms / 1000 + gap;
  }
  return out;
}

// the seconds a lineRun takes
export function runLength(ids, at = 0.5, gap = 0.3) {
  const run = lineRun(ids, at, gap);
  const last = run[run.length - 1];
  return last ? last.at + last.ms / 1000 : at;
}

// A line during play (the subtitle plays its recording when one exists; plus an event). Returns its duration in s.
export function say(ctx, id, ms) {
  const l = LINES[id];
  if (!l) return 0;
  const dur = ms ?? lineMs(l.text);
  ctx.say(l.who, l.text, dur);
  ctx.game.emit?.('story:line', { id, who: l.who, text: l.text });
  return dur / 1000;
}

// Several play lines one after another (awaits them all)
export async function sayAll(ctx, ids, gap = 0.25) {
  for (const id of ids) {
    const s = say(ctx, id);
    await ctx.wait(s + gap);
  }
}
