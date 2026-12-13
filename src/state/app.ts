import {
  championPool,
  expectedOpponentSet,
  popularChampions,
  holdPosition,
  setFixedChampion,
  suggestCandidates,
  swapCandidate,
  type LaneCandidates,
} from "../logic/candidates.ts";
import { sameSet } from "../logic/matching.ts";
import { defaultPatchRange, listPatches, normalizeRange, type PatchRange } from "../logic/patch.ts";
import { defaultOpponent, listTeams } from "../logic/teams.ts";
import { resolveSceneIndex, type DraftMemo } from "../memo/memo.ts";
import {
  DEFAULT_WINDOW_SECONDS,
  LANE_POSITIONS,
  LANES,
  type GameRecord,
  type Lane,
  type Position,
  type WindowSeconds,
} from "../model/game-record.ts";

export interface LaneState extends LaneCandidates {
  /** Which candidate the lane summary and the evidence follow. */
  active: 0 | 1;
  /** Still the app's own starting candidates: the coach has not changed them, so a new range may re-suggest them. */
  suggested: boolean;
}

/** The game and scene the coach opened. `null` means "the default one for the current list". */
export interface EvidenceSelection {
  gameId: string | null;
  eventIndex: number | null;
}

export interface AppState {
  opponentId: string;
  range: PatchRange;
  /** The window of game clock in which the opponent jungler's visits and fights are counted (10 or 8 minutes). */
  window: WindowSeconds;
  lane: Lane;
  lanes: Record<Lane, LaneState>;
  evidence: EvidenceSelection;
}

export type Action =
  | { type: "setOpponent"; opponentId: string }
  | { type: "setRange"; moved: "from" | "to"; patch: string }
  | { type: "setWindow"; window: WindowSeconds }
  | { type: "selectLane"; lane: Lane }
  /** `lane` defaults to the selected lane; naming another lane also selects it. */
  | { type: "setActive"; slot: 0 | 1; lane?: Lane }
  | { type: "setCandidate"; slot: 0 | 1; champion: string; lane?: Lane }
  | { type: "setFixedChampion"; champion: string }
  | { type: "setFixedPosition"; position: Position }
  | { type: "selectGame"; gameId: string }
  | { type: "selectScene"; gameId: string; eventIndex: number }
  | { type: "restoreMemo"; memo: DraftMemo };

/** Lanes the coach has not touched follow the opponent and the patch range; edited lanes stay as they are. */
function resuggest(
  games: readonly GameRecord[],
  lanes: Record<Lane, LaneState>,
  opponentId: string,
  range: PatchRange,
): Record<Lane, LaneState> {
  const next = { ...lanes };
  for (const lane of LANES) {
    if (lanes[lane].suggested) next[lane] = suggestLane(games, opponentId, lane, range);
  }
  return next;
}

const NO_EVIDENCE: EvidenceSelection = { gameId: null, eventIndex: null };

const poolCache = new WeakMap<readonly GameRecord[], Record<Position, string[]>>();

function championPools(games: readonly GameRecord[]): Record<Position, string[]> {
  const cached = poolCache.get(games);
  if (cached) return cached;
  const pools = {
    top: championPool(games, "top"),
    jungle: championPool(games, "jungle"),
    mid: championPool(games, "mid"),
    adc: championPool(games, "adc"),
    support: championPool(games, "support"),
  };
  poolCache.set(games, pools);
  return pools;
}

function suggestLane(
  games: readonly GameRecord[],
  opponentId: string,
  lane: Lane,
  range: PatchRange,
): LaneState {
  const theirs = expectedOpponentSet(games, opponentId, lane, range)?.set ?? null;
  // Empty slots are filled with what is played most in the range, not with the alphabet.
  const pools = championPools(games);
  const fillers: Partial<Record<Position, string[]>> = {};
  for (const position of LANE_POSITIONS[lane]) {
    fillers[position] = popularChampions(games, position, range, pools[position]);
  }
  return {
    ...suggestCandidates(games, opponentId, lane, theirs, range, fillers),
    active: 0,
    suggested: true,
  };
}

function suggestAll(
  games: readonly GameRecord[],
  opponentId: string,
  range: PatchRange,
): Record<Lane, LaneState> {
  const lanes = {} as Record<Lane, LaneState>;
  for (const lane of LANES) lanes[lane] = suggestLane(games, opponentId, lane, range);
  return lanes;
}

export function createInitialState(games: readonly GameRecord[]): AppState {
  const opponent = defaultOpponent(listTeams(games), games);
  const range = defaultPatchRange(listPatches(games));
  const opponentId = opponent?.id ?? "";
  return {
    opponentId,
    range,
    window: DEFAULT_WINDOW_SECONDS,
    lane: "bot",
    lanes: suggestAll(games, opponentId, range),
    evidence: NO_EVIDENCE,
  };
}

