// Showcase (Nov 24; user: "make sure everything of those is really polished and good so I can do those quickly to test
// it out"). The title menu's Showcase screen jumps straight into one of the five parts picked for the showcase video,
// in the video's order: small things first, the biggest last.
//
// A showcase run is a throwaway game: a new game in memory, with saving switched off for the rest of the session
// (game.save.enabled = false), so the player's real story save is never touched. Restart the game to get saves back.
//
//   prepareShowcase(game, key)  before the world loads: the new game, the story state and where the player stands
//   runShowcase(game, key)      once the player has control: the mission starts (the intro is started by the menu)
import { setHour } from './missions/lib/intro.js';
import { YACHT_PARTY } from '../activities/sites.data.js';
import { INTRO_MISSIONS } from './intro.js';

// the intro showcase starts here, in the floatplane at the swamp camp's dock
export const SHOWCASE_INTRO_FROM = 'intro2.seaplane';

export const SHOWCASE = [
  {
    key: 'intro',
    label: 'The intro',
    sub: 'Straight into the floatplane at the swamp camp: take off and fly home to Key Largo',
  },
  {
    key: 'yacht',
    label: 'Yacht party',
    sub: 'Talk, bribe or swim your way onto the party yacht at night',
  },
  {
    key: 'race',
    label: 'Everglades airboat race',
    sub: 'Four airboats, the gates through the sawgrass',
    mission: 'story5.raceGlades',
  },
  {
    key: 'jet',
    label: 'Fighter jet',
    sub: 'Take a jet off the Key West air base and fly it to Miami',
    mission: 'story5.borrowedWings',
  },
  {
    key: 'casino',
    label: 'Casino heist',
    sub: 'Case the Golden Palm, pick the distraction, empty the count room',
    mission: 'story3.casino',
  },
];

// enough cash on Nico for the yacht bouncer's bribe and any shop on the way
const SHOWCASE_CASH = 5000;

export function showcaseEntry(key) {
  return SHOWCASE.find((s) => s.key === key) || null;
}

function resolveAt(game, at) {
  if (typeof at === 'function') {
    return at(game);
  }
  return at || null;
}

export async function prepareShowcase(game, key) {
  const entry = showcaseEntry(key);
  const story = game.story;
  if (!entry || !story) {
    return false;
  }
  const S = game.save;
  // a new game in memory (newGame writes nothing), then no saves at all for the rest of this session
  await S?.newGame?.({ slot: 'slot1' });
  if (S) {
    S.enabled = false;
  }
  game.showcase = { on: true, key, mission: entry.mission || null };
  story.leaveDevMode?.();

  if (key === 'intro') {
    // user, Nov 26: "whenever I click intro from now on, make it just start with me right there in the plane": every
    // intro part before the floatplane counts as played, so Play's intro path starts intro2.seaplane, and its board
    // step puts Nico in the cockpit at once (intro2.seaplane.js)
    story.state.reset();
    for (const id of INTRO_MISSIONS) {
      if (id === SHOWCASE_INTRO_FROM) break;
      await story.skipMission(id, { save: false, teleport: false });
    }
    story.state.resume = null;
    story.markers.refresh();
    return true;
  }

  // everything else is played as Nico in free roam
  await story.skipIntro({ save: false, teleport: false });
  try {
    const cash = game.wallet?.cash ?? 0;
    if (cash < SHOWCASE_CASH) {
      game.wallet?.earn?.(SHOWCASE_CASH - cash, {
        category: 'gift',
        memo: 'Showcase',
      });
    }
  } catch (e) {
    console.warn('[showcase] cash', e);
  }

  if (key === 'yacht') {
    // the party only runs at night; stand on the shore by the private pier
    setHour(game, 22);
    game.teleport(YACHT_PARTY.x, null, YACHT_PARTY.z, 0);
    return true;
  }

  const def = story.missions.get(entry.mission);
  const at = resolveAt(game, def?.start?.at);
  if (at) {
    game.teleport(at.x, at.y ?? null, at.z, at.heading ?? 0);
  }
  return true;
}

export async function runShowcase(game, key) {
  const entry = showcaseEntry(key);
  if (!entry) {
    return false;
  }
  if (key === 'yacht') {
    // the pier is built once the player is near it (yachtParty.v2.js): then stand at its foot, facing the yacht
    const Y = game.yachtParty?.state;
    for (let i = 0; i < 40 && Y && !Y.geo; i++) {
      await new Promise((r) => setTimeout(r, 250));
    }
    const G = Y?.geo;
    if (G) {
      game.teleport(
        G.shore.x - G.out.x * 7,
        null,
        G.shore.z - G.out.z * 7,
        G.heading,
      );
      game.cameraYaw = G.heading + Math.PI;
    }
    game.hud?.notify?.(
      'The party yacht is at the end of the pier. Dress up, talk to the bouncer, or swim to the back ladder.',
      7000,
    );
    return true;
  }
  if (!entry.mission) {
    return false;
  }
  // right after the intro skip a cutscene or the free-roam hand-over can still be busy and the runner refuses the
  // start (returns false): try again for a few seconds
  for (let i = 0; i < 20; i++) {
    if (game.story.active?.def?.id === entry.mission) {
      return true;
    }
    const ok = await game.story.startMission(entry.mission, {
      from: 'showcase',
    });
    if (ok) {
      return true;
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  console.warn('[showcase] could not start', entry.mission);
  return false;
}
