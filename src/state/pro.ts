import { CHAMPIONS, findChampion, matchesQuery } from "../champions/catalog.ts";
import {
  DEFAULT_PRO_SETUP,
  applyAction,
  assignPosition,
  changeOrder,
  changeSide,
  createProDraft,
  nextTurn,
  isComplete,
  bansOf,
  type ProTeam,
  picksOf,
  refusalFor,
  teamOfTurn,
  undoAction,
  usageOf,
  type FirstSecond,
  type ProDraft,
  type ProRefusal,
  type ProSetup,
  type ProUse,
} from "../logic/proDraft.ts";
import { POSITIONS, type Position, type Side } from "../model/game-record.ts";

/**
 * The state of the pro-order practice board. It is kept apart from the free review's draft: the practice starts empty,
 * never takes over the free review's picks and bans, and neither mode changes the other. Both live as long as the page.
 */
export interface ProFilter {
  /** What the coach typed, matched against English and Korean names. */
  query: string;
  /** Which position's champions to list: a search filter only, any champion can still be chosen for any turn. */
  position: Position | "all";
  /** Also list the champions that cannot be chosen, each with its reason. */
  showExcluded: boolean;
}

export type SeriesLength = 1 | 3 | 5;

export interface ProState {
  format: SeriesLength;
  /** Only completed, explicitly advanced games. The live draft stays intact while reading history. */
  history: readonly ProDraft[];
  review: number | null;
  draft: ProDraft;
  filter: ProFilter;
  /** The champion previewed for the turn to play; nothing is played until it is confirmed. */
  preview: string | null;
  /** Picks: the lane position the previewed champion would be assigned to; null leaves it open (a flex pick). */
  previewPosition: Position | null;
}

export const DEFAULT_PRO_FILTER: ProFilter = { query: "", position: "all", showExcluded: false };

export function createProState(setup: ProSetup = DEFAULT_PRO_SETUP): ProState {
  return { format: 1, history: [], review: null, draft: createProDraft(setup), filter: { ...DEFAULT_PRO_FILTER }, preview: null, previewPosition: null };
}

export function displayDraft(pro: ProState): ProDraft {
  return pro.review === null ? pro.draft : pro.history[pro.review]!;
}

export interface LockedPick { game: number; team: ProTeam }

export function lockedPicks(pro: ProState) {
  const locks = new Map<string, LockedPick>();
  // When reviewing game N, show the pool as it stood in that game.
  for (const [index, game] of pro.history.slice(0, pro.review ?? pro.history.length).entries()) {
    for (const team of ["ours", "theirs"] as const) {
      for (const pick of picksOf(game, team)) locks.set(pick.champion, { game: index + 1, team });
    }
  }
  return locks;
}

export function practiceCounts(pro: ProState) {
  const draft = displayDraft(pro);
  const excluded = lockedPicks(pro).size;
  const bans = bansOf(draft, "ours").length + bansOf(draft, "theirs").length;
  const picks = draft.actions.length - bans;
  return { excluded, bans, picks, remaining: CHAMPIONS.length - excluded - bans - picks };
}

export type ProAction =
  | { type: "proSeries"; format: SeriesLength; confirmed?: boolean }
  | { type: "proNext" }
  | { type: "proReview"; index: number | null }
  | { type: "proSetup"; oursSide?: Side; oursOrder?: FirstSecond; confirmRestart?: boolean }
  | { type: "proFilter"; filter: Partial<ProFilter> }
  | { type: "proPreview"; champion: string | null }
  | { type: "proPosition"; position: Position | null }
  | { type: "proConfirm" }
  | { type: "proUndo" }
  | { type: "proAssign"; turn: number; position: Position | null }
  | { type: "proReset" };

/** The lane position a pick is assigned to when the coach has not chosen one: the position filter, if our team has it free. */
function defaultPosition(pro: ProState): Position | null {
  const turn = nextTurn(pro.draft);
  if (!turn || turn.kind !== "pick" || pro.filter.position === "all") return null;
  const team = teamOfTurn(pro.draft.setup, turn);
  const held = picksOf(pro.draft, team).some((pick) => pick.position === pro.filter.position);
  return held ? null : pro.filter.position;
}

