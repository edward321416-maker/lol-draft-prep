import {
  LANE_POSITIONS,
  otherSide,
  SIDES,
  type Champions,
  type GameRecord,
  type Lane,
  type LaneSet,
  type Side,
} from "../model/game-record.ts";
import { inPatchRange, type PatchRange } from "./patch.ts";

export type MatchScope = "opponent" | "league";

export interface MatchQuery {
  /** The team Cloud9 prepares for. */
  opponentId: string;
  /** The opponent's league; league references stay inside it. */
  league: string;
  lane: Lane;
  /** The champions Cloud9 is considering in this lane. */
  ours: LaneSet;
  /** The champions the opponent plays in this lane. */
  theirs: LaneSet;
  range: PatchRange;
}

export interface MatchedGame {
  game: GameRecord;
  /** The side that played the opponent's champions. Its jungler is the one we judge. */
  opponentSide: Side;
  scope: MatchScope;
}

export interface MatchResult {
  /** "opponent": the opponent's own games. "league": other teams' games, shown as a League reference. "none": nothing found. */
  scope: MatchScope | "none";
  matches: MatchedGame[];
}

/** A lane set is usable only when it names a champion for every position of the lane. */
export function isCompleteSet(lane: Lane, set: LaneSet): boolean {
  return LANE_POSITIONS[lane].every((position) => Boolean(set[position]));
}

/** Same champions in the same positions. Positions outside the lane are ignored. */
export function sameSet(lane: Lane, a: LaneSet, b: LaneSet): boolean {
  return LANE_POSITIONS[lane].every((position) => a[position] === b[position]);
}

export function setKey(lane: Lane, set: LaneSet): string {
  return LANE_POSITIONS[lane].map((position) => set[position] ?? "").join(" | ");
}

function teamPlays(champions: Champions, lane: Lane, set: LaneSet): boolean {
  return LANE_POSITIONS[lane].every((position) => champions[position] === set[position]);
}

/**
 * The side that played `theirs` against `ours` in this lane, if the game has that exact matchup:
 * same champions in the same positions on both sides.
 */
function matchupSide(game: GameRecord, query: MatchQuery): Side | undefined {
  return SIDES.find(
    (side) =>
      teamPlays(game.teams[side].champions, query.lane, query.theirs) &&
      teamPlays(game.teams[otherSide(side)].champions, query.lane, query.ours),
  );
}

function isCounted(game: GameRecord, range: PatchRange): boolean {
  return game.status === "finished" && inPatchRange(game.patch, range);
}

/** The opponent's own finished games with the exact matchup. */
export function findOpponentMatches(games: readonly GameRecord[], query: MatchQuery): MatchedGame[] {
  if (!isCompleteSet(query.lane, query.ours) || !isCompleteSet(query.lane, query.theirs)) return [];
  const found: MatchedGame[] = [];
  for (const game of games) {
    if (!isCounted(game, query.range)) continue;
    const side = matchupSide(game, query);
    if (side && game.teams[side].id === query.opponentId) {
      found.push({ game, opponentSide: side, scope: "opponent" });
    }
  }
  return found;
}

/**
 * Other teams' finished games from the opponent's league with the exact matchup.
 * Games that involve the opponent are left out: this is a reference, not the opponent's record.
 */
export function findLeagueReferences(games: readonly GameRecord[], query: MatchQuery): MatchedGame[] {
  if (!isCompleteSet(query.lane, query.ours) || !isCompleteSet(query.lane, query.theirs)) return [];
  const found: MatchedGame[] = [];
  for (const game of games) {
    if (game.league !== query.league || !isCounted(game, query.range)) continue;
    if (SIDES.some((side) => game.teams[side].id === query.opponentId)) continue;
    const side = matchupSide(game, query);
    if (side) found.push({ game, opponentSide: side, scope: "league" });
  }
  return found;
}

/**
 * The opponent's own games first. Only when there are none do league references come back,
 * so the opponent's count never mixes in other teams' games.
 */
export function resolveMatches(games: readonly GameRecord[], query: MatchQuery): MatchResult {
  const own = findOpponentMatches(games, query);
  if (own.length > 0) return { scope: "opponent", matches: own };
  const reference = findLeagueReferences(games, query);
  if (reference.length > 0) return { scope: "league", matches: reference };
  return { scope: "none", matches: [] };
}
