# Story after the intro (story2 missions): status

## State (Nov 20, after the resume)
All eight missions pass end to end in auto-play with **0 console errors** (`tools/v2/story/story2_play.mjs`, reports
`docs/v2/reports/story2-play-*.json`, the last full set: s3, s4, s5, s6, s8). Their markers are **on by default**
(`?story2=0` turns them off: `STORY2_ON` / `gated()` in `src/story/missions/lib/story2.js`).

Chain: after `intro2.home` (the `intro.done` flag), the Hardware marker (L) opens at Nico's carport and, 18 s later,
Lou phones (call card + two subtitled lines `s2.hardware.ring.01/02`, once per save, flag `story2.called`). Each mission
then unlocks the next (`CHAIN` in lib/story2.js). The intro files and `src/story/intro.js` are untouched.

| # | Mission | Giver | Choice | Pays |
|---|---|---|---|---|
| 1 | Hardware (Weapon Purchase) | Lou | Lou's name / haggle / sticker; buy from 4 guns; ambush: fight or flee | 1,000 |
| 2 | Past Due (Collecting Money) | Vale | lean on Walt (chase, all or leave him two) or hear him out | 450-1,200 |
| 3 | Deep Water (Diving Job) | Cisco | 3 cases on a 120 s tank, optional 4th in the hull | 2,000 / 3,000 |
| 4 | Tail Lights (chase) | Dex | ram the courier or tail him to the drop | 1,500 / 2,500 |
| 5 | Wheelman (getaway) | Lou | swap to the clean car or lose 3 stars | 3,000 |
| 6 | Inside Woman (Mari, then Nico) | Mari | charm the guard or bluff (30 s call) | 2,500 |
| 7 | Clean Sweep (stealth, Key West air station) | Lou | fence or fuel van; base alert fails | 3,500 |
| 8 | Night Run (boat at night) | Cisco | lights off past the searchlight or flat out | 5,000 |

Lines: `src/story/missions/lib/story2Lines.js` (stable ids `s2.<mission>.<scene>.<nn>`); they go through the story
subtitle, so recorded voices play through the voice hook (src/audio/voice.v2.js) once they exist.
Sheets: `docs/v2/shots/missions_nov20/<mission>_sheet.jpg` (committed; the full-size stills in the per-mission folders
are 147 MB and stay local: `story2_play.mjs --shots` remakes them, `python3 tools/v2/story/story2_sheet.py` the sheets).

## Open items
- Auto-play exercises one branch per choice (the first / recommended option); the other branches are written but not
  auto-tested (`--pick hear,leave,ram,lose,bluff,van,run` runs them).
- Hardware: a customer of the gun shop can still stand in the counter close-ups (venue people outside game.peds).
- Deep Water: the wreck sits in 5 m of bay water; the underwater still is the only view of it.
- Models wanted (library first): a ledger / binder (now `briefcase` / `case_closed`), a gym bag, a fuel truck,
  coveralls for Nico, an ops-shed desk (now a cargo crate).
