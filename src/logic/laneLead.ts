import type { GameRecord, Lane, LaneLeads, LaneSet, LeadPoint, Position } from "../model/game-record.ts";
import { inPatchRange, type PatchRange } from "./patch.ts";
import { MIN_SAMPLE_GAMES } from "./sample.ts";


/** Two-sided 95% critical values of Student's t for 1..30 degrees of freedom. */
const T_95 = [
  12.706, 4.303, 3.182, 2.776, 2.571, 2.447, 2.365, 2.306, 2.262, 2.228, 2.201, 2.179, 2.16, 2.145, 2.131, 2.12,
  2.11, 2.101, 2.093, 2.086, 2.08, 2.074, 2.069, 2.064, 2.06, 2.056, 2.052, 2.048, 2.045, 2.042,
];

export function tCritical95(degreesOfFreedom: number): number {
  if (degreesOfFreedom < 1) return Number.NaN;
  // Degrees of freedom are whole numbers (games minus one); a fraction is rounded down, which is the cautious side.
  if (degreesOfFreedom <= 30) return T_95[Math.floor(degreesOfFreedom) - 1]!;
  // Beyond the table: a series in 1/df that reaches 1.960 for large samples and 2.042 at df = 30.
  const z = 1.959964;
  const d = degreesOfFreedom;
  return z + (z ** 3 + z) / (4 * d) + (5 * z ** 5 + 16 * z ** 3 + 3 * z) / (96 * d * d);
}

export interface LeadStat {
  /** Games the mean stands on. */
  n: number;
  mean: number;
  /** 95% interval for the mean; null with fewer than two games. */
  low: number | null;
  high: number | null;
}

export function leadStat(values: readonly number[]): LeadStat | null {
  const n = values.length;
  if (n === 0) return null;
  const mean = values.reduce((sum, value) => sum + value, 0) / n;
  if (n < 2) return { n, mean, low: null, high: null };
  const variance = values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / (n - 1);
  const half = tCritical95(n - 1) * Math.sqrt(variance / n);
  return { n, mean, low: mean - half, high: mean + half };
}

/** The lead entry a lane reads: top and mid as they are, the bot lane as ADC against ADC. */
export function leadKey(lane: Lane): keyof LaneLeads {
  return lane === "bot" ? "botAdc" : lane;
}

/** The one position whose champions are compared: the lane's only position, or the ADC in the bot lane. */
export function leadPosition(lane: Lane): Position {
  return lane === "bot" ? "adc" : lane;
}

export interface LaneLeadResult {
  /** Which games the numbers come from: the opponent's league, or every league when the league had too few. */
  pool: "league" | "all";
  league: string;
  /** Gold lead at 10:00 for the candidate (positive: the candidate is ahead). */
  at600: LeadStat | null;
  /** The same at 15:00. */
  at900: LeadStat | null;
  /** The compared champions: the candidate's, then the opponent's. */
  champions: [string, string];
}

interface Sample {
  at600: number;
  at900: number;
}

function samples(
  games: readonly GameRecord[],
  lane: Lane,
  ours: string,
  theirs: string,
  range: PatchRange,
  league: string | null,
): Sample[] {
  const position = leadPosition(lane);
  const key = leadKey(lane);
  const found: Sample[] = [];
  for (const game of games) {
    if (game.status !== "finished" || !inPatchRange(game.patch, range)) continue;
    if (league !== null && game.league !== league) continue;
    if (game.laneAssignment[lane] !== "confirmed") continue;
    const point: LeadPoint | null | undefined = game.laneLeads?.[key];
    if (!point) continue;
    const blue = game.teams.blue.champions[position];
    const red = game.teams.red.champions[position];
    // The leads are blue minus red; turn them to the candidate's side.
    const sign = blue === ours && red === theirs ? 1 : red === ours && blue === theirs ? -1 : 0;
    if (sign === 0) continue;
    found.push({ at600: sign * point.at600.gold, at900: sign * point.at900.gold });
  }
  return found;
}

/**
 * The candidate's gold lead over the opponent's usual pick in a lane, from games with exactly that pair of
 * champions (any team, either side) in the patch range. The bot lane compares the ADCs only.
 * The pool is the opponent's league; with fewer than MIN_SAMPLE_GAMES games it widens to every league.
 * Null when there is nothing to compare (a lane set without the compared position).
 */
export function laneLead(
  games: readonly GameRecord[],
  lane: Lane,
  ours: LaneSet,
  theirs: LaneSet | null,
  league: string,
  range: PatchRange,
): LaneLeadResult | null {
  const position = leadPosition(lane);
  const ourChampion = ours[position];
  const theirChampion = theirs?.[position];
  if (!ourChampion || !theirChampion) return null;

  let pool: LaneLeadResult["pool"] = "league";
  let found = samples(games, lane, ourChampion, theirChampion, range, league);
  if (found.length < MIN_SAMPLE_GAMES) {
    pool = "all";
    found = samples(games, lane, ourChampion, theirChampion, range, null);
  }
  return {
    pool,
    league,
    at600: leadStat(found.map((sample) => sample.at600)),
    at900: leadStat(found.map((sample) => sample.at900)),
    champions: [ourChampion, theirChampion],
  };
}
