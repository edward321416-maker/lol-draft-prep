import {
  COMBAT_EVENT_TYPES,
  DEFAULT_WINDOW_SECONDS,
  type EarlyEvent,
  type GameRecord,
  type Lane,
  type Side,
} from "../model/game-record.ts";
import type { MatchedGame } from "./matching.ts";

/**
 * involved: the opponent's jungler came to the lane or took part in a combat event there inside the window.
 * no_fight: the early data covers the whole window and shows no such event (a real "no").
 * insufficient: it cannot be judged: the lane is not confirmed, or the early data stops before the window ends,
 *   so a missing event would prove nothing (an observation gap, not a "no").
 */
export type JudgementState = "involved" | "no_fight" | "insufficient";
export type InsufficientReason = "lane" | "coverage";

export interface Judgement {
  state: JudgementState;
  reason?: InsufficientReason;
  /** The jungler's combat events in this lane inside the early window, oldest first. */
  fights: EarlyEvent[];
}

export function isJungleFight(event: EarlyEvent, lane: Lane, opponentSide: Side): boolean {
  return (
    event.lane === lane &&
    COMBAT_EVENT_TYPES.includes(event.type) &&
    event.participants[opponentSide].includes("jungle")
  );
}

/**
 * Judges one lane of one game for the jungler on `opponentSide`. The window is the closed interval [0, windowSeconds]:
 * an event exactly at the boundary counts. A fight found counts as involvement even when the data later stops early.
 */
export function judgeLane(
  game: GameRecord,
  opponentSide: Side,
  lane: Lane,
  windowSeconds: number = DEFAULT_WINDOW_SECONDS,
): Judgement {
  if (game.laneAssignment[lane] !== "confirmed") {
    return { state: "insufficient", reason: "lane", fights: [] };
  }
  const fights = game.earlyEvents
    .filter((event) => event.t >= 0 && event.t <= windowSeconds && isJungleFight(event, lane, opponentSide))
    .sort((a, b) => a.t - b.t);
  if (fights.length > 0) return { state: "involved", fights };
  const { fromSeconds, toSeconds } = game.earlyCoverage;
  if (fromSeconds <= 0 && toSeconds >= windowSeconds) return { state: "no_fight", fights: [] };
  return { state: "insufficient", reason: "coverage", fights: [] };
}

export interface JudgedMatch extends MatchedGame {
  judgement: Judgement;
}

export function judgeMatches(
  matches: readonly MatchedGame[],
  lane: Lane,
  windowSeconds: number = DEFAULT_WINDOW_SECONDS,
): JudgedMatch[] {
  return matches.map((match) => ({
    ...match,
    judgement: judgeLane(match.game, match.opponentSide, lane, windowSeconds),
  }));
}

export interface LaneCounts {
  /** Finished games with the exact matchup. */
  matched: number;
  /** Matched games whose early game can be judged (involved + no fight). */
  judgeable: number;
  /** Judgeable games where the jungler took part. A game counts once however many fights it had. */
  involved: number;
  noFight: number;
  insufficient: number;
}

export function countMatches(judged: readonly JudgedMatch[]): LaneCounts {
  const involved = judged.filter((m) => m.judgement.state === "involved").length;
  const noFight = judged.filter((m) => m.judgement.state === "no_fight").length;
  const insufficient = judged.filter((m) => m.judgement.state === "insufficient").length;
  return { matched: judged.length, judgeable: involved + noFight, involved, noFight, insufficient };
}

const STATE_ORDER: Record<JudgementState, number> = { involved: 0, no_fight: 1, insufficient: 2 };

/** Evidence order: games with a jungler fight first (earliest fight first), then no fight, then the rest. */
export function sortEvidence(judged: readonly JudgedMatch[]): JudgedMatch[] {
  return [...judged].sort((a, b) => {
    const byState = STATE_ORDER[a.judgement.state] - STATE_ORDER[b.judgement.state];
    if (byState) return byState;
    const aFirst = a.judgement.fights[0]?.t ?? Infinity;
    const bFirst = b.judgement.fights[0]?.t ?? Infinity;
    if (aFirst !== bFirst) return aFirst - bFirst;
    // Plain code-unit order, so two ids that a locale collation calls equal still sort the same way every time.
    return a.game.gameId < b.game.gameId ? -1 : a.game.gameId > b.game.gameId ? 1 : 0;
  });
}
