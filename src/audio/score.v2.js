// The story score (music supervisor pass, Nov 20; user: "for the cutscenes in the beginning and throughout it, use real
// good songs"). Every cue is cut from a track in the owner's music library (Artlist and Epidemic Sound, licensed by the
// project owner), faded and leveled to -16 LUFS by tools/v2/music/build_score.py; what plays where and why is in
// docs/v2/reports/music_nov20.md.
//
// How it plays:
//   - cues start on the cutscene timeline (the same clock as the subtitles: game.story.cutscenes.active.t), on mission
//     steps and on story / police events (the RULES below), and crossfade into each other;
//   - one score at a time on game.audio.scoreBus (the menu-music bus: Music volume, mute, master; not muffled with the
//     world when he dies or is arrested), long beds loop with a crossfade;
//   - it sits 6 dB lower while anyone speaks (game.audio.dialogueOn: the voice bus meter), and the car radio is held
//     down while a cue plays (game.audio.duckRadioForScore), so the radio and the score never play over each other;
//   - stings (Mission Failed, Busted, the hospital discharge) play over everything and push the score down.
// The Mission Passed sting stays the user's own theme (src/audio/passed.v2.js), the Wasted sound the user's own death
// sound (src/audio/death.v2.js), the arrival intros keep the Frigga track (src/ui/menu/intros.v2.js).
//
// API (game.score): play(id, { fade, gain }), stop(fade), sting(id), level(k), state(), CUES. ?score=0 turns it off.
export const order = 945; // after the story (940), before the voices (950)

const BASE = (import.meta.env && import.meta.env.BASE_URL) || '/';
const DIR = BASE + 'assets/audio/music/';

// gain: linear on the score bus (files are -16 LUFS, the radio songs' level); loop: crossfade back to the top
const BED = 0.5; // under dialogue scenes
const DRIVE = 0.72; // action and travel
export const CUES = {
  open_street: { f: 'cutscene/open_street.ogg', gain: BED + 0.08 },
  // the user's own picks (Nov 21, Artlist), cut on the beat (docs/v2/shots/music_nov21/<id>.png)
  intro_meeting_brown_plains: {
    f: 'cutscene/intro_meeting_brown_plains.ogg',
    gain: BED + 0.1,
  },
  intro_robbery_pulse_pressure: {
    f: 'cutscene/intro_robbery_pulse_pressure.ogg',
    gain: BED + 0.12,
  },
  intro_boat_dragonfly: {
    f: 'cutscene/intro_boat_dragonfly.ogg',
    gain: BED + 0.12,
    pick: true,
  },
  // the user's "Intro swamp fight (8s - 24s)": the sneak into the camp, and again from "Watch me" into the fight
  // (Nov 25: no generated bed after it, it ends on the user's 24 s mark)
  intro_swamp_2nd_street_shuffle: {
    f: 'cutscene/intro_swamp_2nd_street_shuffle.ogg',
    gain: DRIVE,
    pick: true,
  },
  // the next 16 beats of the user's boat-smuggling song (26.25-36.95 s): the run after the drop plane
  intro_boat_dragonfly_b: {
    f: 'cutscene/intro_boat_dragonfly_b.ogg',
    gain: BED + 0.12,
    pick: true,
  },
  // the user's "intense to epic scene (start at the beginning, end at around 41 s)": Lou's call, Cisco taken, and
  // the run for the Glades (a separate id from the casino moment: no action bed follows it)
  intro_glades_golden_bloom: {
    f: 'score/epic_golden_bloom.ogg',
    gain: DRIVE - 0.07,
    pick: true,
  },
  // the user's "epic success (start at 17 s, end at 32)": the floatplane gets away
  intro_liftoff_summit: {
    f: 'score/epic_success_flying_to_the_summit.ogg',
    gain: DRIVE,
    pick: true,
  },
  counselor_ashes: { f: 'cutscene/counselor_ashes.ogg', gain: BED },
  jail_ashes_of_a_melody: {
    f: 'score/jail_ashes_of_a_melody.ogg',
    gain: BED + 0.05,
    // the user's prison ambience: it loops under every prison and counselor scene (Nov 25)
    loop: true,
  },
  // big moments (game.score.moment): the heist going loud, a big success, the yacht party arrival
  epic_golden_bloom: {
    f: 'score/epic_golden_bloom.ogg',
    gain: DRIVE,
    hold: true,
    then: 'action_b',
  },
  epic_success_flying_to_the_summit: {
    f: 'score/epic_success_flying_to_the_summit.ogg',
    gain: DRIVE + 0.05,
    hold: true,
  },
  yacht_arrival_frigga: {
    f: 'score/yacht_arrival_frigga.ogg',
    gain: DRIVE,
    hold: true,
  },
  robbery: { f: 'cutscene/robbery.ogg', gain: 0.55, loop: true },
  chase: { f: 'cutscene/chase.ogg', gain: DRIVE, loop: true },
  arrest: { f: 'cutscene/arrest.ogg', gain: BED + 0.05 },
  counselor2: { f: 'cutscene/counselor2.ogg', gain: BED },
  smuggle: { f: 'cutscene/smuggle.ogg', gain: DRIVE, loop: true },
  bales: { f: 'cutscene/bales.ogg', gain: 0.55, loop: true },
  glades: { f: 'cutscene/glades.ogg', gain: 0.58, loop: true },
  swamp: { f: 'cutscene/swamp.ogg', gain: 0.45, loop: true },
  rescue: { f: 'cutscene/rescue.ogg', gain: DRIVE, loop: true },
  flight: { f: 'cutscene/flight.ogg', gain: DRIVE, loop: true },
  home: { f: 'cutscene/home.ogg', gain: BED + 0.05 },
  brief_a: { f: 'score/brief_a.ogg', gain: 0.42 },
  brief_b: { f: 'score/brief_b.ogg', gain: 0.42 },
  action_a: { f: 'score/action_a.ogg', gain: 0.62, loop: true },
  action_b: { f: 'score/action_b.ogg', gain: 0.62, loop: true },
  action_c: { f: 'score/action_c.ogg', gain: 0.62, loop: true },
  // stings (decoded once, played over the score)
  sting_fail: { f: 'score/sting_fail.ogg', gain: 0.85, sting: true },
  sting_busted: { f: 'score/sting_busted.ogg', gain: 0.8, sting: true },
  sting_hospital: { f: 'score/sting_hospital.ogg', gain: 0.6, sting: true },
};