/**
 * Puts a remembered champion set back into a lane. If it is already one of the two candidates that
 * candidate becomes active; otherwise it replaces the active one. In the bot lane both candidates
 * keep sharing the held champion.
 */
function applyCandidateSet(
  state: LaneState,
  lane: Lane,
  set: DraftMemo["ours"],
  fixed: Position | null,
): LaneState {
  const held = lane === "bot" ? (fixed ?? state.fixed) : undefined;
  let slots = [...state.slots] as LaneState["slots"];
  let active = state.active;
  const existing = slots.findIndex((slot) => sameSet(lane, slot, set));
  if (existing >= 0) active = existing as 0 | 1;
  else slots[active] = { ...set };
  if (held) {
    const heldChampion = slots[active][held];
    if (heldChampion) {
      slots = slots.map((slot) => ({ ...slot, [held]: heldChampion })) as LaneState["slots"];
    }
  }
  return { slots, active, suggested: false, ...(held ? { fixed: held } : {}) };
}

export function createReducer(games: readonly GameRecord[]) {
  return function reduce(state: AppState, action: Action): AppState {
    switch (action.type) {
      case "setOpponent":
        return {
          ...state,
          opponentId: action.opponentId,
          lanes: suggestAll(games, action.opponentId, state.range),
          evidence: NO_EVIDENCE,
        };

      case "setRange": {
        const range = normalizeRange({ ...state.range, [action.moved]: action.patch }, action.moved);
        return { ...state, range, lanes: resuggest(games, state.lanes, state.opponentId, range), evidence: NO_EVIDENCE };
      }

      case "setWindow":
        // The scenes and the judged games depend on the window, so the opened game falls back to the default one.
        return { ...state, window: action.window, evidence: NO_EVIDENCE };

      case "selectLane":
        return { ...state, lane: action.lane, evidence: NO_EVIDENCE };

      case "setActive": {
        const lane = action.lane ?? state.lane;
        return {
          ...state,
          lane,
          lanes: { ...state.lanes, [lane]: { ...state.lanes[lane], active: action.slot } },
          evidence: NO_EVIDENCE,
        };
      }

      case "setCandidate": {
        const lane = action.lane ?? state.lane;
        const current = state.lanes[lane];
        const slots = [...current.slots] as LaneState["slots"];
        slots[action.slot] = swapCandidate(slots[action.slot], lane, current.fixed, action.champion);
        return {
          ...state,
          lane,
          lanes: { ...state.lanes, [lane]: { ...current, slots, active: action.slot, suggested: false } },
          evidence: NO_EVIDENCE,
        };
      }

      case "setFixedChampion": {
        const current = state.lanes.bot;
        return {
          ...state,
          lane: "bot",
          lanes: {
            ...state.lanes,
            bot: { ...setFixedChampion(current, action.champion), active: current.active, suggested: false },
          },
          evidence: NO_EVIDENCE,
        };
      }

      case "setFixedPosition": {
        const current = state.lanes.bot;
        const moving = LANE_POSITIONS.bot.find((position) => position !== action.position)!;
        const next = holdPosition(current, current.active, action.position, championPool(games, moving));
        return {
          ...state,
          lane: "bot",
          lanes: { ...state.lanes, bot: { ...next, active: current.active, suggested: false } },
          evidence: NO_EVIDENCE,
        };
      }

      case "selectGame":
        return { ...state, evidence: { gameId: action.gameId, eventIndex: null } };

      case "selectScene":
        return { ...state, evidence: { gameId: action.gameId, eventIndex: action.eventIndex } };

      case "restoreMemo": {
        const { memo } = action;
        const game = memo.evidence ? games.find((g) => g.gameId === memo.evidence?.gameId) : undefined;
        const eventIndex = game && memo.evidence ? resolveSceneIndex(game, memo.lane, memo.evidence) : null;
        // A memo for another opponent starts the other lanes from that opponent's usual candidates;
        // untouched lanes follow the memo's patch range.
        const lanes =
          memo.opponent.id === state.opponentId
            ? resuggest(games, state.lanes, memo.opponent.id, memo.range)
            : suggestAll(games, memo.opponent.id, memo.range);
        return {
          opponentId: memo.opponent.id,
          range: memo.range,
          // Memos from before the window choice were all made on the first 8 minutes.
          window: memo.window ?? 480,
          lane: memo.lane,
          lanes: {
            ...lanes,
            [memo.lane]: applyCandidateSet(lanes[memo.lane], memo.lane, memo.ours, memo.fixed),
          },
          evidence: { gameId: memo.evidence?.gameId ?? null, eventIndex },
        };
      }
    }
  };
}
