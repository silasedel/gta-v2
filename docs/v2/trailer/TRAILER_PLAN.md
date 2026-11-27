# Southline trailer plan (sponsor video, Fish Audio)

A one-minute trailer you finish on camera at the end of the sponsor video. The game footage and the music edit are
already done: `docs/v2/trailer/rough_cut.mp4` (about 60 s, 1920 x 1080, 30 fps, H.264 + AAC). It leaves four marked gaps:
two for AI shots made with Fish Creative and two for title cards. On camera you only make those four pieces and the
voiceover with Fish Audio, then drop them in.

- Edit list (machine-readable, with exact times): `docs/v2/trailer/edit_list.json`
- Music: "Ride of the Golden Bloom", Dian Shuai (Epidemic Sound, licensed). The cut uses 59.0 to 110.4 s of the full
  track, then its own ending from 153.72 s (spliced with a 0.12 s crossfade). The game's
  `public/assets/audio/music/score/epic_golden_bloom.ogg` is a 41 s cut of the same track, which is too short for this
  edit, so the cut reads the full-length copy in `Models/_Inbox/audio/music_nov21/src/`.
- Tempo: 71.2 BPM (a beat every 0.843 s). Every cut lands on a beat. The big hit at 9.3 s is the cut to the Keys bridge.

## The edit (60.6 s)

| # | In | Out | Length | Beats | What |
|---|---|---|---|---|---|
| 1 | 0:00.00 | 0:03.31 | 3.31 s | 4 | **GAP: AI shot A1 (cold open)** |
| 2 | 0:03.31 | 0:06.68 | 3.37 s | 4 | Sunrise through the downtown towers, the sun breaking between them (`skyline_sunrise`) |
| 3 | 0:06.68 | 0:09.21 | 2.53 s | 3 | Two years later: the cell block corridor (prison intro) (`prison_corridor`) |
| 4 | 0:09.21 | 0:12.59 | 3.38 s | 4 | The drop: a sports car on the Keys bridge at golden hour, tracking alongside (`keys_bridge_drive`) |
| 5 | 0:12.59 | 0:15.12 | 2.53 s | 3 | Nico, close, the night they met in the rain (`meet_nico_close`) |
| 6 | 0:15.12 | 0:17.65 | 2.53 s | 3 | Mari, close, the same night (`meet_mari_close`) |
| 7 | 0:17.65 | 0:21.03 | 3.38 s | 4 | An airboat runs at the old lookout tower in the Everglades (`everglades_airboat_tower`) |
| 8 | 0:21.03 | 0:23.56 | 2.53 s | 3 | The floatplane runs up on its floats and lifts off over the bay (`seaplane_takeoff`) |
| 9 | 0:23.56 | 0:26.09 | 2.53 s | 3 | Mari swims in toward South Beach (`beach_swim`) |
| 10 | 0:26.09 | 0:28.62 | 2.53 s | 3 | The yacht party at dusk, from above (`yacht_party_b`) |
| 11 | 0:28.62 | 0:31.16 | 2.54 s | 3 | The Golden Palm casino tower at night, the skyline across the bay (`casino_tower_night`) |
| 12 | 0:31.16 | 0:33.69 | 2.53 s | 3 | Downtown at night: flying down the avenue between lit towers (`downtown_night_street`) |
| 13 | 0:33.69 | 0:36.22 | 2.53 s | 3 | Riding the subway under downtown (`subway_ride`) |
| 14 | 0:36.22 | 0:38.75 | 2.53 s | 3 | **GAP: AI shot A2 (the plan)** |
| 15 | 0:38.75 | 0:41.28 | 2.53 s | 3 | The MoneyShift payday store across the street, neon on (the robbery) (`robbery_neon`) |
| 16 | 0:41.28 | 0:43.81 | 2.53 s | 3 | The dye pack goes off on Mari outside the cafe (`arrest_a`) |
| 17 | 0:43.81 | 0:46.35 | 2.54 s | 3 | A night chase on NW 14th St, two cruisers with lights on his tail (`police_chase_night`) |
| 18 | 0:46.35 | 0:48.88 | 2.53 s | 3 | The swamp camp firefight (`swamp_fight`) |
| 19 | 0:48.88 | 0:51.41 | 2.53 s | 3 | Five stars: the Humvee convoy rolls in (`military_convoy`) |
| 20 | 0:51.41 | 1:00.63 | 9.22 s | 10.9 | **GAP: End card T2** |

## Where the AI shots go (Fish Creative)

Make each one 16:9 at 1920 x 1080 (or upscale to it), at least as long as its gap. The editor trims it to the gap.
Keep everything original: no real brands, logos, or other games.