export function reducePro(pro: ProState, action: ProAction): ProState {
  if (action.type === "proReview") {
    if (action.index !== null && !pro.history[action.index]) return pro;
    return { ...pro, review: action.index };
  }
  if (pro.review !== null) return pro;
  switch (action.type) {
    case "proSeries":
      if (!action.confirmed && (pro.history.length || pro.draft.actions.length || pro.preview)) return pro;
      return { ...createProState(pro.draft.setup), format: action.format };
    case "proNext":
      if (!isComplete(pro.draft) || pro.history.length + 1 >= pro.format) return pro;
      return { ...createProState(pro.draft.setup), format: pro.format, history: [...pro.history, pro.draft] };

    case "proSetup": {
      let draft = pro.draft;
      if (action.oursSide) draft = changeSide(draft, action.oursSide);
      if (action.oursOrder && action.oursOrder !== draft.setup.oursOrder) {
        // Who acts in every turn follows from it: with turns already played it is only changed when the coach agreed to start over.
        if ((draft.actions.length > 0 || pro.preview) && !action.confirmRestart) return pro;
        draft = changeOrder(draft, action.oursOrder);
        return { ...pro, draft, preview: null, previewPosition: null };
      }
      return draft === pro.draft ? pro : { ...pro, draft };
    }

    case "proFilter": {
      const filter = { ...pro.filter, ...action.filter };
      const next = { ...pro, filter };
      // The lane of a previewed pick follows the position filter until the coach sets it.
      return pro.preview !== null && action.filter.position !== undefined && pro.previewPosition === defaultPosition(pro)
        ? { ...next, previewPosition: defaultPosition(next) }
        : next;
    }

    case "proPreview": {
      if (action.champion === null) return { ...pro, preview: null, previewPosition: null };
      const champion = findChampion(action.champion)?.en;
      if (!champion || lockedPicks(pro).has(champion) || refusalFor(pro.draft, champion)) return pro;
      return { ...pro, preview: champion, previewPosition: defaultPosition(pro) };
    }

    case "proPosition":
      return { ...pro, previewPosition: action.position };

    case "proConfirm": {
      if (!pro.preview || findChampion(pro.preview)?.en !== pro.preview || lockedPicks(pro).has(pro.preview)) return pro;
      const turn = nextTurn(pro.draft);
      if (!turn) return pro;
      const result = applyAction(pro.draft, pro.preview, turn.kind === "pick" ? pro.previewPosition : null, turn.index);
      if (!result.ok) return pro;
      return { ...pro, draft: result.draft, preview: null, previewPosition: null };
    }

    case "proUndo": {
      const draft = undoAction(pro.draft);
      return draft === pro.draft ? pro : { ...pro, draft, preview: null, previewPosition: null };
    }

    case "proAssign": {
      const result = assignPosition(pro.draft, action.turn, action.position);
      return result.ok ? { ...pro, draft: result.draft } : pro;
    }

    case "proReset":
      return { ...createProState(pro.draft.setup), format: pro.format, history: pro.history, filter: { ...pro.filter, query: "" } };
  }
}

export type ProTileStatus = "available" | "previewing" | "ourBan" | "theirBan" | "ourPick" | "theirPick" | "complete";

export interface ProTile {
  champion: string;
  status: ProTileStatus;
  lock?: LockedPick;
  /** Where the champion was used, when it was. */
  use: ProUse | null;
  /** Why it cannot be chosen now; null when it can. */
  refusal: ProRefusal | null;
  selectable: boolean;
  /** The positions the champion is played in, from the games. Empty when no game has it. */
  positions: Position[];
  /** Played in more than one position in the games: a flex pick. */
  flex: boolean;
}

export const positionsOfChampion = (pools: Record<Position, string[]>, champion: string): Position[] =>
  POSITIONS.filter((position) => pools[position].includes(champion));

/**
 * The champions the practice chooser lists: the full Data Dragon catalog, filtered by what was typed and,
 * when asked, by the position they are played in. A filter narrows the list; it never decides who may be picked where.
 * What cannot be chosen (used before, or the draft is over) is listed on search or request, with its reason.
 */
export function proTiles(pro: ProState, pools: Record<Position, string[]>): ProTile[] {
  const { draft, filter, preview } = pro;
  const tiles: ProTile[] = [];
  const locks = lockedPicks(pro);
  for (const { en: champion } of CHAMPIONS) {
    if (!matchesQuery(champion, filter.query)) continue;
    const positions = positionsOfChampion(pools, champion);
    if (filter.position !== "all" && !positions.includes(filter.position)) continue;
    const refusal = refusalFor(draft, champion);
    const use = usageOf(draft, champion);
    let status: ProTileStatus = "available";
    if (refusal?.kind === "complete") status = "complete";
    else if (use) status = use.kind === "ban" ? (use.team === "ours" ? "ourBan" : "theirBan") : use.team === "ours" ? "ourPick" : "theirPick";
    else if (preview === champion) status = "previewing";
    const lock = locks.get(champion);
    tiles.push({ champion, status, use, refusal, lock, selectable: !lock && refusal === null && preview !== champion, positions, flex: positions.length > 1 });
  }
  return filter.showExcluded || filter.query.trim() ? tiles : tiles.filter((tile) => !tile.lock && tile.refusal === null);
}