// Cutscene cues: at = seconds on the scene's own timeline; end = what happens when the scene ends ('keep' lets it
// play on into the next part, a number fades it out over that many seconds).
const CUTS = {
  // panel 1: night, rain, the stolen car. Nightwaves under the first exchange, then Brown Plains, the meeting song
  // (user, Nov 22: "that song needs to go when they first meet"; it used to score the counselor): its first strong
  // beat (0.35 s into the 22.01-40.98 s cut) lands on the cut to the two-shot across the car roof at 22.7 s, it runs
  // through the crane and into the black, and the user's prison song takes over under "Two years later" (it fades
  // out when Dolores speaks)
  'opening.meet': {
    cues: [
      // Nov 25 (user: "just have that one good song throughout that whole intro"): Brown Plains from the top of the
      // track over the whole meeting, no Nightwaves first. Cut from 0 s now, started 0.34 s in so its first strong
      // beat (22.36 s in the track) still lands on the two-shot at 22.7 s
      // anchor 22.7: the recorded lines before the two-shot are spaced so they never overlap (cutscene.js), which
      // moves that cut about 1.2 s later; the song starts that much later with it, so its strong beat still lands on
      // the cut (it fell 1.2 s early)
      { at: 0.34, anchor: 22.7, play: 'intro_meeting_brown_plains', xf: 0.5 },
      { at: 39.8, play: 'jail_ashes_of_a_melody', xf: 0.4 },
    ],
    end: 'keep',
  },
  // every cutscene has music (user, Nov 25): the prison ambience plays on under the cell and the walk
  'prisonCell.dolores': {
    cues: [{ at: 0, play: 'jail_ashes_of_a_melody', xf: 0.3 }],
    end: 'keep',
  },
  'prisonWalk.door': {
    cues: [{ at: 0, play: 'jail_ashes_of_a_melody', xf: 0.3 }],
    end: 2,
  },
  // the counselor: only the quiet suspense of Ashes of a Melody (69.92-88.40 s, a section the opening does not use)
  // under the questions, faded out ahead of the cut to Mari at 18.0 s; the rest of the interview plays without music
  // (user, Nov 22: Brown Plains moved to the first meeting, opening.meet)
  // Nov 25 (user: "during the counselor's meeting there should be the prison song"): Ashes of a Melody from 69.92 s
  // to the end of the track (79 s) under the whole interview, and again under the second meeting
  // Nov 25 (user: "for the prison ambience song, literally use that for all the counselor meeting type stuff"): the
  // same Ashes of a Melody cut as the cell block (0-51 s, looped), under the whole of both meetings
  'counselor1.interview': {
    cues: [{ at: 0, play: 'jail_ashes_of_a_melody', xf: 0.3 }],
    end: 1.5,
  },
  // the flashback (the user's pick, Pulse Pressure 12.03-24.45 s, 86.6 BPM): in at 6.4 s, its beats fall within
  // 0.1 s of the cuts at 9.8 s and 14.8 s and it ends under "Fair's fair" before the scene does; then the
  // trailer pulse (On a Knife-Edge) for the playable hold-up, phonk when the sirens hit
  // Music only in the cutscenes (user, Nov 22: "the intense, weird dramatic music should not be going on after"):
  // every flashback scene's cue fades out with the scene; the hold-up, the rooftops and the streets play on the
  // world's own sound (sirens, the city). The same rule for every intro part below.
  'robbery.cafe': {
    // the suspense from the top of the scene (user, Nov 25: the cutscene before the robbery needs its song)
    cues: [{ at: 0, play: 'intro_robbery_pulse_pressure', xf: 0.3 }],
    end: 1.5,
  },
  'robbery.police': { cues: [{ at: 0, play: 'chase', xf: 0.5 }], end: 1.5 },
  // the climb up the fire escape (intro2.escape): the chase cue for the few seconds of the shot, gone on the roof
  'escape.climb': { cues: [{ at: 0, play: 'chase', xf: 0.4 }], end: 1.2 },
  // the police take her on the roofs or at the foot of the stairs (intro2.escape, 3.4 s): every cutscene has music
  // (user, Nov 25), so the robbery's suspense (the user's Pulse Pressure) comes back for the shout, gone with the scene
  'escape.caught': {
    cues: [{ at: 0, play: 'intro_robbery_pulse_pressure', xf: 0.2 }],
    end: 1.2,
  },
  // the dye pack goes off ("No, no, no!"): the music falls apart with her
  'arrest.cafe': {
    cues: [
      { at: 0, stop: 1.5 },
      // (Nov 25: no bittersweet 'arrest' bed; the user's prison ambience takes her toward the cell)
      { at: 5.5, play: 'jail_ashes_of_a_melody', xf: 0.5 },
    ],
    end: 3,
  },
  // what she hopes for: the lift lands on the dive shop in Key Largo
  'counselor2.aftermath': {
    cues: [{ at: 0, play: 'jail_ashes_of_a_melody', xf: 0.3 }],
    end: 3,
  },
  // ---- Nico's half (Nov 25, user: "use the specific ones I picked out ... the right songs and the right points,
  // synced up to everything for the cutscenes"). Every scene plays one of the user's picks, cut at the user's own
  // marks; a pick that runs past its scene plays out to its mark and ends there (no generated bed loops after it).
  // Times are on the scene's written clock: sceneShift() moves them with the recorded-line spacing (cutscene.js).
  // The table of scene, song and in / out points: docs/v2/reports/music_nov25.md.
  //
  // Nico on the Keys, the plan laid out: the user's "epic boat smuggling scene (start - 26s)", Dragonfly 0-26.25 s
  // (90 BPM) from the top; the shots are whole bars (intro2.switchNico.js: 4.67 s), so every cut is on a beat; it
  // plays on under "Get in the boat" to the user's 26 s mark
  'intro2.switchNico.dock': {
    cues: [{ at: 0, play: 'intro_boat_dragonfly', xf: 0.3 }],
    end: 'keep',
  },
  // the drop plane over the flats: the same song, its next 16 beats (26.25-36.95 s), the cut at 4.5 s on a beat
  'intro2.smuggling.chase': {
    cues: [{ at: 0.07, play: 'intro_boat_dragonfly_b', xf: 0.05 }],
    end: 1.2,
  },
  // Lou's call, Cisco taken: the user's "intense to epic scene (0 - 41 s)", Ride of the Golden Bloom from the top;
  // the cut (6.0 s written, 7.76 s once Lou's recorded lines are spaced) lands on its strong beat at 7.78 s, and it
  // builds to its epic end at the user's 41 s mark under the run for the Glades
  'intro2.packages.radio': {
    cues: [{ at: 0, play: 'intro_glades_golden_bloom', xf: 0.05 }],
    end: 'keep',
  },
  // the sneak into the camp: the user's swamp song, 2nd Street Shuffle 8.01-24.45 s (32 beats at 116.4 BPM), in at
  // 1.16 s so both cuts (7.46 s and 13.96 s with the recorded lines spaced) fall within a tenth of a beat, and it
  // ends on the user's mark just before the scene does (18.5 s)
  'intro2.swamp.arrival': {
    cues: [{ at: 1.16, play: 'intro_swamp_2nd_street_shuffle', xf: 0.05 }],
    end: 1.5,
  },
  // Cisco cut loose, the fight out ("Intro swamp fight (8s - 24s)"): in on "Watch me" (9.85 s written, 10.47 s
  // spaced), so its fourth beat lands as the scene hands over to the fight (12.02 s); it carries the first 14 s of
  // the fight and ends on the user's mark
  'intro2.swamp.rescue': {
    cues: [{ at: 9.85, play: 'intro_swamp_2nd_street_shuffle', xf: 0.05 }],
    end: 'keep',
  },
  // the floatplane gets away: the user's "epic success (start at 17 s, end at 32)", Flying to the Summit
  // 17.18-32.15 s from the top of the liftoff (the cut at 3.2 s and the scene's end at 7.2 s are on its beats); it
  // plays on over the first 8 s of the flight
  'intro2.seaplane.liftoff': {
    cues: [{ at: 0, play: 'intro_liftoff_summit', xf: 0.05 }],
    end: 'keep',
  },
  // paid at the marina: the job ends on the song it started with (Dragonfly 0-26.25 s, in at 0.13 s so the cuts,
  // 5.86, 10.36 and 14.16 s with the recorded lines spaced, fall within a tenth of a beat), faded with the scene
  'intro2.seaplane.paid': {
    cues: [{ at: 0.13, play: 'intro_boat_dragonfly', xf: 0.05 }],
    end: 3,
  },
  // the house at night: it swells as Vale hangs up and the game hands over, then fades out on its own in free roam
  // (the user named no song for it: nightblue, Out of Flux, stays)
  'intro2.home.night': {
    cues: [
      { at: 0, stop: 2 },
      { at: 5.0, play: 'home' },
    ],
    end: 'keep',
  },
};
// mission steps (mission:step name), intro: '<mission id>.<step id>'
// (a step that only re-names the cue already playing changes nothing; it is there for a Retry from that checkpoint,
// which starts the mission again without its earlier scenes)
const STEPS = {
  // gameplay in the intro plays without score (a Retry from a checkpoint must not bring a scene's cue back either)
  'intro2.robbery.enter': { stop: 2 },
  'intro2.robbery.aim': { stop: 2 },
  'intro2.robbery.take': { stop: 2 },
  'intro2.escape.roofs': { stop: 1.5 },
  'intro2.escape.down': { stop: 2 },
  'intro2.escape.lose': { stop: 2 },
  'intro2.escape.cafe': { stop: 2 },
  // (soft: a user's pick that runs past its scene plays out to its own end mark; a looping bed still stops)
  'intro2.smuggling.follow': { stop: 2, soft: true },
  'intro2.packages.collect': { stop: 2, soft: true },
  'intro2.packages.glades': { stop: 2, soft: true },
  'intro2.swamp.approach': { stop: 2, soft: true },
  'intro2.swamp.shack': { stop: 2, soft: true },
  'intro2.swamp.escape': { stop: 2, soft: true },
  // the casino job (story3): the heist goes loud at the loading dock, the getaway is the big success
  'story3.casino.dock': { play: 'epic_golden_bloom', xf: 0.3 },
  'story3.casino.lockup': {
    play: 'epic_success_flying_to_the_summit',
    xf: 0.8,
  },
  'intro2.seaplane.board': { stop: 6, soft: true },
  'intro2.seaplane.fly': { stop: 2, soft: true },
  'intro2.seaplane.land': { stop: 2, soft: true },
};
// the rest of the story: a mission's briefing gets a low suspense bed, its chase / fight steps the action cues
const BRIEF_RE = /\.(brief|call|greet|walt|ines)$/;
const ACTION_STEPS = new Set([
  'lose',
  'chase',
  'fight',
  'race',
  'alarm',
  'run',
  'patrol',
  'escape',
]);

