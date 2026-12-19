import {
  championPool,
  expectedOpponentSet,
  popularChampions,
  holdPosition,
  setFixedChampion,
  suggestCandidates,
  swapCandidate,
  usualChampion,
  type LaneCandidates,
} from "../logic/candidates.ts";
import {
  addBan,
  clearPick,
  confirmPick,
  createDraft,
  laneOfPosition,
  removeBan,
  slotForLane,
  undo,
  type ChooserFilter,
  type DraftState,
  type PickMap,
  type TeamKey,
} from "../logic/draft.ts";
import { isCompleteSet, sameSet } from "../logic/matching.ts";
import { laneOfDraft } from "../logic/proDraft.ts";
import { defaultPatchRange, listPatches, normalizeRange, type PatchRange } from "../logic/patch.ts";
import { defaultOpponent, listTeams } from "../logic/teams.ts";
import { resolveSceneIndex, type DraftMemo } from "../memo/memo.ts";
import {
  DEFAULT_WINDOW_SECONDS,
  LANE_POSITIONS,
  LANES,
  type GameRecord,
  type Lane,
  type LaneSet,
  type Position,
  type WindowSeconds,
} from "../model/game-record.ts";
import { createProState, displayDraft, reducePro, type ProAction, type ProState } from "./pro.ts";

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

/** The three screens: the lane comparison (where the app opens), the ban-pick board, and the match scene. */
export type Screen = "lanes" | "board" | "scene";

/** The board has two ways to work: the free review of one slot at a time, and the pro-order practice of all twenty turns. */
export type BoardMode = "free" | "pro";

/**
 * A combination the coach set up in the pro-order practice and opened in the match scene: the champions of both sides in
 * one lane. While it is set, the scene shows the games with exactly this matchup, not the opponent's usual pick.
 */
export interface SceneCombo {
  game?: number;
  lane: Lane;
  ours: LaneSet;
  theirs: LaneSet;
}

export interface AppState {
  /** The screen on show. Everything below is kept while the coach moves between screens. */
  screen: Screen;
  /** Where "back" leads from the match scene: the screen it was opened from. */
  sceneFrom: Exclude<Screen, "scene">;
  /** The mock draft of one set: confirmed picks, bans, the slot under review and the chooser's filter. */
  draft: DraftState;
  opponentId: string;
  range: PatchRange;
  /** The window of game clock in which the opponent jungler's visits and fights are counted (10 or 8 minutes). */
  window: WindowSeconds;
  lane: Lane;
  lanes: Record<Lane, LaneState>;
  evidence: EvidenceSelection;
  /** Which way the board works. Both ways keep their own state while the coach moves between them and between screens. */
  boardMode: BoardMode;
  /** The pro-order practice: starts empty and never takes over what the free review holds. */
  pro: ProState;
  otherPractices: ReadonlyMap<string, ProState>;
  /** Set while the match scene shows a practice combination instead of the free review's candidate. */
  sceneCombo: SceneCombo | null;
}

export type Action =
  | { type: "goto"; screen: Screen }
  /** From a lane column: open the board on that lane's slot, keeping the lane and its two candidates. */
  | { type: "openBoard"; lane: Lane }
  /** Open the match scene of the selected lane (or of the named lane, which then becomes the selected one). */
  | { type: "openScene"; lane?: Lane }
  | { type: "selectSlot"; position: Position }
  | { type: "chooser"; filter: Partial<ChooserFilter> }
  | { type: "setJunglePreview"; champion: string | null }
  | { type: "confirmPick" }
  | { type: "clearPick"; position: Position }
  | { type: "addBan"; team: TeamKey; champion: string }
  | { type: "removeBan"; team: TeamKey; champion: string }
  | { type: "undoDraft" }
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
  | { type: "restoreMemo"; memo: DraftMemo }
  | { type: "boardMode"; mode: BoardMode }
  /** From the practice: open the match scene on the games with exactly this lane's two sets (a full lane on both teams). */
  | { type: "openComboScene"; lane: Lane }
  /** Back from a practice combination to the free review's candidate of the lane. */
  | { type: "closeCombo" }
  | ProAction;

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
  const lanes = suggestAll(games, opponentId, range);
  return {
    screen: "lanes",
    sceneFrom: "lanes",
    draft: createDraft(slotForLane("bot", lanes.bot.fixed)),
    opponentId,
    range,
    window: DEFAULT_WINDOW_SECONDS,
    lane: "bot",
    lanes,
    evidence: NO_EVIDENCE,
    boardMode: "free",
    pro: createProState(),
    otherPractices: new Map(),
    sceneCombo: null,
  };
}

/**
 * The opponent's picks as the lane comparison sees them: its usual pick in each lane and its usual jungler.
 * The board shows these as the opponent's side, so the two screens always agree on who the candidates play against.
 */
