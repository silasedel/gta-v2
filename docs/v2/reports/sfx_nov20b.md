# SFX pass, Nov 20 (night): the user's 20 gore, impact, metal and ambience downloads

The user downloaded 20 more sound effects ("I think I got most of your sound effects") into
`Models/_Inbox/audio/nov20_user2/` (originals untouched; credited in `CREDITS.md`). This pass turned them into 71 game
files in `public/assets/audio/{combat,footsteps,vehicles,ambience}/`, replaced the four synthesized gore stand-ins and
wired every file to a hook in the game.

Pipeline: `tools/v2/sfx/nov20b/` (audio-clean venv, `.v2-tmp/audio-clean/venv/bin/python -I`), the Nov 20 pipeline
(`tools/v2/sfx/nov20/process.py`: decode, declip, filters, cuts, fades, autocorrelation loops with a continuation
cross-fade, seam check on the decoded file, loudness, Opus) plus:
- `onsets.py` / `frames.py`: listening by analysis (10 ms envelope, spectral-flux onsets with band balance; 50 ms frames
  with centroid and a periodicity / pitch detector, which is how the scream in the squirt file was found to sit apart
  from the squirt in time);
- `process.py SRC_DIR public/assets/audio records.json [key ...]`: the cut list (`SPECS`), with pitched variants
  (`rate`), layers from a second source (`layer`), a downward expander for the room noise between the metal steps, a
  harmonic enhancer for the sub drone and a lookahead limiter that is only kept when it buys headroom (a pure click
  loses loudness as fast as peak, so those keep their transient);
- `merge_index.py records.json public/assets/audio`: the banks' `index.json` (replaces the stand-in keys, appends to
  existing keys, one file under several keys);
- `compare.py`: level after the index norm, tail (time to -20 / -40 dB), centroid and band balance, used to place each
  recording against what the bank already had (guns, punches, footsteps, body falls);
- `tables.py`: the tables below; `events.py`: per-event levels and click check in the offline mixes;
  `ingame.mjs`: the in-game check.

## What went where (summary)

