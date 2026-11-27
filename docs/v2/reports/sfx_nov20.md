# SFX pass, Nov 20: the user's 29 Pixabay downloads

The user downloaded 29 royalty-free sound effects (Pixabay Content License, credited in `CREDITS.md`) into
`Models/_Inbox/audio/nov20_user/`. The originals are untouched. This pass turned them into 52 game files in
`public/assets/audio/{vehicles,combat,ambience}/` and wired them to the game.

Pipeline: `tools/v2/sfx/nov20/` (run with the audio-clean venv, `.v2-tmp/audio-clean/venv/bin/python -I`):
- `analyze.py`: per source LUFS, true peak, envelope, floor, DC, clipping, L/R correlation, bandwidth (section 1);
- `process.py SRC_DIR public/assets/audio records.json [key ...]`: the cut list (`SPECS`): channel pick, declip, filters,
  cuts, fades, loop search, level, Opus encode, then a re-measure of the encoded file;
- `merge_index.py records.json public/assets/audio`: adds the keys / variants to the banks' `index.json`;
- `report.py`: the tables below.

## What went where (summary)

| Event | Sound | Code |
|---|---|---|
| Car explosion, close (< 140 m) | `combat:explosion_car` (2 variants) under the sub thump, crash, glass and late debris; `explosion_distant` low-passed as the rolling tail | `car_explosion` in `src/core/audio.js` |
| Any explosion far (> 140 m) | `combat:explosion_distant`, delayed by distance / 343 m/s (max 1.2 s), plus a duller slapback 0.25-0.5 s later | `farBlast` in `src/core/audio.js` |
| Burning car | `vehicles:fire_car_loop` (13.9 s seamless loop), random start offset, gain 0.18-1 and low-pass 0.9-7.4 kHz by fire size, 0.6 s fade-in | `fireLoop` in `src/core/audio.js` |
| Crashes | `crash_heavy_06` / `crash_medium_06` join the existing variants; impact strength picks light / medium / heavy; no variant twice in a row | `car_crash` routing |
| Engine start, tired car | `vehicles:old_start` (long crank, rough catch) for health < 400, wear > 0.72, tier 1 or model year < 1992 | `engineOneShot`, `isTired` |
| Failed hotwire crank | `vehicles:crank_fail` at 25 % of the hotwire | `src/vehicles/ui/hotwire.js` |
| Diesel start | 3 new `diesel_start` takes (trucks, buses, diesel cars) | `engineOneShot` |
| Supercar start / blip | `v12_start` (starter, bark, settle); `v12_blip` when the player stabs the throttle on the brake or handbrake at a standstill (2.2 s cooldown) | `engineOneShot`, `revBlip` |
| Boats (outboards, jet skis) | `outboard_low` + `outboard_high`, equal-power crossfade and pitch by rpm, positional with Doppler for AI boats | `src/audio/craft.js` |
| Prop planes (drop plane, seaplane, player planes) | `prop_cruise` loop by rpm, `prop_start` on start-up, positional with Doppler | `src/audio/craft.js` |
| Fighters | `jet_idle` / `jet_mid` / `jet_high` by rpm, `jet_start`, `jet_stop`, positional with Doppler | `src/audio/craft.js` |
| Air base ambience | `jet_takeoff` and `jet_flyby` as moving sources over the military field (07:00-21:00, within 3.5 km, every 70-160 s) | `src/audio/craft.js` |
| Police radio | `police_radio` (3 long loops, squelch gaps) inside a police car or within 11 m of one; talks 14-32 s, quiet 9-26 s, `radio_click` on each key-up; pauses under dialogue | `src/audio/policeRadio.js` |
| Intro street (rain) | the cruiser's radio murmuring through the rain (low-passed 2.4 kHz) | `src/story/soundscape.js` |
| Prison | cell door: buzzer, then the unlatch; office door: keys, then the lock; doors shutting: the slam; the guard's keys jingle while he walks; slams, buzzer and keys down the block | `src/story/soundscape.js` |
| Dock scene | a fishing boat diesel idling a few slips down | `src/story/soundscape.js` |
| Drop-plane scene | a light plane passing far off now and then (`prop_flyby`) | `src/story/soundscape.js` |
| Everglades | `bed_swamp_night` + `bed_swamp_frogs` at night in the Everglades / Big Cypress districts, a little swamp bed by day | `ZONE_BEDS` / `NIGHT_BEDS` `glades` |
| Swamp mission | `bed_swamp_night` + `bed_swamp_frogs` + far frogs | `src/story/soundscape.js` `swamp` |

Mixing rules in code: ambience ducks 4 dB under dialogue (voice-bus meter, 0.8 s hold so it does not pump between
words) and the police radio pauses; banks with three or more variants never repeat the last one; explosions, the blip,
the radio click, aircraft one-shots and the prison spots play with a small rate (pitch) variance (engine starts do not:
the variants carry it); positional sounds use the panner's inverse rolloff with per-kind reference distances plus
an air-absorption low-pass that closes with distance.

## Targets