export function theirPicks(games: readonly GameRecord[], opponentId: string, range: PatchRange): PickMap {
  const picks: PickMap = {};
  for (const lane of LANES) {
    const set = expectedOpponentSet(games, opponentId, lane, range)?.set;
    if (set) for (const position of LANE_POSITIONS[lane]) if (set[position]) picks[position] = set[position];
  }
  const jungle = usualChampion(games, opponentId, "jungle", range);
  if (jungle) picks.jungle = jungle;
  return picks;
}

/** The champion previewed in a slot: the lane's active candidate, or the jungle preview. Not yet a pick. */
export function previewOf(state: AppState, position: Position): string | undefined {
  const lane = laneOfPosition(position);
  if (!lane) return state.draft.junglePreview ?? undefined;
  const laneState = state.lanes[lane];
  return laneState.slots[laneState.active][position];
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

/**
 * The board reviews the bot lane in one position at a time, so the other position is the one the lane holds fixed. When
 * the other position is already confirmed on the board, its champion is the held one. Top, mid and the jungle need nothing.
 */
function alignHold(games: readonly GameRecord[], state: AppState): AppState {
  const slot = state.draft.slot;
  if (slot !== "adc" && slot !== "support") return state;
  const partner: Position = slot === "adc" ? "support" : "adc";
  let bot = state.lanes.bot;
  if (bot.fixed !== partner) {
    const next = holdPosition(bot, bot.active, partner, championPool(games, slot));
    bot = { ...next, active: bot.active, suggested: false };
  }
  const confirmed = state.draft.picks[partner];
  if (confirmed && bot.slots[bot.active][partner] !== confirmed) {
    bot = { ...setFixedChampion(bot, confirmed), active: bot.active, suggested: false };
  }
  return bot === state.lanes.bot ? state : { ...state, lanes: { ...state.lanes, bot } };
}

/** Moves the slot under review (and, for a lane slot, the selected lane); a lane change closes the opened scene. */
function withSlot(games: readonly GameRecord[], state: AppState, position: Position): AppState {
  const lane = laneOfPosition(position) ?? state.lane;
  const moved: AppState = {
    ...state,
    lane,
    evidence: lane === state.lane ? state.evidence : NO_EVIDENCE,
    draft: { ...state.draft, slot: position, filter: { ...state.draft.filter, mode: "pick" } },
  };
  return alignHold(games, moved);
}

function practiceFor(state: AppState, opponentId: string) {
  if (opponentId === state.opponentId) return {};
  const otherPractices = new Map(state.otherPractices);
  otherPractices.set(state.opponentId, state.pro);
  const pro = otherPractices.get(opponentId) ?? createProState();
  otherPractices.delete(opponentId);
  return { pro, otherPractices };
}

export function createReducer(games: readonly GameRecord[]) {
  return function reduce(state: AppState, action: Action): AppState {
    switch (action.type) {
      case "goto": {
        if (action.screen === state.screen) return state;
        const sceneFrom = action.screen === "scene" && state.screen !== "scene" ? state.screen : state.sceneFrom;
        const next: AppState = { ...state, screen: action.screen, sceneFrom };
        return action.screen === "board" ? alignHold(games, next) : next;
      }

      case "openBoard": {
        const slot = slotForLane(action.lane, state.lanes[action.lane].fixed);
        return { ...withSlot(games, state, slot), screen: "board" };
      }

      case "openScene": {
        const lane = action.lane ?? state.lane;
        const slot = action.lane ? slotForLane(lane, state.lanes[lane].fixed) : state.draft.slot;
        const next = action.lane ? withSlot(games, state, slot) : state;
        const sceneFrom = state.screen !== "scene" ? state.screen : state.sceneFrom;
        // A practice combination is left behind: this opens the free review's candidate.
        return { ...next, screen: "scene", sceneFrom, sceneCombo: null, evidence: state.sceneCombo ? NO_EVIDENCE : next.evidence };
      }

      case "selectSlot":
        return withSlot(games, state, action.position);

      case "chooser":
        return { ...state, draft: { ...state.draft, filter: { ...state.draft.filter, ...action.filter } } };

      case "setJunglePreview":
        return { ...state, draft: { ...state.draft, junglePreview: action.champion } };

      case "confirmPick": {
        const champion = previewOf(state, state.draft.slot);
        if (!champion) return state;
        const draft = confirmPick(state.draft, state.draft.slot, champion, theirPicks(games, state.opponentId, state.range));
        return draft === state.draft ? state : { ...state, draft };
      }

      case "clearPick":
        return { ...state, draft: clearPick(state.draft, action.position) };

      case "addBan":
        return {
          ...state,
          draft: addBan(state.draft, action.team, action.champion, theirPicks(games, state.opponentId, state.range)),
        };

      case "removeBan":
        return { ...state, draft: removeBan(state.draft, action.team, action.champion) };

      case "undoDraft":
        return { ...state, draft: undo(state.draft) };

      case "setOpponent":
        return {
          ...state,
          ...practiceFor(state, action.opponentId),
          sceneCombo: null,
          opponentId: action.opponentId,
          lanes: suggestAll(games, action.opponentId, state.range),
          evidence: NO_EVIDENCE,
          // A draft is prepared against one opponent: another opponent starts a fresh one, on the same slot.
          draft: createDraft(state.draft.slot),
        };

      case "setRange": {
        const range = normalizeRange({ ...state.range, [action.moved]: action.patch }, action.moved);
        return { ...state, range, lanes: resuggest(games, state.lanes, state.opponentId, range), evidence: NO_EVIDENCE };
      }

      case "setWindow":
        // The scenes and the judged games depend on the window, so the opened game falls back to the default one.
        return { ...state, window: action.window, evidence: NO_EVIDENCE };

      case "selectLane":
        return {
          ...state,
          lane: action.lane,
          sceneCombo: null,
          evidence: NO_EVIDENCE,
          draft: { ...state.draft, slot: slotForLane(action.lane, state.lanes[action.lane].fixed) },
        };

      case "setActive": {
        const lane = action.lane ?? state.lane;
        return {
          ...state,
          lane,
          lanes: { ...state.lanes, [lane]: { ...state.lanes[lane], active: action.slot } },
          sceneCombo: null,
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
          sceneCombo: null,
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
          sceneCombo: null,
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
          sceneCombo: null,
          evidence: NO_EVIDENCE,
          draft: { ...state.draft, slot: slotForLane("bot", action.position) },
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
        const restoredLane = applyCandidateSet(lanes[memo.lane], memo.lane, memo.ours, memo.fixed);
        // A memo made against champions other than the opponent's usual pick (a practice combination) reopens on those.
        const baseline = expectedOpponentSet(games, memo.opponent.id, memo.lane, memo.range)?.set ?? null;
        const combo: SceneCombo | null =
          isCompleteSet(memo.lane, memo.theirs) && !(baseline && sameSet(memo.lane, memo.theirs, baseline))
            ? { lane: memo.lane, ours: memo.ours, theirs: memo.theirs }
            : null;
        return {
          ...state,
          // A memo belongs to its evidence game, so it reopens on the match scene; "back" leads where it was opened from.
          screen: "scene",
          sceneFrom: state.screen === "scene" ? state.sceneFrom : state.screen,
          // The picks and bans on the board are not part of a memo and stay as they are; only the slot follows its lane.
          draft: { ...state.draft, slot: slotForLane(memo.lane, restoredLane.fixed) },
          ...practiceFor(state, memo.opponent.id),
          opponentId: memo.opponent.id,
          range: memo.range,
          // Memos from before the window choice were all made on the first 8 minutes.
          window: memo.window ?? 480,
          lane: memo.lane,
          lanes: { ...lanes, [memo.lane]: restoredLane },
          evidence: { gameId: memo.evidence?.gameId ?? null, eventIndex },
          sceneCombo: combo,
        };
      }

      case "boardMode":
        return action.mode === state.boardMode ? state : { ...state, boardMode: action.mode };

      case "openComboScene": {
        const combo = laneOfDraft(displayDraft(state.pro), action.lane);
        // Only a full lane on both teams is matched: anything less would be someone else's matchup shown as this one.
        if (combo.missing.length > 0) return state;
        return {
          ...state,
          screen: "scene",
          sceneFrom: state.screen === "scene" ? state.sceneFrom : state.screen,
          sceneCombo: { ...(state.pro.format > 1 && { game: (state.pro.review ?? state.pro.history.length) + 1 }), lane: action.lane, ours: combo.ours, theirs: combo.theirs },
          evidence: NO_EVIDENCE,
        };
      }

      case "closeCombo":
        return state.sceneCombo ? { ...state, sceneCombo: null, evidence: NO_EVIDENCE } : state;

      case "proSeries":
      case "proNext":
      case "proReview":
      case "proSetup":
      case "proFilter":
      case "proPreview":
      case "proPosition":
      case "proConfirm":
      case "proUndo":
      case "proAssign":
      case "proReset": {
        const pro = reducePro(state.pro, action);
        if (pro === state.pro) return state;
        if (state.sceneCombo && displayDraft(pro) !== displayDraft(state.pro)) {
          return { ...state, pro, sceneCombo: null, evidence: NO_EVIDENCE };
        }
        return { ...state, pro };
      }
    }
  };
}
