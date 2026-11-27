# Voice: NPCs that really talk (Fish Audio + Claude)

Southline's people speak in two ways:

- **The voice bank (pre-generated).** 6,780 original lines (16,415 clips in 37 voices) recorded ahead of time with
  Fish Audio text-to-speech. They play instantly, from the speaker's head, for greetings, bumps, near misses,
  carjackings, gunfire, weather, phone calls, cops and shopkeepers. Every subtitled line of the intro is voiced too,
  one consistent voice per character.
- **Smart mode (live).** Walk up to anyone and tap **K** to type, or hold **K** and speak. Fish Audio turns your
  speech into text, Claude writes the reply in character, and Fish Audio's real-time TTS streams it back in that
  person's voice while they play an instant filler ("Hm.", "Ay, mira...") so there is no dead air. Desktop app only.

Status (Nov 20, later): **wired into the game** (runtime in `src/audio/`, main-process code in `desktop/app/voice/`,
hooks from `tools/v2/voice/integration/hooks.patch`). Until a bank is generated everything stays text-only, exactly as
before; `?voicedev=1` plays the macOS `say` placeholders. The original switch-on steps (for reference or a re-film)
are in [tools/v2/voice/INTEGRATE.md](../../tools/v2/voice/INTEGRATE.md).

## Keys (the user does this once)

Both keys live outside the repo in `~/.config/southline/`, readable only by you. Copy a key to the clipboard, then:

```sh
mkdir -p ~/.config/southline && chmod 700 ~/.config/southline

# Fish Audio: fish.audio -> API keys -> create -> copy, then
pbpaste > ~/.config/southline/fish_audio_key && chmod 600 ~/.config/southline/fish_audio_key

# Claude: platform.claude.com -> API keys -> create -> copy, then
pbpaste > ~/.config/southline/anthropic_key && chmod 600 ~/.config/southline/anthropic_key
```

Environment variables override the files for one shell: `FISH_API_KEY`, `ANTHROPIC_API_KEY`. Nothing prints,
logs or commits a key; the web page never sees one (smart mode calls the APIs from the Electron main process).
The generator only needs the Fish Audio key. Fish Audio API credit is separate from a fish.audio subscription.

## The voice bank

### Line scripts: `tools/v2/voice/lines/`

| File | What | Lines |
|---|---|---|
| `ambient.<group>.json` x 8 | local, elder, nervous, business, tourist, beach, rural, street: 21 situations each (greet, bye, chat, bumped, nearmiss, honked, carjacked, gun, gunfire, crash, hit, insulted, complimented, area, rain, heat, morning, night, phone, police, stare), 32-34 lines per situation | 5,408 |
| `cop.json` | Southline PD: spotted, freeze, chase, lost, arrest, radio, shotat, gun, traffic, warn, greet, bumped, insulted, idle, down | 495 |
| `shop.json` | clerks: welcome, browse, ringup, thanks, nomoney, robbed, defiant, afterrob, closing, smalltalk, bye | 363 |
| `fillers.json` | smart-mode thinking fillers, 26-27 per group | 263 |
| `story.intro2.json` | every subtitled line of the intro missions, 17 speakers (generated) | 112 |
| `legacy.bank.json` | today's ambient text bank (`src/npc/lines.js`), so existing bubbles get a voice (generated) | 421 |
| `talk.json` | the talk-wheel replies (`src/npc/talk.js`) by topic and mood (generated) | 101 |

`_situations.json` defines the situations and each one's default Fish Audio S2 delivery tag (`[shouting][panicked]`
for gunfire, `[annoyed]` for a bump...); a file can override a tag per situation. A line is a string, or
`{ "t": text, "g": "m"|"f", "when": "night rain" }`. Ids are content hashes (`greet_0k3x9ab`): the same text
keeps its recording, an edited line becomes a new recording. After story edits run
`node tools/v2/voice/extract.mjs` (re-reads the missions, `lines.js` and `talk.js`).

All lines are original, Florida-flavored, PG-13 street talk at most, made-up brands only, no slurs.

### Casting: `tools/v2/voice/cast.json`

Each group has a male and a female Fish Audio voice (`reference_id`), each story character one voice: Mari, Nico,
Ms. Harlow, Dolores, Officer Pratt, Officer Reyes, Officer Dunn, the cashier, the customer, Lou, Vale, Cisco, Dex,
Keisha, Tina, Rosa and the yard officer. The voices were picked from the public Fish Audio library through its API
by their descriptions (no impersonations of real people or known characters) and all verified as public and
trained. **Listen before generating:**

