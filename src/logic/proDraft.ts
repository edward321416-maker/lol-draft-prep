import type { Lane, LaneSet, Position, Side } from "../model/game-record.ts";
import { LANE_POSITIONS } from "../model/game-record.ts";

/**
 * The pro-order mock draft: one set, twenty turns, played in the order the pro leagues use. Which team is on the blue or
 * the red side, and which team picks first, are two separate things (a team can be blue and pick second): here both are
 * set for our team, and the other team gets the rest. The order is written for the first-pick team (F) and the
 * second-pick team (S):
 *   first bans   F S F S F S
 *   first picks  F S S F F S
 *   second bans  S F S F
 *   second picks S F F S
 * so each team bans five and picks five, and the first-pick team has overall picks 1, 4, 5, 8, 9. Nothing here knows
 * about positions: a pick's number says when it was made; the lane it will play is assigned apart from it.
 * Everything lives in memory like the free review's draft; no timer and no result is made up.
 */
export type FirstSecond = "first" | "second";
export type ProTeam = "ours" | "theirs";
export type ProPhase = "ban1" | "pick1" | "ban2" | "pick2";
export type ProKind = "ban" | "pick";

const PHASES: readonly { phase: ProPhase; kind: ProKind; who: string }[] = [
  { phase: "ban1", kind: "ban", who: "FSFSFS" },
  { phase: "pick1", kind: "pick", who: "FSSFFS" },
  { phase: "ban2", kind: "ban", who: "SFSF" },
  { phase: "pick2", kind: "pick", who: "SFFS" },
];

export interface ProTurn {
  /** 0-based place in the twenty turns. */
  index: number;
  phase: ProPhase;
  kind: ProKind;
  /** The first-pick team (F) or the second-pick team (S) acts. */
  who: "F" | "S";
  /** Which ban or pick of the whole draft this is, 1..10. */
  number: number;
  /** Which ban or pick of its own team this is, 1..5. */
  teamNumber: number;
  /** The team acts several times in a row inside the phase: this is the `runIndex`-th of `runLength` (1 of 1 when alone). */
  runIndex: number;
  runLength: number;
}

function buildTurns(): ProTurn[] {
  const turns: ProTurn[] = [];
  const counts = { ban: 0, pick: 0, banF: 0, banS: 0, pickF: 0, pickS: 0 };
  for (const { phase, kind, who } of PHASES) {
    const first = turns.length;
    for (const letter of who) {
      const side = letter as "F" | "S";
      counts[kind] += 1;
      counts[`${kind}${side}` as "banF" | "banS" | "pickF" | "pickS"] += 1;
      turns.push({
        index: turns.length,
        phase,
        kind,
        who: side,
        number: counts[kind],
        teamNumber: counts[`${kind}${side}` as "banF" | "banS" | "pickF" | "pickS"],
        runIndex: 1,
        runLength: 1,
      });
    }
    // Runs of one team inside the phase: S S in the first picks, F F twice, and so on.
    for (let start = first; start < turns.length; ) {
      let end = start;
      while (end + 1 < turns.length && turns[end + 1]!.who === turns[start]!.who) end += 1;
      for (let i = start; i <= end; i += 1) {
        turns[i] = { ...turns[i]!, runIndex: i - start + 1, runLength: end - start + 1 };
      }
      start = end + 1;
    }
  }
  return turns;
}

export const PRO_TURNS: readonly ProTurn[] = buildTurns();
export const PRO_TURN_COUNT = PRO_TURNS.length;
export const PRO_BANS_PER_TEAM = 5;
export const PRO_PICKS_PER_TEAM = 5;

export interface ProSetup {
  /** The side our team plays on; the other team has the other side. */
  oursSide: Side;
  /** Whether our team is the first-pick team (F) or the second-pick team (S). */
  oursOrder: FirstSecond;
}

export interface ProAction {
  champion: string;
  /**
   * Picks only: the lane position the champion is assigned to, or null while it is left open (a flex pick). It is not
   * the pick's number and does not change when the pick was made.
   */
  position: Position | null;
}

export interface ProDraft {
  setup: ProSetup;
  /** The turns played so far, in order: `actions[i]` belongs to `PRO_TURNS[i]`. */
  actions: ProAction[];
}

