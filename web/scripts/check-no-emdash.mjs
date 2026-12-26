// Programmatic repo-wide check: fail lint if any em dash (U+2014) or middle dot (U+00B7) appears in source, tests, scripts, or docs.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(fileURLToPath(new URL('.', import.meta.url)), '..', '..');
const EXTS = new Set(['.ts', '.tsx', '.js', '.mjs', '.cjs', '.css', '.html', '.md', '.json']);
const SKIP = new Set(['node_modules', 'dist', '.git', 'RawAssets', 'public', 'test-results', 'playwright-report']);
const BANNED = [
  ['em dash (U+2014)', '\u2014'],
  ['middle dot (U+00B7)', '\u00b7']
];

const hits = [];

function walk(dir) {
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name)) continue;
    const full = join(dir, name);
    const stat = statSync(full);
    if (stat.isDirectory()) {
      walk(full);
      continue;
    }
    if (!EXTS.has(extname(name)) || name === 'package-lock.json') continue;
    const text = readFileSync(full, 'utf8');
    if (!BANNED.some(([, ch]) => text.includes(ch))) continue;
    const lines = text.split('\n');
    for (let i = 0; i < lines.length; i++) {
      for (const [label, ch] of BANNED) {
        if (lines[i].includes(ch)) hits.push(`${relative(ROOT, full)}:${i + 1} (${label})`);
      }
    }
  }
}

walk(ROOT);

if (hits.length > 0) {
  console.error(`Banned punctuation (em dashes U+2014 and middle dots U+00B7) found in this repository:\n  ${hits.join('\n  ')}`);
  process.exit(1);
}