```sh
node tools/v2/voice/cast.mjs list                       # every slot with its voice and a sample link
node tools/v2/voice/cast.mjs samples rural-f            # open the library samples of one slot
node tools/v2/voice/cast.mjs search "southern woman"    # find alternatives, then paste the id into cast.json
```

### Generating: `tools/v2/voice/generate.mjs`

```sh
node tools/v2/voice/generate.mjs --dry            # counts and the price, no key needed
node tools/v2/voice/generate.mjs --only story     # one group, voice or "story"
node tools/v2/voice/generate.mjs --sit filler     # only some situations
node tools/v2/voice/generate.mjs --limit 300      # a short run (for the camera)
node tools/v2/voice/generate.mjs                  # everything; resumable, Ctrl+C is safe
```

- REST `POST https://api.fish.audio/v1/tts` (`Authorization: Bearer`, header `model: s2.1-pro`), mp3 in, then
  ffmpeg: silence trimmed, two-pass EBU R128 loudness normalization to -18 LUFS (story -17 LUFS, true peak -1.5 dB),
  Opus 32 kbps mono in Ogg (`--format mp3` for MP3).
- Output: `public/assets/audio/voice/<voice>/<id>.ogg`, `<voice>/index.json` (id, situation, text, seconds) and
  `manifest.json` (groups, story cast, totals, voice ids for live speech).
- 4 requests at once by default (Fish Audio's starter tier allows 5; `--concurrency`), retries rate limits and server
  errors, stops cleanly on a rejected key (401) or no credit (402). Clips already on disk are skipped.
- Live terminal view for filming: progress bar, line / clip / voice counts, the line being generated, seconds of
  speech generated so far, rate, ETA, dollars spent. `--plain` for logs.
- With no key it stops with the exact commands above.

### Size and price

| | |
|---|---|
| Unique lines | 6,780 |
| Clips (lines x voices) | 16,415 in 37 voices |
| Billed text | 638,040 UTF-8 bytes (Fish bills per million UTF-8 bytes, delivery tags included) |
| Price | about **$9.60** at $15 per million bytes (s2.1-pro, Nov 2026) |
| Speech | about 10 hours |
| On disk | about 90-110 MB of Opus |
| Time | one to two hours at concurrency 4 |

Smart mode costs per exchange: Fish ASR $0.36 per audio hour, Claude Sonnet 5.5 $2 / $10 per million input /
output tokens (a reply is about 900 tokens in, 60 out: a fraction of a cent), Fish live TTS $15 per million bytes
(a reply is about 200 bytes).

## Runtime: `src/audio/voice.v2.js`

- **Lazy, per district:** the manifest and the story index load at start; each voice's index loads when someone of
  that group first speaks, and on every zone change the voices heard there (beach: beach, tourist, local; Glades:
  rural...) prefetch the next two clips of their common situations. Compressed clips (about 10 KB) are cached, about
  64 decoded clips are kept.
- **Positional:** each line plays through a channel (gain, HRTF panner, analyser) whose position follows the
  speaker's head bone every frame; inverse distance falloff (2 m reference), not played beyond 42 m (the bubble
  still shows). Six channels; story lines outrank everything.
- **No repeats:** one shuffled deck per voice and situation; every line plays once before any line repeats, and
  the last eight never come up first in the next round. Cooldowns: 2.5 s per person, 0.35 s between any two ambient
  lines. `when` tokens (night, rain...) filter lines to the moment.
- **Mouth:** `ped.speakT` drives the existing talking motion; `ped.voiceAmp` (RMS of the playing audio) opens the jaw
  in time with the words once the talk.js hook is in.
- **Hooks:** `people.v2.js` asks the bank first for ambient lines; `talk.js` asks it for talk-wheel replies (mood
  tiers included); the existing `pedLine` event voices any legacy line by its exact text; the story subtitle plays
  the recording and lasts exactly as long as it (a new story line cuts the previous one).
- **Zero allocations per frame** in `update()` (tested), under 0.1 ms with several voices playing.
- `?voice=0` off, `?voicedev=1` uses the dev placeholders. With no bank: silent, no errors, subtitles timed as before.

## Smart mode

```
renderer  src/audio/voiceSmart.js        K tap: chat strip / K hold: push-to-talk (MediaRecorder, Opus)
  | ipc: { id, text | audio, character sheet, history, voice id }          (preload: window.southlineVoice)
main      desktop/app/voice/smart.cjs
  1. Fish ASR        POST /v1/asr, model transcribe-1-pro, multipart                      (speech only)
  2. Claude          POST /v1/messages, claude-sonnet-5-5, streamed, effort low, refusal fallback on
  3. Fish live TTS   wss://api.fish.audio/v1/tts/live, MessagePack: start{reference_id, format pcm 44.1 kHz,
                     latency balanced} -> text (as Claude streams) -> flush per sentence -> stop
  | ipc events: transcript, text, audio (pcm chunks), done, error
renderer  voice.stream(ped): pcm chunks scheduled back to back on the ped's positional channel
```