export function createProDraft(setup: ProSetup): ProDraft {
  return { setup: { ...setup }, actions: [] };
}

export const DEFAULT_PRO_SETUP: ProSetup = { oursSide: "blue", oursOrder: "first" };

export function firstPickTeam(setup: ProSetup): ProTeam {
  return setup.oursOrder === "first" ? "ours" : "theirs";
}

export function teamOfTurn(setup: ProSetup, turn: ProTurn): ProTeam {
  const first = firstPickTeam(setup);
  if (turn.who === "F") return first;
  return first === "ours" ? "theirs" : "ours";
}

export function sideOfTeam(setup: ProSetup, team: ProTeam): Side {
  if (team === "ours") return setup.oursSide;
  return setup.oursSide === "blue" ? "red" : "blue";
}

/** The turn to play next, or null when all twenty are played. */
export function nextTurn(draft: ProDraft): ProTurn | null {
  return PRO_TURNS[draft.actions.length] ?? null;
}

export function isComplete(draft: ProDraft): boolean {
  return draft.actions.length >= PRO_TURN_COUNT;
}

/** Where a champion was used: which turn, by which team, as a ban or a pick. */
export interface ProUse {
  turn: number;
  team: ProTeam;
  kind: ProKind;
}

export function usageOf(draft: ProDraft, champion: string): ProUse | null {
  const index = draft.actions.findIndex((action) => action.champion === champion);
  if (index < 0) return null;
  const turn = PRO_TURNS[index]!;
  return { turn: index, team: teamOfTurn(draft.setup, turn), kind: turn.kind };
}

export type ProRefusal =
  /** All twenty turns are played. */
  | { kind: "complete" }
  /** The champion was already banned or picked, by either team. */
  | { kind: "taken"; champion: string; use: ProUse }
  /** The team already has another pick on that lane position. */
  | { kind: "positionTaken"; position: Position; champion: string }
  /** A ban has no lane position. */
  | { kind: "banHasNoPosition" }
  /** An action was addressed to a turn that is not the one to play: the turn it asked for, and the turn to play. */
  | { kind: "notThisTurn"; asked: number; expected: number };

export type ProResult = { ok: true; draft: ProDraft } | { ok: false; reason: ProRefusal };

/** The champions and lane positions a team has used so far. */
export interface ProPick {
  /** The turn index the pick was made in. */
  turn: number;
  /** Which pick of the whole draft, 1..10: the real order of choosing. */
  number: number;
  /** Which pick of its own team, 1..5. */
  teamNumber: number;
  champion: string;
  position: Position | null;
}

export function picksOf(draft: ProDraft, team: ProTeam): ProPick[] {
  const picks: ProPick[] = [];
  draft.actions.forEach((action, index) => {
    const turn = PRO_TURNS[index]!;
    if (turn.kind === "pick" && teamOfTurn(draft.setup, turn) === team) {
      picks.push({ turn: index, number: turn.number, teamNumber: turn.teamNumber, champion: action.champion, position: action.position });
    }
  });
  return picks;
}

export function bansOf(draft: ProDraft, team: ProTeam): { turn: number; number: number; champion: string }[] {
  const bans: { turn: number; number: number; champion: string }[] = [];
  draft.actions.forEach((action, index) => {
    const turn = PRO_TURNS[index]!;
    if (turn.kind === "ban" && teamOfTurn(draft.setup, turn) === team) bans.push({ turn: index, number: turn.number, champion: action.champion });
  });
  return bans;
}

/** Why the champion cannot be chosen now, or null when it can: nothing is chosen twice, and nothing is chosen after the end. */
export function refusalFor(draft: ProDraft, champion: string): ProRefusal | null {
  if (isComplete(draft)) return { kind: "complete" };
  const use = usageOf(draft, champion);
  return use ? { kind: "taken", champion, use } : null;
}

/** Another pick of the team already holds the lane position. */
function positionHolder(draft: ProDraft, team: ProTeam, position: Position, ignoreTurn?: number): ProPick | undefined {
  return picksOf(draft, team).find((pick) => pick.position === position && pick.turn !== ignoreTurn);
}

