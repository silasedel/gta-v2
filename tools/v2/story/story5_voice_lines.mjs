#!/usr/bin/env node
// The story5 lines for the voice pipeline: writes tools/v2/voice/lines/story.story5.json (the story.intro2.json shape)
// from LINES5 (src/story/missions/lib/story5Lines.js), so
//   node tools/v2/voice/generate.mjs --only story --model s2.1-pro-free
// records them. Speakers need a voice in tools/v2/voice/cast.json (story section).
import fs from 'node:fs';
import path from 'node:path';
import { LINES5 } from '../../../src/story/missions/lib/story5Lines.js';

import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../..',
);
const lines = [];
for (const [id, l] of Object.entries(LINES5)) {
  lines.push({
    id: id.replace(/\./g, '_'),
    mission: 'story5',
    who: l.who,
    t: l.text,
  });
}
const out = path.join(ROOT, 'tools/v2/voice/lines/story.story5.json');
const doc = {
  group: 'story',
  from: 'src/story/missions/lib/story5Lines.js (tools/v2/story/story5_voice_lines.mjs)',
  lines,
};
fs.writeFileSync(out, JSON.stringify(doc, null, 2) + '\n');
console.log(`${lines.length} lines -> ${path.relative(ROOT, out)}`);
console.log([...new Set(lines.map((l) => l.who))].join(', '));
