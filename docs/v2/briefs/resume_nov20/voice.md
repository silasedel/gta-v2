# Voice system (Fish Audio) - resume notes, Nov 20 08:35

## Done (committed on stage-1)
- 4f610a64: line scripts (6,780 lines: 8 ambient groups x 21 situations, cop, shop, fillers, 112 intro story lines,
  legacy bank, talk replies), cast.json (37 public Fish voices, verified via the public API), cast.mjs, generate.mjs
  (resumable, two-pass loudnorm, Opus, live terminal UI, exits cleanly with no key), extract.mjs, runtime + smart mode
  in tools/v2/voice/integration/ (NOT wired into the game, per the lead), hooks.patch (dry-run applies cleanly),
  voicetest page, node protocol test, docs/v2/VOICE.md, tools/v2/voice/INTEGRATE.md.
- Follow-up commit (this brief's commit): voice.v2.js update() writes the panner only when the head moved; time /
  weather tokens read game.time.hour / game.timeOfDay and game.weather; stream() guards a full channel pool.

## Test status
- node tools/v2/voice/test/smart.test.mjs: 10/10 pass (Fish ASR + live TTS MessagePack + Claude SSE vs mock servers).
- node tools/v2/voice/test/run_voicetest.mjs: 16/17 pass (positional L/R, falloff, head follow, mouth amp, no repeats,
  cooldown, story subtitle sync, smart filler 11 ms + streamed pcm). FAIL: "update loop allocates nothing"
  measured 210 KB / 5,000 frames (~42 B/frame) before the panner-write fix. Not re-measured yet.

## Next steps
1. Re-run run_voicetest.mjs (needs the dev server and the single browser slot). If allocations remain, bisect with a
   page eval: panner AudioParam writes vs analyser.getFloatTimeDomainData vs ped.voiceAmp writes (scratch idea:
   allocdiag, not committed).
2. User: put keys in ~/.config/southline/ (VOICE.md "Keys"), listen to the cast (cast.mjs list / samples), then
   generate (generate.mjs --dry, --only story, full run).
3. On camera: follow tools/v2/voice/INTEGRATE.md (git mv files, patch -p1 < hooks.patch, generate, npm run desktop:dev).
   Re-check `patch --dry-run` first: talk.js / ui.js / people.v2.js are being edited by other agents.

## Uncommitted (local only, by design)
- public/assets/audio/voice_dev/ (1,139 macOS `say` placeholders; the folder git-ignores itself).
