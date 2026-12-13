import type { GameRecord } from "../model/game-record.ts";

/**
 * Providers whose feeds track player movement only from a given game-clock second on. GRID matches
 * start tracking at about 2:00; before that there is at most a single snapshot at an event.
 * A record can say otherwise with `earlyCoverage.positionsFromSeconds`.
 */
export const DEFAULT_POSITIONS_FROM: Readonly<Record<string, number>> = { grid: 120 };

/** Game-clock second from which positions are tracked in this game (0 = from the start). */
export function positionsTrackedFrom(game: GameRecord): number {
  return game.earlyCoverage.positionsFromSeconds ?? DEFAULT_POSITIONS_FROM[game.source.provider] ?? 0;
}

/** True when a moment falls into the window before movement is tracked. */
export function inPositionGap(game: GameRecord, seconds: number): boolean {
  return seconds < positionsTrackedFrom(game);
}
