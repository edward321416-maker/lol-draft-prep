import type { LaneLeadResult } from "./laneLead.ts";
import { MIN_SAMPLE_GAMES } from "./sample.ts";

/**
 * Which of two candidates the gold lead favours, and how much weight that deserves.
 *  - clear: both leads stand on enough games and their 95% intervals do not overlap.
 *  - slight: one mean is higher, but the intervals overlap (the gap may be noise).
 *  - none: there is nothing to prefer, and `reason` says why. Two leads that come from different game sets
 *    (the opponent's league for one, every league for the other) are not compared: a gap between different
 *    populations says nothing about the candidates.
 */
export interface LeadEdge {
  leader: 0 | 1 | null;
  kind: "clear" | "slight" | "none";
  reason?: "same" | "few" | "missing" | "level" | "population";
}

export function leadEdge(a: LaneLeadResult | null, b: LaneLeadResult | null): LeadEdge {
  const first = a?.at600;
  const second = b?.at600;
  if (!a || !b || !first || !second) return { leader: null, kind: "none", reason: "missing" };
  // The bot lane compares the ADCs only: two candidates with the same ADC share one number.
  if (a.champions[0] === b.champions[0] && a.champions[1] === b.champions[1]) {
    return { leader: null, kind: "none", reason: "same" };
  }
  if (first.n < MIN_SAMPLE_GAMES || second.n < MIN_SAMPLE_GAMES) {
    return { leader: null, kind: "none", reason: "few" };
  }
  if (a.pool !== b.pool) return { leader: null, kind: "none", reason: "population" };
  if (first.mean === second.mean) return { leader: null, kind: "none", reason: "level" };
  const leader = first.mean > second.mean ? 0 : 1;
  const ahead = leader === 0 ? first : second;
  const behind = leader === 0 ? second : first;
  const separate = ahead.low !== null && behind.high !== null && ahead.low > behind.high;
  return { leader, kind: separate ? "clear" : "slight" };
}
