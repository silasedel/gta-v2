# Morning status, Nov 21

The overnight run ended with every agent's work committed on `stage-1`, nothing pushed. Code is formatted at printWidth 80 (10326074), the production build is clean, and the tracker is reloaded: https://claude.ai/artifact/NHKNqUKwTraDm5vZT96Xsp

## Smoke test (docs/v2/reports/smoke_nov21.md)
| Test | Result |
|---|---|
| Intro chain (intro + first two missions) | PASS, nothing forced, 0 console errors |
| Casino job (both big moments) | PASS |
| Subway: sit, ride a segment in real time, stand | PASS |
| Respawn: death to a hospital, bust to a station, 3 districts | PASS, 27/27 checks |
| 2-star chase | FAIL in the smoke run; fixed in 854a6f03 (recognition range 60 m for cruisers, stuck cruisers re-placed near the player, test autopilot backs out). Rerun passes: cruiser at 15 m after 1 s, pursuit at 4 s |

The full story chain (intro plus all 14 missions, the story2 missions, the side jobs and the casino job) passed at 04:30 with 0 errors.

## What changed overnight, by your notes

### Train
Press E near a seat to sit and Space to stand. Nico sits on the cushion with his hands on his thighs. The ride runs in real time at up to 80 km/h with tunnel lights, alcoves and signals going past, and the PA announces each stop. The 4 stations each have their own look, guards and turnstiles.

### Crosshair and recoil
No hit markers. The crosshair is thin ticks and a dot, and it never kicks. Recoil is visual only, on the gun and arms, and differs by gun:
- pistol: a snap;
- revolver: a high kick;
- shotgun: a shove into the shoulder;
- sniper: one big kick;
- SMG and rifle: a fast shake that climbs.

Firing never moves your aim.

### Guns in the hand
- Fingers close around grips and handguards, and the rifle's left hand sits forward on the handguard.
- The gun no longer trails your body when you run.
- Long guns still clip 3–7 cm at the shoulder, and up to about 15 cm on fast aim turns.

### Characters
- All 209 people are re-weighted, so joints bend without creases.
- Body contact: hands, elbows and heads stay out of walls, cars and other people.
- The 7 guards have proper idle poses.
- 19 free CC0 animations (Quaternius) are in: swim crawl, hit reactions, knockback and get-up, folded arms, phone call, formal walk and a dance.
- Your own swim crawl is behind `?playerswim=crawl`, since it isn't verified yet.

### Story and cutscenes
- No cutscenes when entering areas; a small name card shows instead.
- New surprise moments:
  - joining the yacht party (adult guests, DJ, dusk);
  - a failed mission;
  - the casino job going loud and its getaway;
  - Mari reaching the rooftops.
- Mission fixes include the black smuggling opening, cameras inside heads, Nico standing in the water at the seaplane payoff, and a "lose the police" step that cleared itself.

### Music
Your 7 Artlist songs are cut on the beat with short fades, and the dock cuts are timed to Dragonfly:

| Song | Where it plays |
|---|---|
| Brown Plains | the counselor meeting, as the lift at the cut to Mari |
| Ashes of a Melody | under the counselor meeting, and the busted night |
| Pulse Pressure | the robbery |
| Dragonfly | the boat plan on the dock |
| 2nd Street Shuffle | the swamp fight |
| Ride of the Golden Bloom | the casino job going loud |
| Flying to the Summit | the getaway |

Frigga moves to the yacht party. Waveform pictures are in docs/v2/shots/music_nov21/.

Worth licensing (searches in docs/v2/reports/music_nov20.md):
- neo-noir crime;
- heist funk;
- tropical house;
- swamp blues;
- a cello lament;
- dark stingers.

### Police and respawn
- Real hospitals and police stations, placed on open ground with curbs and lit lobbies.
- The HUD clears on respawn.
- Military Humvees at 5 stars.
- The 2-star chase brings cruisers within seconds (verified at 5:28; failed in the smoke run, see above).

### World and atmosphere
- Office and tower windows light window by window at night.
- Rural nights are truly dark.
- The moon glare on glass is fixed, and trees no longer glow at night.
- A gentle cinematic grade (`?grade=old` for the previous look).

### Cars
- Checkerboard patches are gone and plates are fixed.
- Real maker badges are blanked.
- Crash dents cap at about 14 cm, with no spikes.
- Gas stations have a poured forecourt.

## Your call
- **Everglades water:** turquoise, matching your target picture, or tea-brown swamp water? It stays turquoise until you say.
- **Still on the wish list:** the sounds and models listed in docs/v2/briefs/WANTED_FROM_USER.md.

## Known leftovers
- 2-star chase: fixed after the smoke run (854a6f03); a long chase with a line-of-sight escape is not re-tested.
- Police tackle on a fleeing player (no arrest hook yet).
- Three raised maker logos on tailgates (van6, suv7, suv6) and super5's grille.
- A downtown storefront flicker that couldn't be reproduced.
- Long-gun clipping on fast aim turns.