// Big moments (lead, Nov 21: no more arrival cutscenes; only a few surprise moments get a scene and music).
// game.score.moment(name) plays one; a cutscene whose id matches MOMENT_CUTS starts its cue by itself.
//   yachtArrival  Frigga's drop (2.55 s into the cue; put the reveal cut there)   heistLoud  Ride of the Golden Bloom
//   bigSuccess    Flying to the Summit (15.5 s)                                    missionFailed  the fail sting
const MOMENTS = {
  yachtArrival: 'yacht_arrival_frigga',
  heistLoud: 'epic_golden_bloom',
  bigSuccess: 'epic_success_flying_to_the_summit',
  missionFailed: 'sting_fail',
};
const MOMENT_CUTS = [
  [/yacht/i, 'yachtArrival'],
  [/heist.*(loud|alarm|breach)|bank.*(loud|alarm|vault)/i, 'heistLoud'],
  [/heist.*(escape|clear|success)|bank.*(escape|clear)/i, 'bigSuccess'],
];

// an <audio> element is heard 0.15-0.3 s after play() (measured, tools/v2/music/score_test.mjs --nov21): cues on a
// scene's clock are asked for this much early so their beats land on the cuts
const PLAY_LEAD = 0.2;

// Recorded lines never cut each other (cutscene.js spaceVoicedLines, Nov 25): a line whose recording would start
// before the previous one has ended is pushed back, and everything after it (cuts, events) moves with it. A cue on
// the scene's written clock moves the same way, so it stays on the line or cut it was placed on. The same rule as
// cutscene.js (LINE_GAP 0.15 s, ?linegap=0 = the written times); returns t -> t on the scene's real clock.
const LINE_GAP = 0.15;
const SPACE_ON =
  typeof location === 'undefined' || !/[?&]linegap=0\b/.test(location.search);