| Id | Gap | Prompt (image, then image-to-video) | Motion |
|---|---|---|---|
| A1 | 0:00.00 to 0:03.31 (3.31 s) | Aerial view at first light over a still mangrove bay in South Florida. A lone two-lane bridge on concrete piers runs out across glassy turquoise water toward a low island of palms. Pelicans skim the water. Pink and gold sunrise haze, long soft shadows. Cinematic, anamorphic lens, subtle film grain, 16:9. | Slow drone push forward and down toward the bridge. No cuts. |
| A2 | 0:36.22 to 0:38.75 (2.53 s) | Overhead close-up of a hand-drawn street map of a coastal city spread on a motel bedspread under one warm lamp. A woman's hand drops a rubber-banded stack of cash and a car key onto the map. Red and blue light flickers through window blinds. Shallow depth of field, cinematic, 16:9. | Slow push-in. The light through the blinds pulses red and blue. |
| T2 | 0:51.41 to 1:00.63 (9.22 s) | A dark, wet street at night reflecting pink and teal neon, light rain, palm silhouettes against a deep blue sky. Empty center of frame for a title. Cinematic, 16:9. Then the wordmark "SOUTHLINE" in a wide, bold, condensed font, white with a warm sunset glow, and "COMING SOON" small underneath. | Very slow push-in for the whole 9 seconds. The rain keeps falling. The title can fade up on the music's last hit at about 0:52.51. |

If the A1 shot reads too much like a postcard, add "moody, high contrast, a storm on the horizon". For A2, if hands come out
wrong, ask for "hands out of frame, only the cash and the key landing on the map".


## Voiceover (Fish Audio TTS), Nico

Nico is a Keys boat guy in his thirties: low, dry, unhurried, a little warmth under the tiredness. Pick a deep male
voice with a slight rasp. Generate each line as its own clip so you can place it on the beat. Duck the music about 6 dB
under each line.

| # | At | Over | Line |
|---|---|---|---|
| 1 | 0:00.40 | the cold open (A1) | "Down here the sun comes up on everybody. Saints, sinners... and people like us." |
| 2 | 0:06.90 | the cell block | "She did two years for somebody else's money." |
| 3 | 0:12.80 | Nico and Mari, close | "I owed a man in the Keys more than my boat was worth." |
| 4 | 0:23.70 | the seaplane, the beach | "So we stopped running." |
| 5 | 0:36.40 | the plan (A2) | "One job. One night. The whole state looking for us." |
| 6 | 0:52.60 | the end card (T2), after the last hit | "Welcome to Southline." |

Each line fits its window with room to breathe. Line 2 must end before the drop at 0:09.3; line 5 before the cut at 0:38.8.

## The on-camera part, step by step

1. **Open the rough cut.** Drag `docs/v2/trailer/rough_cut.mp4` onto a new timeline in your editor (1920 x 1080, 30 fps).
   The four dark cards are the gaps. Their in and out points are in the table above.
2. **Voice (Fish Audio).** Open Fish Audio, pick the voice for Nico, and paste the six lines one at a time. Export each one
   as WAV. On camera, say which voice you picked and play line 1 out loud.
3. **AI shot 1, the cold open (Fish Creative through its MCP).** In Claude, ask: "Use Fish Creative to make a 4 second
   16:9 video:" and paste prompt A1. If it makes a still first, accept it, then ask for image-to-video with the motion
   line. Download it.
4. **AI shot 2, the plan.** Same as step 3 with prompt A2 (3 seconds).
5. **The two title cards.** Ask Fish Creative for the stills T1 and T2 (prompts below), then for T2 a slow image-to-video
   push-in so it moves for the 9 seconds at the end. If the text comes out wrong, keep the background and type the
   wordmark in your editor instead (a wide, bold, condensed font, white with a warm glow).
6. **Drop them in.** Put each AI clip and card over its gap (same in point; trim to the out point). Put the six voice lines
   at their times. Lower the music under each line (-6 dB, 0.2 s fades).
7. **Check and export.** Watch it once through on the big screen: no dark placeholder card left, the voice clear over
   the music. Export H.264, 1920 x 1080, 30 fps, about 12 Mbps, AAC 320 kbps.
8. **Show it.** Play the finished trailer full screen at the end of the sponsor video.

Time on camera: about 10 to 15 minutes, most of it waiting for the AI video renders.

## Re-shooting or changing the cut

- Film shots: `node tools/v2/trailer/capture.mjs --shots <id,id>` (dev server at http://127.0.0.1:5200; frames and
  per-shot clips go to `docs/v2/trailer/frames/`, which git ignores). `--stills` films only first, middle and last frames
  to check framing quickly. Review sheet: `python3 -I tools/v2/trailer/sheet.py out.jpg <clip ids>`.
- Re-edit: change `slots` in `edit_list.json` (shot id, `in` point, length in beats), then
  `node tools/v2/trailer/cut.mjs`. It writes the resolved times back into the edit list.
- How the capture works: `tools/v2/trailer/shim.js` freezes the page clock and steps it one frame (1 / 30 s) at a time,
  so every frame renders at a fixed timestep however slow the machine is; `rig.js` drives the camera along spline paths
  through the cinema rig (depth of field, lens flare, the game's grade); `shots.mjs` holds the shot list as data (camera
  keys, time of day, weather, what happens); the HUD and every overlay are hidden.

