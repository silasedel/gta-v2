#!/usr/bin/env node
// Voice system inside the real game: boots the game (muted) and checks the voice runtime is loaded, quiet without a
// bank (story lines stay text-only, no errors), and, with --dev (?voicedev=1, macOS `say` placeholders), that a story
// subtitle finds its recording. Needs the dev server on 127.0.0.1:5200. Usage: node tools/v2/voice/test/game_smoke.mjs [--dev]
import { withBrowser, GAME_READY } from '../../browser.mjs';

const dev = process.argv.includes('--dev');
await withBrowser({ width: 1280, height: 720, maxSeconds: 540 }, async (b) => {
  await b.goto('http://127.0.0.1:5200/?mute' + (dev ? '&voicedev=1' : ''));
  await b.waitFor(GAME_READY, 420);
  await b.waitFor('window.game && window.game.voice', 30);
  await b.eval('window.game.voice.ready');
  const r = await b.eval(`(async () => {
    const v = game.voice;
    await v.ready;
    const s = v.stats();
    const story = v.story('Nico', 'That\\u2019s not your car.');
    return JSON.stringify({ stats: s, story: story && { ms: story.ms, id: story.id }, smart: !!v.smart,
      hasBus: !!game.audio?.voiceBus });
  })()`);
  console.log(r);
  const errs = b.errors.filter((e) =>
    /voice|southlineVoice|voiceSmart/i.test(e),
  );
  console.log(
    'voice errors:',
    errs.length ? errs : 'none',
    ' total console errors:',
    b.errors.length,
  );
  if (b.errors.length) console.log(b.errors.slice(0, 6));
});
