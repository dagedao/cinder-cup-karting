// main.ts — hands Cinder Cup Karting in: copies game/ and screenshots/ from
// this repository to the output directory and writes dossier.json with the
// kit's buildDossier. It runs once and exits; it is never a server.

import { cpSync, mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repoRoot = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

mkdirSync(outputDir, { recursive: true });

for (const part of ['game', 'screenshots']) {
  const from = join(repoRoot, part);
  if (!existsSync(from)) throw new Error('missing ' + part + '/ in repository');
  cpSync(from, join(outputDir, part), { recursive: true });
}

const dossier = buildDossier(outputDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
});
writeFileSync(join(outputDir, 'dossier.json'), dossier);
console.log(
  'Cinder Cup Karting handed in: game/, screenshots/ and dossier.json (' +
    dossier.length + ' bytes) written to ' + outputDir,
);