## The shot list (captured, `tools/v2/trailer/shots.mjs`)

Every shot was filmed at 1920 x 1080, 30 fps, on the fixed-timestep clock, HUD hidden. Clips are in
`docs/v2/trailer/frames/<clip>.mp4` (local, git-ignored). The ones in the rough cut are marked with a star.

| Shot | Clip(s) | What | Time |
|---|---|---|---|
| `skyline_sunrise` | skyline_sunrise* | Aerial sunrise over the Miami skyline, through the towers into the sun | 6:36, time-lapse |
| `downtown_night_aerial` | downtown_night_aerial | Downtown at night from the air, lit windows | 22:18 |
| `downtown_night_street` | downtown_night_street* | Downtown neon at night, flying down an avenue between towers | 22:24 |
| `keys_bridge_drive` | keys_bridge_drive* | Sports car on the long Keys bridge at golden hour, tracking alongside | 18:09 |
| `keys_bridge_aerial` | keys_bridge_aerial | The Keys bridge from the air at golden hour | 18:09 |
| `everglades_airboat_tower` | everglades_airboat_tower* | An airboat with its captain runs at the Everglades lookout tower | 16:54 |
| `police_chase_night` | police_chase_night* | Night chase: Nico in a muscle car, two cruisers with lights behind | 22:30 |
| `military_convoy` | military_convoy* | Five stars: three Humvees in a column roll down the avenue | 17:18 |
| `beach_aerial` | beach_aerial | South Beach from the air, the shelf and the hotels | 11:12 |
| `beach_swim` | beach_swim* | Mari swims in toward South Beach | 11:24 |
| `casino_tower_night` | casino_tower_night* | The Golden Palm casino tower at night, skyline behind | 21:36 |
| `yacht_orbit_dusk` | yacht_orbit_dusk | The yacht party at dusk, orbit from the water | 19:33 |
| `yacht_party_moment` | yacht_party_a, yacht_party_b* | Story moment: walking onto the yacht party | 19:33 |
| `subway_ride` | subway_ride* | Inside a moving subway car with riders | underground |
| `opening` | meet_mari_close*, meet_nico_close*, meet_rain_crane, prison_corridor*, prison_cell_window | Story cutscene opening.meet: Nico and Mari meet in the rain; two years later, the cell block | night / 6:10 |
| `robbery` | robbery_awning, robbery_mari_face, robbery_neon* | Story cutscene robbery.cafe: Mari outside Cafe Cubano, the MoneyShift neon across the street | dusk |
| `arrest` | arrest_a*, arrest_b | Story cutscene arrest.cafe: the dye pack, the officers | night |
| `swamp` | swamp_slough, swamp_camp_armed, swamp_nico_pistol | Story cutscene intro2.swamp.arrival: the slough, the camp, Nico | dusk |
| `swamp_fight` | swamp_fight* | The camp firefight, tracers and muzzle flashes | 18:00 |
| `seaplane_takeoff` | seaplane_takeoff* | Floatplane takeoff run over Biscayne Bay | 18:12 |
| `casino_floor` | casino_floor | Inside the Golden Palm: the slots and the floor | night |
| `necklace` | gift_wide, gift_nico, gift_mari | Story cutscene s3.necklace.give: Nico gives Mari the necklace | golden hour |

## Status (Nov 21) and what is left

- Done: the capture tool (`tools/v2/trailer/`: `shim.js`, `rig.js`, `capture.mjs`, `shots.mjs`, `cut.mjs`,
  `sheet.py`, `benchlock.mjs`), 22 shots / 32 clips filmed at 1920 x 1080, 30 fps, and this rough cut,
  `docs/v2/trailer/rough_cut.mp4` (60.6 s, about 42 MB).
- Left:
  - `swamp_fight` was being re-shot when time ran out, because NPC action badges (sprites drawn over everything) showed in
    the old take. `rig.js hideMarkers()` now hides them. Re-run it with
    `node tools/v2/trailer/capture.mjs --shots swamp_fight`, then `node tools/v2/trailer/cut.mjs`.
  - `keys_bridge_drive`: the AI car can hit the barrier late in the clip, and its wheels can pop loose for the first
    frames (the car wheel fix is still in progress). The cut uses 0.2 to 3.6 s. Re-shoot once the wheel fix lands.
  - `everglades_airboat_tower`: the airboat is small in frame. The cut punches in 1.3x. A closer camera path is
    worth one more pass after the tower trees are finished.
  - `military_convoy`: in the first second, someone rides on the lead Humvee's hood, so the cut starts at 1.0 s.
  - The rough cut was not watched end to end at full speed. Watch it once and check every cut lands on the beat.
- How to run the capture: the dev server must be up at http://127.0.0.1:5200 and ffmpeg installed. Then run
  `node tools/v2/trailer/capture.mjs --shots <ids>` (`--stills` gives framing checks only), then
  `node tools/v2/trailer/cut.mjs`. Every browser session and encode waits while the lead's `BENCH_LOCK` file exists
  (`benchlock.mjs`).
