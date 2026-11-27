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
