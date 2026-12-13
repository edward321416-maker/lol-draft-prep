import { matchesQuery } from "../champions/catalog.ts";
import { exclusionFor, laneOfPosition, pickConflicts, type Exclusion, type PickMap } from "../logic/draft.ts";
import { POSITIONS, type Lane, type Position } from "../model/game-record.ts";
import { previewOf, type AppState } from "./app.ts";

export type TileStatus =
  | "previewing"
  | "candidateA"
  | "candidateB"
  | "confirmed"
  | "available"
  | "ourPick"
  | "theirPick"
  | "ourBan"
  | "theirBan"
  | "banFull";

export interface Tile {
  champion: string;
  status: TileStatus;
  /** Why the champion cannot be chosen; null when it can. */
  exclusion: Exclusion | null;
  /** A click does something: it fills the active candidate, or adds a ban. */
  selectable: boolean;
}

function statusOf(exclusion: Exclusion | null): TileStatus {
  if (!exclusion) return "available";
  switch (exclusion.kind) {
    case "ourPick":
      return "ourPick";
    case "theirPick":
      return "theirPick";
    case "ban":
      return exclusion.team === "ours" ? "ourBan" : "theirBan";
    case "banFull":
      return "banFull";
    case "otherCandidate":
      return exclusion.slot === 0 ? "candidateA" : "candidateB";
  }
}

/**
 * The champions the chooser lists, each with what it is right now and, when it cannot be chosen, why.
 * Pick mode lists the slot's position and the click fills the active candidate; ban modes list one position or everyone.
 * The two candidates and the confirmed pick are always listed; the champions that cannot be chosen only when the coach
 * asks for them; the search matches English and Korean names.
 */
export function chooserTiles(state: AppState, theirPicks: PickMap, pools: Record<Position, string[]>): Tile[] {
  const { draft } = state;
  const { filter, slot } = draft;
  const lane: Lane | null = laneOfPosition(slot);
  const laneState = lane ? state.lanes[lane] : null;
  const candidates = laneState ? ([laneState.slots[0][slot], laneState.slots[1][slot]] as const) : ([undefined, undefined] as const);
  const active = laneState?.active ?? 0;
  const otherSlot = active === 0 ? 1 : 0;

  let names: string[];
  if (filter.mode === "pick") names = pools[slot];
  else if (filter.banPosition !== "all") names = pools[filter.banPosition];
  else names = [...new Set(POSITIONS.flatMap((position) => pools[position]))].sort((a, b) => a.localeCompare(b));

  const tiles: Tile[] = [];
  for (const champion of names) {
    if (!matchesQuery(champion, filter.query)) continue;
    if (filter.mode === "pick") {
      const exclusion = exclusionFor(champion, draft, theirPicks, {
        mode: "pick",
        slot,
        otherCandidate: lane ? { slot: otherSlot, champion: candidates[otherSlot] } : undefined,
      });
      let status = statusOf(exclusion);
      let selectable = exclusion === null;
      // The lane slots preview through their active candidate, the jungle slot through its own preview.
      const previewed = lane ? candidates[active] === champion : previewOf(state, slot) === champion;
      if (!exclusion) {
        if (draft.picks[slot] === champion) {
          status = "confirmed";
          selectable = !previewed;
        } else if (previewed) {
          status = lane ? (active === 0 ? "candidateA" : "candidateB") : "previewing";
          selectable = false;
        }
      }
      tiles.push({ champion, status, exclusion, selectable });
    } else {
      const exclusion = exclusionFor(champion, draft, theirPicks, { mode: filter.mode });
      tiles.push({ champion, status: statusOf(exclusion), exclusion, selectable: exclusion === null });
    }
  }

  const shown = tiles.filter(
    (tile) =>
      filter.showExcluded ||
      tile.selectable ||
      tile.status === "candidateA" ||
      tile.status === "candidateB" ||
      tile.status === "previewing" ||
      tile.status === "confirmed",
  );
  const rank = (tile: Tile) =>
    tile.status === "candidateA" || tile.status === "previewing" ? 0 : tile.status === "candidateB" ? 1 : tile.status === "confirmed" ? 2 : 3;
  return shown.map((tile, index) => ({ tile, index })).sort((a, b) => rank(a.tile) - rank(b.tile) || a.index - b.index).map(({ tile }) => tile);
}

export type SlotStatus = "confirmed" | "reviewing" | "empty" | "baseline" | "conflict";

export interface SlotRow {
  position: Position;
  /** What the row shows: the confirmed pick, else (our reviewed slot) the previewed champion, else the baseline pick. */
  champion: string | undefined;
  status: SlotStatus;
  /** Our confirmed pick in this slot, even while another champion is previewed there. */
  confirmed: string | undefined;
  /** 1-based place among our confirmed picks. */
  order: number | undefined;
}

/** The five rows of each team: ours from the draft and the slot under review, theirs from the baseline picks. */
export function slotRows(state: AppState, theirPicks: PickMap): { ours: SlotRow[]; theirs: SlotRow[] } {
  const { draft } = state;
  const conflicts = pickConflicts(draft, theirPicks);
  const ours: SlotRow[] = POSITIONS.map((position) => {
    const confirmed = draft.picks[position];
    const order = confirmed ? draft.order.indexOf(position) + 1 : undefined;
    if (position === draft.slot) {
      const preview = previewOf(state, position);
      if (preview && preview !== confirmed) return { position, champion: preview, status: "reviewing", confirmed, order };
    }
    if (confirmed) return { position, champion: confirmed, status: conflicts.includes(position) ? "conflict" : "confirmed", confirmed, order };
    return { position, champion: undefined, status: "empty", confirmed, order };
  });
  const theirs: SlotRow[] = POSITIONS.map((position) => ({
    position,
    champion: theirPicks[position],
    status: theirPicks[position] ? "baseline" : "empty",
    confirmed: undefined,
    order: undefined,
  }));
  return { ours, theirs };
}
