// Garuda Cup — the make.fun "best soccer game" entry
// (competition best-soccer-game-20261207-1600).
//
// A 5v5 top-down soccer game: Garuda FC against Komodo United, played with
// keyboard and mouse in a desktop browser from static files, no network.
//
// This program hands the entry in. It copies the game and its screenshots
// from beside this file into the output directory and writes the dossier
// there — the summary the judge reads — with the kit's make.fun library.
// It runs on Node 22 with the standard library only.
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output.

import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DOSSIER_MAX_BYTES, DOSSIER_MAX_IMAGES, DossierError, GAME_PATH_MAX_BYTES, INDEX_HTML_MAX_BYTES, type DossierCaps } from './vendor/makefun-game.ts';

// ------------------------------------------------------------------ places

// The directory this file lives in is the entry: game/ and screenshots/
// sit beside it. The grader's output directory is /output; a local run
// names its own with MAKEFUN_OUTPUT_DIR.
const entryDir = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// ------------------------------------------------------------------ caps

// The scorer's own caps for this competition. The dossier text cap shapes
// the bytes; the rest refuse an entry the scorer would refuse.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

// An entry hands in 3 or 4 renders of its game; the first by name is the cover.
const MIN_SHOTS = 3;
const MAX_SHOTS = caps.screenshots?.max ?? DOSSIER_MAX_IMAGES;

// ------------------------------------------------------------------ helpers

/** The files under a directory, each with its path relative to that directory. */
function listFiles(dir: string, base = dir): string[] {
  const found: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) found.push(...listFiles(full, base));
    else found.push(full.slice(base.length + 1));
  }
  return found.sort();
}

/** How many files a directory tree holds, and their sizes summed. */
function treeSize(dir: string): { files: number; bytes: number } {
  let files = 0;
  let bytes = 0;
  for (const rel of listFiles(dir)) {
    files += 1;
    bytes += statSync(join(dir, rel)).size;
  }
  return { files, bytes };
}

/** The image files of the screenshots directory, by name, dots skipped. */
function shotNames(dir: string): string[] {
  if (!existsSync(dir) || !statSync(dir).isDirectory()) return [];
  return readdirSync(dir)
    .filter((name) => !name.startsWith('.'))
    .filter((name) => lstatSync(join(dir, name)).isFile())
    .sort();
}

// ------------------------------------------------------------------ pre-flight

// Fail fast, with a plain message, when the entry is not complete enough
// to hand in: the game must have its index page, and the screenshots must
// be 3 or 4 real renders, no fewer and no more.
function preflight(): { shots: string[] } {
  const indexPage = join(entryDir, 'game', 'index.html');
  if (!existsSync(indexPage) || !statSync(indexPage).isFile()) {
    console.error(`Garuda Cup: refusing to hand in: no game/index.html beside main.ts (looked at ${indexPage})`);
    process.exit(1);
  }
  const shots = shotNames(join(entryDir, 'screenshots'));
  if (shots.length < MIN_SHOTS || shots.length > MAX_SHOTS) {
    console.error(
      `Garuda Cup: refusing to hand in: screenshots/ holds ${shots.length} image(s), an entry hands in ${MIN_SHOTS} to ${MAX_SHOTS}`,
    );
    process.exit(1);
  }
  return { shots };
}

// ------------------------------------------------------------------ refusals

// Every cap the handed-in output breaks, one line each: the path and the
// cap it is over. buildDossier itself stops at its first refusal, so this
// walks the output again to list them all.
function refusalLines(dir: string): string[] {
  const lines: string[] = [];
  const gameDir = join(dir, 'game');
  const gameFiles = listFiles(gameDir);
  let gameBytes = 0;
  let entries = 0;
  for (const rel of gameFiles) {
    entries += 1;
    gameBytes += statSync(join(gameDir, rel)).size;
    const pathBytes = Buffer.byteLength(rel, 'utf8');
    if (pathBytes > (caps.game_path_max_bytes ?? GAME_PATH_MAX_BYTES)) {
      lines.push(`game/${rel}: path is ${pathBytes} UTF-8 bytes, over game_path_max_bytes ${caps.game_path_max_bytes ?? GAME_PATH_MAX_BYTES}`);
    }
  }
  // Directories count as entries too, as the platform counts them.
  const dirCount = (d: string): number => {
    let n = 1;
    for (const name of readdirSync(d)) {
      const full = join(d, name);
      if (statSync(full).isDirectory()) n += dirCount(full);
    }
    return n;
  };
  entries += dirCount(gameDir) - 1;
  if (entries > (caps.game_max_files ?? Infinity)) {
    lines.push(`game/: ${entries} files and directories, over game_max_files ${caps.game_max_files}`);
  }
  if (gameBytes > (caps.game_max_bytes ?? Infinity)) {
    lines.push(`game/: ${gameBytes} bytes, over game_max_bytes ${caps.game_max_bytes}`);
  }
  const indexBytes = statSync(join(gameDir, 'index.html')).size;
  if (indexBytes > INDEX_HTML_MAX_BYTES) {
    lines.push(`game/index.html: ${indexBytes} bytes, over INDEX_HTML_MAX_BYTES ${INDEX_HTML_MAX_BYTES}`);
  }
  const shotsDir = join(dir, 'screenshots');
  const shots = shotNames(shotsDir);
  if (shots.length > MAX_SHOTS) {
    lines.push(`screenshots/: ${shots.length} images, over screenshots.max ${MAX_SHOTS}`);
  }
  for (const name of shots) {
    const size = statSync(join(shotsDir, name)).size;
    if (size > (caps.screenshots?.max_bytes ?? Infinity)) {
      lines.push(`screenshots/${name}: ${size} bytes, over screenshots.max_bytes ${caps.screenshots?.max_bytes}`);
    }
  }
  return lines;
}

// ------------------------------------------------------------------ hand in

const { shots } = preflight();

mkdirSync(outDir, { recursive: true });
cpSync(join(entryDir, 'game'), join(outDir, 'game'), { recursive: true });
const shotsSource = join(entryDir, 'screenshots');
if (existsSync(shotsSource)) {
  mkdirSync(join(outDir, 'screenshots'), { recursive: true });
  cpSync(shotsSource, join(outDir, 'screenshots'), { recursive: true });
}

let dossier: Uint8Array;
try {
  dossier = buildDossier(outDir, caps);
} catch (err) {
  if (err instanceof DossierError) {
    // The library stopped at its first refusal; list every one, each path
    // with the cap it is over, then fail. The grader keeps a run's output
    // from you, so a local run (above) is where you read this first.
    console.error(`Garuda Cup: dossier refused (${err.message}):`);
    for (const line of refusalLines(outDir)) console.error(`  ${line}`);
    process.exitCode = 1;
    throw err;
  }
  throw err;
}

writeFileSync(join(outDir, 'dossier.json'), dossier);

// How much went in: the game's files, the screenshots, and the dossier.
const gameCount = treeSize(join(outDir, 'game')).files;
const dossierBytes = readFileSync(join(outDir, 'dossier.json')).length;
console.log(
  `Garuda Cup handed in: dossier.json ${dossierBytes} bytes (cap ${DOSSIER_MAX_BYTES}), ` +
    `${gameCount} game files and ${shots.length} screenshots copied to ${outDir}.`,
);
