import { DEFAULT_WINDOW_SECONDS, type GameRecord, type Lane, type LaneSet } from "../model/game-record.ts";
import { expectedOpponentSet, type UsualPick } from "./candidates.ts";
import { countMatches, judgeMatches, sortEvidence, type JudgedMatch, type LaneCounts } from "./judge.ts";
import { laneLead, type LaneLeadResult } from "./laneLead.ts";
import { resolveMatches, type MatchScope } from "./matching.ts";
import type { PatchRange } from "./patch.ts";

export interface LaneAnalysis {
  lane: Lane;
  /** The champions Cloud9 is considering. */
  ours: LaneSet;
  /** What the opponent usually plays here; null when the opponent has no finished game in the range. */
  theirs: LaneSet | null;
  /** How often that is: games with the pick out of the opponent's games, and the runners-up. */
  usual: UsualPick | null;
  /** Whose games fill `rows`: the opponent's own, other teams' league references, or nothing. */
  scope: MatchScope | "none";
  /** Evidence games, best first. */
  rows: JudgedMatch[];
  /** The opponent's own numbers. All zero unless `scope` is "opponent": references never count here. */
  counts: LaneCounts;
  /** The candidate's gold lead over the opponent's usual pick; null when there is no pick to compare with. */
  lead: LaneLeadResult | null;
}

const NO_COUNTS: LaneCounts = { matched: 0, judgeable: 0, involved: 0, noFight: 0, insufficient: 0 };

export function analyzeLane(
  games: readonly GameRecord[],
  opponent: { id: string; league: string },
  lane: Lane,
  ours: LaneSet,
  range: PatchRange,
  windowSeconds: number = DEFAULT_WINDOW_SECONDS,
): LaneAnalysis {
  const expected = expectedOpponentSet(games, opponent.id, lane, range);
  return analyzeAgainst(games, opponent, lane, ours, expected?.set ?? null, expected, range, windowSeconds);
}

/**
 * The evidence for one exact combination, whatever the opponent usually plays: the champions of both sides are given, as
 * in a practice draft where the coach has set them. Nothing about the opponent's usual pick enters (`usual` is null);
 * a side that is missing a champion has no matches, which the caller reports as "not a full lane yet".
 */
export function analyzeCombination(
  games: readonly GameRecord[],
  opponent: { id: string; league: string },
  lane: Lane,
  ours: LaneSet,
  theirs: LaneSet,
  range: PatchRange,
  windowSeconds: number = DEFAULT_WINDOW_SECONDS,
): LaneAnalysis {
  return analyzeAgainst(games, opponent, lane, ours, theirs, null, range, windowSeconds);
}

function analyzeAgainst(
  games: readonly GameRecord[],
  opponent: { id: string; league: string },
  lane: Lane,
  ours: LaneSet,
  theirs: LaneSet | null,
  expected: UsualPick | null,
  range: PatchRange,
  windowSeconds: number,
): LaneAnalysis {
  if (!theirs) return { lane, ours, theirs, usual: null, scope: "none", rows: [], counts: NO_COUNTS, lead: null };

  const result = resolveMatches(games, {
    opponentId: opponent.id,
    league: opponent.league,
    lane,
    ours,
    theirs,
    range,
  });
  const rows = sortEvidence(judgeMatches(result.matches, lane, windowSeconds));
  return {
    lane,
    ours,
    theirs,
    usual: expected,
    scope: result.scope,
    rows,
    counts: result.scope === "opponent" ? countMatches(rows) : NO_COUNTS,
    lead: laneLead(games, lane, ours, theirs, opponent.league, range),
  };
}
