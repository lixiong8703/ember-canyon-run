// EMBER CANYON RUN — hand-in program (Node 22, standard library only).
//
// The game is the game/ folder beside this file: plain static files a
// desktop browser loads offline (game/index.html plus its ES modules and
// stylesheet, no library and no network request). This program hands the
// entry in: it copies game/ and screenshots/ to /output and writes
// /output/dossier.json, the summary the judge reads, with buildDossier
// from the vendored make.fun library in vendor/makefun-game.ts (the kit's
// copy, unchanged). Outside the grader's container, MAKEFUN_OUTPUT_DIR
// stands in for /output:
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// The run is deterministic: it copies files and builds the dossier, and
// nothing in it reads the clock, the network or a random source, so two
// runs write the same bytes. Before copying, it checks the screenshot set
// is present and inside the gate caps, so a missing or oversized cover
// fails loudly here instead of silently at the scorer.

import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  buildDossier,
  DossierError,
  type DossierCaps,
} from "./vendor/makefun-game.ts";

const repoRoot = fileURLToPath(new URL(".", import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";

// The scorer's own caps: only text_max_bytes shapes the dossier bytes; the
// others refuse an entry the scorer would refuse anyway (more than 4
// screenshots or one over 256 KiB; more than 993 files in game/ or 48 MiB
// of game files in all; a path under game/ over 1000 bytes).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function screenshotProblems(): string[] {
  const problems: string[] = [];
  const screenshotsDir = join(repoRoot, "screenshots");
  if (!existsSync(screenshotsDir)) {
    return ["screenshots/ is missing"];
  }
  const images = readdirSync(screenshotsDir)
    .filter((name) => /\.(png|jpe?g)$/i.test(name) && !name.startsWith("."))
    .sort();
  if (images.length < 3 || images.length > 4) {
    problems.push(
      "screenshots/ holds " + images.length + " images, the gate wants 3 or 4",
    );
  }
  for (const name of images) {
    const bytes = statSync(join(screenshotsDir, name)).size;
    if (bytes > caps.screenshots.max_bytes) {
      problems.push(
        "screenshots/" + name + " is " + bytes + " bytes, over the 256 KiB cap",
      );
    }
  }
  return problems;
}

function copyEntryIntoOutput(): void {
  mkdirSync(outputDir, { recursive: true });
  cpSync(join(repoRoot, "game"), join(outputDir, "game"), { recursive: true });
  mkdirSync(join(outputDir, "screenshots"), { recursive: true });
  const screenshotsDir = join(repoRoot, "screenshots");
  if (existsSync(screenshotsDir)) {
    cpSync(screenshotsDir, join(outputDir, "screenshots"), { recursive: true });
  }
}

function writeDossier(): void {
  const dossier = buildDossier(outputDir, caps);
  writeFileSync(join(outputDir, "dossier.json"), dossier);
}

const problems = screenshotProblems();
if (problems.length > 0) {
  for (const problem of problems) console.error("screenshot check: " + problem);
  process.exitCode = 1;
} else {
  try {
    copyEntryIntoOutput();
    writeDossier();
  } catch (err) {
    if (err instanceof DossierError) {
      console.error("dossier refused: " + err.message);
      console.error(
        "check screenshots/ holds 3 or 4 images, each at most 256 KiB, " +
          "long side at most 1280 and short side at least 480, and that " +
          "game/ stays within 993 files and 48 MiB.",
      );
      process.exitCode = 1;
    } else {
      throw err;
    }
  }
}
