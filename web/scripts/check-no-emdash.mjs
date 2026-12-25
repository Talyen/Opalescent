// Programmatic repo-wide check: fail lint if any em dash (U+2014) appears in source, tests, scripts, or docs.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(fileURLToPath(new URL('.', import.meta.url)), '..', '..');
const EXTS = new Set(['.ts', '.tsx', '.js', '.mjs', '.cjs', '.css', '.html', '.md', '.json']);
const SKIP = new Set(['node_modules', 'dist', '.git', 'RawAssets', 'public', 'test-results', 'playwright-report']);
const EM_DASH = '\u2014';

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
    if (!text.includes(EM_DASH)) continue;
    const lines = text.split('\n');
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].includes(EM_DASH)) hits.push(`${relative(ROOT, full)}:${i + 1}`);
    }
  }
}

walk(ROOT);

if (hits.length > 0) {
  console.error(`Em dashes (U+2014) are banned in this repository:\n  ${hits.join('\n  ')}`);
  process.exit(1);
}
