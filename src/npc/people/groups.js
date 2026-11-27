// Southline — who stands together (r7-groups; user, Nov 18 #23: "about 10 NPCs stand clumped together doing nothing ...
// mismatched: old people, a little girl, a random old man"). Shared by the near people (peds.js crowd()) and the far crowd
// tier (people.v2.js spawnGroup). A person here is an entry of public/assets/npc/people/index.json ({ g, age, years, look,
// places }). The first member of a group sets its theme; every other member must be a groupMate of that first person.
import { lookOf, NPC20 } from './casting.js';

export const AGE = (m) => {
  const y = m?.years || 0;
  if (!m) return 'adult';
  if (m.age === 'kid' || (y && y < 13)) return 'kid';
  if (m.age === 'teen' || (y && y < 20)) return 'teen';
  if (m.age === 'elderly' || m.age === 'older' || y >= 60) return 'senior';
  return 'adult';
};
const LOOK_FAM_OLD = {
  business: 'smart',
  evening: 'smart',
  casual: 'easy',
  tourist: 'easy',
  beach: 'easy',
  swim: 'easy',
  sport: 'easy',
  street: 'street',
  gang: 'street',
  worker: 'work',
  staff: 'work',
  rugged: 'work',
  redneck: 'work',
  uniform: 'uniform',
};
// Nov 20 (user: "similar people stick together: business with business, beach-goers together, rural with rural,
// teens together"): the social type of a look class. A group is one social type.
const LOOK_FAM_NEW = {
  business: 'smart',
  evening: 'smart',
  casual: 'easy',
  sport: 'easy',
  tourist: 'beach',
  beach: 'beach',
  swim: 'beach',
  rugged: 'rural',
  redneck: 'rural',
  worker: 'work',
  staff: 'work',
  street: 'street',
  gang: 'street',
  uniform: 'uniform',
};
const LOOK_FAM = NPC20 ? LOOK_FAM_NEW : LOOK_FAM_OLD;
export const famOf = (m) =>
  m ? LOOK_FAM[NPC20 ? lookOf(m) : m.look] || 'easy' : 'easy';
export const yrs = (m) =>
  m?.years ||
  (AGE(m) === 'senior'
    ? 70
    : AGE(m) === 'teen'
      ? 16
      : AGE(m) === 'kid'
        ? 9
        : 32);
export const civ = (m) =>
  famOf(m) !== 'uniform' &&
  !(m?.places || []).some(
    (x) => x === 'police' || x === 'police_swat' || x === 'lifeguard',
  );
export const GROUP_THEMES = {
  friends: {
    n: [2, 4],
    lead: (m) => civ(m) && AGE(m) === 'adult' && famOf(m) !== 'work',
  },
  seniors: { n: [2, 3], lead: (m) => civ(m) && AGE(m) === 'senior' },
  teens: {
    n: [2, 4],
    lead: (m) =>
      civ(m) && (AGE(m) === 'teen' || (AGE(m) === 'adult' && yrs(m) < 23)),
  },
  workers: {
    n: [2, 4],
    lead: (m) =>
      civ(m) && famOf(m) === 'work' && AGE(m) !== 'kid' && AGE(m) !== 'teen',
  },
  business: { n: [2, 3], lead: (m) => civ(m) && m?.look === 'business' },
  family: {
    n: [3, 4],
    lead: (m) =>
      civ(m) &&
      AGE(m) === 'adult' &&
      yrs(m) >= 26 &&
      yrs(m) <= 50 &&
      famOf(m) !== 'work' &&
      famOf(m) !== 'street',
  },
  // Nov 20: fishermen, boat owners, guides and rural folk (the Keys, the Everglades, farm towns)
  locals: {
    n: [2, 4],
    lead: (m) => civ(m) && famOf(m) === 'rural' && AGE(m) !== 'kid',
  },
  // Nov 20: tourists and beach-goers together
  beach: {
    n: [2, 4],
    lead: (m) => civ(m) && famOf(m) === 'beach' && AGE(m) === 'adult',
  },
  night: {
    n: [2, NPC20 ? 4 : 5],
    lead: (m) =>
      civ(m) && AGE(m) === 'adult' && yrs(m) < 42 && famOf(m) !== 'work',
  },
};
const FAM_MIX = NPC20
  ? {
      easy: ['easy'],
      beach: ['beach'],
      street: ['street'],
      smart: ['smart'],
      rural: ['rural'],
      work: ['work'],
      uniform: [],
    }
  : {
      easy: ['easy', 'street'],
      street: ['street', 'easy'],
      smart: ['smart', 'easy'],
      work: ['work'],
      uniform: [],
    };