| Event | Sound | Code |
|---|---|---|
| A limb bone breaks | `combat:bone_snap` (6: three cuts of the double crack, three pitched) | `gore.boneSnap` (ragdoll breaks) |
| Spine / ribs / hips / neck break | `combat:bone_crack` (4: crunch with a 35 ms grind, lower with a wet crush, two crunch runs) | `gore.boneSnap` |
| Open fracture (violent break) | + `gore_squish` at 0.4 | `gore.boneSnap` |
| Car into a pedestrian | `body_car_hit` (4: crack-and-boom, body thump with a panel denting under it, double thud, deeper thump); past 35 km/h + `gore_squish`; past 45 km/h + `fatal_hit`; past 80 km/h, 6 in 10 + `gore_rip` | `gore.js onHit` (car) |
| Train | `body_car_hit` + `fatal_hit` + `gore_rip` | `gore.js` 'hit' kind train |
| Heavy exit wound (shotgun, rifle, head shot) | `blood_spatter` 60-160 ms after the hit (what came out lands) | `gore.js onHit` (bullet) |
| Knife wound | + `gore_squish` at 0.45 under the knife stab / slash | `gore.js onHit` |
| A man survives a broken arm or leg | `gore_scream` (squirt and a man's scream), 3 in 10 breaks, at most once every 25 s, men only (the pain-voice gender), never a death, never the player | `gore.js` 'boneBreak' |
| Killing blow (fists, melee) | + `fatal_hit` at 0.75 | `core/audio.js` 'hit' |
| Deadly fall (15+ m/s) | + `fatal_hit` | `core/audio.js` 'bodyfall' |
| Ragdoll landings | `bodyfall_<surface>`, now louder with speed (0.45 + speed / 14); hard floors gain `bodyfall_hard` 01-02, grass / sand gain `bodyfall_soft` 01-02; on `metal` (a car roof) a `metal_impact` rings under it past 5 m/s | `core/audio.js` 'bodyfall' |
| Heavy punch (third quick punch, or out of a sprint) | `swing_heavy` at the swing (the whoosh that ends where the blow lands), `punch_hard` on contact (crack, then the boom) | `core/audio.js` 'punch' / 'hit' (strength 1) |
| Body punches | `punch_heavy` gains the two Hard Punch takes (8 variants) | as before |
| Grapple | grab, NPC hold, shove: `punch_light`; knee: `punch_heavy`; throw and tackle dive: `swing_heavy`; tackle landing: `punch_hard` over `punch_heavy` | `src/gameplay/grapple/grapple.v2.js` |
| Suppressed shots | `gun_suppressed` (3), 0.25 volume, rate 0.9 for rifles, 1.04 for SMGs, little room, hardly any echo (before: the open shot turned down to 0.2, which still sounded like an open shot far away) | `src/gameplay/weapons.js`, `core/audio.js` |
| Shotguns | `gun_shotgun_06` (Huge Gunshot) joins the five | `combat:gun_shotgun` |
| A truck, bus or van (over 6.2 m) explodes | `explosion_big` (the huge blast, 5.6 s rumble) + a deep `metal_impact`; five late debris pieces instead of three | `car_explosion` `{ big }`, `src/fx/carFire.v2.js` |
| Any car explosion | `explosion_car` gains the huge blast as a third variant; the late debris is now `debris_metal` (steel parts ringing) with one panel `clunk` | `car_explosion` |
| Metal stairs, fire escapes, catwalks, raised grates | `step_metal_stairs` (14 takes) when the floor is metal and the step climbs / drops 7+ cm or the feet are 1 m+ above the terrain; flat metal at street level keeps `step_metal_walk` / `_run` | `core/audio.js` 'footstep', `stepReal` |
| Metro tunnels and stations | `bed_industrial` at 0.85, the street beds down to 8 % (and no more underwater bed: the tunnels are under sea level) | `updateBeds`, `game.metro.cameraInside` |
| Industrial districts | `bed_industrial` 0.35 under the port / downtown beds | `ZONE_BEDS.industrial` |
| Prison cell block, counselor's office | `bed_industrial` 0.4 / 0.16 (low-passed through the door) | `src/story/soundscape.js` |
| Docks, sea walls, canal edges | `water_lap` placed on the nearest water cell within 22 m (12 directions x 3 / 7 / 13 / 22 m, twice a second), two copies of the loop (rate 1 and 0.94, offset) so the 14.6 s loop never repeats audibly; off indoors, underground, under water, 9 m+ above the water (bridges), in a moving vehicle | `updateWaterLap` in `core/audio.js` |
| Intro dock and the boat at sea | `water_lap` 0.4 / 0.35 (the surf bed that stood in for it turned down) | `src/story/soundscape.js` |
| Rooftops scene | someone walking on a fire escape a building over (`step_metal_stairs` walk-by) | `src/story/soundscape.js` |

Gore setting: Off plays no blood sound at all (bone breaks are a dull thud as before; `fatal_hit` stays, low-passed at
1.8 kHz so the crunch in two of the takes goes); Reduced plays the wet sounds at half level and never the rip or the
scream; Full plays everything. Kids and teens never get breaks or wounds, so none of these play for them. Every gore kind
has a minimum gap (spatter 0.22 s, squish 0.3 s, rip 1.5 s, scream 25 s) and `fatal_hit` one every 0.9 s, so a burst
of hits is one wet sound and one heavy layer, never a stutter. Banks with three or more variants never repeat the last
one, and every one-shot gets a small rate variance on top of the pitched variants.

## Targets

| Category | Target | Measure |
|---|---|---|
| Ambience bed (industrial) | -23 LUFS | integrated |
| Positional loop (water lap) | -20 LUFS | integrated |
| Guns (suppressed, shotgun), explosions | -10 | loudest 100 ms (K-weighted) |
| Impacts: bones, punches, hits, body by car, squish, rip, whoosh | -16 | loudest 100 ms |
| Scream | -14 | loudest 100 ms (the vocals target) |
| Metal impact / debris | -15 / -19 | loudest 100 ms |
| Blood spatter | -20 | loudest 100 ms (small and wet, under the hits) |
| Body falls / steps | -20 / -23 | loudest 100 ms (the footsteps bank) |

Every file is at most -1 dBTP (4x oversampled). Where a click-like source (the weak punch, the suppressed shot, some
bone and blood cuts) cannot reach its loudness under -1 dBTP, the rest of the gain is in `norm` (up to 1.69, the bank's
+3 dBFS peak guard), like the older files in the same banks; the limiter was tried and rejected for those (it took as
much loudness as peak).

## 1. Sources: measurements

Integrated loudness (BS.1770), 4x-oversampled true peak, samples at full scale, L/R correlation, the frequency
under which 99.5 % of the energy sits (24 kHz sources stop at 12 kHz).

| Source (user file) | What it is | Dur s | LUFS | dBTP | Clipped | L/R | 99.5 % under Hz | Quality |
|---|---|---|---|---|---|---|---|---|
| `Body Rip Aapart.mp3` | tearing flesh, then drips | 1.985 | -12.1 | -2.48 | 0 | 1.0 | 14663 | good |
| `Bone Crunch.mp3` | a creak, then a double bone crack | 0.862 | -17.1 | 3.3 | 23 | 0.726 | 15149 | good; 23 clipped samples (+3.3 dBTP) |
| `Brutal Blood Squish.mp3` | wet crush, drips after | 1.672 | -14.5 | -3.12 | 0 | 1.0 | 13929 | good |
| `Brutal Bloody Squirt with male scream.mp3` | squirt, a man screaming 0.3-1.15 s, drips | 1.698 | -15.7 | -5.0 | 0 | 1.0 | 9941 | good; the scream separates by time |
| `Brutal Lethal Hit.mp3` | three heavy hits, each with a crunch | 3.265 | -8.8 | -0.06 | 0 | 1.0 | 13522 | good |
| `HARD Impact.mp3` | a crack, then a sub boom 0.2 s later | 1.848 | -16.4 | -0.56 | 0 | 0.981 | 14853 | good, cinematic |
| `HARD impact (whoosh before).mp3` | a whoosh into a heavy double thud | 1.44 | -15.0 | -3.84 | 0 | 0.973 | 7866 | good |
| `Hard Instant Kill.mp3` | one deep heavy blow | 1.698 | -15.1 | 0.03 | 0 | 1.0 | 11404 | good |
| `Hard Punch.mp3` | one deep body punch | 1.056 | -17.9 | -2.26 | 0 | 0.851 | 6796 | good |
| `Huge Explosion.mp3` | 0.3 s ignition rise, a huge blast, 5 s rumble | 6.06 | -12.4 | 0.03 | 1 | 0.618 | 7424 | good; 1 clipped sample |
| `Huge Gunshot.mp3` | a big boomy shot, long tail | 2.232 | -5.6 | 1.38 | 2259 | 0.308 | 4009 | fair: hard-clipped (2259 samples, +1.4 dBTP), channels barely correlated |
| `Lake waves.mp3` | small waves lapping, close | 21.624 | -22.7 | -0.65 | 0 | 0.723 | 10095 | fair: 24 kHz |
| `Large Metal Hit.mp3` | two big steel hits, bounces, long ring | 5.068 | -18.5 | -1.2 | 0 | 0.945 | 8246 | good |
| `Lethal Impact.mp3` | one hard crack with body | 1.097 | -13.0 | 0.08 | 0 | 0.949 | 13738 | good |
| `Metal steps.mp3` | 16 steps on a hollow steel stair, ringing | 14.352 | -25.7 | -0.79 | 0 | 0.741 | 4316 | fair: 24 kHz, room noise 23 dB under the steps |
| `Ominus Indrustrial Ambience.mp3` | a slowly moving sub drone (22-46 Hz), 6.9 min | 415.536 | -18.0 | 0.02 | 6686 | 0.852 | 233 | fair: almost nothing above 300 Hz; clipped (5502 samples) |
| `Weak Gunshot.mp3` | a short muffled pop | 1.104 | -23.6 | -1.34 | 0 | 0.891 | 7510 | good |
| `body fall.mp3` | a body on a hard floor: two thumps | 0.864 | -20.1 | -4.62 | 0 | 0.971 | 3091 | good |
| `body-fall.mp3` | a body on soft ground, settling | 1.848 | -22.2 | -2.11 | 0 | 1.0 | 698 | fair: 24 kHz, dull |
| `weak punch.mp3` | a light slap-punch | 0.34 |  | 1.04 | 6 | 1.0 | 14599 | fair: a 10 ms click (peaky); 6 clipped samples |

## 2. Game assets

Levels measured on the encoded file (what the browser decodes). `norm` is the remaining gain in `index.json`.

| Asset (public/assets/audio/) | Keys | From | What | Dur s | Ch | Target | Measured | dBTP | norm | Processing |
|---|---|---|---|---|---|---|---|---|---|---|
| `combat/bone_snap_01.ogg` | `bone_snap` | bone_crunch | limb snap: the double crack | 0.26 | mono | -16 (max-100ms) | -16.1 | -0.94 | 1.008 | high-pass 120 Hz; cut 0.360-0.620 s; fades 2 ms / 120 ms; Opus 96 kbps |
| `combat/bone_snap_02.ogg` | `bone_snap` | bone_crunch | limb snap: the first crack alone, very short | 0.06 | mono | -16 (max-100ms) | -18.9 | -0.95 | 1.394 | high-pass 120 Hz; cut 0.365-0.428 s; fades 2 ms / 25 ms; Opus 96 kbps |
| `combat/bone_snap_03.ogg` | `bone_snap` | bone_crunch | limb snap: the second crack and its splinter | 0.20 | mono | -16 (max-100ms) | -17.1 | -1.18 | 1.134 | high-pass 120 Hz; cut 0.420-0.620 s; fades 2 ms / 100 ms; peaks limited 2.9 dB (1 ms attack, 60 ms release); Opus 96 kbps |
| `combat/bone_snap_04.ogg` | `bone_snap` | bone_crunch | limb snap, higher (a thinner bone) | 0.22 | mono | -16 (max-100ms) | -16.5 | -1.13 | 1.059 | high-pass 120 Hz; cut 0.360-0.620 s; rate x1.16; fades 2 ms / 100 ms; Opus 96 kbps |
| `combat/bone_snap_05.ogg` | `bone_snap` | bone_crunch | limb snap, lower (a thicker bone) | 0.23 | mono | -16 (max-100ms) | -18.1 | -0.97 | 1.277 | high-pass 100 Hz; cut 0.420-0.620 s; rate x0.86; fades 2 ms / 100 ms; Opus 96 kbps |
| `combat/bone_snap_06.ogg` | `bone_snap` | bone_crunch | limb snap, short and a little lower | 0.08 | mono | -16 (max-100ms) | -18.3 | -1.08 | 1.31 | high-pass 100 Hz; cut 0.365-0.440 s; rate x0.93; fades 2 ms / 30 ms; Opus 96 kbps |
| `combat/bone_crack_01.ogg` | `bone_crack` | bone_crunch | spine / ribs: a short grind, the double crack, the crunch settling | 0.52 | mono | -16 (max-100ms) | -16.0 | -1.02 | 1.001 | high-pass 60 Hz; cut 0.345-0.860 s; fades 6 ms / 200 ms; Opus 96 kbps |
| `combat/bone_crack_02.ogg` | `bone_crack` | bone_crunch | spine / ribs, lower, with a wet crush under it | 0.60 | mono | -16 (max-100ms) | -16.0 | -1.59 | 1.0 | high-pass 60 Hz; cut 0.350-0.860 s; rate x0.85; layer blood_squish 0.05-0.40 s at -9 dB (low-pass 2500 Hz); fades 5 ms / 200 ms; Opus 96 kbps |
| `combat/bone_crack_03.ogg` | `bone_crack` | brutal_lethal | ribs caving: a run of crunches | 0.62 | mono | -16 (max-100ms) | -16.1 | -8.03 | 1.009 | high-pass 80 Hz; cut 0.330-0.950 s; fades 4 ms / 250 ms; Opus 96 kbps |
| `combat/bone_crack_04.ogg` | `bone_crack` | brutal_lethal | spine: a crack into a crunching run | 0.68 | mono | -16 (max-100ms) | -16.0 | -3.91 | 1.0 | high-pass 80 Hz; cut 2.270-2.950 s; layer bone_crunch 0.36-0.62 s at -4 dB; fades 4 ms / 250 ms; Opus 96 kbps |
| `combat/hit_fatal_01.ogg` | `hit_fatal` | lethal_impact | lethal blow: a hard crack with body | 0.86 | mono | -16 (max-100ms) | -15.9 | -6.08 | 0.991 | high-pass 30 Hz; cut 0.235-1.097 s; fades 2 ms / 300 ms; Opus 96 kbps |
| `combat/hit_fatal_02.ogg` | `hit_fatal` | instant_kill | lethal blow: heavy and deep | 1.01 | mono | -16 (max-100ms) | -16.0 | -3.85 | 0.998 | high-pass 30 Hz; cut 0.235-1.250 s; fades 2 ms / 350 ms; Opus 96 kbps |
| `combat/hit_fatal_03.ogg` | `hit_fatal` | brutal_lethal | lethal blow with a crunch after it | 0.96 | mono | -16 (max-100ms) | -16.0 | -8.36 | 0.999 | high-pass 30 Hz; cut 0.040-1.000 s; fades 3 ms / 250 ms; Opus 96 kbps |
| `combat/hit_fatal_04.ogg` | `hit_fatal` | brutal_lethal | lethal blow, shorter | 0.62 | mono | -16 (max-100ms) | -16.0 | -7.92 | 0.994 | high-pass 30 Hz; cut 1.330-1.950 s; fades 3 ms / 200 ms; Opus 96 kbps |
| `combat/hit_fatal_05.ogg` | `hit_fatal` | brutal_lethal | lethal blow, the biggest of the three | 0.99 | mono | -16 (max-100ms) | -16.0 | -8.49 | 1.002 | high-pass 30 Hz; cut 1.960-2.950 s; fades 3 ms / 300 ms; Opus 96 kbps |
| `combat/body_car_hit_01.ogg` | `body_car_hit` | hard_impact | body hit by a car: crack and boom | 1.33 | mono | -16 (max-100ms) | -16.0 | -1.48 | 0.999 | high-pass 30 Hz; cut 0.270-1.600 s; fades 2 ms / 400 ms; Opus 96 kbps |
| `combat/body_car_hit_02.ogg` | `body_car_hit` | hard_punch | body thump with the panel denting under it | 0.74 | mono | -16 (max-100ms) | -16.0 | -5.48 | 1.003 | high-pass 30 Hz; cut 0.055-0.800 s; layer metal_hit 0.17-0.60 s at -13 dB (low-pass 3500 Hz); fades 2 ms / 250 ms; Opus 96 kbps |
| `combat/body_car_hit_03.ogg` | `body_car_hit` | hard_whoosh | body hit by a car: double thud | 1.00 | mono | -16 (max-100ms) | -16.1 | -6.71 | 1.012 | high-pass 30 Hz; cut 0.295-1.300 s; fades 2 ms / 350 ms; Opus 96 kbps |
| `combat/body_car_hit_04.ogg` | `body_car_hit` | hard_punch | deeper body thump and a panel | 0.85 | mono | -16 (max-100ms) | -16.0 | -4.43 | 0.999 | high-pass 30 Hz; cut 0.055-0.800 s; rate x0.88; layer metal_hit 1.43-1.90 s at -12 dB (low-pass 3000 Hz); fades 2 ms / 250 ms; Opus 96 kbps |
| `combat/blood_spatter_01.ogg` | `blood_spatter` | blood_squish | wet splat, drips | 0.39 | mono | -20 (max-100ms) | -20.0 | -3.5 | 0.997 | high-pass 150 Hz; cut 0.670-1.060 s; fades 4 ms / 120 ms; Opus 96 kbps |
| `combat/blood_spatter_02.ogg` | `blood_spatter` | blood_squish | wet splat, small | 0.44 | mono | -20 (max-100ms) | -21.7 | -1.03 | 1.217 | high-pass 150 Hz; cut 1.080-1.520 s; fades 4 ms / 120 ms; Opus 96 kbps |
| `combat/blood_spatter_03.ogg` | `blood_spatter` | body_rip | spatter on the ground | 0.56 | mono | -20 (max-100ms) | -25.4 | -1.0 | 1.647 | high-pass 150 Hz; cut 0.640-1.200 s; fades 4 ms / 150 ms; Opus 96 kbps |
| `combat/blood_spatter_04.ogg` | `blood_spatter` | body_rip | spatter, a few drops | 0.72 | mono | -20 (max-100ms) | -22.6 | -0.92 | 1.343 | high-pass 150 Hz; cut 1.200-1.920 s; fades 4 ms / 200 ms; Opus 96 kbps |
| `combat/blood_spatter_05.ogg` | `blood_spatter` | squirt_scream | squirt landing (after the scream) | 0.45 | mono | -20 (max-100ms) | -21.5 | -0.99 | 1.184 | high-pass 150 Hz; cut 1.170-1.620 s; fades 4 ms / 120 ms; Opus 96 kbps |
| `combat/gore_squish_01.ogg` | `gore_squish` | blood_squish | wet crush | 0.65 | mono | -16 (max-100ms) | -16.0 | -6.13 | 1.005 | high-pass 60 Hz; cut 0.035-0.680 s; fades 3 ms / 120 ms; Opus 96 kbps |
| `combat/gore_squish_02.ogg` | `gore_squish` | squirt_scream | squirt hit, cut before the scream starts | 0.22 | mono | -16 (max-100ms) | -16.0 | -7.5 | 0.998 | high-pass 60 Hz; cut 0.055-0.275 s; fades 3 ms / 85 ms; Opus 96 kbps |
| `combat/gore_squish_03.ogg` | `gore_squish` | blood_squish | wet crush, lower | 0.64 | mono | -16 (max-100ms) | -16.0 | -6.72 | 1.0 | high-pass 60 Hz; cut 0.035-0.600 s; rate x0.88; fades 3 ms / 120 ms; Opus 96 kbps |
| `combat/gore_rip_01.ogg` | `gore_rip` | body_rip | tearing flesh, then drips | 0.96 | mono | -16 (max-100ms) | -16.0 | -8.63 | 1.001 | high-pass 60 Hz; cut 0.035-1.000 s; fades 3 ms / 250 ms; Opus 96 kbps |
| `combat/gore_rip_02.ogg` | `gore_rip` | body_rip | tear with a crush under it | 0.79 | mono | -16 (max-100ms) | -16.0 | -7.96 | 0.998 | high-pass 60 Hz; cut 0.035-0.750 s; rate x0.9; layer blood_squish 0.05-0.50 s at -8 dB; fades 3 ms / 200 ms; Opus 96 kbps |
| `combat/gore_scream_01.ogg` | `gore_scream` | squirt_scream | blood squirt and a man screaming (rare: a survivor with a bad break) | 1.57 | mono | -14 (max-100ms) | -14.0 | -3.74 | 1.003 | high-pass 80 Hz; cut 0.050-1.620 s; fades 3 ms / 150 ms; Opus 96 kbps |
| `combat/punch_heavy_07.ogg` | `punch_heavy` | hard_punch | hard punch to the body | 0.65 | mono | -16 (max-100ms) | -16.0 | -4.9 | 1.005 | high-pass 35 Hz; cut 0.055-0.700 s; fades 2 ms / 250 ms; Opus 96 kbps |
| `combat/punch_heavy_08.ogg` | `punch_heavy` | hard_punch | hard punch, deeper | 0.72 | mono | -16 (max-100ms) | -16.1 | -4.31 | 1.01 | high-pass 35 Hz; cut 0.055-0.700 s; rate x0.9; fades 2 ms / 250 ms; Opus 96 kbps |
| `combat/punch_hard_01.ogg` | `punch_hard` | hard_impact | knockout blow: crack, then the boom | 1.23 | mono | -16 (max-100ms) | -16.0 | -1.48 | 0.999 | high-pass 30 Hz; cut 0.270-1.500 s; fades 2 ms / 350 ms; Opus 96 kbps |
| `combat/punch_hard_02.ogg` | `punch_hard` | hard_whoosh | heavy blow (the hit of the whoosh take) | 1.00 | mono | -16 (max-100ms) | -16.1 | -6.71 | 1.012 | high-pass 30 Hz; cut 0.295-1.300 s; fades 2 ms / 350 ms; Opus 96 kbps |
| `combat/punch_hard_03.ogg` | `punch_hard` | hard_impact | knockout blow, tighter | 1.12 | mono | -16 (max-100ms) | -16.0 | -2.65 | 1.003 | high-pass 30 Hz; cut 0.270-1.500 s; rate x1.1; fades 2 ms / 350 ms; Opus 96 kbps |
| `combat/punch_hard_04.ogg` | `punch_hard` | hard_whoosh | heavy blow, deeper | 1.12 | mono | -16 (max-100ms) | -16.0 | -6.32 | 0.998 | high-pass 30 Hz; cut 0.295-1.300 s; rate x0.9; fades 2 ms / 350 ms; Opus 96 kbps |
| `combat/swing_heavy_01.ogg` | `swing_heavy` | hard_whoosh | the whoosh before a heavy blow (ends where the hit was) | 0.25 | mono | -16 (max-100ms) | -16.0 | -3.11 | 1.004 | high-pass 80 Hz; cut 0.050-0.300 s; fades 40 ms / 100 ms; Opus 96 kbps |
| `combat/swing_heavy_02.ogg` | `swing_heavy` | hard_whoosh | heavy whoosh, quicker | 0.22 | mono | -16 (max-100ms) | -16.0 | -2.61 | 0.995 | high-pass 80 Hz; cut 0.050-0.300 s; rate x1.12; fades 40 ms / 90 ms; Opus 96 kbps |
| `combat/punch_light_01.ogg` | `punch_light` | weak_punch | light hit, slap of a jab | 0.26 | mono | -16 (max-100ms) | -21.6 | -1.12 | 1.687 | high-pass 60 Hz; cut 0.075-0.339 s; fades 2 ms / 80 ms; Opus 96 kbps |
| `combat/punch_light_02.ogg` | `punch_light` | weak_punch | light hit, higher | 0.24 | mono | -16 (max-100ms) | -22.0 | -1.13 | 1.61 | high-pass 60 Hz; cut 0.075-0.339 s; rate x1.12; fades 2 ms / 80 ms; Opus 96 kbps |
| `combat/punch_light_03.ogg` | `punch_light` | weak_punch | light hit, lower | 0.30 | mono | -16 (max-100ms) | -21.2 | -0.98 | 1.582 | high-pass 60 Hz; cut 0.075-0.339 s; rate x0.88; fades 2 ms / 80 ms; Opus 96 kbps |
| `combat/gun_suppressed_01.ogg` | `gun_suppressed` | weak_gunshot | suppressed shot: a hard pop, little tail | 0.79 | mono | -10 (max-100ms) | -19.7 | -1.1 | 1.608 | high-pass 40 Hz; cut 0.060-0.850 s; fades 2 ms / 300 ms; Opus 96 kbps |
| `combat/gun_suppressed_02.ogg` | `gun_suppressed` | weak_gunshot | suppressed shot, higher | 0.72 | mono | -10 (max-100ms) | -19.9 | -1.0 | 1.594 | high-pass 40 Hz; cut 0.060-0.850 s; rate x1.1; fades 2 ms / 300 ms; Opus 96 kbps |
| `combat/gun_suppressed_03.ogg` | `gun_suppressed` | weak_gunshot | suppressed shot, lower | 0.86 | mono | -10 (max-100ms) | -19.5 | -1.11 | 1.605 | high-pass 40 Hz; cut 0.060-0.850 s; rate x0.92; fades 2 ms / 300 ms; Opus 96 kbps |
| `combat/gun_shotgun_06.ogg` | `gun_shotgun` | huge_gunshot | shotgun: a deep boom with a long tail (the source is hard-clipped: declipped; kept after the mix check) | 1.98 | mono | -10 (max-100ms) | -9.9 | -1.29 | 0.988 | declipped 2 samples; high-pass 30 Hz; cut 0.025-2.000 s; fades 2 ms / 700 ms; Opus 96 kbps |
| `combat/explosion_car_03.ogg` | `explosion_big`, `explosion_car` | huge_explosion | huge blast, long low rumble (cut at the blast: the 0.3 s ignition rise before it is dropped) | 5.62 | mono | -10 (max-100ms) | -11.0 | -1.21 | 1.118 | declipped 2 samples; high-pass 22 Hz; cut 0.440-6.060 s; fades 3 ms / 1600 ms; Opus 96 kbps |
| `vehicles/metal_impact_01.ogg` | `metal_impact` | metal_hit | a large steel part hit hard, ringing | 1.27 | mono | -15 (max-100ms) | -15.0 | -4.12 | 0.997 | high-pass 35 Hz; cut 0.150-1.420 s; fades 2 ms / 120 ms; Opus 96 kbps |
| `vehicles/metal_impact_02.ogg` | `metal_impact` | metal_hit | steel hit, bouncing, long ring | 3.65 | mono | -15 (max-100ms) | -15.0 | -3.54 | 0.999 | high-pass 35 Hz; cut 1.420-5.070 s; fades 2 ms / 1400 ms; Opus 96 kbps |
| `vehicles/debris_metal_01.ogg` | `debris_metal` | metal_hit | a metal part landing, ringing | 0.64 | mono | -19 (max-100ms) | -19.0 | -7.52 | 0.998 | high-pass 60 Hz; cut 1.860-2.500 s; fades 4 ms / 200 ms; Opus 96 kbps |
| `vehicles/debris_metal_02.ogg` | `debris_metal` | metal_hit | small metal clank | 0.28 | mono | -19 (max-100ms) | -19.0 | -5.04 | 1.001 | high-pass 60 Hz; cut 2.500-2.780 s; fades 4 ms / 80 ms; Opus 96 kbps |
| `vehicles/debris_metal_03.ogg` | `debris_metal` | metal_hit | a metal part bouncing to rest | 0.82 | mono | -19 (max-100ms) | -19.0 | -7.39 | 0.997 | high-pass 60 Hz; cut 2.780-3.600 s; fades 4 ms / 400 ms; Opus 96 kbps |
| `footsteps/bodyfall_hard_01.ogg` | `bodyfall_hard`, `bodyfall_concrete`, `bodyfall_asphalt`, `bodyfall_tile`, `bodyfall_wood` | body_fall_a | body dropping on a hard floor, two thumps | 0.81 | mono | -20 (max-100ms) | -20.0 | -8.29 | 0.997 | high-pass 35 Hz; cut 0.050-0.860 s; fades 2 ms / 200 ms; Opus 96 kbps |
| `footsteps/bodyfall_hard_02.ogg` | `bodyfall_hard`, `bodyfall_concrete`, `bodyfall_asphalt`, `bodyfall_tile`, `bodyfall_wood` | body_fall_a | body on a hard floor, heavier | 0.90 | mono | -20 (max-100ms) | -20.1 | -8.13 | 1.011 | high-pass 35 Hz; cut 0.050-0.860 s; rate x0.9; fades 2 ms / 200 ms; Opus 96 kbps |
| `footsteps/bodyfall_soft_01.ogg` | `bodyfall_soft`, `bodyfall_grass`, `bodyfall_sand` | body_fall_b | body falling on soft ground, settling | 1.44 | mono | -20 (max-100ms) | -20.0 | -5.66 | 1.003 | high-pass 30 Hz; cut 0.405-1.850 s; fades 6 ms / 400 ms; Opus 96 kbps |
| `footsteps/bodyfall_soft_02.ogg` | `bodyfall_soft`, `bodyfall_grass`, `bodyfall_sand` | body_fall_b | body on soft ground, shorter | 0.83 | mono | -20 (max-100ms) | -20.0 | -5.64 | 0.995 | high-pass 30 Hz; cut 0.405-1.300 s; rate x1.08; fades 6 ms / 300 ms; Opus 96 kbps |
| `footsteps/step_metal_stairs_01.ogg` | `step_metal_stairs` | metal_steps | a step on a hollow steel stair / fire escape landing (rings) | 0.52 | mono | -23 (max-100ms) | -23.0 | -10.13 | 0.995 | high-pass 60 Hz; downward expander under -31 dBFS (up to -12 dB): room noise between steps; cut 0.930-1.450 s; fades 3 ms / 220 ms; Opus 64 kbps |
| `footsteps/step_metal_stairs_02.ogg` | `step_metal_stairs` | metal_steps | a step on a hollow steel stair / fire escape landing (rings) | 0.52 | mono | -23 (max-100ms) | -23.1 | -13.15 | 1.006 | high-pass 60 Hz; downward expander under -31 dBFS (up to -12 dB): room noise between steps; cut 1.790-2.310 s; fades 3 ms / 220 ms; Opus 64 kbps |
| `footsteps/step_metal_stairs_03.ogg` | `step_metal_stairs` | metal_steps | a step on a hollow steel stair / fire escape landing (rings) | 0.52 | mono | -23 (max-100ms) | -23.0 | -9.96 | 1.005 | high-pass 60 Hz; downward expander under -31 dBFS (up to -12 dB): room noise between steps; cut 2.650-3.170 s; fades 3 ms / 220 ms; Opus 64 kbps |
| `footsteps/step_metal_stairs_04.ogg` | `step_metal_stairs` | metal_steps | a step on a hollow steel stair / fire escape landing (rings) | 0.52 | mono | -23 (max-100ms) | -23.0 | -11.41 | 0.994 | high-pass 60 Hz; downward expander under -31 dBFS (up to -12 dB): room noise between steps; cut 4.260-4.780 s; fades 3 ms / 220 ms; Opus 64 kbps |
| `footsteps/step_metal_stairs_05.ogg` | `step_metal_stairs` | metal_steps | a step on a hollow steel stair / fire escape landing (rings) | 0.52 | mono | -23 (max-100ms) | -23.0 | -11.18 | 1.004 | high-pass 60 Hz; downward expander under -31 dBFS (up to -12 dB): room noise between steps; cut 5.050-5.570 s; fades 3 ms / 220 ms; Opus 64 kbps |
| `footsteps/step_metal_stairs_06.ogg` | `step_metal_stairs` | metal_steps | a step on a hollow steel stair / fire escape landing (rings) | 0.52 | mono | -23 (max-100ms) | -23.0 | -10.77 | 1.003 | high-pass 60 Hz; downward expander under -31 dBFS (up to -12 dB): room noise between steps; cut 5.750-6.270 s; fades 3 ms / 220 ms; Opus 64 kbps |
| `footsteps/step_metal_stairs_07.ogg` | `step_metal_stairs` | metal_steps | a step on a hollow steel stair / fire escape landing (rings) | 0.52 | mono | -23 (max-100ms) | -23.0 | -10.69 | 1.001 | high-pass 60 Hz; downward expander under -31 dBFS (up to -12 dB): room noise between steps; cut 6.600-7.120 s; fades 3 ms / 220 ms; Opus 64 kbps |
| `footsteps/step_metal_stairs_08.ogg` | `step_metal_stairs` | metal_steps | a step on a hollow steel stair / fire escape landing (rings) | 0.52 | mono | -23 (max-100ms) | -23.0 | -8.65 | 1.0 | high-pass 60 Hz; downward expander under -31 dBFS (up to -12 dB): room noise between steps; cut 7.390-7.910 s; fades 3 ms / 220 ms; Opus 64 kbps |
| `footsteps/step_metal_stairs_09.ogg` | `step_metal_stairs` | metal_steps | a step on a hollow steel stair / fire escape landing (rings) | 0.52 | mono | -23 (max-100ms) | -23.0 | -8.7 | 0.997 | high-pass 60 Hz; downward expander under -31 dBFS (up to -12 dB): room noise between steps; cut 8.160-8.680 s; fades 3 ms / 220 ms; Opus 64 kbps |
| `footsteps/step_metal_stairs_10.ogg` | `step_metal_stairs` | metal_steps | a step on a hollow steel stair / fire escape landing (rings) | 0.52 | mono | -23 (max-100ms) | -23.0 | -9.99 | 0.999 | high-pass 60 Hz; downward expander under -31 dBFS (up to -12 dB): room noise between steps; cut 8.940-9.460 s; fades 3 ms / 220 ms; Opus 64 kbps |
| `footsteps/step_metal_stairs_11.ogg` | `step_metal_stairs` | metal_steps | a step on a hollow steel stair / fire escape landing (rings) | 0.52 | mono | -23 (max-100ms) | -23.0 | -9.76 | 0.999 | high-pass 60 Hz; downward expander under -31 dBFS (up to -12 dB): room noise between steps; cut 9.730-10.250 s; fades 3 ms / 220 ms; Opus 64 kbps |
| `footsteps/step_metal_stairs_12.ogg` | `step_metal_stairs` | metal_steps | a step on a hollow steel stair / fire escape landing (rings) | 0.52 | mono | -23 (max-100ms) | -22.9 | -10.44 | 0.992 | high-pass 60 Hz; downward expander under -31 dBFS (up to -12 dB): room noise between steps; cut 10.500-11.020 s; fades 3 ms / 220 ms; Opus 64 kbps |
| `footsteps/step_metal_stairs_13.ogg` | `step_metal_stairs` | metal_steps | a step on a hollow steel stair / fire escape landing (rings) | 0.52 | mono | -23 (max-100ms) | -23.0 | -7.17 | 1.001 | high-pass 60 Hz; downward expander under -31 dBFS (up to -12 dB): room noise between steps; cut 11.260-11.780 s; fades 3 ms / 220 ms; Opus 64 kbps |
| `footsteps/step_metal_stairs_14.ogg` | `step_metal_stairs` | metal_steps | a step on a hollow steel stair / fire escape landing (rings) | 0.52 | mono | -23 (max-100ms) | -22.9 | -5.43 | 0.992 | high-pass 60 Hz; downward expander under -31 dBFS (up to -12 dB): room noise between steps; cut 12.030-12.550 s; fades 3 ms / 220 ms; Opus 64 kbps |
| `ambience/bed_industrial_01.ogg` | `bed_industrial` | industrial | ominous industrial drone (tunnels, the prison block, industrial districts) | 41.54 | stereo | -23 (integrated) | -23.0 | -6.41 | 1.001 | declipped 7582 samples; high-pass 28 Hz (order 4); harmonics of 35-140 Hz mixed at -12 dB (heard on small speakers); loop 123.70 s + 41.54 s, equal-power cross-fade 1.5 s; Opus 96 kbps |
| `ambience/water_lap_01.ogg` | `water_lap` | lake_waves | water lapping against pilings / a hull (positional loop) | 14.57 | mono | -20 (integrated) | -20.0 | -1.02 | 1.005 | high-pass 70 Hz; peaks limited 4.7 dB (1 ms attack, 60 ms release); loop 4.50 s + 14.57 s, equal-power cross-fade 0.8 s; Opus 64 kbps |


## 3. Loops

| Loop | Start, length | Cross-fade | Seam on the decoded file | Notes |
|---|---|---|---|---|
| `ambience/bed_industrial_01.ogg` (stereo) | 123.7 s + 41.5 s of the 6.9 min drone | 1.5 s equal-power (the drone's pitch drifts, so no phase match: noise-like) | level step 1.9 dB across the wrap, the file's own 95th percentile 7.0 dB; wrap sample step 0.003 | high-pass 28 Hz (order 4; the 22-28 Hz part only ate headroom), the 5502 clipped samples declipped, harmonics of 35-140 Hz mixed in at -12 dB so the drone is heard on laptop speakers (energy 120-300 Hz now 10 dB under the total, was 30+) |
| `ambience/water_lap_01.ogg` (mono) | 4.5 s + 14.6 s | 0.8 s equal-power | 1.4 dB (file p95 4.3 dB); the 0.5 s either side differ by 4 dB, which is a wave arriving, not the seam | high-pass 70 Hz, splash peaks limited 4.7 dB; played as two copies (rate 1 and 0.94, offset) so it never repeats audibly |

## 4. Offline mix check

The real engine (`src/core/audio.js`) rendered in an OfflineAudioContext by `src/audio/mixtest.html` (scenes added in
`src/audio/mixtest.js`: `fight`, `gore`, `guns`, `explode_big`, `stairs`, `metro`, `industrial`, `dock`), 30 s each,
master limiter included. Run: `node .v2-tmp/audio-clean/scripts/mixrun.mjs OUT fight gore ...`, then `mixstats.py OUT`
and `tools/v2/sfx/nov20b/events.py WAV label:t0:t1 ...` for each event.

Fixed on the way: the freeze watchdog that core/audio.js gained after the last batch muted the offline render between
the page's animation frames (the first renders were chopped into silent quarter seconds); `mixtest.js` now turns it off
(`audio.freeze.on = false`).

| Scene | Integrated LUFS | Short-term (3 s) | Momentary max | True peak dBTP | Clipped |
|---|---|---|---|---|---|
| `fight` (punches, a knockout, the grapple) | -17.2 | -21.0 .. -13.8 | -10.5 | -1.73 | 0 |
| `gore` (bones, wet hits, a car at 75 km/h, a rip, the scream) | -17.4 | -20.5 .. -15.0 | -11.3 | -1.77 | 0 |
| `guns` (pistol, suppressed x3, sniper, shotgun x6) | -14.7 | -19.5 .. -11.9 | -7.9 | -1.08 | 0 |
| `explode_big` (a truck, then a car, 18 m) | -14.3 | -21.0 .. -9.1 | -8.3 | -1.45 | 0 |
| `stairs` (up a fire escape, a catwalk, running, the street) | -19.5 | -23.6 .. -17.7 | -17.1 | -4.09 | 0 |
| `metro` (in the tunnels, then up to the street at 20 s) | -22.1 | -26.8 .. -18.7 | -17.2 | -7.69 | 0 |
| `industrial` (the district by day) | -23.2 | -27.4 .. -21.8 | -21.1 | -9.19 | 0 |
| `dock` (2 m from the water, walking 26 m inland from 15 s) | -21.1 | -23.6 .. -19.5 | -16.7 | -4.89 | 0 |

Per event (loudest 400 ms / loudest 100 ms, dB, in the full mix):

| Event | 400 ms | 100 ms | Reading |
|---|---|---|---|
| light punches (swing + body / head) | -13.5, -12.1 | -11.9, -10.2 | |
| heavy third punch (whoosh, crack-and-boom) | -11.7 | -9.7 | about 1.5 dB over the light ones and much longer: weight, not volume |
| knockout (heavy + fatal layer + death voice) | -10.5 | -9.5 | the loudest blow of the fight |
| grab / shove (`punch_light`) | -17.4 / -18.8 | -16.0 / -16.1 | 5-6 dB under a punch: contact, not a hit |
| knee (`punch_heavy`) | -15.0 | -10.7 | |
| tackle (whoosh, `punch_hard` + `punch_heavy`) | -12.2 | -10.4 | |
| bone snap (limb) / crunch (spine) | -17.5, -18.2 / -13.3 | -13.3, -16.1 / -10.5 | the snap is short and sharp, the crunch carries more weight |
| wet crush (`gore_squish` at 0.45) | -15.0 | -12.2 | |
| blood spatter (0.5 / 0.7) | -17.8 / -15.0 | -17.5 / -14.3 | under the hits it follows |
| car into a pedestrian at 75 km/h (body hit, fatal layer, crush, pain voice) | -11.2 | -8.7 | close to a crash, under a gunshot |
| rip + fatal layer | -11.7 | -9.6 | |
| snap + scream | -11.3 | -10.8 | the scream sits at a pain-voice level |
| body onto a car roof at 9 m/s (bodyfall_metal + metal_impact) | -14.8 | -11.6 | |
| pistol shots | -14.4 .. -10.4 | -11.3 .. -7.7 | reference |
| suppressed (at the first 0.4 volume) | -17.1 .. -13.0 | -13.9 .. -10.3 | only 3-4 dB under the pistol: lowered to 0.25 (-4 dB more, about 7 dB under the pistol) |
| shotgun x6 (06 three times among 01-03) | -12.6 .. -7.9 | -11.1 .. -7.0 | the new take falls inside the old five's spread (they span 5 dB), with the longest low tail: consistent |
| truck / car explosion at 18 m | -8.3 / -8.2 | -7.8 / -7.6 | the same punch through the limiter; the truck's blast rumbles 5 s longer and drops more steel |
| metal stairs / flat metal / street | -18.3 .. -17.1 / -18.0 / -19.6 | | the stair steps sit 1-2 dB over the flat ones: the ring, not the level, tells them apart |
| metro tunnel / street after it | -16.9 / -18.0 | | the drone is under the passing traffic; the street beds come back within 2 s |
| dock at the water / 10 m inland / 25 m inland | -16.6 / -20.7 / -19.9 | | the lapping is 4 dB of the dock mix and fades out inland (25 m: the gulls) |

No scene clips. Clicks: the largest sample-to-sample steps in every render were checked by eye on the samples; they are
transients (a gull's chirp, the clank of a steel step, a bone crack), smooth over 5-10 samples, not discontinuities, and
the loop wraps show no step (above).

## 5. In-game check

`node tools/v2/sfx/nov20b/ingame.mjs` boots the real game (muted, one test browser), triggers each hook and reads
`game.audio.debug.recent` (new: the last 64 recordings `real()` started), `debug.beds` and `debug.waterLap`:

| Step | What the game played (from `debug.recent`) |
|---|---|
| three quick punches, a heavy knockout | `swing_fist` x2, `swing_heavy_01`, `punch_hard_01`, `hit_fatal_02`, a death voice |
| grapple sounds | `punch_light_03`, `punch_heavy_03`, `swing_heavy_02`, `punch_hard_03` |
| a pedestrian hit by a car (25 m/s), ragdolled | `body_car_hit_04`, `hit_fatal_04`, `gore_squish_03`, landings `bodyfall_soft_01` / `bodyfall_grass` (he fell on grass), bone breaks `bone_snap_05`, `bone_snap_03` with `gore_squish_01` (open fracture) |
| shotgun hit and knife wound on him | `bullet_impact_flesh`, `blood_spatter_02` (the exit), `knife_slash`, `hit_fatal_05` (the killing blow), `gore_squish` |
| bone breaks called directly, a train hit | `bone_snap_05` + `gore_squish_01`, `bone_crack_02`, `body_car_hit_03` + `hit_fatal_01` + `gore_rip_02` |
| a truck explodes 30 m away | `explosion_car_03` (the big take), `metal_impact_02`, crash, glass, `debris_metal` x4 and one `clunk`, the rolling tail |
| a suppressed shot | `gun_suppressed_02` |
| four steps up a fire escape | `step_metal_walk_04` (the first: nothing to compare its height with yet), then `step_metal_stairs` 03, 05, 02 |
| a body onto a car roof at 16 m/s | `bodyfall_metal_03`, `metal_impact_02`, `hit_fatal_02` |
| the metro (camera inside, forced) | street beds x0.08 (residential 0.45 -> 0.036), `bed_industrial` up to 0.51 of its send within 9 s |
| a dock (teleported 2 m from the nearest water, 20 m away) | `water_lap` on, gain 0.498 (target 0.5 x norm), panner at the waterline 4.6 m off |

0 console errors (the first run had one, from the test passing a plain object as a hit normal; the second run found the
gore direction bug below).

## 6. Rejected or held back, and why

- **"Huge Gunshot" as a sniper or revolver:** it has no supersonic crack (energy under 2 kHz, centroid 775 Hz against
  1.4-2.2 kHz for most sniper takes) and its tail (1 s to -40 dB) is twice a revolver's. It went to the shotgun bank,
  where its level and tail fall inside the other five. The source is hard-clipped (2259 samples); the cubic declip
  rebuilds the crests, and the shotgun's boom hides what is left.
- **"Weak Gunshot" as an open shot:** it is a short muffled pop (gone in 40 ms). As a pistol it would be the weakest
  gun in the game; as the suppressed shot it replaces the open shot turned down, which still sounded like a gun far away.
- **The scream** is only used as its own rare key (a man surviving a bad break): it separates from the squirt in time
  (the periodicity detector puts the voice at 0.28-1.15 s), so the squirt before it and the drips after it are used on
  their own everywhere else. It is never played for a death, never for the player, never with gore reduced or off.
- **The 0.3 s ignition rise of "Huge Explosion"** was cut: explosions are synced to the flash.
- **The 0.37 s creak before the crack in "Bone Crunch"** was cut to 35 ms: a break sounds when the joint gives.
- **The pre-shuffle of "body-fall"** was cut (the main thump came 0.2 s after the landing).
- **The rattles between the metal steps** (3.0-3.9 s) were left out; the room noise between steps is pulled down 12 dB
  by an expander.
- **The limiter on clicks:** tried on the weak punch, the suppressed shot and a few bone / blood cuts, rejected (it took
  as much loudness as peak); those keep their transient and a norm up to 1.69.
- **"Ominous Industrial Ambience" as a whole:** 6.9 minutes of a sub drone with nothing above 300 Hz; one 41.5 s section
  (the one with the most low-mid movement) is the loop, with harmonics added so it is audible on small speakers.

## 7. Notes and open items

- Fixed in `src/fx/gore.js` on the way: the shot direction in `onHit` was the shared `_v` scratch vector, which
  `wound()` -> `nearestBone()` overwrote, so exit wounds, their wall spatter and the new spatter sound were placed far
  off the body (the in-game check found the spatter never played). It is its own vector now.
- `tools/v2/gore/synth-gore-sfx.mjs` is retired (it would overwrite the recordings); `--force` renders to
  `.v2-tmp/gore-synth/`. Its old `body_car_hit_05.ogg` is gone.
- Several keys come from one recording each (all six bone snaps, the hard body falls); pitched variants and the rate
  variance hide it, but a second source would help. Listed in `docs/v2/briefs/WANTED_FROM_USER.md`.
- Three sources are 24 kHz (the metal steps, the lake waves, the soft body fall): no top octave, fine for what they do.
- Levels come from the offline renders and the in-game meters; not checked by ear in a live session.
