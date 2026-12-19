/** A single calibration point. A later edit in the recording requires a new one. */
export interface SyncPoint { file: number; game: number }

export function parseGameTime(input: string): number | null {
  const groups = /^(\d{1,4}):([0-5]\d)$/.exec(input.trim());
  return groups ? Number(groups[1]) * 60 + Number(groups[2]) : null;
}

export function fileAt(anchor: SyncPoint, game: number, duration: number): number | null {
  const file = anchor.file + (game - anchor.game);
  return game >= 0 && file >= 0 && file < duration && Number.isFinite(duration) ? file : null;
}

export function gameAt(anchor: SyncPoint, file: number): number | null {
  const game = anchor.game + (file - anchor.file);
  return game >= 0 ? game : null;
}