/**
 * Plays the next turn: a ban or a pick, by the team whose turn it is. `position` is the lane the picked champion is
 * assigned to (null leaves it open) and must be null for a ban. `atTurn` is the turn the caller thinks it is playing;
 * a different one is an order violation and changes nothing.
 */
export function applyAction(draft: ProDraft, champion: string, position: Position | null, atTurn?: number): ProResult {
  const turn = nextTurn(draft);
  if (!turn) return { ok: false, reason: { kind: "complete" } };
  if (atTurn !== undefined && atTurn !== turn.index) return { ok: false, reason: { kind: "notThisTurn", asked: atTurn, expected: turn.index } };
  const refusal = refusalFor(draft, champion);
  if (refusal) return { ok: false, reason: refusal };
  if (turn.kind === "ban" && position !== null) return { ok: false, reason: { kind: "banHasNoPosition" } };
  if (turn.kind === "pick" && position !== null) {
    const team = teamOfTurn(draft.setup, turn);
    const holder = positionHolder(draft, team, position);
    if (holder) return { ok: false, reason: { kind: "positionTaken", position, champion: holder.champion } };
  }
  return { ok: true, draft: { ...draft, actions: [...draft.actions, { champion, position }] } };
}

/** Takes the last played turn back. Earlier turns can only be reached by taking back everything after them. */
export function undoAction(draft: ProDraft): ProDraft {
  if (draft.actions.length === 0) return draft;
  return { ...draft, actions: draft.actions.slice(0, -1) };
}

/** Assigns (or, with null, frees) the lane position of a made pick; a position held by another pick of the team is refused. */
export function assignPosition(draft: ProDraft, turnIndex: number, position: Position | null): ProResult {
  const turn = PRO_TURNS[turnIndex];
  const action = draft.actions[turnIndex];
  if (!turn || !action || turn.kind !== "pick") return { ok: false, reason: { kind: "notThisTurn", asked: turnIndex, expected: draft.actions.length } };
  if (position !== null) {
    const holder = positionHolder(draft, teamOfTurn(draft.setup, turn), position, turnIndex);
    if (holder) return { ok: false, reason: { kind: "positionTaken", position, champion: holder.champion } };
  }
  const actions = draft.actions.map((entry, index) => (index === turnIndex ? { ...entry, position } : entry));
  return { ok: true, draft: { ...draft, actions } };
}

/** The side can change at any time: it only says which colour a team plays, not who acts when. */
export function changeSide(draft: ProDraft, oursSide: Side): ProDraft {
  return draft.setup.oursSide === oursSide ? draft : { ...draft, setup: { ...draft.setup, oursSide } };
}

/** First or second pick decides who acts in every turn, so changing it starts the draft over. */
export function changeOrder(draft: ProDraft, oursOrder: FirstSecond): ProDraft {
  return draft.setup.oursOrder === oursOrder ? draft : createProDraft({ ...draft.setup, oursOrder });
}

/** One lane of the draft as the two teams' assigned picks show it, and what is still missing before it can be matched. */
export interface ProLane {
  lane: Lane;
  ours: LaneSet;
  theirs: LaneSet;
  /** The positions of the lane that have no assigned pick yet, by team. */
  missing: { team: ProTeam; position: Position }[];
}

export function laneOfDraft(draft: ProDraft, lane: Lane): ProLane {
  const sets: Record<ProTeam, LaneSet> = { ours: {}, theirs: {} };
  const missing: ProLane["missing"] = [];
  for (const team of ["ours", "theirs"] as const) {
    const picks = picksOf(draft, team);
    for (const position of LANE_POSITIONS[lane]) {
      const pick = picks.find((entry) => entry.position === position);
      if (pick) sets[team][position] = pick.champion;
      else missing.push({ team, position });
    }
  }
  return { lane, ours: sets.ours, theirs: sets.theirs, missing };
}

/** Picks that no position was assigned to, by team: the draft is not matched until they are. */
export function unassignedPicks(draft: ProDraft, team: ProTeam): ProPick[] {
  return picksOf(draft, team).filter((pick) => pick.position === null);
}
