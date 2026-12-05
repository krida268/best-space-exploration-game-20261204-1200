// Starchart hand-in: freeze the playable sector, its stills, and the judge dossier.
import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';

const projectRoot = dirname(fileURLToPath(import.meta.url));
const destination = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const dossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function requireDirectory(path: string, label: string): void {
  if (!existsSync(path) || !statSync(path).isDirectory()) {
    throw new Error(`Starchart hand-in is missing its ${label} directory: ${path}`);
  }
}

function copyRequiredTree(label: string): void {
  const from = join(projectRoot, label);
  const to = join(destination, label);
  requireDirectory(from, label);
  mkdirSync(to, { recursive: true });
  cpSync(from, to, { recursive: true });
}

function countFiles(root: string): number {
  let total = 0;
  for (const entry of readdirSync(root, { withFileTypes: true })) {
    const path = join(root, entry.name);
    total += entry.isDirectory() ? countFiles(path) : 1;
  }
  return total;
}

function handInStarchart(): void {
  mkdirSync(destination, { recursive: true });
  copyRequiredTree('game');
  copyRequiredTree('screenshots');
  const dossier = buildDossier(destination, dossierCaps);
  writeFileSync(join(destination, 'dossier.json'), dossier);
  console.log(`Starchart handed in: ${countFiles(join(destination, 'game'))} game files + screenshots -> ${destination}`);
  console.log(`dossier.json written (${dossier.length} bytes)`);
}

try {
  handInStarchart();
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`dossier refused (${err.limit}): ${err.message}`);
  } else {
    console.error(`hand-in failed: ${err instanceof Error ? err.message : String(err)}`);
  }
  process.exitCode = 1;
}
