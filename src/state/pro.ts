import { CHAMPIONS, matchesQuery } from "../champions/catalog.ts";
import {
  DEFAULT_PRO_SETUP,
  applyAction,
  assignPosition,
  changeOrder,
  changeSide,
  createProDraft,
  nextTurn,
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

export interface ProState {
  draft: ProDraft;
  filter: ProFilter;
  /** The champion previewed for the turn to play; nothing is played until it is confirmed. */
  preview: string | null;
  /** Picks: the lane position the previewed champion would be assigned to; null leaves it open (a flex pick). */
  previewPosition: Position | null;
}

export const DEFAULT_PRO_FILTER: ProFilter = { query: "", position: "all", showExcluded: false };

export function createProState(setup: ProSetup = DEFAULT_PRO_SETUP): ProState {
  return { draft: createProDraft(setup), filter: { ...DEFAULT_PRO_FILTER }, preview: null, previewPosition: null };
}

export type ProAction =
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
  switch (action.type) {
    case "proSetup": {
      let draft = pro.draft;
      if (action.oursSide) draft = changeSide(draft, action.oursSide);
      if (action.oursOrder && action.oursOrder !== draft.setup.oursOrder) {
        // Who acts in every turn follows from it: with turns already played it is only changed when the coach agreed to start over.
        if (draft.actions.length > 0 && !action.confirmRestart) return pro;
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
      if (refusalFor(pro.draft, action.champion)) return pro;
      return { ...pro, preview: action.champion, previewPosition: defaultPosition(pro) };
    }

    case "proPosition":
      return { ...pro, previewPosition: action.position };

    case "proConfirm": {
      if (pro.preview === null) return pro;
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
      return { ...createProState(pro.draft.setup), filter: { ...pro.filter, query: "" } };
  }
}

export type ProTileStatus = "available" | "previewing" | "ourBan" | "theirBan" | "ourPick" | "theirPick" | "complete";

export interface ProTile {
  champion: string;
  status: ProTileStatus;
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
 * The champions the practice chooser lists: all of the catalog (the 39 of the demo), filtered by what was typed and,
 * when asked, by the position they are played in. A filter narrows the list; it never decides who may be picked where.
 * What cannot be chosen (used before, or the draft is over) is listed only when asked for, with its reason.
 */
export function proTiles(pro: ProState, pools: Record<Position, string[]>): ProTile[] {
  const { draft, filter, preview } = pro;
  const tiles: ProTile[] = [];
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
    tiles.push({ champion, status, use, refusal, selectable: refusal === null && preview !== champion, positions, flex: positions.length > 1 });
  }
  return filter.showExcluded ? tiles : tiles.filter((tile) => tile.refusal === null);
}
