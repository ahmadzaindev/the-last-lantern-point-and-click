// Captures the four entry screenshots from the real game in headless
// Chromium. The game accepts ?shot=opening|key|signal|win, which places it
// in genuine gameplay states (same code paths as playing), so every frame is
// an honest render of game/index.html. Also fails loudly if the page tries
// any network request, which proves the offline rule.
// Run: node tools/screenshots.mjs

import { existsSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = dirname(dirname(fileURLToPath(import.meta.url)));
const pageUrl = 'file://' + join(repoRoot, 'game', 'index.html');

const SHOTS = [
  ['opening', '1-opening.jpg'],
  ['key', '2-brass-key.jpg'],
  ['signal', '3-signal-box.jpg'],
  ['win', '4-win.jpg'],
];

async function loadChromium() {
  for (const name of ['playwright', 'playwright-core']) {
    try {
      const mod = await import(name);
      return mod.chromium;
    } catch { /* keep looking */ }
  }
  // Fall back to a sibling workspace install of playwright-core, imported by path.
  const siblingEntry = join(repoRoot, '..', '..', 'space', 'node_modules', 'playwright-core', 'index.mjs');
  if (existsSync(siblingEntry)) {
    const mod = await import('file://' + siblingEntry);
    return mod.chromium;
  }
  throw new Error('playwright / playwright-core not found');
}

function findChromiumExe() {
  if (process.env.CHROMIUM_PATH) return process.env.CHROMIUM_PATH;
  const cache = join(homedir(), '.cache', 'ms-playwright');
  if (existsSync(cache)) {
    for (const dir of readdirSync(cache).sort()) {
      const cand = join(cache, dir, 'chrome-linux', 'chrome');
      if (dir.startsWith('chromium') && existsSync(cand)) return cand;
    }
  }
  return undefined;
}

const chromium = await loadChromium();
const browser = await chromium.launch({ executablePath: findChromiumExe() });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });

let external = 0;
page.on('request', (req) => {
  const url = req.url();
  if (!url.startsWith('file://') && !url.startsWith('data:')) {
    external += 1;
    console.error('EXTERNAL REQUEST:', url);
  }
});
page.on('pageerror', (err) => console.error('PAGE ERROR:', err.message));

for (const [shot, file] of SHOTS) {
  await page.goto(`${pageUrl}?shot=${shot}`, { waitUntil: 'load' });
  await page.waitForTimeout(1400); // let rain, glows and pulses settle into a lively frame
  const out = join(repoRoot, 'screenshots', file);
  await page.screenshot({ path: out, type: 'jpeg', quality: 86 });
  console.log('captured', file, `(shot=${shot})`);
}
await browser.close();
if (external > 0) {
  console.error(`FAILED: ${external} external request(s) — the game must be fully offline`);
  process.exit(1);
}
console.log('done — zero external requests');