| Category | Target | Measure |
|---|---|---|
| Ambience beds (swamp night, frogs) | -23 LUFS | integrated (the bank's bed convention; the bed send `MIXK.bed` 0.6 puts them at about -27 in the mix) |
| Engine / craft loops, fire, police radio | -20 LUFS | integrated |
| Engine starts, aircraft one-shots | -17 | loudest 100 ms (K-weighted) |
| Flybys, takeoff | -19 | loudest 100 ms |
| Crashes, door slam | -15 | loudest 100 ms |
| Explosions | -10 | loudest 100 ms, true peak capped at -1 dBTP in the file |
| Prison spot sounds, keys | -18 / -19 / -22 | loudest 100 ms |

Every file is capped at -1 dBTP (4x oversampled). Clipped sources (both explosions, the scanner, the jet start, the
lock) were declipped with a cubic through the samples around each clipped run before any gain.

## 1. Sources: measurements

Integrated loudness (BS.1770, LUFS), 4x-oversampled true peak, the loudest 50 ms RMS and when it
happens, the noise floor (5th percentile of the 50 ms RMS), DC offset, samples at full scale (clipping),
L/R correlation and the frequency under which 99.5 % of the energy sits (24 kHz sources stop at 12 kHz).

| Source | What it is | Dur s | LUFS | dBTP | Peak 50 ms @ s | Floor dB | DC | Clipped | L/R | 99.5 % under Hz | Quality |
|---|---|---|---|---|---|---|---|---|---|---|---|
| `54789481-car-start-engine-start-diesel-engine-car-start-490819.mp3` | diesel car start, 8 takes (two mics, uncorrelated) | 81.7 | -12.6 | 0.7 | -13.0 @ 74.25 | -42.5 | -0.0000 | 0 | 0.068 | 18410 | good; 4 takes rev hard |
| `alexis_gaming_cam-radio-338296.mp3` | radio key-up click | 0.4 |  | -3.4 | -14.3 @ 0.1 | -131.9 | +0.0001 | 0 | 1.0 | 2643 | good |
| `dragon-studio-car-crash-sound-effect-376874.mp3` | car crash: impact, crunch, settling | 2.1 | -11.2 | -0.26 | -9.9 @ 0.1 | -75.6 | -0.0001 | 0 | 0.986 | 12924 | good |
| `dragon-studio-explosion-effect-494317.mp3` | explosion, dark body | 2.9 | -8.5 | 0.55 | -4.1 @ 0.1 | -78.0 | -0.0002 | 727 | 0.984 | 2252 | good; 727 clipped samples |
| `dragon-studio-explosion-with-debris-494320.mp3` | explosion with metal debris | 2.9 | -8.3 | 0.74 | -4.1 @ 0.25 | -82.6 | -0.0002 | 584 | 0.982 | 12506 | good; 584 clipped samples |
| `dragon-studio-frogs-croaking-at-night-329855.mp3` | frogs croaking (sparse) | 22.1 | -33.2 | -18.02 | -30.9 @ 15.7 | -44.9 | +0.0000 | 0 | 0.885 | 2672 | good; quiet (-33 LUFS) |
| `dragon-studio-locking-door-454241.mp3` | key turning a lock | 0.8 | -20.0 | 0.11 | -9.6 @ 0.05 | -35.1 | +0.0002 | 2 | 0.64 | 7263 | good; R much louder, 2 clipped samples |
| `freesound_community-airplane-start-propeller-94940.mp3` | prop plane starter, catch, run-up | 12.8 | -16.6 | -1.3 | -14.9 @ 7.65 | -55.2 | -0.0005 | 0 | 0.856 | 7474 | good |
| `freesound_community-boat-on-river-26388.mp3` | boat motor and water, on board | 50.2 | -12.2 | -1.31 | -8.8 @ 0.1 | -18.2 | +0.0000 | 0 | 1.0 | 1472 | fair: 24 kHz, dull |
| `freesound_community-closing-metal-door-44280.mp3` | steel door: handle, rattle, slam, tail | 6.3 | -19.3 | -5.69 | -14.2 @ 1.85 | -81.9 | -0.0000 | 0 | 0.711 | 5509 | good |
| `freesound_community-diesel-motor-on-fishing-boat-75321.mp3` | fishing boat diesel | 40.5 | -12.5 | -0.88 | -12.0 @ 15.4 | -16.1 | -0.0001 | 0 | 0.976 | 1224 | fair: 24 kHz, very dull (energy under 1.2 kHz) |
| `freesound_community-explosion_01-6225.mp3` | explosion with long rumble | 7.4 | -5.7 | 3.9 | -2.3 @ 0.55 | -46.0 | -0.0154 | 5026 | 0.751 | 5664 | poor top end: hard clipped (5026 samples, +3.9 dBTP), DC offset |
| `freesound_community-f-106-fly-by-98385.mp3` | jet roar, steady 5 s | 6.0 | -10.9 | -2.01 | -10.5 @ 0.5 | -18.7 | -0.0000 | 0 | 0.857 | 2206 | fair: no pass envelope, very dull |
| `freesound_community-f16-fighter-jet-start-upaif-14690.mp3` | fighter start: whine, light-off at 12.5 s, idle, shutdown | 59.9 | -19.1 | 1.92 | -10.7 @ 12.8 | -34.9 | -0.0000 | 42 | 1.0 | 10278 | good; 42 clipped samples at light-off |
| `freesound_community-jet-engine-powering-down-101014.mp3` | turbine spool-down whine | 9.4 | -11.2 | -0.91 | -17.1 @ 6.45 | -22.3 | -0.0001 | 0 | -0.499 | 5411 | good; L/R in opposite phase (sum cancels 6 dB) |
| `freesound_community-jet-loop-01-32474.mp3` | jet engine roar loop | 30.6 | -10.1 | -0.91 | -9.9 @ 6.35 | -13.8 | -0.0044 | 0 | 0.998 | 1569 | fair: 24 kHz, dull; DC offset |
| `freesound_community-los-angeles-south-bay-police-and-fire-scanner-14646.mp3` | LA police/fire scanner, 26 transmissions | 254.6 | -10.4 | 1.43 | -5.1 @ 191.7 | -40.3 | +0.0095 | 106 | 1.0 | 3603 | good; 106 clipped samples, DC offset; speech partly intelligible |
| `freesound_community-plane-flying-overhead-distant-70831.mp3` | prop plane high overhead | 17.8 | -26.7 | -8.5 | -23.6 @ 4.95 | -97.7 | -0.0000 | 0 | 1.0 | 5000 | good |
| `freesound_community-prop-plane-14513.mp3` | single-engine prop cruise (100 Hz) | 114.9 | -10.1 | -0.58 | -9.4 @ 113.75 | -13.3 | +0.0096 | 0 | 1.0 | 3102 | good; DC offset |
| `freesound_community-swamp-at-night-with-crickets-and-cicadas2-27687.mp3` | swamp at night: crickets, cicadas (mono) | 34.5 | -19.5 | -9.96 | -19.5 @ 23.65 | -29.5 | -0.0000 | 0 | 1.0 | 5381 | good |
| `freesound_community-thai-motor-boat-64851.mp3` | longtail motor boat at speed (33 Hz firing, steady) | 60.7 | -12.7 | -2.62 | -11.3 @ 0.4 | -15.0 | +0.0000 | 0 | 1.0 | 2772 | good, 24 kHz |
| `kalsstockmedia-small-propeller-plane-flyby-341994 (close).mp3` | small prop plane flyby, close | 15.1 | -15.0 | -0.58 | -10.1 @ 4.85 | -43.7 | +0.0000 | 0 | 1.0 | 3917 | good |
| `lambo rev.mp3` | supercar start and one big rev, then idle | 22.3 | -23.9 | -3.73 | -13.4 @ 1.7 | -48.0 | +0.0000 | 0 | 0.957 | 2380 | good; 24 kHz source (top octave missing) |
| `maxhammarback-fire-sound-efftect-21991.mp3` | fire roar and crackle, 15 s | 15.2 | -16.4 | -2.67 | -12.7 @ 7.2 | -20.6 | +0.0102 | 0 | 0.524 | 8469 | good; DC offset |
| `spinopel-fighter-jet-taking-off-442343.mp3` | fighter at full power, afterburner surges | 23.3 | -11.1 | -0.1 | -6.8 @ 12.8 | -21.6 | -0.0000 | 0 | 1.0 | 2011 | good, dull (energy under 2 kHz) |
| `system:weak engine start up.mp3` | tired engine: clicks, long crank, rough catch, idle | 20.4 | -20.2 | -0.09 | -15.5 @ 2.45 | -58.5 | +0.0000 | 0 | 0.875 | 5370 | good |
| `u_ayf470ljcu-incorrect-buzzer-sound-147336.mp3` | game-show style "wrong" buzzer | 3.1 | -17.1 | -4.58 | -18.0 @ 1.3 | -180.0 | -0.0000 | 0 | 0.529 | 5765 | usable as a door buzzer; 1 s silent head |
| `u_xg7ssi08yr-fighter-jet-behind-355465.mp3` | fighter pass from behind | 11.7 | -14.5 | -0.11 | -15.6 @ 6.8 | -180.0 | -0.0001 | 0 | -0.016 | 7363 | good; channels uncorrelated, R louder |
| `voicebosch-keys-jingling-199749.mp3` | keys jingling, 10 bursts | 31.6 | -24.5 | -4.12 | -18.7 @ 0.6 | -91.5 | -0.0000 | 0 | 1.0 | 18938 | good |

## 2. Game assets

Levels measured on the encoded file (what the browser decodes). Loops: integrated LUFS; one-shots: the
loudest 100 ms (K-weighted), the bank convention of `audio-clean.md`. `norm` is the remaining gain in
`index.json` (about 1: the target is baked into the file unless that would push it over -1 dBTP).

| Asset (public/assets/audio/) | Bank key | From | Where it plays | Dur s | Ch | Target | Measured | dBTP | norm | Processing |
|---|---|---|---|---|---|---|---|---|---|---|
| `combat/explosion_car_01.ogg` | `explosion_car` | explosion_debris (M) | car_explosion within 140 m (src/fx/carFire.v2.js), body of the blast | 2.90 | mono | -10 (max-100ms) | -10.0 | -1.81 | 0.997 | declipped 2 samples; high-pass 22 Hz; cut 0.00-2.90 s; fades 2 ms / 350 ms; Opus 96 kbps |
| `combat/explosion_car_02.ogg` | `explosion_car` | explosion_plain (M) | car_explosion within 140 m (src/fx/carFire.v2.js), body of the blast | 2.90 | mono | -10 (max-100ms) | -10.0 | -2.97 | 0.999 | high-pass 22 Hz; cut 0.00-2.90 s; fades 2 ms / 350 ms; Opus 96 kbps |
| `combat/explosion_distant_01.ogg` | `explosion_distant` | explosion_01 (M) | any explosion past 140 m, late by distance / 343 m/s (max 1.2 s) plus a slapback; the rolling tail of close car explosions | 7.25 | mono | -10 (max-100ms) | -9.9 | -3.92 | 0.994 | high-pass 20 Hz; low-pass 1600 Hz; cut 0.15-7.40 s; fades 10 ms / 1400 ms; Opus 64 kbps |
| `combat/explosion_distant_02.ogg` | `explosion_distant` | explosion_plain (M) | any explosion past 140 m, late by distance / 343 m/s (max 1.2 s) plus a slapback; the rolling tail of close car explosions | 2.90 | mono | -10 (max-100ms) | -10.1 | -0.94 | 1.009 | high-pass 20 Hz; low-pass 1100 Hz; cut 0.00-2.90 s; fades 10 ms / 500 ms; Opus 64 kbps |
| `vehicles/crash_heavy_06.ogg` | `crash_heavy` | car_crash (M) | car crashes, heavy impacts (speed picks light / medium / heavy) | 2.10 | mono | -15 (max-100ms) | -15.0 | -5.92 | 1.002 | high-pass 30 Hz; cut 0.00-2.10 s; fades 1 ms / 300 ms; Opus 96 kbps |
| `vehicles/crash_medium_06.ogg` | `crash_medium` | car_crash (M) | car crashes, medium impacts | 0.62 | mono | -15 (max-100ms) | -15.0 | -5.89 | 1.001 | high-pass 40 Hz; cut 0.00-0.62 s; fades 1 ms / 220 ms; Opus 96 kbps |
| `vehicles/fire_car_loop_01.ogg` | `fire_car_loop` | fire (M) | game.audio.fireLoop: burning cars, gain and brightness by fire size | 13.89 | mono | -20 (integrated) | -20.0 | -4.33 | 0.998 | high-pass 40 Hz; loop 0.30 s + 13.89 s, equal-power cross-fade 0.6 s; Opus 64 kbps |
| `vehicles/old_start_01.ogg` | `old_start` | weak_start (M) | engine start of tired cars (health < 400, wear age > 0.72, tier 1, model year < 1992) | 6.20 | mono | -17 (max-100ms) | -17.0 | -2.63 | 1.002 | high-pass 35 Hz; cut 1.00-7.20 s; fades 10 ms / 1800 ms; Opus 64 kbps |
| `vehicles/old_start_02.ogg` | `old_start` | weak_start (M) | engine start of tired cars (health < 400, wear age > 0.72, tier 1, model year < 1992) | 6.40 | mono | -17 (max-100ms) | -17.0 | -2.62 | 1.003 | high-pass 35 Hz; cut 0.00-6.40 s; fades 5 ms / 1800 ms; Opus 64 kbps |
| `vehicles/crank_fail_01.ogg` | `crank_fail` | weak_start (M) | hotwire: the starter turns at 25 % without catching | 2.17 | mono | -17 (max-100ms) | -17.0 | -3.79 | 1.005 | high-pass 35 Hz; cut 0.00-2.17 s; fades 5 ms / 90 ms; Opus 64 kbps |
| `vehicles/crank_fail_02.ogg` | `crank_fail` | weak_start (M) | hotwire: the starter turns at 25 % without catching | 1.13 | mono | -17 (max-100ms) | -17.0 | -1.08 | 1.004 | high-pass 35 Hz; cut 1.04-2.17 s; fades 5 ms / 90 ms; Opus 64 kbps |
| `vehicles/diesel_start_04.ogg` | `diesel_start` | diesel_start (L) | trucks, buses, diesel cars | 4.60 | mono | -17 (max-100ms) | -16.9 | -6.51 | 0.993 | high-pass 30 Hz; take 1 at 0.26 s, 4.6 s; fades 4 ms / 1600 ms; Opus 64 kbps |
| `vehicles/diesel_start_05.ogg` | `diesel_start` | diesel_start (L) | trucks, buses, diesel cars | 4.60 | mono | -17 (max-100ms) | -17.0 | -7.6 | 0.998 | high-pass 30 Hz; take 2 at 10.40 s, 4.6 s; fades 4 ms / 1600 ms; Opus 64 kbps |
| `vehicles/diesel_start_06.ogg` | `diesel_start` | diesel_start (L) | trucks, buses, diesel cars | 4.60 | mono | -17 (max-100ms) | -17.0 | -7.03 | 0.999 | high-pass 30 Hz; take 4 at 50.94 s, 4.6 s; fades 4 ms / 1600 ms; Opus 64 kbps |
| `vehicles/v12_start_01.ogg` | `v12_start` | lambo_rev (M) | supercar start (V12 voice; also a v10_start variant) | 6.70 | mono | -17 (max-100ms) | -17.0 | -7.09 | 0.997 | high-pass 25 Hz; cut 0.30-7.00 s; fades 20 ms / 2200 ms; Opus 96 kbps |
| `vehicles/prop_start_01.ogg` | `prop_start` | prop_start (L) | prop plane / seaplane engine start (src/audio/craft.js) | 8.50 | mono | -17 (max-100ms) | -17.0 | -3.65 | 0.995 | high-pass 30 Hz; cut 0.90-9.40 s; fades 50 ms / 2200 ms; Opus 64 kbps |
| `vehicles/prop_cruise.ogg` | `prop_cruise` | prop_loop (M) | prop planes: the drop plane, the seaplane, player planes; pitched by rpm, Doppler | 21.30 | mono | -20 (integrated) | -20.0 | -7.46 | 1.0 | high-pass 35 Hz; loop 11.30 s + 21.29 s, equal-gain cross-fade 0.06 s; Opus 64 kbps |
| `ambience/prop_flyby_01.ogg` | `prop_flyby` | prop_flyby_close (M) | drop-plane mission scene: a light plane passing far off | 15.05 | mono | -19 (max-100ms) | -18.9 | -7.98 | 0.994 | high-pass 35 Hz; cut 0.00-15.05 s; fades 600 ms / 1600 ms; Opus 64 kbps |
| `ambience/prop_flyby_02.ogg` | `prop_flyby` | prop_distant (M) | drop-plane mission scene: a light plane passing far off | 15.00 | mono | -19 (max-100ms) | -19.0 | -4.15 | 0.999 | high-pass 60 Hz; cut 0.50-15.50 s; fades 500 ms / 2500 ms; Opus 64 kbps |
| `vehicles/jet_start_01.ogg` | `jet_start` | jet_startup (M) | fighter engine start | 9.50 | mono | -17 (max-100ms) | -16.9 | -6.19 | 0.993 | high-pass 25 Hz; cut 10.00-19.50 s; fades 400 ms / 3000 ms; Opus 80 kbps |
| `vehicles/jet_idle.ogg` | `jet_idle` | jet_startup (M) | fighter at idle (rpm crossfade layer) | 21.56 | mono | -20 (integrated) | -20.0 | -6.56 | 0.999 | high-pass 25 Hz; loop 30.00 s + 21.56 s, equal-power cross-fade 0.8 s; Opus 80 kbps |
| `vehicles/jet_mid.ogg` | `jet_mid` | jet_loop (M) | fighter mid power (rpm crossfade layer) | 20.27 | mono | -20 (integrated) | -20.0 | -7.88 | 1.0 | high-pass 25 Hz; loop 7.00 s + 20.27 s, equal-power cross-fade 0.8 s; Opus 64 kbps |
| `vehicles/jet_high.ogg` | `jet_high` | jet_takeoff (M) | fighter full power (rpm crossfade layer) | 6.56 | mono | -20 (integrated) | -20.0 | -6.0 | 0.999 | high-pass 25 Hz; loop 3.00 s + 6.56 s, equal-power cross-fade 0.6 s; Opus 64 kbps |
| `vehicles/jet_stop_01.ogg` | `jet_stop` | jet_powerdown (L) | fighter engine shut down | 9.40 | mono | -17 (max-100ms) | -17.0 | -5.69 | 0.997 | high-pass 25 Hz; cut 0.00-9.40 s; fades 250 ms / 3000 ms; Opus 64 kbps |
| `ambience/jet_takeoff_01.ogg` | `jet_takeoff` | jet_takeoff (M) | air base ambience: a takeoff roll, moving source, 07:00-21:00 within 3.5 km | 23.20 | mono | -19 (max-100ms) | -19.0 | -11.59 | 0.995 | high-pass 25 Hz; cut 0.00-23.20 s; fades 800 ms / 4000 ms; Opus 64 kbps |
| `ambience/jet_flyby_01.ogg` | `jet_flyby` | jet_behind (R) | air base ambience: a pass overhead at ~200 m/s, moving source | 10.20 | mono | -19 (max-100ms) | -19.0 | -8.32 | 0.997 | high-pass 25 Hz; cut 1.40-11.60 s; fades 300 ms / 1200 ms; Opus 64 kbps |
| `ambience/jet_flyby_02.ogg` | `jet_flyby` | jet_f106_flyby (M) | air base ambience: a pass overhead at ~200 m/s, moving source | 6.04 | mono | -19 (max-100ms) | -19.1 | -8.36 | 1.009 | high-pass 25 Hz; cut 0.00-6.04 s; fades 1000 ms / 1400 ms; Opus 64 kbps |
| `vehicles/outboard_high.ogg` | `outboard_high` | boat_thai (M) | outboard boats and jet skis, high rpm layer | 26.80 | mono | -20 (integrated) | -20.0 | -8.25 | 1.001 | high-pass 30 Hz; loop 4.70 s + 26.80 s, equal-gain cross-fade 0.4 s; Opus 64 kbps |
| `vehicles/outboard_low.ogg` | `outboard_low` | boat_river (M) | outboard boats and jet skis, low rpm layer | 13.11 | mono | -20 (integrated) | -20.0 | -6.9 | 1.0 | high-pass 30 Hz; loop 4.60 s + 13.10 s, equal-power cross-fade 0.6 s; Opus 64 kbps |
| `vehicles/boat_diesel.ogg` | `boat_diesel` | boat_diesel (M) | intro dock scene: a fishing boat idling a few slips down | 12.84 | mono | -20 (integrated) | -20.0 | -6.32 | 1.0 | high-pass 30 Hz; loop 12.10 s + 12.84 s, equal-power cross-fade 0.5 s; Opus 64 kbps |
| `vehicles/police_radio_01.ogg` | `police_radio` | scanner (M) | inside a police car, or within 11 m of one on foot; intro opening street (through the rain) | 61.85 | mono | -20 (integrated) | -20.2 | -5.74 | 1.024 | band-pass 350-3200 Hz; squelch gate -18 dB between transmissions; loop 1.88 s + 61.85 s, equal-power cross-fade 0.4 s; Opus 32 kbps |
| `vehicles/police_radio_02.ogg` | `police_radio` | scanner (M) | inside a police car, or within 11 m of one on foot; intro opening street (through the rain) | 78.35 | mono | -20 (integrated) | -20.3 | -5.24 | 1.031 | band-pass 350-3200 Hz; squelch gate -18 dB between transmissions; loop 63.73 s + 78.35 s, equal-power cross-fade 0.4 s; Opus 32 kbps |
| `vehicles/police_radio_03.ogg` | `police_radio` | scanner (M) | inside a police car, or within 11 m of one on foot; intro opening street (through the rain) | 105.45 | mono | -20 (integrated) | -20.2 | -6.39 | 1.023 | band-pass 350-3200 Hz; squelch gate -18 dB between transmissions; loop 142.08 s + 105.45 s, equal-power cross-fade 0.4 s; Opus 32 kbps |
| `vehicles/radio_click_01.ogg` | `radio_click` | radio_click (M) | the police radio keying up after a quiet spell | 0.30 | mono | -18 (max-100ms) | -18.0 | -9.76 | 0.999 | high-pass 200 Hz; cut 0.07-0.38 s; fades 2 ms / 40 ms; Opus 64 kbps |
| `ambience/prison_buzzer_01.ogg` | `prison_buzzer` | buzzer (M) | prison: cell door opening; block ambience | 2.10 | mono | -18 (max-100ms) | -18.1 | -8.19 | 1.012 | high-pass 80 Hz; cut 1.03-3.13 s; fades 3 ms / 400 ms; Opus 64 kbps |
| `ambience/prison_buzzer_02.ogg` | `prison_buzzer_long` | buzzer (M) | spare: a held 3.4 s buzz | 3.45 | mono | -18 (max-100ms) | -18.0 | -7.9 | 1.004 | high-pass 80 Hz; cut 1.03-3.13 s; sustain 0.1-0.42 s extended to 3.4 s; fades 3 ms / 500 ms; Opus 64 kbps |
| `ambience/lock_turn_01.ogg` | `lock_turn` | locking_door (R) | prison: office door unlock | 0.84 | mono | -19 (max-100ms) | -19.0 | -3.0 | 0.998 | declipped 43 samples; high-pass 60 Hz; cut 0.00-0.84 s; fades 3 ms / 60 ms; Opus 64 kbps |
| `ambience/cell_door_unlatch_01.ogg` | `cell_door_unlatch` | metal_door (M) | prison: cell door opening | 1.10 | mono | -19 (max-100ms) | -19.0 | -11.87 | 0.996 | high-pass 50 Hz; cut 0.62-1.72 s; fades 10 ms / 50 ms; Opus 64 kbps |
| `ambience/cell_door_slam_01.ogg` | `cell_door_slam` | metal_door (M) | prison: doors shutting; slams down the block | 4.60 | mono | -15 (max-100ms) | -15.0 | -5.42 | 1.001 | high-pass 40 Hz; cut 1.70-6.30 s; fades 4 ms / 1200 ms; Opus 80 kbps |
| `ambience/keys_jingle_01.ogg` | `keys_jingle` | keys (M) | prison: the guard's key ring while he walks; block ambience | 3.30 | mono | -22 (max-100ms) | -22.1 | -9.46 | 1.011 | high-pass 120 Hz; cut 3.25-6.55 s; fades 10 ms / 200 ms; Opus 64 kbps |
| `ambience/keys_jingle_02.ogg` | `keys_jingle` | keys (M) | prison: the guard's key ring while he walks; block ambience | 4.50 | mono | -22 (max-100ms) | -22.0 | -9.37 | 1.005 | high-pass 120 Hz; cut 6.90-11.40 s; fades 10 ms / 200 ms; Opus 64 kbps |
| `ambience/keys_jingle_03.ogg` | `keys_jingle` | keys (M) | prison: the guard's key ring while he walks; block ambience | 1.55 | mono | -22 (max-100ms) | -22.1 | -8.09 | 1.009 | high-pass 120 Hz; cut 16.95-18.50 s; fades 10 ms / 200 ms; Opus 64 kbps |
| `ambience/keys_jingle_04.ogg` | `keys_jingle` | keys (M) | prison: the guard's key ring while he walks; block ambience | 2.75 | mono | -22 (max-100ms) | -22.0 | -8.05 | 1.0 | high-pass 120 Hz; cut 28.65-31.40 s; fades 10 ms / 200 ms; Opus 64 kbps |
| `ambience/keys_shake_01.ogg` | `keys_shake` | keys (M) | prison: keys out at the office door | 0.95 | mono | -22 (max-100ms) | -21.9 | -10.66 | 0.991 | high-pass 120 Hz; cut 0.30-1.25 s; fades 10 ms / 150 ms; Opus 64 kbps |
| `ambience/keys_shake_02.ogg` | `keys_shake` | keys (M) | prison: keys out at the office door | 0.80 | mono | -22 (max-100ms) | -22.0 | -3.93 | 0.998 | high-pass 120 Hz; cut 11.60-12.40 s; fades 10 ms / 150 ms; Opus 64 kbps |
| `ambience/keys_shake_03.ogg` | `keys_shake` | keys (M) | prison: keys out at the office door | 0.95 | mono | -22 (max-100ms) | -22.1 | -7.91 | 1.008 | high-pass 120 Hz; cut 14.20-15.15 s; fades 10 ms / 150 ms; Opus 64 kbps |
| `ambience/keys_shake_04.ogg` | `keys_shake` | keys (M) | prison: keys out at the office door | 1.00 | mono | -22 (max-100ms) | -22.0 | -8.82 | 0.999 | high-pass 120 Hz; cut 20.35-21.35 s; fades 10 ms / 150 ms; Opus 64 kbps |
| `ambience/keys_shake_05.ogg` | `keys_shake` | keys (M) | prison: keys out at the office door | 0.80 | mono | -22 (max-100ms) | -22.1 | -9.18 | 1.006 | high-pass 120 Hz; cut 22.95-23.75 s; fades 10 ms / 150 ms; Opus 64 kbps |
| `ambience/keys_shake_06.ogg` | `keys_shake` | keys (M) | prison: keys out at the office door | 1.25 | mono | -22 (max-100ms) | -22.1 | -7.14 | 1.009 | high-pass 120 Hz; cut 25.50-26.75 s; fades 10 ms / 150 ms; Opus 64 kbps |
| `ambience/bed_swamp_night_01.ogg` | `bed_swamp_night` | swamp_night (M) | Everglades / Big Cypress districts at night (and a little by day); swamp mission scene | 29.55 | stereo | -23 (integrated) | -23.0 | -13.21 | 0.999 | high-pass 90 Hz; loop 1.90 s + 29.55 s, equal-power cross-fade 1.5 s; Opus 96 kbps |
| `ambience/bed_swamp_frogs_01.ogg` | `bed_swamp_frogs` | frogs (S) | Everglades at night; swamp mission scene | 16.43 | stereo | -23 (integrated) | -23.0 | -8.75 | 1.0 | high-pass 90 Hz; loop 4.15 s + 16.43 s, equal-power cross-fade 0.8 s; Opus 96 kbps |
| `vehicles/v12_blip_01.ogg` | `v12_blip` | lambo_rev (M) | player exotic at a standstill on the brake / handbrake, throttle stabbed | 2.52 | mono | -17 (max-100ms) | -17.0 | -7.09 | 0.997 | high-pass 25 Hz; cut 1.08-3.60 s; fades 35 ms / 1100 ms; Opus 96 kbps |

## 3. Loops: loop points and seam checks

Seam = the largest 10 ms level step across the wrap when the loop plays twice, against the median and
95th percentile of the file's own 10 ms steps; wrap = the sample step at the wrap against the 99th
percentile sample step; the half-second levels either side of the wrap. Measured on the decoded Opus file.

| Loop | Start s | Length s | Cross-fade | Shape | Wave match | Seam step dB | File steps p50 / p95 dB | Wrap / p99 sample step | Level end / start dB | OK |
|---|---|---|---|---|---|---|---|---|---|---|
| `vehicles/fire_car_loop_01.ogg` | 0.3 | 13.892 | 0.6 s (corr 0.22) | equal-power | 0.738 | 5.12 | 2.6 / 7.7 | 0.0066 / 0.086 | -18.2 / -17.8 | yes |
| `vehicles/prop_cruise.ogg` | 11.3 | 21.295 | 0.06 s (corr 0.63) | equal-gain | 0.742 | 0.51 | 0.77 / 2.3 | 0.0343 / 0.0265 | -19.6 / -19.6 | yes |
| `vehicles/jet_idle.ogg` | 30.0 | 21.564 | 0.8 s (corr -0.01) | equal-power | 0.512 | 0.93 | 1.1 / 3.33 | 0.0543 / 0.1145 | -21.8 / -20.9 | yes |
| `vehicles/jet_mid.ogg` | 7.0 | 20.275 | 0.8 s (corr -0.02) | equal-power | 0.439 | 0.74 | 1.43 / 4.29 | 0.0139 / 0.0222 | -19.0 / -19.8 | yes |
| `vehicles/jet_high.ogg` | 3.0 | 6.56 | 0.6 s (corr 0.04) | equal-power | 0.388 | 1.13 | 1.46 / 4.2 | 0.011 / 0.0259 | -19.5 / -19.7 | yes |
| `vehicles/outboard_high.ogg` | 4.7 | 26.803 | 0.4 s (corr 0.77) | equal-gain | 0.888 | 1.44 | 1.68 / 4.71 | 0.0133 / 0.0192 | -18.4 / -18.5 | yes |
| `vehicles/outboard_low.ogg` | 4.6 | 13.105 | 0.6 s (corr 0.04) | equal-power | 0.583 | 0.9 | 1.41 / 4.74 | 0.0155 / 0.0162 | -18.1 / -18.9 | yes |
| `vehicles/boat_diesel.ogg` | 12.1 | 12.835 | 0.5 s (corr 0.1) | equal-power | 0.767 | 2.24 | 2.08 / 5.96 | 0.0034 / 0.0125 | -18.7 / -18.5 | yes |
| `vehicles/police_radio_01.ogg` | 1.875 | 61.85 | 0.4 s (corr -0.01) | equal-power |  | 1.28 | 1.07 / 6.47 | 0.0 / 0.05 | -95.4 / -95.6 | yes |
| `vehicles/police_radio_02.ogg` | 63.725 | 78.35 | 0.4 s (corr 0.04) | equal-power |  | 0.66 | 1.02 / 5.55 | 0.0 / 0.0522 | -95.6 / -95.6 | yes |
| `vehicles/police_radio_03.ogg` | 142.075 | 105.45 | 0.4 s (corr 0.05) | equal-power |  | 1.07 | 0.96 / 5.38 | 0.0 / 0.0483 | -95.7 / -95.6 | yes |
| `ambience/bed_swamp_night_01.ogg` | 1.9 | 29.552 | 1.5 s (corr 0.04) | equal-power | 0.61 | 1.79 | 1.83 / 5.4 | 0.0054 / 0.0233 | -31.7 / -32.1 | yes |
| `ambience/bed_swamp_frogs_01.ogg` | 4.15 | 16.434 | 0.8 s (corr 0.05) | equal-power | 0.518 | 3.56 | 2.37 / 8.14 | 0.0006 / 0.0382 | -26.2 / -33.5 | yes |

How the loops were cut (`find_loop` / `make_loop` in `process.py`): for a start point in a steady stretch, a
normalized cross-correlation (autocorrelation) of the 30 ms after the start against every candidate end in the allowed
length range picks the end where the waveform lines up in phase; candidates are then scored down for a level or
spectral-tilt jump between the 0.4 s after the start and after the end (so slow swells, like a prop's beating, line up
too). Five start points are tried and the one with the smoothest rendered seam wins. The first samples of the loop are
then cross-faded with the material that follows the end in the recording, so the wrap (last sample -> first sample) is
the recording's own continuation: continuous by construction, which is stronger than snapping both ends to zero
crossings (the wrap sample step is checked against the file's 99th-percentile step above). Coherent material (the
longtail's 33 Hz firing, the prop's 100 Hz) gets a short equal-gain cross-fade that stays in phase; noisy material
(fire, jets, insects) a 0.5-1.5 s equal-power one. The swamp night bed is mono made wide by playing the same loop,
rotated half its length, on the right channel. The frogs loop starts and ends between calls (quietest 100 ms). The
police scanner loops start and end in the middle of the longest squelch gaps (silent wrap).

Engine and craft loops carry a fundamental (`f0` in index.json) where one is clear, for pitch tracking by rpm.

## 4. Offline mix check

The real engine (`src/core/audio.js` with `craft.js` / `policeRadio.js`) rendered in an OfflineAudioContext by
`src/audio/mixtest.html` (scenes added in `src/audio/mixtest.js`), 30 s each, measured with BS.1770 (full mix,
master limiter included). Run: `node .v2-tmp/audio-clean/scripts/mixrun.mjs OUT explode_near fire ...`, then
`mixstats.py OUT`. (The mock now marks the game live: the main-menu hook kept the world silent in the test before.)

| Scene | Integrated LUFS | Short-term (3 s) range | Momentary max | True peak dBTP | Reading |
|---|---|---|---|---|---|
| `crash` (reference: driving downtown, crashes) | -15.0 | -17.7 .. -12.9 | -9.5 | -1.79 | existing reference |
| `explode_near` (car blows up 18 m away, then burns) | -20.7 | -25.6 .. -13.9 | -11.6 | -1.34 | the blast is the loudest event of all scenes, under -1 dBTP; the fire settles about 14 dB under it |
| `explode_far` (the same at 320 m) | -24.7 | -28.0 .. -21.2 | -17.4 | -3.57 | arrives 0.93 s late, a dull rumble 6 dB under the close blast |
| `fire` (car fire 8 m away growing to fully involved) | -20.7 | -24.4 .. -18.9 | -16.8 | -3.45 | grows from -27 to -18 dB over 25 s, no step at the start or at the loop wrap |
| `boat` (driving the outboard: idle, full, half, off) | -21.5 | -25.9 .. -18.5 | -16.7 | -5.66 | follows the throttle, 3-5 dB under a car at speed |
| `jet` (player fighter: start, idle, full power) | -18.9 | -24.9 .. -17.0 | -14.4 | -2.60 | start one-shot, then the loops come up under it; full power near the car reference |
| `drop` (the drop plane passes 60 m overhead at 50 m/s) | -28.7 | -32.4 .. -23.7 | -21.5 | -6.59 | a clear pass 10 dB over the sea bed at 14 s, Doppler down after it (with the first panner reference of 14 m it stayed 8 dB under the bed: raised to 40 m for props, 70 m for jets) |
| `police` (sitting in an idling police car) | -22.4 | -25.3 .. -20.2 | -15.9 | -5.33 | the radio sits about 14 dB under the engine, talks and goes quiet |
| `swamp` (the Everglades at night) | -26.4 | -29.2 .. -23.7 | -22.1 | -10.13 | the night bed lands at about -26 LUFS in the mix (target about -24), frogs on top |

No scene clips (0 samples at full scale), no console errors.

## 5. Notes and open items

- Source quality: three sources are 24 kHz (both boats, the jet loop) and dull; they are fine as engines under a
  low-pass but have no top octave. The explosion_01 source is hard-clipped (+3.9 dBTP), so it is only used low-passed
  as the distant blast. The scanner speech is partly intelligible; it is band-limited and very low in the game.
- Fewer variants than the REQUESTS briefs asked: one fire loop, two close and two distant explosions, one door
  recording (near / far by the soundscape). Still open: cell block walla, fire escape clanks, water lapping on a hull,
  metal debris landing (`docs/v2/briefs/REQUESTS.md`).
- `prison_buzzer_long` (a held 3.4 s buzz, sustain extended with period-matched cross-fades) is filed but unused.
- Not verified by ear in a live session; levels come from the offline renders above.

