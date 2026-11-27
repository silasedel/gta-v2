#!/usr/bin/env node
// The story6 lines for the voice pipeline: writes tools/v2/voice/lines/story.story6.json (the story.intro2.json shape)
// from LINES6 (src/story/missions/lib/story6Lines.js) and the street-event shouts in lib/story6Street.js, so
//   node tools/v2/voice/generate.mjs --only story --model s2.1-pro-free
// records them. Speakers need a voice in tools/v2/voice/cast.json (story section).
import fs from 'node:fs';
import path from 'node:path';
import { LINES6 } from '../../../src/story/missions/lib/story6Lines.js';

import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../..',
);
const lines = [];
for (const [id, l] of Object.entries(LINES6)) {
  lines.push({
    id: id.replace(/\./g, '_'),
    mission: 'story6',
    who: l.who,
    t: l.text,
  });
}
const street = fs.readFileSync(
  path.join(ROOT, 'src/story/missions/lib/story6Street.js'),
  'utf8',
);
let n = 0;
for (const m of street.matchAll(/shout\(\s*'([^']+)',\s*'([^']+)'/g)) {
  lines.push({
    id: `s6_street_${n++}`,
    mission: 'story6.street',
    who: m[1],
    t: m[2],
  });
}
const out = path.join(ROOT, 'tools/v2/voice/lines/story.story6.json');
const doc = {
  group: 'story',
  from: 'src/story/missions/lib/story6Lines.js + story6Street.js (tools/v2/story/story6_voice_lines.mjs)',
  lines,
};
fs.writeFileSync(out, JSON.stringify(doc, null, 2) + '\n');
console.log(`${lines.length} lines -> ${path.relative(ROOT, out)}`);
console.log([...new Set(lines.map((l) => l.who))].join(', '));
