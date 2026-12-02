// DUSTLINE GP — best racing game entry (Node 22, standard library only).
// The game is this directory's game/ folder: plain static files a desktop
// browser loads offline (game/index.html and its ES modules, no library and
// no network request). This program hands it in: it copies game/ and
// screenshots/ from beside this file to /output and writes
// /output/dossier.json, the summary the judge reads, with the vendored
// make.fun library.
//
// Serve it locally with `node serve.ts`, then open http://localhost:8080.
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { lstatSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';
import { DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The scorer's own caps: only text_max_bytes shapes the bytes; the others
// refuse an entry the scorer would refuse (more than 4 screenshots or one
// over 256 KiB; more than 993 files in game/ or 48 MiB of game files, in
// all, or a path under game/ over 1000 bytes).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`main.ts: no dossier.json written: ${refusalSummary(out, err)}`);
  process.exitCode = 1;
}

// A short, readable summary of why buildDossier refused: count the game
// tree and the screenshots against the same caps, so the reason is visible
// in a local run instead of only in the grader.
function refusalSummary(dir: string, err: Error): string {
  const lines: string[] = [];
  try {
    let entries = 0;
    let bytes = 0;
    const stack = [join(dir, 'game')];
    while (stack.length > 0) {
      const d = stack.pop()!;
      for (const e of readdirSync(d, { withFileTypes: true })) {
        entries++;
        const p = join(d, e.name);
        if (e.isDirectory()) stack.push(p);
        else if (e.isFile()) bytes += lstatSync(p).size;
        else lines.push(`dossier: game/${e.name} is not a plain file`);
      }
    }
    if (entries > 993) lines.push(`dossier cap: game/ has ${entries} entries (max 993)`);
    if (bytes > 50331648) lines.push(`dossier cap: game/ is ${bytes} bytes (max 50331648)`);
    if (!existsSync(join(dir, 'game', 'index.html'))) lines.push('dossier: game/index.html is missing');
  } catch {
    lines.push('dossier: game/ could not be walked');
  }
  try {
    const shots = readdirSync(join(dir, 'screenshots'), { withFileTypes: true })
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name);
    if (shots.length === 0) lines.push('dossier: screenshots/ holds no image');
    if (shots.length > 4) lines.push(`dossier cap: screenshots/ has ${shots.length} files (max 4)`);
    for (const name of shots) {
      const size = lstatSync(join(dir, 'screenshots', name)).size;
      if (size > 262144) lines.push(`dossier cap: screenshots/${name} is ${size} bytes (max 262144)`);
    }
  } catch {
    lines.push('dossier: screenshots/ could not be read');
  }
  if (lines.length === 0) return err.message;
  return `buildDossier refuses this entry:\n  ${lines.join('\n  ')}\n(buildDossier stopped at: ${err.message})`;
}
