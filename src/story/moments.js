// Big moments (user, Nov 21): only a few surprise beats get a filmed cutscene, short (about 6-15 s), well framed and
// skippable: joining the yacht party, a failed mission, the casino job going loud and its getaway, and Mari coming
// over the parapet onto the rooftops in the intro's escape. Arriving somewhere never plays one (src/ui/menu/intros.v2.js shows a name card instead).
//
//   playMoment(game, def, { cue, keepCue, once })  plays `def` (a game.story.playCutscene definition) with a score
//                                                  cue under it; `once` = a story flag that marks it seen for good
//
// The cues come from the story score (src/audio/score.v2.js, game.score.MOMENTS: yachtArrival, heistLoud, bigSuccess,
// missionFailed). A moment names one of those; the score plays it (a cue already playing is left alone, so a step rule
// that started it earlier keeps its place). The yacht scene's cue starts on the scene's own clock (the score matches its
// id), so its reveal cut can land on the drop.
const KINDS = {
  yacht: 'yachtArrival',
  loud: 'heistLoud',
  success: 'bigSuccess',
};

// the score cue id for a moment's music, or null
export function momentCue(game, kind) {
  const S = game.score;
  const id = S?.MOMENTS?.[KINDS[kind] || kind];
  return id && S.CUES?.[id] && !S.CUES[id].sting ? id : null;
}

// Play a moment. Returns the cutscene result, or null when it did not play (another scene is on, already seen).
export async function playMoment(game, def, opts = {}) {
  const story = game.story;
  if (!story?.playCutscene || story.cutscenes?.active) return null;
  if (opts.once && story.state?.has?.(opts.once)) return null;
  if (opts.once) story.state?.set?.(opts.once, true);
  const cue = opts.cue ? momentCue(game, opts.cue) : null;
  if (cue) game.score?.play?.(cue, { xf: opts.xf ?? 0.6 });
  let res = null;
  try {
    res = await story.playCutscene({ skippable: true, ...def });
  } catch (e) {
    console.error('[moments]', def.id, e);
  }
  // the cue fades with the scene unless it should carry on into play (a getaway, the party)
  if (cue && !opts.keepCue && game.score?.state?.().cue === cue)
    game.score.stop(res?.skipped ? 1 : 2.5);
  game.emit?.('moment:end', { id: def.id, skipped: !!res?.skipped });
  return res;
}

// A camera spot with a clear view of `look`: pulled in toward the subject in front of the first wall, roof or rock
// between them (static colliders only), and never under the ground.
export function clearShot(game, look, pos) {
  const p = pos.slice();
  const R = game.RAPIER;
  const Wd = game.world;
  if (R && Wd) {
    const dx = p[0] - look[0];
    const dy = p[1] - look[1];
    const dz = p[2] - look[2];
    const L = Math.sqrt(dx * dx + dy * dy + dz * dz);
    try {
      const QF = R.QueryFilterFlags;
      const flags = QF
        ? QF.EXCLUDE_DYNAMIC | QF.EXCLUDE_KINEMATIC | QF.EXCLUDE_SENSORS
        : undefined;
      const ray = new R.Ray(
        { x: look[0], y: look[1], z: look[2] },
        { x: dx / L, y: dy / L, z: dz / L },
      );
      const hit = L > 0.5 ? Wd.castRay(ray, L, true, flags) : null;
      const t = hit ? (hit.timeOfImpact ?? hit.toi) : L;
      if (t < L) {
        const k = Math.max(0.6, t - 0.35) / L;
        p[0] = look[0] + dx * k;
        p[1] = look[1] + dy * k;
        p[2] = look[2] + dz * k;
      }
    } catch (e) {
      /* no physics query: keep the planned spot */
    }
  }
  const g = game.city?.groundHeightAt?.(p[0], p[2], p[1]);
  if (Number.isFinite(g) && p[1] < g + 0.35) p[1] = g + 0.35;
  return p;
}

// Mission failed (not a death or an arrest, which have their own sequences): about 5 s on him where it went wrong,
// close on his face, then the camera lifts up and away over the scene while the fail sting plays; the Mission Failed
// card follows. Skippable.
export async function failBeat(game) {
  const P = game.player;
  if (!P?.position || game.ui?.dead || game.ui?.arrested) return null;
  const pp = P.position;
  const h = P.heading || 0;
  const fx = Math.sin(h);
  const fz = Math.cos(h);
  // in a car or a boat the shots stand farther off
  const far = P.state?.inVehicle ? 2.4 : 1;
  const head = [pp.x, pp.y + 1.55, pp.z];
  const face = clearShot(game, head, [
    pp.x + fx * 1.5 * far - fz * 0.55,
    pp.y + 1.6,
    pp.z + fz * 1.5 * far + fx * 0.55,
  ]);
  const up0 = clearShot(game, head, [
    pp.x - fx * 3 * far + fz * 2,
    pp.y + 2.6,
    pp.z - fz * 3 * far - fx * 2,
  ]);
  const up1 = clearShot(game, head, [
    pp.x - fx * 7 * far + fz * 4,
    pp.y + 9,
    pp.z - fz * 7 * far - fx * 4,
  ]);
  const closeShot = {
    dur: 2.2,
    mm: 70,
    from: { pos: face, look: head },
    focus: head,
    aperture: 2.6,
    handheld: 0.4,
  };
  const pullAway = {
    dur: far > 1 ? 4.6 : 3.2,
    mm: 30,
    from: { pos: up0, look: head },
    to: { pos: up1, look: [pp.x, pp.y + 0.6, pp.z] },
    aperture: 0.7,
    ease: 'inOut',
  };
  // in a car or a boat his face is hidden behind the cabin or the console: the lift-away alone
  return playMoment(game, {
    id: 'moment.missionFailed',
    letterbox: true,
    fadeIn: false,
    readyMaxMs: 600,
    shots: far > 1 ? [pullAway] : [closeShot, pullAway],
  });
}
