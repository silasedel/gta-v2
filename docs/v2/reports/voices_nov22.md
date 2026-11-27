# Voice bank audit (Nov 22)

Audit: every story clip (246, public/assets/audio/voice/story-*) decoded and measured: speaking rate (words / s of
speech), longest pause, leading silence, clipping, a loud last frame (cut-off ending), long clips for one or two words.
38 clips were flagged; most were natural (a 1 s pause between two sentences, short exclamations). The casting in
tools/v2/voice/cast.json was checked against each character's description. New voices were tried by generating the
lines into a scratch folder first and comparing pitch and pace (model s2.1-pro-free).

## Changed
- **Cashier (Walter, the robbery)**: new voice "Deep Voice" (e422370a..., a middle-aged male), replacing "Slax
  (elderly male)", which the user said sounded terrible. All 5 lines regenerated. Median pitch is 124 Hz at a natural
  2.5 words/s. Two other candidates were rejected: one too young and bright (F0 170-200 Hz), one too slow and flat.
- **Ms. Harlow (the counselor)**: new voice "Middle Aged Woman (measured)" (06366bd4...), replacing "Woman (soothing
  mature)". The old lines were rushed (4.2-5 words/s), and two lost their last syllable (cut-off endings). All 11 lines
  regenerated. No cut-offs are left. The three short questions that still measure fast are normal for a short question.
- **Officer Dunn (the arrest)**: new voice "Police Officer (calm, serious)" (be83f242...), replacing "Police scanner"
  (a radio-filtered voice for an officer standing in front of Mari). Both lines regenerated.
- **Nico, the opening's "I've been sitting on it two hours..."**: regenerated (it ran at 5.1 words/s); now at a
  normal pace.
- cast.json and manifest.json carry the new voice ids (live smart-mode speech uses them too).

## Looked at, left as is
- Mari "And if I don't have a plan?" (fast): a retake came out faster, so the original was kept.
- Mari's 1 s pauses between sentences (counselor scenes, robbery): natural.
- Still to recast (not done): Dolores. Her voice "Middle aged black women" is described in the library as an
  energetic young voice, but she is a 50s cellmate. Lou's "BOOK RECORD REGULAR" is an audiobook narrator, not a gravel
  voice.

## New: the prison chase (src/story/missions/lib/intro2Breakout.js)
19 new story clips, wired like every other story line (the runtime finds them by speaker and text):
- Officer Pratt: 9 lines (the warning "Hey! Back on the line, Four-one-one-two-seven!", "Stop! Stop right there!",
  the door, the radio call, the tackle, "Get her up...") in his existing voice.
- "Officer" (the backup officer): a new cast slot with the prison yard Police voice. 4 lines.
- Mari: "Locked.", "Come on, come on…", "Nothing.", "Gate's locked. Of course it is.", "Okay! Okay! I'm down!" (the
  last retaken once: the first take ran 4.1 s).
- Tina: "Go, Mari! Run!"
The line script is tools/v2/voice/lines/story.intro2breakout.json, written by hand. extract.mjs does not resolve that
file's LINES table, so add new chase lines there.

## Recast round 2
- **Dolores**: new voice "Respectful Black Woman" (0c55ceb5..., described as a deep, smooth, warm middle-aged woman).
  It replaces the library's "energetic young" voice. Median pitch dropped from 208 Hz to 173 Hz. All 5 lines
  regenerated.
- **Lou**: tried "Old man (deep, raspy)" (3d40669a...). It came out higher (155 Hz) than the current voice (85 Hz, already
  deep), so Lou keeps his voice.
