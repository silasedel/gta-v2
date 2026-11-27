// Free roam, autosave and Continue (Phase B, Nov 21).
//
// - Free roam gate: while the intro chain is being played, the pause map, the side jobs (K board) and the
//   activity sites stay closed. Once the intro is over (intro2.home passed, or Free Roam skipped it) they open with
//   a "Free roam unlocked" card, and a HUD card above the minimap names the next story mission and how far it is.
//   story.roamLocked() is the one check other systems call (jobs.v2.js, activities/common.js).
// - Autosave policy: every autosave (mission passed, safehouse, the timer in save.js) passes through
//   safeToSave(). Never mid-mission, in a cutscene, while wanted, dead, busted or down; a refused save is kept and
//   written the moment it is safe again. Nothing is saved while dev mode is on (saves hold real, non-dev state
//   only), and Restart Story leaves dev mode.
// - Safehouses: walking or driving into Nico's house, Mari's place above the dive shop or a property you own or rent
//   autosaves there (once a minute at most per house).
// - The 'loadout' save slice: the active character's weapons, ammo, clips and attachments (the core 'player' slice
//   only keeps the weapon in hand; the other character's loadout rides in 'characters').
// - The 'stash' save slice: the cash in the floor safe (src/gameplay/stash.js; never written in dev mode, like
//   every save).
// - Continue: story.latestAutosave() / story.continueSave() load the newest autosave or manual save (never the
//   exit snapshot, which can be taken mid-chase).
//
// Events: 'story:freeRoam' { unlocked }, 'autosave:deferred' { reason, why }, 'story:restart'.
import { INTRO_MISSIONS, FREE_ROAM_UNLOCK } from './intro.js';
import { CHAIN as STORY2_CHAIN } from './missions/lib/story2.js';
import { getStash } from '../gameplay/stash.js';
import { STORY_PINK } from './markers.js';

const SAFEHOUSE_R = 24; // m around a safehouse's spot that count as "home"
const SAFEHOUSE_GAP = 60; // s between two safehouse autosaves of the same house
const DEFER_CHECK = 1; // s between checks of a refused autosave
const LOCK_CLASS = 'sl-roam-locked';