function sceneShift(def) {
  const V = globalThis.__southlineVoice;
  const lines = def?.lines || [];
  const pushes = [];
  const shift = (t) => {
    let d = 0;
    for (const [at, add] of pushes) {
      if (t >= at) d += add;
    }
    return t + d;
  };
  if (!SPACE_ON || !V?.storyLen) return shift;
  const order = [...lines].sort((a, b) => (a.at || 0) - (b.at || 0));
  let end = -1;
  for (const l of order) {
    const len = l.text ? V.storyLen(l.who, l.text) : null;
    if (!len) continue;
    const at = shift(l.at || 0);
    if (at < end + LINE_GAP) pushes.push([l.at || 0, end + LINE_GAP - at]);
    end = shift(l.at || 0) + len;
  }
  return shift;
}

// the cues each intro part will need, fetched when the part starts
const PRELOAD = {
  'intro2.opening': ['intro_meeting_brown_plains', 'jail_ashes_of_a_melody'],
  'intro2.prisonWalk': ['jail_ashes_of_a_melody'],
  'intro2.counselor1': [
    'jail_ashes_of_a_melody',
    'intro_robbery_pulse_pressure',
  ],
  'intro2.robbery': ['intro_robbery_pulse_pressure', 'chase'],
  'intro2.escape': ['intro_robbery_pulse_pressure', 'jail_ashes_of_a_melody'],
  'intro2.arrest': ['jail_ashes_of_a_melody'],
  'intro2.counselor2': ['jail_ashes_of_a_melody', 'intro_boat_dragonfly'],
  'intro2.switchNico': ['intro_boat_dragonfly', 'intro_boat_dragonfly_b'],
  'intro2.smuggling': ['intro_boat_dragonfly_b', 'intro_glades_golden_bloom'],
  'intro2.packages': ['intro_glades_golden_bloom'],
  'intro2.swamp': ['intro_swamp_2nd_street_shuffle', 'intro_liftoff_summit'],
  'story3.casino': ['epic_golden_bloom', 'epic_success_flying_to_the_summit'],
  'intro2.seaplane': ['intro_liftoff_summit', 'intro_boat_dragonfly', 'home'],
};

