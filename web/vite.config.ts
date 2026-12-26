/// <reference types="vitest/config" />
import { execSync } from 'node:child_process';
import { defineConfig, type Plugin } from 'vite';
import project from './package.json' with { type: 'json' };

/** The commit a run report came from. Unknown outside a checkout. */
function build() {
  try {
    return execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  } catch {
    return 'unknown';
  }
}

/**
 * Moves the stylesheet below the loading screen, which carries its own few rules. In the head it would hold the page
 * white until it arrived.
 */
const loadingScreenFirst: Plugin = {
  name: 'loading-screen-first',
  transformIndexHtml: {
    order: 'post',
    handler(html) {
      const sheets = html.match(/^\s*<link rel="stylesheet".*>\n/gm) ?? [];
      return sheets.reduce((page, sheet) => page.replace(sheet, ''), html).replace(/^\s*<div id="rotate"/m, (rotate) => sheets.join('') + rotate);
    }
  }
};

export default defineConfig({
  plugins: [loadingScreenFirst],
  base: './',
  // The stylesheet sits beside the page. Its variables hold images, which browsers may look for from either one, so a
  // game served from a folder finds them only when both are in the same place.
  build: { assetsDir: '' },
  define: { __BUILD__: JSON.stringify(build()), __VERSION__: JSON.stringify(project.version) },
  server: {
    port: 5173,
    strictPort: true
  },
  test: {
    // Browser specs in e2e/ run under Playwright, not Vitest.
    include: ['src/**/*.test.ts']
  }
});
