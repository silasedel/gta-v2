# Intro music, Nov 25: the user's songs at the user's points

User (Nov 25): "It's using these generic songs. Use the specific ones I picked out ... as well as the rough area of
where to start it and stop it for the swamp fight thing ... use all the songs properly, the right songs and the right
points, synced up to everything for the cutscenes." And: "for the sneak into camp thing, use the song I said to use
for that." Also: "every cutscene basically should have music."

## What the user picked (Nov 21)

The user named each download with its scene and its marks. The original file names (from the copy into
`Models/_Inbox/audio/music_nov21/src/`, session log of Nov 21 19:47):

| User's file name | Copy | Track |
|---|---|---|
| `intro meeting scene - (22s - 41s).mp3` | `meeting_brown_plains.mp3` | Brown Plains, Johan Glössner |
| `Ambient jail scene song.mp3` | `jail_ashes_of_a_melody.mp3` | Ashes of a Melody, Rand Aldo |
| `intro robbery (12s - 24s.mp3` | `robbery_pulse_pressure.mp3` | Pulse Pressure, Max Anson |
| `epic boat smuggling scene (start - 26s.mp3` | `boat_dragonfly.mp3` | Dragonfly, Roots and Recognition |
| `Intro swamp fight (8s - 24s.mp3` | `swamp_2nd_street_shuffle.mp3` | 2nd Street Shuffle, Roots and Recognition |
| `intense to epic scene (start at begining and end at around the 41s mark).mp3` | `epic_golden_bloom.mp3` | Ride of the Golden Bloom, Dian Shuai |
| `epic sucsess (start at 17 s, end at 32.mp3` | `success_flying_to_the_summit.mp3` | Flying to the Summit, Siddharth Parashar |

All seven are Epidemic Sound tracks (their own tags), licensed by the project owner.

## Scene, song, in and out

"In / out" are seconds in the original track (cut by `tools/v2/music/build_score.py`, snapped to the beat by
`tools/v2/music/beats.py`). "Starts" is the time on the scene's own clock. Recorded lines are now spaced so they never
overlap (`cutscene.js`), which moves the cuts; `score.v2.js` moves its cue times the same way (`sceneShift`), so a cue
stays on the line or cut it was placed on. The times below are on the spaced clock, measured with the recordings.

