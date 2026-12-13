// Writes the virtual games as one JSON file per game into a folder.
//   npm run fixtures:export -- <folder>
// Use it to see what a derived-data folder looks like, or to try the local data source with
// DRAFT_PREP_DATA_DIR=<folder>. The folder should live outside this repository.
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fixtureGames } from "../src/data/fixtures/games.ts";

const target = process.argv[2];
if (!target) {
  console.error("Usage: npm run fixtures:export -- <folder outside the repository>");
  process.exit(1);
}

const dir = path.resolve(target);
await mkdir(dir, { recursive: true });
for (const game of fixtureGames) {
  await writeFile(path.join(dir, `${game.gameId}.json`), `${JSON.stringify(game, null, 2)}\n`);
}
console.log(`Wrote ${fixtureGames.length} virtual game records to ${dir}`);
