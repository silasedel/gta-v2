# Switching the voice system on (about 5 minutes, made to be filmed)

> **Done on Nov 20** (the user asked for the voices in the game right away). Steps 1 and 2 below are applied; what
> is left is generating the bank (step 3) once the Fish Audio key is in place. Kept for reference and a re-film.

Everything is built and tested, but nothing is wired into the game yet: the runtime and the smart-mode code wait in
`tools/v2/voice/integration/`, outside the folders the game loads (`src/**/*.v2.js` is auto-loaded, `tools/` is not).
These steps move them in, add seven small hooks, generate the voices and launch.

Before filming: put the two API keys in place (docs/v2/VOICE.md, "Keys"), and check the dev server is not needed
(the desktop app builds its own copy).

## 1. Move the files in (20 s)

```sh
mkdir -p desktop/app/voice
git mv tools/v2/voice/integration/voiceLib.js tools/v2/voice/integration/voice.v2.js \
       tools/v2/voice/integration/voiceSmart.js tools/v2/voice/integration/voiceCharacters.json src/audio/
git mv tools/v2/voice/integration/desktop/voice/smart.cjs \
       tools/v2/voice/integration/desktop/voice/msgpack.cjs desktop/app/voice/
```

`src/audio/voice.v2.js` exports `initV2`, so the game loads it on the next start (order 950, after people and story).

## 2. Add the hooks (30 s)

```sh
patch -p1 --forward < tools/v2/voice/integration/hooks.patch
```

That is the whole integration. What the patch changes, file by file:

```diff
--- src/core/audio.js            (the voice bus, so voices follow dialogue volume, mute and master)
+    get voiceBus() {
+      return voiceBus;
+    },

--- src/story/ui.js              (story subtitles: play the recording, keep the subtitle up as long as it)
 export function subtitle(who, text, ms = 3200) {
   ...
+  const voiced = globalThis.__southlineVoice?.story(who, text);
+  if (voiced) ms = voiced.ms;

--- src/npc/talk.js              (talk-wheel replies come from the voice bank; the jaw follows the audio)
   function compose(ped, topic, vars) {
     const group = VOICE_GROUP[ped.identity.voice] || 'warm';
     const tier = tierFor(ped);
+    const voiced = game.voice?.reply(ped, topic, tier);
+    if (voiced) return voiced.text;
 ...
-    const open = Math.abs(Math.sin(t * 13.0)) * (0.5 + 0.5 * Math.sin(t * 3.1));
+    const rhythm = Math.abs(Math.sin(t * 13.0)) * (0.5 + 0.5 * Math.sin(t * 3.1));
+    const open = ped.voiceOn ? ped.voiceAmp || 0 : rhythm;

--- src/npc/people.v2.js         (ambient lines: pick a recorded line first, the text bank otherwise)
-    const text = pickLine(id, situation, ctx);
+    const voiced = game.voice?.ambient(ped, situation, ctx);
+    const text = voiced?.text || pickLine(id, situation, ctx);

--- desktop/app/main.cjs         (smart mode in the main process; the microphone, never the camera)
+const voiceSmart = require('./voice/smart.cjs');
 ...
-    cb(allowed.has(permission));
+    cb(allowed.has(permission) || (permission === 'media' && micOnly(details?.mediaTypes)));
 ...
+  voiceSmart.install({ ipcMain, log: { warn: (m) => log.info(m) }, origin: protocolMod.ORIGIN });

--- desktop/app/preload.cjs      (the bridge: text / audio in, text / audio events out, no keys)
+contextBridge.exposeInMainWorld('southlineVoice', { status, ask, cancel, onEvent });

--- desktop/electron-builder.config.cjs   (macOS asks once for the microphone)
+      NSMicrophoneUsageDescription: 'Southline listens while you hold the talk key, ...',
```

If another agent changed one of those spots and `patch` reports a rejected hunk, the `.rej` file shows the two lines
to add by hand; each hook is independent.

## 3. Generate the voices (1 min on camera, the rest off camera)

```sh
node tools/v2/voice/generate.mjs --dry                     # 6,780 lines, 16,415 clips, about $9.60
node tools/v2/voice/generate.mjs --only story              # the intro cast first: 112 lines
node tools/v2/voice/generate.mjs --sit filler,greet --limit 400   # smart-mode fillers + greetings, live on camera
node tools/v2/voice/generate.mjs                           # everything else (resumable; Ctrl+C is safe)
```

The terminal shows a live progress bar, the line and clip counts, the voices, the line being generated right now,
and a running total of generated seconds of speech. The full bank takes roughly an hour at the default
concurrency of 4.

## 4. Launch (1 min)

```sh
npm run desktop:dev
```

Walk up to anyone. Ambient lines, bumps, near misses and the talk wheel (U) are now voiced. Tap **K** to type to
the person, or hold **K** and speak: they say a filler at once, then answer live in their own voice. The intro
mission's subtitles are voiced too.

The web build (`npm run dev` / GitHub Pages) plays the pre-generated bank and keeps smart mode off (K shows
"Live talk works in the desktop app").

## 5. Check and commit

```sh
node tools/v2/voice/test/smart.test.mjs          # main-process pipeline against mock services (no keys used)
node tools/v2/voice/test/run_voicetest.mjs       # runtime in the browser: positional audio, sync, no repeats
git commit -m "Voice system on: Fish Audio voice bank + smart mode" -- src/audio desktop/app \
  desktop/electron-builder.config.cjs src/core/audio.js src/story/ui.js src/npc/talk.js src/npc/people.v2.js \
  tools/v2/voice
```

The generated bank (`public/assets/audio/voice/`, about 90 MB of Opus) is committed separately, or not at all if
the repo should stay small: the generator rebuilds it from the scripts.

## Undo

```sh
patch -p1 -R < tools/v2/voice/integration/hooks.patch
git mv src/audio/voiceLib.js src/audio/voice.v2.js src/audio/voiceSmart.js src/audio/voiceCharacters.json \
       tools/v2/voice/integration/
git mv desktop/app/voice/smart.cjs desktop/app/voice/msgpack.cjs tools/v2/voice/integration/desktop/voice/
```

`?voice=0` turns the system off for one session without undoing anything.
