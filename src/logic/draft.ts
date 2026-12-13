import { LANE_POSITIONS, POSITIONS, type Lane, type Position } from "../model/game-record.ts";

/**
 * One set of a mock draft: our five picks and five bans, the opponent's five bans, and the slot under review.
 * The opponent's picks are not stored here: they are the opponent's usual picks the lane comparison already uses as its
 * baseline, so the board and the comparison never disagree about who they play. Nothing here is saved anywhere;
 * it lives in the screen's memory like the rest of the app's state. Several sets of a series (fearless draft) are a later step.
 */
export const MAX_BANS = 5;

export type TeamKey = "ours" | "theirs";

/** What the champion chooser does with a click on a champion. */
export type ChooserMode = "pick" | "banOurs" | "banTheirs";

export type PickMap = Partial<Record<Position, string>>;

/** What an undo puts back: the confirmed picks, the order they were confirmed in, and both ban lists. */
export interface DraftSnapshot {
  picks: PickMap;
  order: Position[];
  bans: Record<TeamKey, string[]>;
}

export interface ChooserFilter {
  mode: ChooserMode;
  /** What the coach typed, matched against English and Korean names. */
  query: string;
  /** Also list the champions that cannot be chosen, each with its reason. */
  showExcluded: boolean;
  /** Bans only: which position's champions to list ("all" for everyone). Picks always list the slot's own position. */
  banPosition: Position | "all";
}

export interface DraftState extends DraftSnapshot {
  /** The slot of our team under review. */
  slot: Position;
  /** The champion previewed in the jungle slot (the other slots preview through the lane's candidates). */
  junglePreview: string | null;
  filter: ChooserFilter;
  history: DraftSnapshot[];
}

const HISTORY_LIMIT = 50;

export function createDraft(slot: Position): DraftState {
  return {
    picks: {},
    order: [],
    bans: { ours: [], theirs: [] },
    slot,
    junglePreview: null,
    filter: { mode: "pick", query: "", showExcluded: false, banPosition: "all" },
    history: [],
  };
}

/** The lane a slot belongs to; the jungle belongs to none. */
export function laneOfPosition(position: Position): Lane | null {
  if (position === "jungle") return null;
  return position === "top" ? "top" : position === "mid" ? "mid" : "bot";
}

/** The slot a lane is reviewed in: top and mid have one, the bot lane has the position that is not held. */
export function slotForLane(lane: Lane, held: Position | undefined): Position {
  const positions = LANE_POSITIONS[lane];
  return positions.find((position) => position !== held) ?? positions[0]!;
}

export type Exclusion =
  /** Already one of our confirmed picks, in another slot. */
  | { kind: "ourPick"; position: Position }
  | { kind: "theirPick"; position: Position }
  | { kind: "ban"; team: TeamKey }
  /** Already the other candidate of this slot. */
  | { kind: "otherCandidate"; slot: 0 | 1 }
  /** Bans only: that team has all of its bans. */
  | { kind: "banFull"; team: TeamKey };

function findPosition(picks: PickMap, champion: string): Position | undefined {
  return POSITIONS.find((position) => picks[position] === champion);
}

/**
 * Why a champion cannot be chosen, or null when it can. A champion exists once per game: it cannot be picked twice,
 * banned twice, or banned and picked.
 *  - pick mode: not already picked by the other team or by us in another slot, not banned, not the other candidate.
 *  - ban modes: not picked, not already banned by either team, and the team still has a free ban.
 */
export function exclusionFor(
  champion: string,
  draft: DraftSnapshot,
  theirPicks: PickMap,
  choice:
    | { mode: "pick"; slot: Position; otherCandidate?: { slot: 0 | 1; champion: string | undefined } }
    | { mode: "banOurs" | "banTheirs" },
): Exclusion | null {
  const theirPosition = findPosition(theirPicks, champion);
  if (theirPosition) return { kind: "theirPick", position: theirPosition };
  const ourPosition = findPosition(draft.picks, champion);
  if (ourPosition && (choice.mode !== "pick" || ourPosition !== choice.slot)) return { kind: "ourPick", position: ourPosition };
  if (choice.mode === "pick") {
    if (draft.bans.ours.includes(champion)) return { kind: "ban", team: "ours" };
    if (draft.bans.theirs.includes(champion)) return { kind: "ban", team: "theirs" };
    if (choice.otherCandidate && choice.otherCandidate.champion === champion) {
      return { kind: "otherCandidate", slot: choice.otherCandidate.slot };
    }
    return null;
  }
  const team: TeamKey = choice.mode === "banOurs" ? "ours" : "theirs";
  if (draft.bans.ours.includes(champion)) return { kind: "ban", team: "ours" };
  if (draft.bans.theirs.includes(champion)) return { kind: "ban", team: "theirs" };
  if (draft.bans[team].length >= MAX_BANS) return { kind: "banFull", team };
  return null;
}

/** Picks of ours that the opponent's baseline picks also hold, for example after the opponent or the patches changed. */
export function pickConflicts(draft: DraftSnapshot, theirPicks: PickMap): Position[] {
  return POSITIONS.filter((position) => {
    const champion = draft.picks[position];
    return champion !== undefined && findPosition(theirPicks, champion) !== undefined;
  });
}

function snapshotOf(draft: DraftState): DraftSnapshot {
  return { picks: { ...draft.picks }, order: [...draft.order], bans: { ours: [...draft.bans.ours], theirs: [...draft.bans.theirs] } };
}

function withHistory(draft: DraftState, change: (next: DraftSnapshot) => void): DraftState {
  const next = snapshotOf(draft);
  change(next);
  return { ...draft, ...next, history: [...draft.history, snapshotOf(draft)].slice(-HISTORY_LIMIT) };
}

/**
 * Confirms `champion` in our `position` slot (replacing what was confirmed there). Returns the draft unchanged when the
 * champion is excluded, so a refused click never changes the board.
 */
export function confirmPick(draft: DraftState, position: Position, champion: string, theirPicks: PickMap): DraftState {
  if (exclusionFor(champion, draft, theirPicks, { mode: "pick", slot: position })) return draft;
  if (draft.picks[position] === champion) return draft;
  return withHistory(draft, (next) => {
    next.picks[position] = champion;
    next.order = [...next.order.filter((entry) => entry !== position), position];
  });
}

export function clearPick(draft: DraftState, position: Position): DraftState {
  if (draft.picks[position] === undefined) return draft;
  return withHistory(draft, (next) => {
    delete next.picks[position];
    next.order = next.order.filter((entry) => entry !== position);
  });
}

export function addBan(draft: DraftState, team: TeamKey, champion: string, theirPicks: PickMap): DraftState {
  if (exclusionFor(champion, draft, theirPicks, { mode: team === "ours" ? "banOurs" : "banTheirs" })) return draft;
  return withHistory(draft, (next) => {
    next.bans[team] = [...next.bans[team], champion];
  });
}

export function removeBan(draft: DraftState, team: TeamKey, champion: string): DraftState {
  if (!draft.bans[team].includes(champion)) return draft;
  return withHistory(draft, (next) => {
    next.bans[team] = next.bans[team].filter((entry) => entry !== champion);
  });
}

/** Takes back the last change to picks or bans. Choosing a slot, a filter or a candidate is not part of the history. */
export function undo(draft: DraftState): DraftState {
  const previous = draft.history[draft.history.length - 1];
  if (!previous) return draft;
  return { ...draft, ...previous, history: draft.history.slice(0, -1) };
}
