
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
