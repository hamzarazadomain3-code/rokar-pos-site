#!/usr/bin/env node
/**
 * Fill src/content/tutorial-videos.json from a JSON file of YouTube ids/URLs.
 *
 * Usage:
 *   node scripts/apply-youtube-ids.mjs "E:\temp\tutorial\youtube\ids.json"
 *   node scripts/apply-youtube-ids.mjs ids.json --dry-run
 *
 * The input mirrors the config:
 *   {
 *     "full":     { "en": "<id or URL>", "ur": "..." },
 *     "chapters": { "01-intro-login": { "en": "...", "ur": "..." }, ... }
 *   }
 *
 * Empty values are allowed and leave the existing entry untouched. Unknown
 * chapter keys and invalid ids fail the run before anything is written.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const args = process.argv.slice(2).filter((a) => a !== '--dry-run');
const dryRun = process.argv.includes('--dry-run');
const source = resolve(args[0] || 'youtube-ids.json');
const target = resolve('src/content/tutorial-videos.json');

const config = JSON.parse(readFileSync(target, 'utf8').replace(/^\uFEFF/, ''));
const input = JSON.parse(readFileSync(source, 'utf8').replace(/^\uFEFF/, ''));

const ID_RE = /^[A-Za-z0-9_-]{11}$/;
const URL_RE = /(?:youtu\.be\/|[?&]v=|\/embed\/|\/shorts\/|\/live\/)([A-Za-z0-9_-]{11})/;

function toId(value, where) {
  const raw = String(value ?? '').trim();
  if (!raw) return '';
  const fromUrl = raw.match(URL_RE);
  const id = fromUrl ? fromUrl[1] : raw;
  if (!ID_RE.test(id)) {
    throw new Error(`${where}: "${raw}" YouTube id ya URL nahi lagta`);
  }
  return id;
}

const errors = [];
const filled = { full: 0, chapters: 0 };
const seen = new Set();

function applyPair(pair, inputPair, where) {
  if (!inputPair || typeof inputPair !== 'object') return;
  for (const lang of ['en', 'ur']) {
    if (!(lang in inputPair)) continue;
    const id = toId(inputPair[lang], `${where}.${lang}`);
    if (!id) continue;
    if (seen.has(id)) {
      errors.push(`${where}.${lang}: duplicate id ${id}`);
      continue;
    }
    seen.add(id);
    if (id !== pair[lang]) {
      pair[lang] = id;
      if (where === 'full') filled.full += 1;
      else filled.chapters += 1;
    }
  }
}

function safePair(pair, inputPair, where) {
  try {
    applyPair(pair, inputPair, where);
  } catch (err) {
    errors.push(err.message);
  }
}

safePair(config.full, input.full, 'full');

for (const key of Object.keys(input.chapters || {})) {
  if (!config.chapters[key]) {
    errors.push(`chapters.${key}: unknown chapter (config mein nahi hai)`);
    continue;
  }
  safePair(config.chapters[key], input.chapters[key], `chapters.${key}`);
}

const total = 2 + Object.keys(config.chapters).length * 2;
const have =
  Object.values(config.full).filter(Boolean).length +
  Object.values(config.chapters).reduce(
    (n, pair) => n + Object.values(pair).filter(Boolean).length,
    0,
  );

if (errors.length) {
  console.error('Kuch entries theek nahi hain:');
  for (const e of errors) console.error('  - ' + e);
  process.exit(1);
}

if (!dryRun) {
  config.updated = new Date().toISOString().slice(0, 10);
  writeFileSync(target, JSON.stringify(config, null, 2) + '\n', 'utf8');
}

console.log(
  `${dryRun ? 'Dry run' : 'Updated'} ${target}\n` +
    `  filled this run: full ${filled.full}/2, chapters ${filled.chapters}/28\n` +
    `  total ids: ${have}/${total}` +
    (have < total ? ` (${total - have} abhi khali hain — "coming soon" dikhega)` : ''),
);
if (!dryRun && have > 0) {
  console.log('\nNext: npm run verify && git add src/content/tutorial-videos.json && git commit -m "feat(site): wire the tutorial video ids"');
}