- The TTS socket opens while speech-to-text runs, and each finished sentence is flushed to synthesis while Claude
  is still writing, so the first words come back after the first sentence.
- A filler from the bank plays the moment the player finishes ("Hm.", "Look...", "Well now..."), in the same voice.
- **Character sheets:** `voiceCharacters.json` gives each group a personality and each special character (Mari,
  Nico, Lou, Vale, Cisco, Dex, Dolores, Ms. Harlow) a short sheet; ordinary people add their identity (name, age,
  job, likes, quirk, temper) and the moment (street, district, zone, hour, weather). The frozen rules: stay in
  character, one to three spoken sentences, PG-13, no real brands, no real-world crime help.
- The web build has no bridge: smart mode stays off and K says so. Keys are read on each request (adding one needs
  no restart). Claude is called over HTTP with fetch because the desktop app ships without node modules.
- The microphone permission is granted for audio only (never the camera); macOS asks once.
- Offline test mode: `SOUTHLINE_VOICE_MOCK=1 npm run desktop:dev` (canned replies, macOS `say` audio).

## Testing without keys

```sh
node tools/v2/voice/generate.mjs --engine say --only story,local --sit filler,greet,gun   # dev placeholders
node tools/v2/voice/test/smart.test.mjs        # main-process pipeline vs mock Fish + mock Claude servers
node tools/v2/voice/test/run_voicetest.mjs     # runtime in the shared test browser (dev server on :5200)
```

The `say` placeholders go to `public/assets/audio/voice_dev/` (a folder that git-ignores itself) and are used only
with `?voicedev=1`. `node tools/v2/voice/test/game_smoke.mjs [--dev]` boots the real game and checks the runtime. The browser test (`tools/v2/voice/integration/voicetest.html`) checks
loading, left / right placement, distance falloff, the panner following the head bone, mouth amplitude, no repeats,
cooldowns, story subtitle sync, zero allocations per frame, and smart mode with a fake bridge (filler first, streamed
pcm at the person, reply text in the chat strip). The node test checks the exact wire protocol the services expect.

## 60-second demo script (sponsor segment)

| Time | Show | Say |
|---|---|---|
| 0-5 s | Little Havana street, morning, people walking. A man on a bench mutters about the heat, out loud. | "Everyone in Southline talks now." |
| 5-15 s | Bump into a woman: "Ay! Watch it, mira!". Swerve a car past a tourist: "Whoa! I'm on vacation!" | "Every reaction is a real voice, made with Fish Audio." |
| 15-35 s | Walk up to a domino player, hold K: "What's good to eat around here?" He says "Hm." at once, then answers live in his own raspy voice about a cafecito window and his knees. | "That answer didn't exist a second ago. Speech-to-text, a reply written in character, and Fish Audio's real-time voice streaming back." |
| 35-45 s | Ask a follow-up ("And where do I find trouble?"); the answer changes with the person and the place. Cut to the Glades: an airboat guide answers in a Southern drawl. | "Every person has their own voice and their own personality." |
| 45-55 s | Terminal: `generate.mjs` running, progress bar, voices, seconds of speech ticking up; then a fast montage of lines from ten groups. | "Behind it: almost seven thousand lines, sixteen thousand clips, thirty-seven voices." |
| 55-60 s | The intro: Mari and Nico's first meeting in the rain, fully voiced. | "Even the story. Fish Audio." |

Before filming: generate the bank, check the cast by ear, `npm run desktop:dev`, make sure the keys are in place
(`SOUTHLINE_VOICE_MOCK` unset), and test K once near the bench.

## Files

| Path | What |
|---|---|
| `tools/v2/voice/lines/*.json` | the line scripts |
| `tools/v2/voice/cast.json`, `cast.mjs` | voices per group and character; listen / search tool |
| `tools/v2/voice/generate.mjs`, `extract.mjs` | generator; story / legacy line extraction |
| `src/audio/voice.v2.js`, `voiceSmart.js`, `voiceLib.js`, `voiceCharacters.json` | runtime, smart-mode chat, shared logic, character sheets |
| `desktop/app/voice/smart.cjs`, `msgpack.cjs` | smart mode in the Electron main process |
| `tools/v2/voice/integration/` | hooks.patch (applied Nov 20), the isolated test page |
| `tools/v2/voice/INTEGRATE.md` | the switch-on steps |
| `tools/v2/voice/test/` | node pipeline test, browser test runner |
| `public/assets/audio/voice/` | the generated bank (after generating) |
