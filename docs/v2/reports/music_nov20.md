# Story score, Nov 20 night (music supervisor)

User: "for the cutscenes in the beginning and throughout it, use real good songs", and make it cinematic.

Every cue is cut from the owner's music library (`~/Downloads/Music`), from the **Artlist** and **Epidemic Sound**
folders only (the owner holds both subscriptions). Each file's source was double-checked from its own tags
(`copyright=Epidemic Sound` or `album_artist=Art-list`). Envato, NCF, ZZ_PD, the untagged Horror folder and the
`Bangers/_Silas …` playlists, which have no source folder, were not used.

- **Pipeline.** Copies are in `Models/_Inbox/audio/music_nov20/src/` (git-ignored).
  - `tools/v2/music/analyze.py` gives loudness, LRA, tempo, brightness and a 2 s envelope per track.
  - `tools/v2/music/envelope.py` gives a fine envelope and the onsets around a cut point.
  - `tools/v2/music/build_score.py` cuts, fades and normalizes each cue with two-pass EBU R128 to -16 LUFS / -2 dBTP (the radio songs' level), then writes Ogg Opus.
  - The cues go to `public/assets/audio/music/cutscene/` (the intro) and `public/assets/audio/music/score/` (everything else).
- **Runtime.** `src/audio/score.v2.js` (`game.score`).
  - Cues start on the cutscene's own timeline (the clock the subtitles use), on mission steps and on police and death events, and crossfade from one to the next.
  - Only one score cue plays at a time. Long beds loop with a crossfade.
  - The score plays on the menu-music bus, so it follows the Music volume. It is not muffled with the world when the player dies or is arrested.
  - It drops 6 dB while anyone speaks (the voice bus meter).
  - The car radio is held at 0 while a cue or sting plays.
  - Stings play over everything and push the score down 14 dB.
  - `?score=0` turns it off.
  - The hooks in `src/core/audio.js` are marked `[music-nov20 hook]`: `scoreBus`, `dialogueOn`, `duckRadioForScore`.
- **Kept as they were** (the user's own picks):
  - Mission Passed: the Port Solana theme sting (`passed.v2.js`).
  - Wasted: the user's death sound (`death.v2.js`).
  - The arrival intros: Frigga (`intros.v2.js`).
  - The loading and menu music: Sleepwalking.
  - The radio stations.

## What plays where, and why

### The intro (Mari, then Nico)

| Beat | Cue (file) | Track | Cut | Why |
|---|---|---|---|---|
| Opening, the stolen car in the rain (0–39 s) | `open_street` | Nightwaves, Heath Cantu (Epidemic, dark ambient synth) | 3.2–42.8 s | Dark, dreamy night synth. Its 8-bar phrases (every 7.9 s) are offset so that its changes fall on the shot cuts at 12.7 s and 28.7 s. The beat drops out under the black. |
| "Two years later", the cell block (39.8 s →) | `jail_ashes_of_a_melody` | **User pick (Nov 21):** Ashes of a Melody, Rand Aldo (Artlist) | 0–51 s, 3 s fade | The user's prison ambience under the corridor shots. It fades out when Dolores speaks. |
| The cell (Dolores) and the corridor walk | none | | | Left to the prison soundscape. Silence after the opening makes the counselor's music land. |
| The counselor's office, part 1 | `counselor_ashes`, then `intro_meeting_brown_plains` | **User picks (Nov 21):** Ashes of a Melody, Rand Aldo, then Brown Plains, Johan Glössner (Artlist) | Ashes 69.92–88.40 s (26 beats, strong beat to strong beat; a section the opening does not use), 80 ms in; Brown Plains 22.01–40.98 s (the user's new mark: 22–41 s), 60 ms in / 250 ms out | Ashes is a quiet suspense bed under the questions, 6 dB lower under each line. At 17.65 s Brown Plains crosses in (0.5 s), so its first strong beat (22.36 s in the track) lands on the cut to Mari at 18.0 s. It ends at 36.6 s, before the flashback. Brown Plains stays the lift: it is the only track the user gave for the meeting, and its hit and the cut to Mari belong together. Counselor 2 keeps When the Sunrise. |
| The flashback: the cafe | `intro_robbery_pulse_pressure` | **User pick (Nov 21):** Pulse Pressure, Max Anson (Artlist) | 12.03–24.45 s, 30 ms in / 300 ms out | Comes in 6.4 s into the scene. Its beats fall within 0.1 s of the cuts at 9.8 s and 14.8 s, and it ends under "Fair's fair". After it, On a Knife-Edge (Semo) carries the playable hold-up (`robbery`, looped). |
| The sirens, the rooftop escape | `chase` | MYSTERY, Anomy5 (Artlist phonk) | the whole track, looped | The drive and phonk feel. The kick lands at 6.4 s, as the 5.4 s police scene hands control back. It winds down over 7 s at "Head back to the coffee shop". |
| The arrest, the dye pack | `arrest` | Dismantle, Peter Sandberg (Epidemic, "restless, sentimental") | 6.6–33.5 s, from 5.5 s into the scene | Silence under "Just walk", then the music comes in on "No, no, no!" (its first hit is at 6.0 s in the scene). |
| The counselor, part 2 (her hopes) | `counselor2` | When the Sunrise, Yehezkel Raz (Artlist) | 0–42 s | Quiet under the consequences. It lifts at 23 s, on the dive shop in Key Largo. |
| The switch to Nico on the Keys, the plan laid out | `intro_boat_dragonfly` | **User pick (Nov 21):** Dragonfly, Roots and Recognition (Artlist) | 0–26.25 s, 20 ms in / 300 ms out | From the top of the scene. The three 4.5 s shots are now 4.67 s, which is 7 beats at 90 BPM, so the cuts land on beats (5.0, 9.67, 14.34 and 19.01 s). The tail runs into "Get in the boat". |
| Following the drop plane | `smuggle` | Vice City, Ben Elson (Epidemic, retro Miami synth-pop) | the whole track, looped | Driving Miami synth for the run across the flats. |
| Collecting the bales | `bales` | Humid, Timothy Infinite (Epidemic, lo-fi bossa) | the whole track, looped | Calm, sunny work. |
| Lou's call: Cisco is gone, the run to the Glades | `glades` | Following On, Brendon Moeller (Epidemic, "Chasing; Suspense") | 0–170 s, looped | The music turns as the call comes in. |
| The swamp camp, sneaking in | `swamp` | Mars Adventure, Brendon Moeller (Epidemic, "Suspense; Dark") | 0–170 s, looped, at a low level | A tension bed for the stealth. |
| Cisco cut loose, the fight out | `intro_swamp_2nd_street_shuffle`, then `rescue` | **User pick (Nov 21):** 2nd Street Shuffle, Roots and Recognition (Artlist), then Wrath, AGST (Epidemic) | 8.01–24.45 s (32 beats), 30 ms in / 300 ms out | Comes in on "Watch me" at 9.85 s, so its fourth beat lands as the scene hands over to the fight (11.4 s). Wrath comes in under its fade-out for the rest of the fight. |
| The floatplane lifts off, the flight home | `flight` | Epic Sunset in the Rearview Mirror, Oh the City (Epidemic, "Hopeful; Dreamy") | the whole track, looped | Its beat comes in at 7.5 s, as the 7.2 s liftoff scene ends. Under the payment scene it plays at 55 %, then fades. |
| Night at the house, then free roam | `home` | nightblue, Out of Flux (Artlist) | 0–75 s, 10 s fade, from 5 s into the scene | Its quiet opening sits under Vale's call. It swells at 10 s into the file, when the call ends and the game hands over, then fades out by itself in free roam. |

### Rest of the story and the open world

| Beat | Cue | Track | Rule |
|---|---|---|---|
| A later mission's briefing scene (`*.brief`, `*.call`, `*.greet`, …) | `brief_a` / `brief_b`, alternating | Callisto 8, Ben Elson / Crossing That Bridge, Brendon Moeller (Epidemic, suspense synth) | 0–70 s at a low level, faded out at the end of the scene |
| A later mission's chase, fight or race step (`lose`, `chase`, `fight`, `race`, `alarm`, `run`, `patrol`, `escape`) | `action_a/b/c`, in rotation | Matrix, BLUE STEEL (Epidemic trap) / Hadouken, Lupus Nocte (Epidemic synthwave, "Running") / Thank God You Left, ZISO (Artlist phonk) | Plays until a calm step, then fades over 4 s |
| Mission Passed | the existing theme sting | Port Solana Theme (the user's) | The score fades out under it |
| Mission Failed (the Retry / Quit screen) | `sting_fail` | Weapon of Choice, Fabien Tell (Epidemic): the last 5.3 s, a build into its final hit and ring-out | Plays once the death or arrest sequence is over (not after a bust: the Busted sting already played) |
| Busted | `sting_busted` | Venom, Grisly Brill (Artlist): its final hit and an 8 s tail | Plays on the arrest, over the BUSTED card |
| The booking and the night in the holding cell | `jail_ashes_of_a_melody` | **User pick (Nov 21):** Ashes of a Melody, Rand Aldo (Artlist) | Starts when the booking set appears; fades as the HUD comes back after the release |
| Wasted | the user's death sound (unchanged) | | The score stops |
| Discharged from the hospital (the establishing shot) | `sting_hospital` | Ballerina, Yehezkel Raz (Artlist): its first piano phrase, 9.8 s | Plays after a free-roam death. After a mission death, the fail sting plays instead |
| The casino job: the heist goes loud at the loading dock | `epic_golden_bloom`, then `action_b` | **User pick (Nov 21):** Ride of the Golden Bloom, Dian Shuai (Artlist), 0–41.45 s | Step `story3.casino.dock`. The chase steps after it wait until it has played out |
| The casino getaway is clear (to Lou's lockup) | `epic_success_flying_to_the_summit` | **User pick (Nov 21):** Flying to the Summit, Siddharth Parashar (Artlist), 17.18–32.15 s (the user's new mark: 17–32 s; in on the attack of the 17.29 s downbeat) | Step `story3.casino.lockup` |
| The yacht party arrival (a scene the story agent is making) | `yacht_arrival_frigga` | Do You Really Wanna Be in Love, Frigga (Epidemic, the user's): its break and drop, 40.30–77.40 s | Any cutscene whose id contains "yacht" starts it from the top of the scene. The drop hits 2.55 s into the cue: put the reveal cut there |


### Big moments (Nov 21)

Area-arrival cutscenes are going away. A scene for a big moment can start its music in either of two ways:
- give the cutscene an id matching the `MOMENT_CUTS` rules (`yacht…`, `heist…loud/alarm`, `heist…escape/success`);
- call `game.score.moment(name)` with one of:
  - `yachtArrival`
  - `heistLoud`
  - `bigSuccess`
  - `missionFailed`

**The user's 7 tracks.** The user's rough marks were snapped to the beat grid (`tools/v2/music/beats.py`):
- **In point:** on or just before a downbeat, with a 20–80 ms fade-in.
- **Out point:** before the next beat would hit, with a 250–350 ms fade-out.
- **Jail track:** the user gave no marks for Ashes of a Melody, so it is the natural opening 51 s, with a 3 s fade.

The waveform proofs, with the in and out points, the fade ends and the beat grid marked, are in
`docs/v2/shots/music_nov21/<cue>.png` (made by `tools/v2/music/cut_waveforms.py`).

**Replaced by the user's picks and removed:**
- Echo (prison);
- Little Things (counselor 1);
- Life's a Sea (Keys);
- Cold War Games (jail).

## Levels

- Every file is at -16 LUFS integrated, and every true peak is at or below -1.4 dBTP. The build log prints both values for each cue.
- Gains on the score bus:
  - 0.42–0.58 for beds under dialogue, which drop another 6 dB while a line is spoken;
  - 0.62–0.72 for the action and travel cues;
  - 0.6–0.85 for the stings.

## Verified in game

Checked with `tools/v2/music/score_test.mjs` in the headless test browser on the dev server. The reports are
`docs/v2/reports/music_nov20.json` and `music_nov20_duck.json`; the shots are in `docs/v2/shots/music_nov20/`.

- **The real opening** (Restart Story, then Play):
  - `open_street` started at 1.1 s on the scene's own clock. The file time matched the scene clock all the way through (4.10 / 4.1, 37.76 / 37.8).
  - `open_prison` (Echo, since replaced by the user's jail song) took over at 39.8 s, under "Two years later".
  - The score bus measured -22 to -33 dB RMS. The limiter's output peaked at -3.1 dBFS at most: no clipping.
- **Every other intro scene id** was played as a stand-in cutscene. Each cue started at its beat:
  - `arrest` came in 5.5 s into its scene;
  - `home` came in at 5 s;
  - `keys` crossfaded into `smuggle`;
  - `flight` dropped under `paid` and faded out at the scene's end;
  - `counselor1` and `counselor2` faded out at their scenes' ends.
- **A later mission:**
  - its `.brief` scene played `brief_a` and faded out at the end of the scene;
  - a `chase` step played `action_a`;
  - a calm step after it faded the cue out.
- **The car radio** (Pulse 104.7, in a car) read -32.8 dB on the radio bus. While a score cue played it read -89.7 dB (held). It came back to -22.5 dB after the cue.
- **Stings over a loud cue:** while a sting played, the score was ducked to 0.2. The limiter output peaked at -5.2 dBFS at most.
- **Busted** (the real `G.bust()`):
  - the Busted sting played at once;
  - `jail` started as the booking set appeared;
  - it faded out when the HUD returned at the release;
  - the Mission Failed sting did not double up.
- **Wasted** (`health = 0`): the score stopped for the user's death sound. The hospital phrase played on the respawn.
- **Mission Failed:** the score faded out, and the fail sting played 0.7 s later.
- **Under dialogue:** the duck goes to 0.5 (-6 dB) during each subtitle line and comes back between lines. This was checked on a scene whose lines have no recordings, because there is no voice bank in `public/assets/audio/voice/` yet. When recordings exist, the voice bus meter does the same job.
- **0 console errors** in both runs.

Not checked:
- the full 14-mission chain, end to end, with these cues (each beat was checked on its own);
- the retry-from-checkpoint step rules;
- the loop crossfade on a bed that runs past its end (the logic is simple, but no run lasted that long);
- how the music sounds by ear: the test browser is muted, and every choice was made from measurements and from the tracks' own mood tags.

### Verified in game, Nov 21 (the user's picks)

Checked with `node tools/v2/music/score_test.mjs --nov21`; the report is `docs/v2/reports/music_nov21.json`.
- **Start times on the scene clock** (planned → measured):
  - meeting: 17.0 → 17.3 s
  - robbery: 6.4 → 6.5 s
  - boat: 0 → 0.1 s
  - swamp: 9.85 → 10.0 s
  - yacht: 0 → 0.1 s

  The `<audio>` element starts 0.1–0.3 s after it is asked to.
- **Swamp:** the clip handed over to Wrath (`rescue`) at its end.
- **Casino:** the `dock` step played Ride of the Golden Bloom. The `lose` step did not cut it off. `lockup` played Flying to the Summit.
- **Busted:** the booking played Ashes of a Melody.
- **Peaks:** the limiter output peaked at -3.7 dBFS at most.
- **0 console errors.**

Nov 21, later (user: Ashes of a Melody under the counselor meeting): `--duck` now plays a stand-in
counselor1 scene with subtitles. The duck went to 0.5 under each line, and the cue changed from `counselor_ashes`
to `intro_meeting_brown_plains` at 17 s, with 0 console errors (`docs/v2/reports/music_nov20_duck.json`). Ashes also stays on the busted jail night, where
it uses the song's opening 51 s, so the two scenes don't repeat the same passage. Waveform:
`docs/v2/shots/music_nov21/counselor_ashes.png`.

Nov 21, the user's adjusted marks:
- **Recuts:** Brown Plains is now 22.01–40.98 s and comes in at 17.65 s. Flying to the Summit is now 17.18–32.15 s.
- **Start-time fix:** cues on a scene's clock are now asked for 0.2 s early (`PLAY_LEAD`), to cover the `<audio>` start delay. In a headless run they started within 0.1 s of plan:
  - Ashes: 0 → 0.1 s
  - Brown Plains: 17.65 → 17.62 s
  - Pulse Pressure: 6.4 → 6.3 s
  - Dragonfly: 0 → 0.1 s
  - 2nd Street Shuffle: 9.85 → 9.84 s
  - Frigga: 0 → 0.07 s
- **The rest of the run:** Ride of the Golden Bloom and Flying to the Summit played on the casino steps, and Ashes played on the busted night. Every music file the page loaded was under `/assets/audio/music/`, and nothing references `~/Downloads`. There were 0 console errors.

Not checked in game: the new 4.67 s dock shots in a real run of `intro2.switchNico` (only a stand-in scene was played).

## Would be better with (to license on Artlist / Epidemic)

1. **The opening's rain-soaked meeting.** A real neo-noir crime cue with a slow pulse and a melody that resolves on the crane shot. Nightwaves is good but generic.
   - Epidemic: search "neo noir", genre Synthwave, mood "Suspense" or "Dark", 85–100 BPM.
   - Artlist: search "crime thriller synth", mood Tense.
2. **The prison.** A sparse cello or piano lament for the cell block and the counselor's first scene, instead of an ambient drone.
   - Artlist: search "prison drama", "lonely cello".
   - Epidemic: mood "Sad" + "Dark", genre "Small Ensemble" / "Contemporary Classical".
3. **The hold-up.** A heist cue with breakbeat drums, bass and brass stabs (the "heist funk" sound) would sell the robbery better than a trailer pulse.
   - Epidemic: search "heist", mood "Sneaking", genre "Funk" / "Breakbeat".
   - Artlist: search "heist", "caper".
4. **The Miami / Keys reveal.** A tropical house or Latin house track with steel drums or marimba and a drop at about 20 s. Life's a Sea is EDM with a late drop.
   - Epidemic: search "tropical house", "Miami", mood "Euphoric", 110–120 BPM.
   - Artlist: search "latin house summer".
5. **The swamp camp.** Southern-gothic slide guitar or bayou blues for the gang's island.
   - Artlist: search "swamp blues", "southern gothic", "dobro dark".
   - Epidemic: genre "Blues" / "Southern Rock", mood "Dark".
6. **Proper stingers.** Purpose-made 3–6 s cinematic stingers for Mission Failed, Busted and Wasted. These are cut from track endings today.
   - Epidemic: search "stinger dark", "trailer hit".
   - Artlist: SFX "cinematic braam", "impact riser".
