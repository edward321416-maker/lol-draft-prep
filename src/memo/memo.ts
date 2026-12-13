import type { SourceKind } from "../data/source.ts";
import type { JudgedMatch } from "../logic/judge.ts";
import type { MatchScope } from "../logic/matching.ts";
import type { PatchRange } from "../logic/patch.ts";
import type { Scene } from "../logic/scenes.ts";
import type { GameRecord, Lane, LaneSet, Position, WindowSeconds } from "../model/game-record.ts";
import { LANES } from "../model/game-record.ts";

/** Everything a memo needs to point back at its evidence, even when the data changes later. */
export interface MemoEvidence {
  gameId: string;
  /** Index into the game's `earlyEvents`; the clock time below confirms it. */
  eventIndex: number | null;
  /** Game clock (seconds) of the scene that was open. */
  time: number | null;
  scope: MatchScope;
  blueTeam: string;
  redTeam: string;
  league: string;
  patch: string;
  gameNumber: number;
}

export interface DraftMemo {
  id: string;
  savedAt: string;
  sourceKind: SourceKind;
  text: string;
  opponent: { id: string; name: string; league: string };
  range: PatchRange;
  /** The jungler window (seconds of game clock) that was selected. Missing in memos saved before the choice existed. */
  window?: WindowSeconds;
  lane: Lane;
  /** The champion set Cloud9 was considering. */
  ours: LaneSet;
  /** The opponent's champion set in the lane. */
  theirs: LaneSet;
  /** Bot lane: the position that was held fixed. */
  fixed: Position | null;
  evidence: MemoEvidence | null;
}

export interface MemoInput {
  id: string;
  now: Date;
  text: string;
  sourceKind: SourceKind;
  opponent: { id: string; name: string; league: string };
  range: PatchRange;
  window: WindowSeconds;
  lane: Lane;
  ours: LaneSet;
  theirs: LaneSet;
  fixed: Position | null;
  row: JudgedMatch | null;
  scene: Scene | null;
}

export function buildMemo(input: MemoInput): DraftMemo {
  const { row, scene } = input;
  const evidence: MemoEvidence | null = row
    ? {
        gameId: row.game.gameId,
        eventIndex: scene?.eventIndex ?? null,
        time: scene?.event.t ?? null,
        scope: row.scope,
        blueTeam: row.game.teams.blue.name,
        redTeam: row.game.teams.red.name,
        league: row.game.league,
        patch: row.game.patch,
        gameNumber: row.game.gameNumber,
      }
    : null;
  return {
    id: input.id,
    savedAt: input.now.toISOString(),
    sourceKind: input.sourceKind,
    text: input.text.trim(),
    opponent: input.opponent,
    range: input.range,
    window: input.window,
    lane: input.lane,
    ours: { ...input.ours },
    theirs: { ...input.theirs },
    fixed: input.fixed,
    evidence,
  };
}

/**
 * Finds the scene a memo pointed at: the saved event index when its clock still matches,
 * otherwise any event of the lane at the saved time.
 */
export function resolveSceneIndex(game: GameRecord, lane: Lane, evidence: MemoEvidence): number | null {
  if (evidence.time === null) return null;
  const saved = evidence.eventIndex === null ? undefined : game.earlyEvents[evidence.eventIndex];
  if (saved && saved.lane === lane && saved.t === evidence.time) return evidence.eventIndex;
  const found = game.earlyEvents.findIndex((event) => event.lane === lane && event.t === evidence.time);
  return found >= 0 ? found : null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isLaneSet(value: unknown): value is LaneSet {
  return isRecord(value) && Object.values(value).every((champion) => typeof champion === "string");
}

function isEvidence(value: unknown): value is MemoEvidence {
  return (
    isRecord(value) &&
    typeof value.gameId === "string" &&
    (value.eventIndex === null || typeof value.eventIndex === "number") &&
    (value.time === null || typeof value.time === "number") &&
    (value.scope === "opponent" || value.scope === "league") &&
    typeof value.blueTeam === "string" &&
    typeof value.redTeam === "string" &&
    typeof value.league === "string" &&
    typeof value.patch === "string" &&
    typeof value.gameNumber === "number"
  );
}

export function isDraftMemo(value: unknown): value is DraftMemo {
  if (!isRecord(value)) return false;
  const { opponent, range } = value;
  return (
    typeof value.id === "string" &&
    typeof value.savedAt === "string" &&
    (value.sourceKind === "fixture" || value.sourceKind === "local") &&
    typeof value.text === "string" &&
    isRecord(opponent) &&
    typeof opponent.id === "string" &&
    typeof opponent.name === "string" &&
    typeof opponent.league === "string" &&
    isRecord(range) &&
    typeof range.from === "string" &&
    typeof range.to === "string" &&
    (value.window === undefined || value.window === 480 || value.window === 600) &&
    LANES.includes(value.lane as Lane) &&
    isLaneSet(value.ours) &&
    isLaneSet(value.theirs) &&
    (value.fixed === null || typeof value.fixed === "string") &&
    (value.evidence === null || isEvidence(value.evidence))
  );
}

/** Reads stored memos; anything that is not a valid memo is dropped. */
export function parseMemos(raw: string | null): DraftMemo[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(isDraftMemo) : [];
  } catch {
    return [];
  }
}
