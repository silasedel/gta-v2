#!/usr/bin/env node
// Casting helper for tools/v2/voice/cast.json, using the public Fish Audio voice library (no key needed).
//   node tools/v2/voice/cast.mjs list                     every slot: voice title, id, likes, a sample link
//   node tools/v2/voice/cast.mjs samples <slot> [--play]  sample links of one slot (rural-f, story:Mari...);
//                                                         --play downloads them to a temp folder and plays them
//   node tools/v2/voice/cast.mjs search "<words>" [--n 15]  find voices (English), best matches first
// To recast, paste a new id into cast.json ("ref"), then regenerate that voice:
//   node tools/v2/voice/generate.mjs --only rural-f --force
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const API = 'https://api.fish.audio';
const cast = JSON.parse(fs.readFileSync(path.join(HERE, 'cast.json'), 'utf8'));

function slots() {
  const out = [];
  for (const [g, s] of Object.entries(cast.groups)) {
    for (const gender of ['m', 'f'])
      if (s[gender]) out.push({ slot: `${g}-${gender}`, ...s[gender] });
  }
  for (const [who, s] of Object.entries(cast.story))
    out.push({ slot: `story:${who}`, ...s });
  return out;
}

async function model(id) {
  const r = await fetch(`${API}/model/${id}`);
  if (!r.ok) throw new Error(`voice ${id}: HTTP ${r.status}`);
  return r.json();
}

async function list() {
  for (const s of slots()) {
    try {
      const m = await model(s.ref);
      const sample = m.samples?.[0]?.audio || '';
      console.log(
        `${s.slot.padEnd(22)} ${m.title.slice(0, 28).padEnd(28)} ${s.ref}  ${m.like_count} likes`,
      );
      if (sample) console.log(`${''.padEnd(22)} ${sample.slice(0, 110)}`);
    } catch (e) {
      console.log(`${s.slot.padEnd(22)} ERROR ${e.message}`);
    }
  }
}

async function samples(slotName, play) {
  const s = slots().find(
    (x) => x.slot === slotName || x.slot === `story:${slotName}`,
  );
  if (!s)
    throw new Error(
      `no slot ${slotName} (try: node tools/v2/voice/cast.mjs list)`,
    );
  const m = await model(s.ref);
  console.log(`${s.slot}: ${m.title}\n${m.description || ''}\n`);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'southline-cast-'));
  for (const [i, smp] of (m.samples || []).entries()) {
    console.log(`  "${(smp.text || '').slice(0, 90)}"\n  ${smp.audio}`);
    if (!play || !smp.audio) continue;
    const file = path.join(dir, `sample${i}.mp3`);
    const r = await fetch(smp.audio);
    fs.writeFileSync(file, Buffer.from(await r.arrayBuffer()));
    execFileSync('afplay', [file]);
  }
  fs.rmSync(dir, { recursive: true, force: true });
}

async function search(words, n) {
  const q = new URLSearchParams({
    title: words,
    page_size: String(n),
    language: 'en',
    sort_by: 'score',
  });
  const r = await fetch(`${API}/model?${q}`);
  const json = await r.json();
  for (const m of json.items || []) {
    const g = m.tags?.includes('female')
      ? 'F'
      : m.tags?.includes('male')
        ? 'M'
        : '?';
    console.log(
      `${m._id}  ${g}  ${m.title.slice(0, 30).padEnd(30)} ${(m.description || '').slice(0, 90)}`,
    );
  }
}

const [cmd, arg] = process.argv.slice(2);
const flag = (name) => process.argv.includes(name);
const nArg = process.argv.indexOf('--n');
try {
  if (cmd === 'list') await list();
  else if (cmd === 'samples' && arg) await samples(arg, flag('--play'));
  else if (cmd === 'search' && arg)
    await search(arg, nArg > 0 ? Number(process.argv[nArg + 1]) : 15);
  else
    console.log(
      fs
        .readFileSync(fileURLToPath(import.meta.url), 'utf8')
        .split('\n')
        .slice(1, 9)
        .join('\n'),
    );
} catch (e) {
  console.error(e.message);
  process.exit(1);
}