const sameFam = (L, m) => (FAM_MIX[famOf(L)] || ['easy']).includes(famOf(m));
// may person m join a group whose first member is L (k = this member's slot)?
export function groupMate(theme, L, m, k) {
  if (!civ(m)) return false;
  const a = AGE(m),
    la = AGE(L),
    dy = Math.abs(yrs(m) - yrs(L));
  switch (theme) {
    case 'seniors':
      return a === 'senior' && (!NPC20 || sameFam(L, m));
    case 'teens':
      return (
        (a === 'teen' || (a === 'adult' && yrs(m) < 23)) &&
        dy <= 6 &&
        (!NPC20 || sameFam(L, m))
      );
    case 'locals':
      return famOf(m) === 'rural' && a !== 'kid' && a !== 'teen';
    case 'beach':
      return (
        famOf(m) === 'beach' && (a === 'adult' || a === 'senior') && dy <= 15
      );
    case 'family':
      if (k === 1)
        return (
          a === 'adult' &&
          dy <= 10 &&
          (!L?.g || m.g !== L.g) &&
          famOf(m) !== 'work' &&
          (!NPC20 || sameFam(L, m))
        );
      return a === 'kid' || (a === 'teen' && yrs(L) >= 36);
    case 'workers':
      return (
        famOf(m) === 'work' && (a === 'adult' || a === 'senior') && dy <= 22
      );
    case 'business':
      return (
        (famOf(m) === 'smart' || (!NPC20 && m.look === 'casual')) &&
        a !== 'kid' &&
        a !== 'teen' &&
        dy <= 18
      );
    case 'night':
      return (
        a === 'adult' &&
        dy <= 12 &&
        famOf(m) !== 'work' &&
        (!NPC20 || sameFam(L, m))
      );
    default:
      return a === la && a !== 'kid' && dy <= 12 && sameFam(L, m);
  }
}
export function pickTheme(zone, night, h = 12, area = null) {
  const r = Math.random();
  if (night || zone === 'nightlife') return 'night';
  if (NPC20 && area) {
    const t = pickAreaTheme(area, zone, r, h);
    if (t) return t;
  }
  if (zone === 'port' || zone === 'industrial')
    return r < 0.8 ? 'workers' : 'friends';
  if (zone === 'business' || zone === 'downtown')
    return r < 0.45 ? 'business' : r < 0.75 ? 'friends' : 'workers';
  if (zone === 'beach')
    return r < 0.45
      ? 'friends'
      : r < 0.75 && h > 8 && h < 19
        ? 'family'
        : 'teens';
  // residential / park / keys / anything else
  if (r < 0.28 && h > 7 && h < 20) return 'seniors';
  if (r < 0.5 && h > 8 && h < 20) return 'family';
  if (r < 0.68 && h > 14) return 'teens';
  if (r < 0.8 && h > 6 && h < 18) return 'workers';
  return 'friends';
}

// Nov 20: the group theme by area type (src/npc/people/casting.js areaType), so the people who gather fit the place:
// office pairs in the towers, tourists on the beach, fishermen and locals in the Keys and the glades
const AREA_THEMES = {
  upscale: [
    ['business', 0.55],
    ['friends', 0.25],
    ['workers', 0.1],
    ['teens', 0.1],
  ],
  beach: [
    ['beach', 0.55],
    ['friends', 0.15],
    ['teens', 0.15],
    ['family', 0.15],
  ],
  keys: [
    ['locals', 0.42],
    ['beach', 0.26],
    ['seniors', 0.14],
    ['family', 0.1],
    ['friends', 0.08],
  ],
  rural: [
    ['locals', 0.72],
    ['workers', 0.14],
    ['family', 0.08],
    ['seniors', 0.06],
  ],
};
function pickAreaTheme(area, zone, r, h) {
  const T =
    zone === 'beach' && area !== 'rural'
      ? AREA_THEMES.beach
      : AREA_THEMES[area];
  if (!T) return null;
  for (const [theme, w] of T) {
    r -= w;
    if (r > 0) continue;
    if (theme === 'family' && !(h > 8 && h < 20)) return 'friends';
    return theme;
  }
  return T[0][0];
}
