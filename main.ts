// Starchart: The Unlit Reaches — make.fun hand-in program.
//
// Copies the static game and its screenshots into the output directory, then
// writes dossier.json with the kit's buildDossier so the sealed scorer sees
// exactly the bytes this program produced. MAKEFUN_OUTPUT_DIR stands in for
// /output when the program runs outside the grader.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';

const repoRoot = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The caps the scorer itself applies: a 160 KiB dossier text, at most four
// screenshots of 256 KiB, and the game tree limits that share /output's
// platform cap with screenshots/ and dossier.json.
const CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function copyTree(from: string, to: string): void {
  if (!existsSync(from)) {
    throw new Error(`missing input directory: ${from}`);
  }
  mkdirSync(to, { recursive: true });
  cpSync(from, to, { recursive: true });
}

function handIn(): void {
  mkdirSync(outputDir, { recursive: true });
  copyTree(join(repoRoot, 'game'), join(outputDir, 'game'));
  copyTree(join(repoRoot, 'screenshots'), join(outputDir, 'screenshots'));
  const dossier = buildDossier(outputDir, CAPS);
  writeFileSync(join(outputDir, 'dossier.json'), dossier);
  console.log(`handed in: game/ + screenshots/ -> ${outputDir}`);
  console.log(`dossier.json written (${dossier.length} bytes)`);
}

try {
  handIn();
} catch (err) {
  // A DossierError names the cap the entry broke; anything else is ours.
  if (err instanceof DossierError) {
    console.error(`dossier refused (${err.limit}): ${err.message}`);
  } else {
    console.error(`hand-in failed: ${err instanceof Error ? err.message : String(err)}`);
  }
  process.exitCode = 1;
}
