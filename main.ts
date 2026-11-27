// Turkey Run — entry program (Node 22, standard library only).
//
// This program is the hand-in for the turkey-run-game-01 competition.
// It gathers the playable game and its screenshots into the output
// folder the grader reads, then writes the dossier.json summary that
// the judge reads, using the vendored make.fun helper.
//
// The game itself lives in game/ as plain static files (index.html
// plus game.js, no build step, no network requests), and the
// screenshots in screenshots/ are real renders of that game.
//
// Run it locally to check the output before submitting:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// and serve the game to play it with:
//   node serve.ts   (then open http://localhost:8080)

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(outputDir, { recursive: true });
cpSync(join(repoRoot, 'game'), join(outputDir, 'game'), { recursive: true });

mkdirSync(join(outputDir, 'screenshots'), { recursive: true });
if (existsSync(join(repoRoot, 'screenshots'))) {
  cpSync(join(repoRoot, 'screenshots'), join(outputDir, 'screenshots'), { recursive: true });
}

// Caps from the competition's scorer reference: at most 4 screenshots
// of 256 KiB each, at most 993 files / 48 MiB under game/, and a
// 1000-byte cap on any path under game/.
writeFileSync(
  join(outputDir, 'dossier.json'),
  buildDossier(outputDir, {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
    game_path_max_bytes: 1000,
  }),
);

console.log('Turkey Run entry written to ' + outputDir);