export async function initV2(game) {
  if (/[?&]score=0\b/.test(location.search)) return;
  const A = () => game.audio;
  let out = null; // score master: level x dialogue duck x hold
  let cur = null; // { id, el, g, src, loopDone, t0 }
  const fading = new Set();
  const spare = new Map(); // id -> preloaded <audio>
  const stings = new Map(); // id -> AudioBuffer | Promise
  let level = 1;
  let stingUntil = 0;
  let duckK = 1;
  let radioHeld = false;
  let csPlan = null;
  // [loading-hush hook] a cue asked for while a scene loads under black waits for the fade-in (src/audio/loadingHush.js)
  let deferred = null;
  let mission = null;
  let actionNext = 0;
  let briefNext = 0;
  let pendingFail = null; // { at: when the fail sting may play }
  let lastArrest = -1e9;
  let wasDead = false;
  let jailOn = false;
  let hospitalSkip = false;
  const log = [];
  const note = (s) => {
    log.push(Math.round(performance.now()) + ' ' + s);
    if (log.length > 40) log.shift();
  };

  function ensureOut() {
    const a = A();
    const ctx = a?.ctx;
    const bus = a?.scoreBus;
    if (!ctx || !bus) return null;
    if (!out || out.context !== ctx) {
      out = ctx.createGain();
      out.gain.value = 1;
      out.connect(bus);
    }
    return out;
  }

  function element(id) {
    let el = spare.get(id);
    if (el) {
      spare.delete(id);
      return el;
    }
    return freshElement(id);
  }
  function freshElement(id) {
    const el = new Audio();
    el.preload = 'auto';
    el.crossOrigin = 'anonymous';
    el.src = DIR + CUES[id].f;
    return el;
  }
  function preload(ids) {
    for (const id of ids) {
      if (spare.has(id) || CUES[id]?.sting || !CUES[id]) continue;
      if (cur?.id === id) continue;
      spare.set(id, element(id));
    }
  }

  function release(inst, fade) {
    const ctx = A()?.ctx;
    if (!inst || !ctx) return;
    fading.add(inst);
    const t = ctx.currentTime;
    inst.g.gain.cancelScheduledValues(t);
    inst.g.gain.setValueAtTime(inst.g.gain.value, t);
    inst.g.gain.linearRampToValueAtTime(0, t + Math.max(0.05, fade));
    setTimeout(
      () => {
        fading.delete(inst);
        try {
          inst.el.pause();
          inst.src.disconnect();
          inst.g.disconnect();
          inst.el.removeAttribute('src');
          inst.el.load();
        } catch (e) {
          /* already gone */
        }
      },
      Math.max(0.05, fade) * 1000 + 150,
    );
  }

  // a new cue on the loading black waits for the hush to lift (the latest request wins); a bed's own loop pass and
  // a clip's hand-over to its bed (`now`) are the music already playing, not a new cue
  function deferUntilLift(id, xf, gain) {
    const hush = A()?.loadingHush;
    if (!deferred && hush?.onLift) {
      hush.onLift.push(() => {
        const d = deferred;
        deferred = null;
        if (d) play(d.id, { xf: d.xf, gain: d.gain, now: true });
      });
    }
    deferred = { id, xf, gain };
    note('defer ' + id);
  }

  function play(id, { xf = 0.8, gain, now = false } = {}) {
    const c = CUES[id];
    const o = ensureOut();
    if (!c || !o) return false;
    if (c.sting) return sting(id);
    if (!now && A()?.loadingHush?.on) {
      deferUntilLift(id, xf, gain);
      return true;
    }
    deferred = null;
    const ctx = A().ctx;
    if (cur && cur.id === id && !cur.ending) return true;
    const el = element(id);
    el.loop = false;
    const src = ctx.createMediaElementSource(el);
    const g = ctx.createGain();
    g.gain.value = 0;
    src.connect(g).connect(o);
    const want = gain ?? c.gain;
    const t = ctx.currentTime;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(want, t + Math.max(0.05, xf));
    if (cur) release(cur, xf);
    cur = { id, el, g, src, want, loopDone: false, t0: performance.now() };
    const p = el.play();
    if (p?.catch) p.catch((e) => note('play blocked ' + id + ' ' + e?.name));
    note('play ' + id);
    game.emit?.('score:cue', { id });
    return true;
  }
  function stop(fade = 2) {
    deferred = null;
    if (!cur) return;
    note('stop ' + cur.id + ' ' + fade);
    release(cur, fade);
    cur = null;
  }

  async function loadSting(id) {
    if (stings.has(id)) return stings.get(id);
    const ctx = A()?.ctx;
    if (!ctx) return null;
    const p = (async () => {
      try {
        const ab = await (await fetch(DIR + CUES[id].f)).arrayBuffer();
        const b = await ctx.decodeAudioData(ab);
        stings.set(id, b);
        return b;
      } catch (e) {
        console.warn('[score] sting load failed', id, e);
        stings.delete(id);
        return null;
      }
    })();
    stings.set(id, p);
    return p;
  }
  async function sting(id) {
    const o = ensureOut();
    if (!o) return false;
    const ctx = A().ctx;
    const b = await loadSting(id);
    if (!b || !(b instanceof AudioBuffer)) return false;
    const s = ctx.createBufferSource();
    s.buffer = b;
    const g = ctx.createGain();
    g.gain.value = CUES[id].gain;
    s.connect(g).connect(A().scoreBus); // past the score's own duck
    s.start();
    s.onended = () => g.disconnect();
    stingUntil = performance.now() + b.duration * 1000 - 600;
    note('sting ' + id);
    game.emit?.('score:sting', { id });
    return true;
  }

  // ---------------------------------------------------------------- rules
  function cutPlan(id) {
    if (CUTS[id]) return CUTS[id];
    // a big surprise scene the story makes for these moments (the yacht party): its cue from the top
    for (const [re, name] of MOMENT_CUTS) {
      if (re.test(id))
        return { cues: [{ at: 0, play: MOMENTS[name], xf: 0.3 }], end: 'keep' };
    }
    const mid = mission || '';
    if (!mid.startsWith('intro') && BRIEF_RE.test(id)) {
      const cue = briefNext++ % 2 ? 'brief_b' : 'brief_a';
      return { cues: [{ at: 0, play: cue, xf: 1.5 }], end: 3 };
    }
    return null;
  }
  function runAction(a, sceneAt) {
    if (!a) return;
    if (a.play) {
      const before = cur;
      if (!(a.ifIdle && cur)) play(a.play, { xf: a.xf });
      // a cue this scene starts (not one already playing on from the scene before): once it is heard, its position
      // is lined up with the scene clock (scoreTick); a loop is left alone
      const started = cur && cur !== before && cur.id === a.play;
      if (sceneAt !== undefined && started && !CUES[a.play].loop) {
        cur.sceneAt = sceneAt;
      }
    } else if (a.stop !== undefined) {
      if (a.soft && cur && CUES[cur.id].pick) return;
      stop(a.stop);
    } else if (a.level !== undefined) level = a.level;
  }

  game.on?.('cutscene:start', ({ id }) => {
    const plan = cutPlan(id);
    csPlan = plan ? { id, plan, fired: new Set() } : null;
  });
  game.on?.('cutscene:end', ({ id, skipped }) => {
    const p = csPlan && csPlan.id === id ? csPlan.plan : null;
    const fired = csPlan?.fired || new Set();
    csPlan = null;
    level = 1;
    if (!p) return;
    // a skipped scene: the cues it would have started later are not started now; a scene that keeps its music
    // running into the next part still lets it go if the skip jumped over the scene's own later cue
    const missed = skipped && p.cues.some((c, i) => c.play && !fired.has(i));
    if (typeof p.end === 'number') stop(skipped ? Math.min(1.2, p.end) : p.end);
    else if (missed) stop(1.2);
  });
  game.on?.('mission:start', ({ id }) => {
    mission = id;
    level = 1;
    if (PRELOAD[id]) preload(PRELOAD[id]);
    if (!String(id).startsWith('intro'))
      preload([briefNext % 2 ? 'brief_b' : 'brief_a']);
  });
  game.on?.('mission:step', ({ id, name }) => {
    mission = id;
    const key = id + '.' + name;
    if (key in STEPS) return runAction(STEPS[key]);
    if (String(id).startsWith('intro')) return;
    if (ACTION_STEPS.has(name)) {
      if (cur?.id.startsWith('action_')) return; // one chase, one track
      if (cur && CUES[cur.id].hold) return; // a big moment plays out first (its `then` follows it)
      const cue = ['action_a', 'action_b', 'action_c'][actionNext++ % 3];
      play(cue, { xf: 0.6 });
    } else if (cur && cur.id.startsWith('action_')) stop(4);
  });
  game.on?.('mission:pass', ({ id, intro }) => {
    if (!intro) stop(0.8); // the theme's Mission Passed sting takes over (passed.v2.js)
    if (id === 'intro2.home') mission = null;
  });
  game.on?.('mission:fail', (d) => {
    stop(1.2);
    // busted: the BUSTED card plays its own sting (src/story/ui.js showFailScreen)
    pendingFail = d?.busted ? null : { at: 0 };
    hospitalSkip = !!game.ui?.dead; // died: the fail sting, not the hospital phrase
  });
  game.on?.('mission:quit', () => {
    stop(1.5);
    mission = null;
  });
  game.on?.('playerDied', () => {
    stop(1); // the user's own death sound has the moment
  });
  game.on?.('arrest', () => {
    lastArrest = performance.now();
    stop(0.6);
    sting('sting_busted');
  });
  // warm the stings once audio exists (first user gesture), so they land on the card
  const warm = () => {
    if (A()?.ctx)
      for (const id of ['sting_fail', 'sting_busted', 'sting_hospital'])
        loadSting(id);
    else setTimeout(warm, 2000);
  };
  warm();

  // ---------------------------------------------------------------- every frame
  function subtitleUp(cs) {
    const lines = cs && cs.t0 ? cs.def?.lines : null;
    if (!lines) return false;
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i];
      const t = cs.t - (l.at || 0);
      if (t >= -0.15 && t < (l.ms || 2000) / 1000 + 0.2) return true;
    }
    return false;
  }
  game.updaters?.push(function scoreTick() {
    const a = A();
    const ctx = a?.ctx;
    if (!ctx) return;
    // cutscene timeline (real time, the same clock as the subtitles)
    const cs = game.story?.cutscenes?.active;
    if (csPlan && cs && cs.id === csPlan.id && cs.t0) {
      if (!csPlan.shift) csPlan.shift = sceneShift(cs.def);
      for (let i = 0; i < csPlan.plan.cues.length; i++) {
        const c = csPlan.plan.cues[i];
        // a cue with an `anchor` keeps its distance to that written moment (a cut its beat must land on), so the
        // recorded-line spacing before the cut moves the whole cue with it; any other cue follows its own time
        const at =
          c.anchor != null
            ? c.at + csPlan.shift(c.anchor) - c.anchor
            : csPlan.shift(c.at);
        if (csPlan.fired.has(i) || cs.t < at - (c.play ? PLAY_LEAD : 0))
          continue;
        csPlan.fired.add(i);
        runAction(c, at);
      }
    }
    // Nov 25: an <audio> element is heard 0.1-0.3 s after play() (more on a busy frame), so a cue meant to land its
    // beats on the cuts drifts by up to a beat. Once it is playing, it is moved once to where the scene clock says it
    // should be.
    if (cur?.sceneAt !== undefined && !cur.synced && cs?.t0 && csPlan) {
      const el = cur.el;
      if (!el.paused && el.currentTime > 0.02) {
        cur.synced = true;
        const want = cs.t - cur.sceneAt;
        const drift = want - el.currentTime;
        if (want > 0 && Math.abs(drift) > 0.04) {
          el.currentTime = want;
          note('sync ' + cur.id + ' ' + drift.toFixed(2));
        }
      }
    }
    // a failed mission: its sting when the fail screen comes up (runner.fail waits out the death / arrest first)
    // (busted: the Busted sting and the booking already said it)
    const now = performance.now();
    if (pendingFail && !pendingFail.at && !game.ui?.dead && !game.ui?.arrested)
      pendingFail.at = now + 650;
    if (pendingFail?.at && now > pendingFail.at) {
      pendingFail = null;
      if (!jailOn && now - lastArrest > 25000) sting('sting_fail');
    }
    // wasted -> back on his feet at the hospital (the establishing shot): a short piano phrase
    const dead = !!game.ui?.dead;
    if (wasDead && !dead) {
      if (!hospitalSkip) sting('sting_hospital');
      hospitalSkip = false;
    }
    wasDead = dead;
    // busted -> the booking and the night in the cell (arrest.js hides the HUD with body.pl-jail-on)
    const jail = document.body.classList.contains('pl-jail-on');
    if (jail !== jailOn) {
      jailOn = jail;
      if (jail) play('jail_ashes_of_a_melody', { xf: 1.2 });
      else if (cur?.id === 'jail_ashes_of_a_melody') stop(3);
    }
    // a long bed nearing its end starts again from the top under its own fade-out
    if (cur && CUES[cur.id].loop && !cur.loopDone) {
      const el = cur.el;
      // story polish Nov 21: the next pass is buffered 20 s ahead, so the loop's crossfade starts on time
      // (a cold element waited on its fetch while the old pass faded out)
      if (
        el.duration &&
        el.currentTime > el.duration - 20 &&
        !spare.has(cur.id)
      )
        spare.set(cur.id, freshElement(cur.id));
      if (el.duration && el.currentTime > el.duration - 4.2) {
        cur.loopDone = true;
        const id = cur.id;
        cur.ending = true;
        const old = cur;
        cur = null;
        play(id, { xf: 2.5, now: true });
        release(old, 4);
      }
    } else if (cur && CUES[cur.id].then && !cur.thenDone) {
      // a clip that hands over to a bed: the bed comes in under the clip's own fade-out
      const el = cur.el;
      if (el.ended || (el.duration && el.currentTime > el.duration - 0.35)) {
        cur.thenDone = true;
        play(CUES[cur.id].then, { xf: 1.2, now: true });
      }
    } else if (cur && cur.el.ended) {
      release(cur, 0.1);
      cur = null;
    }
    // the mix: under dialogue -6 dB, under a sting -14 dB, silent while an arrival intro plays its own music
    // (a scene whose lines have no recording yet ducks under its subtitles instead)
    const speaking = !!a.dialogueOn || subtitleUp(cs);
    const hold = game.menuMusic?.station ? 0 : 1;
    const under = performance.now() < stingUntil ? 0.2 : 1;
    const k = level * hold * under * (speaking ? 0.5 : 1);
    if (out && Math.abs(k - duckK) > 1e-3) {
      out.gain.setTargetAtTime(k, ctx.currentTime, k < duckK ? 0.12 : 0.6);
      duckK = k;
    }
    // the radio stays down while the score or a sting is audible
    const busy =
      !!cur || fading.size > 0 || performance.now() < stingUntil + 600;
    if (busy !== radioHeld) {
      radioHeld = busy;
      a.duckRadioForScore?.(busy ? 0 : 1, busy ? 0.35 : 1.2);
    }
  });

  game.score = {
    CUES,
    // the story loading screen (src/story/storyLoad.js): fetch the cues of these missions ahead of time
    preloadMissions(ids) {
      for (const id of ids || []) {
        if (PRELOAD[id]) preload(PRELOAD[id]);
      }
    },
    // tests (story polish Nov 21): the playing cue's <audio>, to seek a long bed near its loop point
    currentElement: () => cur?.el || null,
    play,
    stop,
    sting,
    moment(name) {
      const id = MOMENTS[name];
      if (!id) return false;
      note('moment ' + name);
      return CUES[id].sting ? sting(id) : play(id, { xf: 0.3 });
    },
    MOMENTS,
    level(k) {
      level = Math.max(0, Math.min(1, +k));
    },
    state() {
      return {
        cue: cur?.id || null,
        t: cur ? +cur.el.currentTime.toFixed(2) : null,
        paused: cur ? cur.el.paused : null,
        fading: [...fading].map((f) => f.id),
        duck: +duckK.toFixed(3),
        radioHeld,
        jail: jailOn,
        mission,
        cutscene: csPlan?.id || null,
        log: log.slice(-12),
      };
    },
  };
}
