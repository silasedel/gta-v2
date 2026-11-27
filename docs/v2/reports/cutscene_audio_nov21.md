# Cutscene loading sounds (Nov 21)

User: "when things are loading for the cutscenes, there's weird sounds."

## What the sounds were

I recorded the real output of every AudioContext with an AudioWorklet tap behind the last gain (what would reach the
speakers), plus every source start and stop, every gain change and every media play and pause, each with its call site.
I did this for the opening, the prison cell, the counselor, the robbery flashback, story2.hardware and story2.pastDue.
I found two causes, and together they make the "weird" sound:

1. **The world kept playing under the black.** While a scene loads (cast, set, ready gate: 5 to 25 s), the whole game
   world stays live. The ambience, traffic engines and procedural ambient one-shots follow the camera to the scene's
   location. In the opening, 96 synthetic bird and cricket chirps (`tone()` from `chirp()` / `cricket()` in
   `core/audio.js`) started on the black, and the robbery had 168. In pastDue, traffic engine voices started on the
   black. The level on black was about -16 to -26 dB RMS, the same as normal play.
2. **The freeze watchdogs chopped it in and out.** Loading stalls the main thread for 200 to 1500 ms at a time
   (model parsing, shader compiles). Two watchdogs read every one of these stalls as a hang. The one in `core/audio.js`
   holds 0.2 s, then fades out in 30 ms. The audio gate's dead-man gain holds 0.35 s, then fades out in 50 ms. Each one
   cuts all sound to silence and fades it back in on the next frame. In the opening this happened **41 times in
   24 s**, with 63 level jumps of more than 12 dB in 20 ms. The result was chirps and street noise pumping on and off,
   and the carried-over prison song stuttering under the cell's black.

These suspected causes did **not** show up:
- No sound was scheduled in the past: 0 in every case. Every `start()` uses the audio clock of its own frame.
- No clicks: 0 blocks with a sample step far above the block level.
- No score cue started during a gate. Scene cues run on the cutscene timeline, which starts after the gate.

## The fix

The new module `src/audio/loadingHush.js` adds a tagged, nesting "loading hush":

- **World down to -30 dB over 0.3 s.** A new gain after `worldG` on the main mixer covers SFX, ambience, voice, radio,
  vehicles and reverb. The score / menu-music bus and the UI bus bypass it, so music carried over from the previous scene
  (`end: 'keep'`) plays on. Every other AudioContext (horn, sirens, skids, helicopter, metro) is ramped to the same floor
  through a new per-context hush gain in `src/audio/audioGate.js`.
- **Nothing new starts on the black.** While the hush is on, `core/audio.js` treats the world as paused: engine voices,
  ambience beds, ambient one-shots (birds, crickets, zone shots), the radio and club music, the police radio and
  footsteps are all suspended.
- **Watchdogs soft under the hush.** Both watchdogs switch to a 1.0 s hold, a 0.35 s fade-out and a 0.5 s fade-in, so a
  stall under black no longer chops the music.
- **No cue before the gate opens.** `score.play()` defers any new cue requested while the hush is on until it lifts, and
  the latest request wins. A bed's own loop pass and a clip's hand-over to its bed are not deferred.
- **Fade back in with the picture.** The cutscene releases the hush at its fade-in, rising over 0.7 s with the 700 ms
  picture fade. A mission that opens on play releases it over 0.6 s with its 600 ms fade. For a mission that opens on
  a cutscene, the runner's release waits a 2.5 s grace, so the world never comes up between the mission black and the
  scene black.
- **No ramp starts in the past.** Ramps start at `currentTime` from the current value (`cancelAndHoldAtTime`).
- **Safety and A/B switches.** A safety timeout of 45 s lifts a hold that was never released. `?loadhush=0` or
  `game.audio.loadingHush.enabled = false` turns the hush off for A/B tests. `game.audio.loadingHush.state()` shows the
  tags, level and log.

These are the hooks (all marked `[loading-hush hook]`):
- `src/story/cutscene.js`: a hold at the scene start (only when it opens under black) and a release at its fade-in and
  at its end.
- `src/story/runner.js`: a hold at the mission black and a release after its ready gate, or on an aborted start.
- `src/core/audio.js`: the hush gain, the soft watchdog constants, `muted` under the hush, the footstep skip and
  `game.audio.loadingHush`.

## Evidence

One headless session ran each case twice: with the hush off (`before`) and then on (`after`). Each run started from free
roam on a downtown street, with the prison song playing into the cell case. The loading window starts at the mission
start (+0.6 s, after the fade to black) and ends when the picture fades in.

