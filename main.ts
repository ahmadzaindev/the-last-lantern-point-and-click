// The Last Lantern — Pak Darto's Crossing (make.fun point-and-click bounty entry).
//
// This file is the hand-in step, nothing more: the playable game lives in
// game/index.html as one self-contained offline page, and the screenshots in
// screenshots/ are real renders of it. Running this program gathers both
// folders into the output directory and asks the vendored make.fun helper to
// summarise them into dossier.json, which is what the judges read.
//
// Try it locally:  MAKEFUN_OUTPUT_DIR=out node main.ts
// Play it locally: node serve.ts   (then open the printed address)

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const destination = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The gate's ceilings, copied from the competition rules so a local run fails
// here for exactly the reasons the scorer would refuse the entry later.
const GATE_CAPS: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function folderStats(dir: string): { files: number; bytes: number } {
  let files = 0;
  let bytes = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      const inner = folderStats(full);
      files += inner.files;
      bytes += inner.bytes;
    } else {
      files += 1;
      bytes += statSync(full).size;
    }
  }
  return { files, bytes };
}

function stageFolder(name: string): void {
  const from = join(repoRoot, name);
  const to = join(destination, name);
  mkdirSync(to, { recursive: true });
  cpSync(from, to, { recursive: true });
  const stats = folderStats(from);
  console.log(`lantern hand-in: ${name}/ staged — ${stats.files} file(s), ${stats.bytes} bytes`);
}

if (!existsSync(join(repoRoot, 'game', 'index.html'))) {
  console.error('lantern hand-in: game/index.html is missing, so there is no game to hand in.');
  process.exit(1);
}

mkdirSync(destination, { recursive: true });
stageFolder('game');
if (existsSync(join(repoRoot, 'screenshots'))) {
  stageFolder('screenshots');
} else {
  console.error('lantern hand-in: screenshots/ is missing; the dossier needs 3-4 renders.');
  process.exit(1);
}

try {
  const dossier = buildDossier(destination, GATE_CAPS);
  writeFileSync(join(destination, 'dossier.json'), dossier);
  console.log(`lantern hand-in: dossier.json written (${dossier.length} characters) into ${destination}`);
} catch (problem) {
  if (problem instanceof DossierError) {
    console.error(`lantern hand-in refused: ${problem.message}`);
    console.error('Fix the named file, then run again: MAKEFUN_OUTPUT_DIR=out node main.ts');
    process.exitCode = 1;
  } else {
    throw problem;
  }
}
