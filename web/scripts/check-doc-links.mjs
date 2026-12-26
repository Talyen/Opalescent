// Programmatic repo-wide check: fail lint if any relative markdown link in AGENTS.md or Docs/ points to a missing file.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, extname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(fileURLToPath(new URL('.', import.meta.url)), '..', '..');
const FILES = [join(ROOT, 'AGENTS.md')];

function collectDocs(dir) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const stat = statSync(full);
    if (stat.isDirectory()) collectDocs(full);
    else if (extname(name) === '.md') FILES.push(full);
  }
}

collectDocs(join(ROOT, 'Docs'));

const broken = [];

for (const file of FILES) {
  const dir = dirname(file);
  const lines = readFileSync(file, 'utf8').split('\n');
  let fenced = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^\s*```/.test(line)) {
      fenced = !fenced;
      continue;
    }
    if (fenced) continue;
    for (const match of line.matchAll(/\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)) {
      const href = match[1];
      if (/^(?:https?:|mailto:|#)/.test(href)) continue;
      const [target] = href.split('#');
      if (!target) continue;
      if (!existsSync(resolve(dir, target))) {
        broken.push(`${relative(ROOT, file)}:${i + 1} -> ${href}`);
      }
    }
  }
}

if (broken.length > 0) {
  console.error(`Broken relative markdown links found:\n  ${broken.join('\n  ')}`);
  process.exit(1);
}