| Scene (cutscene id) | Song | In - out (track s) | Starts (scene s) | Ends | Sync |
|---|---|---|---|---|---|
| Opening, the meeting (`opening.meet`) | Brown Plains | 0 - 40.98 | 1.38 (0.34 written, anchored to the two-shot: the spaced lines move that cut from 22.7 to 23.74 s) | 39.8 s written (40.9 spaced), Ashes takes over | strong beat (22.36 s) on the two-shot; measured 22.55 s at the cut headless (docs/v2/reports/opening-beat.json) |
| Two years later, the cell, the walk (`opening.meet` 39.8 s, `prisonCell.dolores`, `prisonWalk.door`) | Ashes of a Melody | 0 - 51, looped | 39.8 / 0 / 0 | the walk's end | lead, Nov 25 (unchanged) |
| The counselor (`counselor1.interview`) | Ashes of a Melody | 0 - 51, looped | 0 | scene end | lead, Nov 25 (unchanged) |
| The cafe, before the robbery (`robbery.cafe`) | Pulse Pressure | 12.03 - 24.45 | 0 | its end | lead, Nov 25 (unchanged) |
| Caught on the roofs / at the stair foot (`escape.caught`, 3.4 s) | Pulse Pressure (the robbery's suspense) | 12.03 - 24.45 | 0 | faded with the scene (1.2 s) | QA pass, Nov 25: every cutscene has music |
| The arrest (`arrest.cafe`) and the second meeting (`counselor2.aftermath`) | Ashes of a Melody | 0 - 51, looped | 5.5 / 0 | scene end | lead, Nov 25 (unchanged) |
| Nico on the Keys, the plan (`intro2.switchNico.dock`, 22.5 s) | Dragonfly ("epic boat smuggling scene, start - 26 s") | 0 - 26.25 | 0 | plays on under "Get in the boat" to the user's 26 s mark | cuts on its beats (90 BPM): with Lou's and Dex's lines recorded and spaced, the shots are written 5.0 / 4.81 / 4.94 / 4.67 s so the spaced cuts fall at 5.0, 11.67, 17.0, 21.67 s (docs/v2/reports/dock-beat.json) |
| The drop plane over the flats (`intro2.smuggling.chase`, 8.5 s) | Dragonfly, the next 16 beats | 26.25 - 36.95 | 0.07 | faded with the scene | the cut at 4.5 s on a beat |
| Lou's call, Cisco taken (`intro2.packages.radio`, 18.1 s spaced) | Ride of the Golden Bloom ("intense to epic, start - 41 s") | 0 - 41.45 | 0 | plays out to the user's 41 s mark, ~23 s into the run for the Glades | the cut (7.76 s spaced) lands on its strong beat at 7.78 s |
| The sneak into the camp (`intro2.swamp.arrival`, 18.5 s spaced) | 2nd Street Shuffle ("intro swamp fight, 8 - 24 s") | 8.01 - 24.45 | 1.16 | 17.6 s, on the user's 24 s mark | cuts at 7.46 and 13.96 s within 0.1 s of a beat (116.4 BPM) |
| Cisco cut loose, the fight out (`intro2.swamp.rescue`, 12.0 s spaced) | 2nd Street Shuffle | 8.01 - 24.45 | 10.47 ("Watch me") | plays on over the first 14 s of the fight to the user's 24 s mark | its 4th beat on the hand-over to the fight (12.02 s) |
| The floatplane lifts off (`intro2.seaplane.liftoff`, 7.2 s) | Flying to the Summit ("epic success, 17 - 32 s") | 17.18 - 32.15 | 0 | plays on over the first 8 s of the flight to the user's 32 s mark | the cut at 3.2 s and the scene's end at 7.2 s on its beats (138 BPM) |
| Paid at the marina (`intro2.seaplane.paid`, 18.2 s spaced) | Dragonfly (the job ends on the song it started with) | 0 - 26.25 | 0.13 | faded with the scene (3 s) | cuts at 5.86, 10.36, 14.16 s within 0.1 s of a beat |
| Home at night (`intro2.home.night`) | nightblue, Out of Flux (no user pick for it) | 0 - 75 | 5.0 | fades out on its own in free roam | unchanged |

The user's casino picks stay where they were: Ride of the Golden Bloom on `story3.casino.dock`, Flying to the Summit on
`story3.casino.lockup`.

## What changed

- **Removed from the intro:** the generated beds `smuggle` (Vice City), `glades` (Following On), `swamp` (Mars
  Adventure), `rescue` (Wrath) and `flight` (Epic Sunset). Their files stay for now; no intro scene names them.
  - The 2nd Street Shuffle used to hand over to Wrath (`then: 'rescue'`), and the rescue scene's end faded it out
    1.6 s after it started. The user heard almost none of the song they picked for the fight.
- **The user's picks play to their own end marks.** A pick that runs past its scene (Dragonfly on the dock, Golden
  Bloom on Lou's call, the Shuffle into the fight, Flying to the Summit into the flight) is not stopped by the next
  gameplay step any more. Those steps are now "soft" stops: they still stop a looping bed, but leave a pick to finish.
  A pick is a one-shot clip, so nothing loops after the scene.
- **New cue:** `intro_boat_dragonfly_b` (Dragonfly 26.25-36.95 s) for the drop-plane chase.
- **New cue ids on existing files** (no new audio): `intro_glades_golden_bloom` and `intro_liftoff_summit`. They use the
  casino moments' files, but no action bed follows them.
- **Cue times follow the spaced lines** (`sceneShift` in `score.v2.js`): the same rule as `cutscene.js`
  `spaceVoicedLines`. `?linegap=0` gives the written times for both.

## Not done / notes

- The robbery's police scene (`robbery.police`) still uses `chase` (`escape.climb` is no longer played: the escape starts on the roof)
  (MYSTERY, Anomy5). The user named no song for them, and those scenes belong to the lead's robbery and escape pass.
- The dock's two lines that had no recording ("Cutter's down at Marathon all afternoon.", "We follow it, fish them
  out, home before dark.") are recorded now and push the dock's cuts 1.86 s and 0.39 s; the shots were re-trimmed
  (QA pass, Nov 25) so the spaced cuts land on Dragonfly's beats again.
- `build_score.py` labels these seven tracks "Artlist"; their tags say Epidemic Sound. The label is only printed.
