// Every subtitled line of the story after the intro (story2.* missions), as data with stable ids, so a voice pass can
// record and attach audio per line later without touching the missions. Ids: s2.<mission>.<scene>.<nn>.
// `who` is the speaker shown in the subtitle; the voice system keys on `id`.
// Not a mission file (the loader only reads src/story/missions/*.js).

export const LINES = {
  // ---------------------------------------------------------------- 1. Hardware (Lou; weapon purchase)
  // the call that opens the story after the intro (a little after intro2.home): the L blip at the carport
  's2.hardware.ring.01': {
    who: 'Lou',
    text: 'Nico. Lou. Vale’s happy, so I’m happy. Don’t get used to it.',
  },
  's2.hardware.ring.02': {
    who: 'Lou',
    text: 'Swing by your truck when you’re up. We need to talk about the Sawgrass Boys.',
  },
  's2.hardware.call.01': {
    who: 'Lou',
    text: 'Word got around about the camp. The Sawgrass Boys want to know whose boat that was.',
  },
  's2.hardware.call.02': { who: 'Nico', text: 'Let them wonder.' },
  's2.hardware.call.03': {
    who: 'Lou',
    text: 'They won’t wonder long. And that pistol you took off them won’t cut it.',
  },
  's2.hardware.call.04': {
    who: 'Lou',
    text: 'Ironpine Guns, up off Fifth Avenue. Ask for Boone.',
  },
  's2.hardware.call.05': {
    who: 'Lou',
    text: 'Use my name if you like. Costs you a favor, saves you a few bucks.',
  },
  's2.hardware.boone.01': {
    who: 'Boone',
    text: 'You’re not here for a duck gun.',
  },
  's2.hardware.boone.02': {
    who: 'Nico',
    text: 'Something that works the first time.',
  },
  's2.hardware.boone.03': {
    who: 'Boone',
    text: 'Everything on this wall works the first time. Price is what changes.',
  },
  's2.hardware.lou.01': { who: 'Nico', text: 'Lou sent me.' },
  's2.hardware.lou.02': {
    who: 'Boone',
    text: 'Lou. Fine. Twenty off. Tell him we’re square.',
  },
  's2.hardware.haggle.01': { who: 'Nico', text: 'That price is a joke.' },
  's2.hardware.haggle.02': {
    who: 'Boone',
    text: 'Ten off, and you stop talking.',
  },
  's2.hardware.full.01': {
    who: 'Boone',
    text: 'A man who pays the sticker. I like you already.',
  },
  's2.hardware.bought.01': {
    who: 'Boone',
    text: 'Range is out back if you want to get acquainted.',
  },
  's2.hardware.ambush.01': {
    who: 'Sawgrass',
    text: 'That’s him. The boat guy.',
  },
  's2.hardware.ambush.02': {
    who: 'Sawgrass',
    text: 'Royce says hello, boat guy!',
  },
  's2.hardware.ambush.03': { who: 'Nico', text: 'Good timing.' },
  's2.hardware.fought.01': {
    who: 'Lou',
    text: 'I heard sirens up on Fifth. Tell me that wasn’t you.',
  },
  's2.hardware.fought.02': { who: 'Nico', text: 'Royce says hello.' },
  's2.hardware.fled.01': {
    who: 'Lou',
    text: 'They found you already? Keep moving. I’ll put the word out.',
  },

  // ---------------------------------------------------------------- 2. Past Due (Vale; collecting money)
  's2.pastDue.brief.01': {
    who: 'Vale',
    text: 'Walt Pruitt. Bait and tackle, on the highway by your place.',
  },
  's2.pastDue.brief.02': {
    who: 'Vale',
    text: 'Borrowed eight thousand to fix his roof after the storm.',
  },
  's2.pastDue.brief.03': {
    who: 'Vale',
    text: 'The roof is fixed. My eight thousand is not back.',
  },
  's2.pastDue.brief.04': { who: 'Nico', text: 'You want me to ask nicely?' },
  's2.pastDue.brief.05': {
    who: 'Vale',
    text: 'I want my money. Ask however you like.',
  },
  's2.pastDue.walt.01': {
    who: 'Walt',
    text: 'We’re closed. Sign says open, but we’re closed.',
  },
  's2.pastDue.walt.02': { who: 'Nico', text: 'Vale sends his regards, Walt.' },
  's2.pastDue.lean.01': {
    who: 'Nico',
    text: 'Eight grand. Today. Or the roof comes off again.',
  },
  's2.pastDue.lean.02': {
    who: 'Walt',
    text: 'Okay. Okay. It’s in the… it’s in the back.',
  },
  's2.pastDue.lean.03': { who: 'Walt', text: 'Sorry, son!' },
  's2.pastDue.hear.01': { who: 'Nico', text: 'Talk to me. Where’s the money?' },
  's2.pastDue.hear.02': {
    who: 'Walt',
    text: 'The Sawgrass Boys came round first. Protection, they called it. Took every dime.',
  },
  's2.pastDue.hear.03': {
    who: 'Walt',
    text: 'I’ve got three thousand put away. That’s all of it. That’s the truth.',
  },
  's2.pastDue.hear.04': {
    who: 'Walt',
    text: 'And I hear things. Boats, nights, who runs what. I can be useful.',
  },
  's2.pastDue.hear.05': {
    who: 'Nico',
    text: 'Three now. And you call me when you hear things.',
  },
  's2.pastDue.chase.01': { who: 'Nico', text: 'Walt! You’re sixty years old!' },
  's2.pastDue.chase.02': { who: 'Walt', text: 'Sixty-three!' },
  's2.pastDue.caught.01': {
    who: 'Walt',
    text: 'Alright! Alright. It’s all there. Eight. Count it.',
  },
  's2.pastDue.caught.02': {
    who: 'Walt',
    text: 'That’s groceries for the month in there, too.',
  },
  's2.pastDue.all.01': { who: 'Nico', text: 'Then eat light, Walt.' },
  's2.pastDue.leave.01': {
    who: 'Nico',
    text: 'Keep two. Vale gets six and an excuse from me.',
  },
  's2.pastDue.leave.02': { who: 'Walt', text: 'I won’t forget this.' },
  's2.pastDue.back.01': { who: 'Vale', text: 'Well?' },
  's2.pastDue.back.full': { who: 'Vale', text: 'All of it. You’ll do.' },
  's2.pastDue.back.short': {
    who: 'Vale',
    text: 'Short. Next time, the excuse comes out of your cut.',
  },

  // ---------------------------------------------------------------- 3. Deep Water (Cisco; diving job)
  's2.deepWater.brief.01': {
    who: 'Cisco',
    text: 'Back in ninety-one a Cessna went into the bay off Key Largo. Somebody else’s money on board.',
  },
  's2.deepWater.brief.02': {
    who: 'Cisco',
    text: 'It came down right on top of an old wreck. Nobody looked twice.',
  },
  's2.deepWater.brief.03': { who: 'Nico', text: 'And you looked twice.' },
  's2.deepWater.brief.04': {
    who: 'Cisco',
    text: 'I owe you for the swamp. Half of what’s down there is yours.',
  },
  's2.deepWater.brief.05': {
    who: 'Cisco',
    text: 'Tank’s good for two minutes on the bottom. Don’t make it two.',
  },
  's2.deepWater.site.01': {
    who: 'Cisco',
    text: 'This is it. Mask on, and watch your air.',
  },
  's2.deepWater.case.01': { who: 'Cisco', text: 'That’s one. Keep going.' },
  's2.deepWater.case.02': { who: 'Cisco', text: 'Two. You’re a natural.' },
  's2.deepWater.case.03': {
    who: 'Cisco',
    text: 'Three. That’s the list. The fourth one’s in the hull, if you’re greedy.',
  },
  's2.deepWater.case.04': {
    who: 'Cisco',
    text: 'Greedy and alive. Get up here.',
  },
  's2.deepWater.air.01': {
    who: 'Cisco',
    text: 'You’re low on air. Come up. Now.',
  },
  's2.deepWater.home.01': {
    who: 'Cisco',
    text: 'Thirty years that sat down there. Take her in.',
  },
  's2.deepWater.dock.01': {
    who: 'Cisco',
    text: 'Good water today. I’ll split it with Vale. You split it with nobody.',
  },

  // ---------------------------------------------------------------- 4. Tail Lights (Dex; car chase)
  's2.tailLights.brief.01': {
    who: 'Dex',
    text: 'Somebody in Vale’s counting room is skimming.',
  },
  's2.tailLights.brief.02': {
    who: 'Dex',
    text: 'Every Thursday a gray sedan leaves the bank with a bag that isn’t on the books.',
  },
  's2.tailLights.brief.03': { who: 'Nico', text: 'And today is Thursday.' },
  's2.tailLights.brief.04': {
    who: 'Dex',
    text: 'Run him off the road, or follow him and see who he hands it to. Your call.',
  },
  's2.tailLights.go.01': {
    who: 'Dex',
    text: 'That’s him. Gray sedan, pulling out.',
  },
  's2.tailLights.ram.01': {
    who: 'Dex',
    text: 'Hit him! Put him in the ditch!',
  },
  's2.tailLights.tail.01': {
    who: 'Dex',
    text: 'Not too close. He checks his mirrors.',
  },
  's2.tailLights.close.01': {
    who: 'Dex',
    text: 'Back off, back off, he’ll see us.',
  },
  's2.tailLights.far.01': { who: 'Dex', text: 'We’re losing him!' },
  's2.tailLights.stop.01': {
    who: 'Dex',
    text: 'He’s stopping. There, that’s the drop.',
  },
  's2.tailLights.wreck.01': {
    who: 'Dex',
    text: 'He’s done. Grab the bag before the cops show.',
  },
  's2.tailLights.bag.01': {
    who: 'Dex',
    text: 'Twelve grand of Vale’s money in a gym bag.',
  },
  's2.tailLights.name.01': {
    who: 'Dex',
    text: 'And now we know who he meets. Vale’s going to love this.',
  },

  // ---------------------------------------------------------------- 5. Wheelman (Lou; getaway drive)
  's2.wheelman.brief.01': {
    who: 'Lou',
    text: 'Two of mine are taking an armored drop at the bank on the highway.',
  },
  's2.wheelman.brief.02': {
    who: 'Lou',
    text: 'In, out, ninety seconds. They need a driver who doesn’t panic.',
  },
  's2.wheelman.brief.03': { who: 'Nico', text: 'And when the police come?' },
  's2.wheelman.brief.04': {
    who: 'Lou',
    text: 'There’s a clean car behind the laundromat. Or lose them your way. Just don’t lead them to me.',
  },
  's2.wheelman.wait.01': { who: 'Nico', text: 'In position.' },
  's2.wheelman.out.01': { who: 'Teo', text: 'Go, go, go!' },
  's2.wheelman.out.02': { who: 'Dex', text: 'Alarm tripped early. Drive!' },
  's2.wheelman.swap.01': {
    who: 'Dex',
    text: 'Laundromat. Clean car’s round the back.',
  },
  's2.wheelman.swapped.01': {
    who: 'Teo',
    text: 'New paint, new plates. They’re looking for a different car now.',
  },
  's2.wheelman.lost.01': { who: 'Dex', text: 'We lost them. Breathe.' },
  's2.wheelman.drop.01': {
    who: 'Teo',
    text: 'Smoothest ride I ever had with sirens on.',
  },
  's2.wheelman.drop.02': {
    who: 'Lou',
    text: 'Your share’s in the glove box. Nice driving.',
  },

  // ---------------------------------------------------------------- 6. Inside Woman (Mari and Nico)
  's2.inside.brief.01': {
    who: 'Mari',
    text: 'Royce runs the Sawgrass money out of a parts shop down the highway.',
  },
  's2.inside.brief.02': {
    who: 'Mari',
    text: 'He writes everything in a book. Who pays, who owes, which boats are his.',
  },
  's2.inside.brief.03': {
    who: 'Nico',
    text: 'And you want to walk in and take it.',
  },
  's2.inside.brief.04': {
    who: 'Mari',
    text: 'Nobody looks at me twice in a parts shop. You wait in the car.',
  },
  's2.inside.brief.05': {
    who: 'Nico',
    text: 'Since when do I wait in the car?',
  },
  's2.inside.brief.06': { who: 'Mari', text: 'Since today.' },
  's2.inside.guard.01': { who: 'Guard', text: 'Shop’s round front, lady.' },
  's2.inside.charm.01': {
    who: 'Mari',
    text: 'I know. I was hoping you’d show me round back.',
  },
  's2.inside.charm.02': {
    who: 'Guard',
    text: 'Huh. Give me a minute. I gotta… lock up the gate.',
  },
  's2.inside.lie.01': {
    who: 'Mari',
    text: 'Royce sent me for the book. He’s in a hurry.',
  },
  's2.inside.lie.02': {
    who: 'Guard',
    text: 'Royce don’t send nobody for the book. Wait here. I’m calling him.',
  },
  's2.inside.book.01': {
    who: 'Mari',
    text: 'Got it. Nico, the back gate. Now.',
  },
  's2.inside.switch.01': { who: 'Nico', text: 'On my way.' },
  's2.inside.pickup.01': { who: 'Mari', text: 'Drive. They’re coming out.' },
  's2.inside.chase.01': { who: 'Mari', text: 'Truck behind us. Lose him.' },
  's2.inside.lost.01': { who: 'Mari', text: 'Gone. Take us to Vale.' },
  's2.inside.end.01': {
    who: 'Vale',
    text: 'Royce’s book. You two make a good team.',
  },
  's2.inside.end.02': {
    who: 'Mari',
    text: 'We make a better one when he waits in the car.',
  },

  // ---------------------------------------------------------------- 7. Clean Sweep (Lou; stealth at the air station)
  's2.sweep.brief.01': {
    who: 'Lou',
    text: 'The customs plane that keeps flying over our water lives at the air station in Key West.',
  },
  's2.sweep.brief.02': {
    who: 'Lou',
    text: 'Their patrol schedule sits in a binder in the operations shed. Paper. Nobody hacks paper.',
  },
  's2.sweep.brief.03': {
    who: 'Lou',
    text: 'Cut the fence on the mangrove side, or ride in with the fuel crew in their coveralls.',
  },
  's2.sweep.brief.04': {
    who: 'Lou',
    text: 'Either way: nobody sees you, nobody gets hurt. One shot and the base locks down.',
  },
  's2.sweep.fence.01': { who: 'Nico', text: 'Fence it is.' },
  's2.sweep.crew.01': {
    who: 'Nico',
    text: 'Coveralls. Head down, walk like I belong.',
  },
  's2.sweep.crew.02': {
    who: 'Lou',
    text: 'Don’t stand next to anyone long. Coveralls don’t talk well.',
  },
  's2.sweep.inside.01': {
    who: 'Lou',
    text: 'Ops shed is the low building by the tower. Binder’s on the desk.',
  },
  's2.sweep.got.01': {
    who: 'Nico',
    text: 'Got it. Patrols, every night for six weeks.',
  },
  's2.sweep.got.02': {
    who: 'Lou',
    text: 'Beautiful. Now walk out the way you came in.',
  },
  's2.sweep.out.01': {
    who: 'Lou',
    text: 'You’re clear. I owe you a drink. Maybe two.',
  },

  // ---------------------------------------------------------------- 8. Night Run (Cisco; boat job)
  's2.nightRun.brief.01': {
    who: 'Cisco',
    text: 'Thanks to Lou’s binder we know the cutter is in port tonight. One police boat on the water, that’s it.',
  },
  's2.nightRun.brief.02': {
    who: 'Cisco',
    text: 'Ten bales to the fish house in Marathon. Buyer’s name is Ines. She doesn’t wait.',
  },
  's2.nightRun.brief.03': {
    who: 'Nico',
    text: 'One boat. I can live with one boat.',
  },
  's2.nightRun.brief.04': {
    who: 'Cisco',
    text: 'Then live with it quietly. Lights off past the bridge.',
  },
  's2.nightRun.patrol.01': {
    who: 'Cisco',
    text: 'Light on the water, ahead. That’s our police boat.',
  },
  's2.nightRun.patrol.02': {
    who: 'Cisco',
    text: 'Kill the lights and hug the mangroves, or open her up and outrun him.',
  },
  's2.nightRun.dark.01': { who: 'Nico', text: 'Lights off.' },
  's2.nightRun.run.01': { who: 'Nico', text: 'Hold on to something.' },
  's2.nightRun.seen.01': {
    who: 'Police',
    text: 'Vessel without lights, heave to! Heave to!',
  },
  's2.nightRun.slipped.01': {
    who: 'Cisco',
    text: 'He’s looking the other way. Keep going.',
  },
  's2.nightRun.ines.01': {
    who: 'Ines',
    text: 'You’re late. You’re also not followed. I’ll take late.',
  },
  's2.nightRun.ines.02': {
    who: 'Ines',
    text: 'Tell Vale the next one is twice the size.',
  },
  's2.nightRun.vale.01': {
    who: 'Vale',
    text: 'Ines called. She likes you. Nobody likes anybody.',
  },
  's2.nightRun.vale.02': {
    who: 'Vale',
    text: 'Get some sleep. You and Mari, both. Things get bigger from here.',
  },
};

// A cutscene line from the table: { at, who, text, ms, id } (cutscene.js passes the whole line to the voice hook)
export function line(id, at, ms) {
  const l = LINES[id];
  if (!l) {
    console.warn('[story2] no line', id);
    return { at, who: '', text: '', ms: 1 };
  }
  return {
    id,
    at,
    who: l.who,
    text: l.text,
    ms: ms ?? Math.max(1800, 900 + l.text.length * 48),
  };
}

// A line during play (the subtitle plays its recording when one exists: src/audio/voice.v2.js; plus an event), ms from the length when not given. Returns its duration in s.
export function say(ctx, id, ms) {
  const l = LINES[id];
  if (!l) return 0;
  const dur = ms ?? Math.max(1800, 900 + l.text.length * 48);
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
