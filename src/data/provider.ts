import type { GameRecord } from "../model/game-record.ts";

/** Returns the shared provider, or undefined when there are no games or the providers differ. */
export function inferProvider(games: readonly GameRecord[]): string | undefined {
  if (games.length === 0) return undefined;
  const provider = games[0]!.source.provider;
  return games.every((game) => game.source.provider === provider) ? provider : undefined;
}

/** Returns a non-empty provider string, or undefined when the value is not one. */
export function parseProvider(value: unknown): string | undefined {
  return typeof value === "string" && value.length > 0 ? value : undefined;
}