| case | run | loading s | RMS on black dB | peak dB | jumps >12 dB | watchdog chops | sources started | past-scheduled | clicks | RMS 2 s after fade-in dB |
|---|---|---|---|---|---|---|---|---|---|---|
| opening | before | 24.6 | -21.8 | -4.2 | 63 | 41 | 96 | 0 | 0 | -16.6 |
| opening | after | 14.0 | -37.4 | -8.5 | 1 | 0 | 0 | 0 | 0 | -19.2 |
| prisonCell* | before | 6.7 | -21.4 | -8.1 | 11 | 12 | 0 | 0 | 0 | -21.0 |
| prisonCell* | after | 4.7 | -24.6 | -13.2 | 0 | 0 | 0 | 0 | 0 | -21.3 |
| counselor1 | before | 5.0 | -25.0 | -11.1 | 7 | 5 | 0 | 0 | 0 | -23.9 |
| counselor1 | after | 5.2 | -35.5 | -12.3 | 1 | 0 | 0 | 0 | 0 | -22.8 |
| robbery | before | 12.0 | -16.1 | -4.0 | 8 | 2 | 168 | 0 | 0 | -22.7 |
| robbery | after | 8.0 | -41.1 | -14.6 | 1 | 0 | 0 | 0 | 0 | -16.4 |
| story2.hardware | before | 9.0 | -25.8 | -11.0 | 3 | 4 | 0 | 0 | 0 | -27.4 |
| story2.hardware | after | 5.5 | -71.0 | -51.5 | 0 | 0 | 0 | 0 | 0 | -30.5 |
| story2.pastDue | before | 11.3 | -24.8 | -9.3 | 3 | 4 | 5 | 0 | 0 | -23.9 |
| story2.pastDue | after | 7.6 | -62.6 | -38.4 | 1 | 0 | 0 | 0 | 0 | -24.5 |

\* intro2.prisonCell opens on a playable step, not on a cutscene, so its row is the mission-start black. The level
there is the carried-over prison song, which is meant to play through. The fix removes its stutter: 12 chops before,
0 after.

Notes on reading the table:
- "After" runs load faster because they come second and the assets are cached.
- The headless test machine is slow everywhere (frames of 150 to 400 ms), so the plots also show watchdog chops after
  the fade-in. That is unrelated to loading, and a normal machine does not stall in play.
- In the opening, counselor and robbery "after" rows, the RMS on black includes the first fraction of a second of the
  scene's own cue: the end mark is polled every 250 ms, and the cue starts at the fade-in. The plots show the black
  itself at about -50 dB.

Files:
- **Plots.** `docs/v2/shots/audio_nov21/<case>.png` (opening, prisonCell, counselor1, robbery, hardware, pastDue). Each
  shows before on top and after below: the main-mix RMS and peak (20 ms windows), the other contexts, the loading
  window shaded, and timeline rows for source starts, past-scheduled starts, media play/pause, gain changes per 100 ms,
  frames over 100 ms and watchdog chops.
- **Numbers.** `docs/v2/shots/audio_nov21/summary.json`. It includes the call sites of the sources started on the black.
- **Raw recordings.** `docs/v2/shots/audio_nov21/{before,after}/<case>.json.gz` hold every event, frame and per-block
  RMS / peak / step.
- **Tools.**
  - `tools/v2/audio/cutscene_audio.mjs --ab [--cases opening,robbery] [--wav DIR]` is the driver. With `--wav`, it also
    writes the main mix as WAV files.
  - `tools/v2/audio/cutscene_audio.page.js` is the in-page probe.
  - `tools/v2/audio/cutscene_audio.py` draws the plots and summary.

The headless run had 0 console errors.

## Other fade-to-black loads (lead, Nov 21)

The same hold and release were added to the other places that load under black:
- **story3 door fades** (`goThrough` in `src/story/missions/lib/story3.js`). The hold starts 0.6 s after the black, so
  the door sound plays first.
- **Arrival intros** (`src/ui/menu/intros.v2.js`): the pre-roll under black. The intro's own music is on the menu bus
  and plays on.
- **The jail night** (`src/gameplay/police/arrest.js`): each of its blacks (the move to the precinct, the cell build,
  the morning). The hush follows the black's state.

Checked and left alone:
- Interiors and the metro have no fade: they are walk-in.
- The respawn has no black. The WASTED image covers the teleport, and the world is already muffled by the death mix.
- The front end's "into the intro" black is covered by the mission and cutscene holds that follow it.

These hooks were checked with a syntax check and a Vite load, not with a headless run.

## Not covered
- Nothing was listened to on real speakers: the test browser is muted, so the evidence is the recorded output signal.