export function createFreeRoam(game, story) {
  const P = game.player;
  const R = {
    pendingSave: null, // reason of an autosave that was refused (written once it is safe)
    lastWhy: null,
    inside: new Map(), // safehouse id -> inside last check
    savedAt: new Map(), // safehouse id -> game clock of its last autosave
    deferT: 0,
    houseT: 0,
    cardT: 0,
    unlockedOnce: false,
    log: [],
  };
  const now = () => game.clock?.elapsed ?? performance.now() / 1000;
  const note = (kind, data = {}) => {
    R.log.push({ t: +now().toFixed(1), kind, ...data });
    if (R.log.length > 60) R.log.shift();
  };

  // ---------------------------------------------------------------- free roam gate
  // Locked only while the intro is actually being played: a game with no story progress at all (tests, a dev boot
  // without the menu) keeps everything open.
  function roamLocked() {
    if (story.introComplete()) return false;
    if (story.state.isUnlocked(FREE_ROAM_UNLOCK)) return false;
    if (story.active?.def?.intro) return true;
    return INTRO_MISSIONS.some((id) => story.state.isDone(id));
  }
  story.roamLocked = roamLocked;
  story.roamOpen = () => !roamLocked();

  let lockShown = null;
  function paintLock() {
    const locked = roamLocked();
    if (locked === lockShown) return;
    lockShown = locked;
    document.body.classList.toggle(LOCK_CLASS, locked);
  }

  // ---------------------------------------------------------------- autosave policy
  function unsafeReason() {
    const S = game.save;
    const ui = game.ui || {};
    if (!S?.loaded) return 'no game';
    if (game.dev?.on) return 'dev';
    if (ui.title || game.frontEnd?.active) return 'title';
    if (story.active) return 'mission';
    if (story.cutscenes?.active || P.script?.cutscene) return 'cutscene';
    if ((game.wanted?.level || 0) > 0) return 'wanted';
    if (ui.dead || ui.arrested || ui.busted || (P.health ?? 100) <= 0)
      return 'dead';
    if (P.ragdoll) return 'down';
    const A = game.police?.arrest;
    if (A && (A.busy || A.surrendered || A.jail)) return 'arrest';
    return null;
  }
  story.unsafeToSave = unsafeReason;
  story.safeToSave = () => !unsafeReason();

  // Every save goes through here: dev state is never written; autosaves wait for a safe moment.
  function wrapSave() {
    const S = game.save;
    if (!S?.save || S.__freeRoamWrapped) return;
    const rawSave = S.save;
    const rawExit = S.saveExitSync;
    S.__freeRoamWrapped = true;
    S.rawSave = rawSave;
    S.save = (opts = {}) => {
      if (game.dev?.on) {
        note('refused', { why: 'dev', reason: opts.reason || null });
        return Promise.resolve({ ok: false, reason: 'dev' });
      }
      if (opts.kind === 'auto' && !opts.force) {
        // the timer's autosave (no reason) only runs in free roam
        if (!opts.reason && roamLocked())
          return Promise.resolve({ ok: false, reason: 'intro' });
        const why = unsafeReason();
        if (why) {
          // one save is pending at a time; a named reason (a mission) is kept over the timer's
          if (opts.reason || !R.pendingSave)
            R.pendingSave = opts.reason || 'timer';
          R.lastWhy = why;
          note('deferred', { why, reason: R.pendingSave });
          game.emit?.('autosave:deferred', { reason: R.pendingSave, why });
          return Promise.resolve({ ok: false, reason: 'deferred', why });
        }
        R.pendingSave = null;
      }
      return rawSave(opts).then((r) => {
        if (r?.ok && opts.kind === 'auto')
          note('saved', { reason: opts.reason || 'timer' });
        return r;
      });
    };
    if (rawExit) S.saveExitSync = () => (game.dev?.on ? false : rawExit());
  }
  wrapSave();

  function deferredTick(dt) {
    if (!R.pendingSave) return;
    R.deferT -= dt;
    if (R.deferT > 0) return;
    R.deferT = DEFER_CHECK;
    if (unsafeReason()) return;
    const reason = R.pendingSave;
    R.pendingSave = null;
    game.save?.save?.({ kind: 'auto', reason: reason + ' (deferred)' });
  }

  // ---------------------------------------------------------------- safehouses
  function safehouses() {
    const out = [];
    const H = game.nicoHouse;
    const hs = H?.spot || H?.anchors?.spawnYard?.pos;
    if (hs && Number.isFinite(hs.x))
      out.push({ id: 'nicoHouse', name: 'Nico’s house', x: hs.x, z: hs.z });
    out.push({
      id: 'mariHome',
      name: 'Mari’s place',
      x: -1164.4,
      z: 5472.8,
    });
    let props = [];
    try {
      props = game.property?.accessible?.() || [];
    } catch (e) {
      props = [];
    }
    for (const p of props) {
      if (!Array.isArray(p.pos)) continue;
      // the house set piece and its property record are the same home: one safehouse
      const near = out.some(
        (h) => Math.hypot(h.x - p.pos[0], h.z - p.pos[2]) < SAFEHOUSE_R * 2,
      );
      if (near) continue;
      out.push({ id: 'prop:' + p.id, name: p.name, x: p.pos[0], z: p.pos[2] });
    }
    return out;
  }
  story.safehouses = safehouses;

  function safehouseTick(dt) {
    R.houseT -= dt;
    if (R.houseT > 0) return;
    R.houseT = 0.5;
    if (!game.save?.loaded || game.ui?.title) return;
    const pp = P.position;
    for (const h of safehouses()) {
      const inside = Math.hypot(pp.x - h.x, pp.z - h.z) < SAFEHOUSE_R;
      const was = R.inside.get(h.id);
      R.inside.set(h.id, inside);
      // the first check after a load only records where he stands
      if (was === undefined || !inside || was) continue;
      const last = R.savedAt.get(h.id) ?? -1e9;
      if (now() - last < SAFEHOUSE_GAP) continue;
      R.savedAt.set(h.id, now());
      note('safehouse', { id: h.id });
      game.save?.save?.({ kind: 'auto', reason: 'safehouse:' + h.id });
    }
  }
  game.on?.('loaded', () => R.inside.clear());

  // ---------------------------------------------------------------- loadout slice
  game.save?.register?.('loadout', {
    version: 1,
    order: 41, // after 'player' (40), before 'characters' (45)
    save: () => ({
      inventory: Array.isArray(P.inventory) ? P.inventory.slice() : ['fist'],
      ammo: { ...(P.ammo || {}) },
      clip: { ...(P.clip || {}) },
      weapon: P.weapon || 'fist',
      mods: JSON.parse(JSON.stringify(P.weaponMods || {})),
    }),
    load: (d) => {
      // a new game keeps whatever the weapons module starts him with
      if (!d) return;
      P.inventory =
        Array.isArray(d.inventory) && d.inventory.length
          ? d.inventory.slice()
          : ['fist'];
      if (!P.inventory.includes('fist')) P.inventory.unshift('fist');
      P.ammo = { ...(P.ammo || {}), ...(d.ammo || {}) };
      P.clip = { ...(d.clip || {}) };
      if (d.mods) P.weaponMods = d.mods;
      P.weapon = P.inventory.includes(d.weapon) ? d.weapon : 'fist';
      game.emit?.('weaponChange', { weapon: P.weapon });
    },
  });

  // ---------------------------------------------------------------- stash slice
  // the floor safe's cash (src/gameplay/stash.js): a new game (no data) starts it empty
  getStash(game);
  game.save?.register?.('stash', {
    version: 1,
    order: 6, // after 'money' (5)
    save: () => getStash(game).toSave(),
    load: (d) => getStash(game).fromSave(d || null),
  });

  // ---------------------------------------------------------------- Continue
  // The newest autosave or manual save over every slot: { slot, kind, savedAt, meta } or null.
  story.latestAutosave = async () => {
    const S = game.save;
    if (!S?.list) return null;
    let best = null;
    let list = [];
    try {
      list = await S.list();
    } catch (e) {
      return null;
    }
    for (const s of list) {
      for (const kind of ['auto', 'manual']) {
        const m = s.records?.[kind];
        if (!m) continue;
        if (!best || (m.savedAt || 0) > best.savedAt)
          best = { slot: s.slot, kind, savedAt: m.savedAt || 0, meta: m };
      }
    }
    return best;
  };
  story.continueSave = async () => {
    const best = await story.latestAutosave();
    if (!best) return { ok: false, reason: 'no_save' };
    const r = await game.save.load(best.slot, best.kind);
    if (r?.ok) note('continue', { slot: best.slot, kind: best.kind });
    return r;
  };

  // ---------------------------------------------------------------- Restart Story leaves dev mode
  story.leaveDevMode = () => {
    try {
      if (game.dev?.on) game.dev.setOn?.(false);
    } catch (e) {
      console.warn('[freeRoam] dev mode off', e);
    }
    game.emit?.('story:restart', {});
  };

  // ---------------------------------------------------------------- the unlock moment
  story.state.onChange((what, key) => {
    if (what !== 'unlock' || key !== FREE_ROAM_UNLOCK) return;
    paintLock();
    game.emit?.('story:freeRoam', { unlocked: true });
    // skipping the intro from the menu happens under the loading screen: the card waits for the world
    setTimeout(showUnlockCard, 2500);
  });

  function showUnlockCard() {
    if (R.unlockedOnce) return;
    // a showcase run (src/story/showcase.js) skips the intro to get there: no unlock card, no route over its shot
    if (game.showcase?.on) {
      R.unlockedOnce = true;
      return;
    }
    if (game.ui?.title || game.frontEnd?.active || story.cutscenes?.active) {
      setTimeout(showUnlockCard, 1500);
      return;
    }
    R.unlockedOnce = true;
    const el = cardEl();
    el.unlock.classList.add('on');
    setTimeout(() => el.unlock.classList.remove('on'), 6500);
    // route to the next story mission once, the player can clear it on the map
    const next = nextMarker();
    if (next && !game.waypoint) game.waypoint = { x: next.at.x, z: next.at.z };
    note('unlockCard', { next: next?.def?.id || null });
  }

  // ---------------------------------------------------------------- next story marker
  function nextMarker() {
    const shown = story.markers?.shown;
    if (!shown || !shown.size) return null;
    const pp = P.position;
    let best = null;
    let bestScore = Infinity;
    for (const [id, m] of shown) {
      const d = Math.hypot(pp.x - m.at.x, pp.z - m.at.z);
      const order = STORY2_CHAIN.indexOf(id);
      // the main chain first (in order), then the nearest of the rest
      const score = order >= 0 ? order * 1e6 : 1e8 + d;
      if (score < bestScore) {
        bestScore = score;
        best = { id, def: m.def, at: m.at, dist: d };
      }
    }
    return best;
  }
  story.nextMarker = nextMarker;

  let card = null;
  function cardEl() {
    if (card) return card;
    const st = document.createElement('style');
    st.textContent = CSS;
    document.head.appendChild(st);
    const next = document.createElement('div');
    next.className = 'sl-next';
    next.innerHTML =
      '<span class="sl-next-k">NEXT STORY</span>' +
      '<span class="sl-next-row"><i class="sl-next-b"></i>' +
      '<b class="sl-next-t"></b></span>' +
      '<span class="sl-next-s"></span>';
    const unlock = document.createElement('div');
    unlock.className = 'sl-unlock';
    unlock.innerHTML =
      '<small>THE KEYS ARE YOURS</small><h2>FREE ROAM UNLOCKED</h2>' +
      '<p>The map, side jobs and activities are open. Story jobs are the ' +
      'pink letters on your map.</p>';
    const saved = document.createElement('div');
    saved.className = 'sl-saved';
    saved.innerHTML = '<i></i><span>AUTOSAVED</span>';
    document.body.append(next, unlock, saved);
    card = {
      next,
      unlock,
      saved,
      title: next.querySelector('.sl-next-t'),
      sub: next.querySelector('.sl-next-s'),
      badge: next.querySelector('.sl-next-b'),
    };
    return card;
  }

  function cardTick(dt) {
    R.cardT -= dt;
    if (R.cardT > 0) return;
    R.cardT = 0.25;
    const el = cardEl();
    const ui = game.ui || {};
    const hidden =
      game.showcase?.on ||
      roamLocked() ||
      story.active ||
      story.cutscenes?.active ||
      ui.title ||
      ui.paused ||
      ui.dead ||
      ui.arrested ||
      ui.phoneOpen ||
      game.frontEnd?.active ||
      !document.getElementById('ps-hud')?.classList.contains('live');
    const next = hidden ? null : nextMarker();
    el.next.classList.toggle('on', !!next);
    if (!next) return;
    const letter = (next.def.giver || next.def.title || '?')
      .trim()
      .charAt(0)
      .toUpperCase();
    if (el.badge.textContent !== letter) el.badge.textContent = letter;
    if (el.title.textContent !== next.def.title)
      el.title.textContent = next.def.title;
    const km = next.dist >= 1000;
    const dist = km
      ? (next.dist / 1000).toFixed(1) + ' km'
      : Math.round(next.dist / 10) * 10 + ' m';
    const sub = `${next.def.giver || 'Story'} · ${dist}`;
    if (el.sub.textContent !== sub) el.sub.textContent = sub;
    // sit just above the minimap, whatever its size
    const mm = document.querySelector('.ps-minimap')?.getBoundingClientRect();
    if (mm && mm.height > 20) {
      el.next.style.left = Math.round(mm.left) + 'px';
      el.next.style.bottom = Math.round(innerHeight - mm.top + 12) + 'px';
    }
  }

  // the small "AUTOSAVED" mark, bottom right
  let savedTimer = null;
  game.on?.('saved', (e) => {
    if (e?.kind !== 'auto' || game.ui?.title) return;
    const el = cardEl();
    el.saved.classList.add('on');
    clearTimeout(savedTimer);
    savedTimer = setTimeout(() => el.saved.classList.remove('on'), 2600);
  });

  // ---------------------------------------------------------------- per frame
  game.updaters.push(function freeRoamTick(dt) {
    try {
      if (!game.save?.__freeRoamWrapped) wrapSave();
      paintLock();
      deferredTick(dt);
      safehouseTick(dt);
      cardTick(dt);
    } catch (e) {
      console.error('[freeRoam] tick', e);
    }
  });

  story.freeRoamDebug = R;
  return R;
}

