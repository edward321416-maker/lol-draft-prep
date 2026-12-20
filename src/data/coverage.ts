import { comparePatch } from "../logic/patch.ts";
import type { GameRecord } from "../model/game-record.ts";

/**
 * What a loaded set of games covers, for the footer and the notices. The records carry a league and a patch but no split,
 * so the coverage is told in leagues and patches, which is what the data actually says.
 */
export interface Coverage {
  /** League names as written in the records, sorted. */
  leagues: string[];
  /** Number of different teams. */
  teams: number;
  /** Oldest and newest patch, "major.minor". */
  patchFrom: string;
  patchTo: string;
}

export function describeCoverage(games: readonly GameRecord[]): Coverage | undefined {
  if (games.length === 0) return undefined;
  const leagues = new Set<string>();
  const teams = new Set<string>();
  const patches = new Set<string>();
  for (const game of games) {
    leagues.add(game.league);
    teams.add(game.teams.blue.id);
    teams.add(game.teams.red.id);
    patches.add(game.patch);
  }
  const ordered = [...patches].sort(comparePatch);
  return {
    leagues: [...leagues].sort((a, b) => a.localeCompare(b, "en")),
    teams: teams.size,
    patchFrom: ordered[0]!,
    patchTo: ordered[ordered.length - 1]!,
  };
}

/** Reads a coverage that came over the wire; anything that does not look right is dropped rather than shown. */
export function parseCoverage(value: unknown): Coverage | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const { leagues, teams, patchFrom, patchTo } = value as Record<string, unknown>;
  if (!Array.isArray(leagues) || leagues.length === 0 || !leagues.every((league) => typeof league === "string" && league.length > 0)) return undefined;
  if (typeof teams !== "number" || !Number.isInteger(teams) || teams < 0) return undefined;
  if (typeof patchFrom !== "string" || typeof patchTo !== "string" || !patchFrom || !patchTo) return undefined;
  return { leagues: [...leagues], teams, patchFrom, patchTo };
}
