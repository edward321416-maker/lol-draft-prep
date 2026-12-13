import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";
import { validateRecord } from "../src/data/validate.ts";
import type { GameRecord } from "../src/model/game-record";

export interface LocalLoadResult {
  games: GameRecord[];
  /** Files that could not be read or parsed, and records that failed the schema. */
  problems: string[];
  /** Number of records that were left out. */
  skipped: number;
}

async function jsonFiles(dir: string): Promise<string[]> {
  const found: string[] = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) found.push(...(await jsonFiles(full)));
    else if (entry.isFile() && entry.name.toLowerCase().endsWith(".json")) found.push(full);
  }
  return found.sort();
}

/**
 * Reads every .json file under `dir`. A file holds one game record or an array of them.
 * Records that fail schema validation, and repeated game ids, are skipped and reported.
 */
export async function loadLocalGames(dir: string): Promise<LocalLoadResult> {
  const info = await stat(dir);
  if (!info.isDirectory()) throw new Error(`${dir} is not a folder`);

  const games: GameRecord[] = [];
  const problems: string[] = [];
  const seen = new Set<string>();
  let skipped = 0;

  for (const file of await jsonFiles(dir)) {
    const name = path.relative(dir, file);
    let parsed: unknown;
    try {
      parsed = JSON.parse(await readFile(file, "utf8"));
    } catch (error) {
      problems.push(`${name}: not valid JSON (${error instanceof Error ? error.message : "unreadable"})`);
      skipped += 1;
      continue;
    }
    const records = Array.isArray(parsed) ? parsed : [parsed];
    records.forEach((record, index) => {
      const label = Array.isArray(parsed) ? `${name}[${index}]` : name;
      const result = validateRecord(record);
      if (!result.valid) {
        problems.push(`${label}: ${result.errors.slice(0, 3).join("; ")}`);
        skipped += 1;
        return;
      }
      const game = record as GameRecord;
      if (seen.has(game.gameId)) {
        problems.push(`${label}: repeated gameId ${game.gameId}`);
        skipped += 1;
        return;
      }
      seen.add(game.gameId);
      games.push(game);
    });
  }
  return { games, problems, skipped };
}