const CSS = `
.sl-roam-locked .ps-page-map::after {
  content: 'The map opens once the story lets you go';
  position: absolute; inset: 0; display: flex; align-items: center; justify-content: center;
  background: rgba(8, 6, 14, 0.82); backdrop-filter: blur(6px);
  font: 800 clamp(15px, 1.3vw, 22px)/1.3 Inter, system-ui, sans-serif; letter-spacing: 0.2em;
  text-transform: uppercase; color: #e9e3f2; z-index: 5;
}
.sl-next {
  position: fixed; left: 28px; bottom: 250px; z-index: 30; pointer-events: none;
  display: flex; flex-direction: column; gap: 3px; padding: 9px 14px 10px 12px; min-width: 190px;
  background: linear-gradient(90deg, rgba(20, 10, 30, 0.86), rgba(20, 10, 30, 0.55));
  border-left: 3px solid ${STORY_PINK}; border-radius: 4px;
  box-shadow: 0 6px 20px rgba(0, 0, 0, 0.35);
  opacity: 0; transform: translateX(-12px); transition: opacity 0.35s ease, transform 0.35s ease;
  font-family: Inter, system-ui, sans-serif; color: #f3eef8;
}
.sl-next.on { opacity: 1; transform: none; }
.sl-next-k { font: 800 10px/1 Inter, system-ui, sans-serif; letter-spacing: 0.26em; color: ${STORY_PINK}; }
.sl-next-row { display: flex; align-items: center; gap: 8px; }
.sl-next-b {
  width: 20px; height: 20px; border-radius: 50%; border: 2px solid ${STORY_PINK}; flex: none;
  display: inline-flex; align-items: center; justify-content: center;
  font: 900 11px/1 Inter, system-ui, sans-serif; font-style: normal; color: ${STORY_PINK};
  background: #140c22;
}
.sl-next-t { font: 800 16px/1.15 Inter, system-ui, sans-serif; letter-spacing: 0.02em; }
.sl-next-s { font: 600 12px/1.2 Inter, system-ui, sans-serif; color: #c9bfd6; padding-left: 28px; }
.sl-unlock {
  position: fixed; left: 50%; top: 20%; z-index: 46; pointer-events: none; text-align: center;
  transform: translate(-50%, 10px); opacity: 0; transition: opacity 0.6s ease, transform 0.6s ease;
  font-family: Inter, system-ui, sans-serif; color: #fff; text-shadow: 0 3px 14px rgba(0, 0, 0, 0.7);
  width: min(70vw, 760px);
}
.sl-unlock.on { opacity: 1; transform: translate(-50%, 0); }
.sl-unlock small { font: 800 12px/1 Inter, system-ui, sans-serif; letter-spacing: 0.4em; color: ${STORY_PINK}; }
.sl-unlock h2 {
  margin: 10px 0 8px; font: 900 clamp(34px, 3.8vw, 64px)/1 Inter, system-ui, sans-serif;
  letter-spacing: 0.08em;
}
.sl-unlock p { margin: 0; font: 600 clamp(13px, 1.05vw, 17px)/1.45 Inter, system-ui, sans-serif; color: #e7dff0; }
.sl-saved {
  position: fixed; right: 30px; bottom: 26px; z-index: 44; pointer-events: none;
  display: flex; align-items: center; gap: 8px; opacity: 0; transition: opacity 0.4s ease;
  font: 800 11px/1 Inter, system-ui, sans-serif; letter-spacing: 0.24em; color: #f3eef8;
  text-shadow: 0 2px 8px rgba(0, 0, 0, 0.7);
}
.sl-saved.on { opacity: 1; }
.sl-saved i {
  width: 14px; height: 14px; border-radius: 50%; border: 2px solid rgba(255, 255, 255, 0.25);
  border-top-color: ${STORY_PINK}; animation: sl-spin 0.9s linear infinite;
}
@keyframes sl-spin { to { transform: rotate(360deg); } }
`;
