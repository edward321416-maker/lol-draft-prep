import { useRef, type Dispatch } from "react";
import { useChampionName, useI18n } from "../i18n";
import type { Messages } from "../i18n/en";
import { laneOfPosition, type Exclusion, type PickMap } from "../logic/draft";
import { POSITIONS, type Position } from "../model/game-record";
import { previewOf, type Action, type AppState } from "../state/app";
import { chooserTiles, type Tile, type TileStatus } from "../state/board";
import { Face } from "./Face";

/** The one-sentence reason a champion cannot be chosen. */
export function exclusionText(t: Messages, exclusion: Exclusion): string {
  const reason = t.chooser.reason;
  switch (exclusion.kind) {
    case "ourPick":
      return reason.ourPick(t.position[exclusion.position]);
    case "theirPick":
      return reason.theirPick(t.position[exclusion.position]);
    case "ban":
      return reason.ban(exclusion.team === "ours" ? t.chooser.teamOurs : t.chooser.teamTheirs);
    case "otherCandidate":
      return reason.otherCandidate(t.candidates.slot[exclusion.slot]);
    case "banFull":
      return reason.banFull(exclusion.team === "ours" ? t.chooser.teamOursBan : t.chooser.teamTheirsBan);
  }
}

const TILE_LABEL: Record<TileStatus, keyof Messages["chooser"]["tile"] | "previewing"> = {
  previewing: "previewing",
  candidateA: "candidateA",
  candidateB: "candidateB",
  confirmed: "confirmed",
  available: "available",
  ourPick: "ourPick",
  theirPick: "theirPick",
  ourBan: "ourBan",
  theirBan: "theirBan",
  banFull: "banFull",
};

/**
 * Picks the champions: a position tab (it is the slot under review), what a click does (fill the active candidate, or ban
 * for one team), a search in English or Korean, and one tile per champion with its state. A champion that cannot be chosen
 * is listed only when asked for, with its reason; a click on it does nothing.
 */
export function ChampionChooser({
  state,
  baseline,
  pools,
  dispatch,
}: {
  state: AppState;
  baseline: PickMap;
  pools: Record<Position, string[]>;
  dispatch: Dispatch<Action>;
}) {
  const { t } = useI18n();
  const nameOf = useChampionName();
  const search = useRef<HTMLInputElement>(null);
  const { draft } = state;
  const { filter, slot } = draft;
  const lane = laneOfPosition(slot);
  const tiles = chooserTiles(state, baseline, pools);
  const activeSlot = lane ? state.lanes[lane].active : 0;

  function choose(tile: Tile) {
    if (!tile.selectable) return;
    if (filter.mode === "banOurs") dispatch({ type: "addBan", team: "ours", champion: tile.champion });
    else if (filter.mode === "banTheirs") dispatch({ type: "addBan", team: "theirs", champion: tile.champion });
    else if (lane) dispatch({ type: "setCandidate", lane, slot: activeSlot, champion: tile.champion });
    else dispatch({ type: "setJunglePreview", champion: tile.champion });
  }

  const tabs: (Position | "all")[] = filter.mode === "pick" ? [...POSITIONS] : ["all", ...POSITIONS];
  const currentTab = filter.mode === "pick" ? slot : filter.banPosition;

  function pickTab(tab: Position | "all") {
    if (filter.mode === "pick" && tab !== "all") dispatch({ type: "selectSlot", position: tab });
    else dispatch({ type: "chooser", filter: { banPosition: tab } });
  }

  return (
    <section className="chooser" aria-label={t.chooser.title} data-testid="chooser">
      <div className="chooser-head">
        {/* The section is labelled for screen readers; sighted users read the mode chips and the search field. */}
        <h3 className="visually-hidden">{t.chooser.title}</h3>
        <div className="seg" role="group" aria-label={t.chooser.mode}>
          {(["pick", "banOurs", "banTheirs"] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              className="chip"
              aria-pressed={filter.mode === mode}
              data-mode={mode}
              onClick={() => dispatch({ type: "chooser", filter: { mode } })}
            >
              {mode === "pick" ? t.chooser.modePick : mode === "banOurs" ? t.chooser.modeBanOurs : t.chooser.modeBanTheirs}
            </button>
          ))}
        </div>
        <label className="search">
          <span className="visually-hidden">{t.chooser.search}</span>
          <input
            id="chooser-search"
            ref={search}
            type="search"
            value={filter.query}
            placeholder={t.chooser.searchPlaceholder}
            onChange={(event) => dispatch({ type: "chooser", filter: { query: event.target.value } })}
          />
        </label>
      </div>

      <div className="chooser-filters">
        <div className="seg tabs" role="group" aria-label={t.chooser.positions}>
          {tabs.map((tab) => (
            <button
              key={tab}
              type="button"
              className="chip"
              aria-pressed={currentTab === tab}
              data-position={tab}
              onClick={() => pickTab(tab)}
            >
              {tab === "all" ? t.chooser.allPositions : t.position[tab]}
            </button>
          ))}
        </div>
      </div>

      <div className="chooser-foot">
        {filter.mode === "pick" && lane ? (
          <p className="chooser-note" data-testid="fills-slot">
            {t.chooser.fillsSlot(t.candidates.slot[activeSlot])}
          </p>
        ) : (
          <span />
        )}
        <label className="check">
          <input
            type="checkbox"
            checked={filter.showExcluded}
            onChange={(event) => dispatch({ type: "chooser", filter: { showExcluded: event.target.checked } })}
          />
          {t.chooser.showExcluded}
        </label>
      </div>

      {tiles.length === 0 ? (
        <p className="chooser-empty">{t.chooser.none}</p>
      ) : (
        <ul className="tiles">
          {tiles.map((tile) => {
            const label = t.chooser.tile[TILE_LABEL[tile.status] as keyof Messages["chooser"]["tile"]];
            const reason = tile.exclusion ? exclusionText(t, tile.exclusion) : null;
            const banned = tile.status === "ourBan" || tile.status === "theirBan";
            return (
              <li key={tile.champion}>
                <button
                  type="button"
                  className="tile"
                  data-champion={tile.champion}
                  data-status={tile.status}
                  data-selectable={tile.selectable}
                  aria-disabled={!tile.selectable}
                  title={reason ?? nameOf(tile.champion)}
                  onClick={() => choose(tile)}
                >
                  <Face name={tile.champion} position={filter.mode === "pick" ? slot : undefined} size={40} struck={banned} decorative />
                  <span className="tile-name">{nameOf(tile.champion)}</span>
                  {/* "Available" is the normal case and would repeat on every tile: only a screen reader hears it; the others say what is special. */}
                  <small className={`tile-status${tile.status === "available" ? " visually-hidden" : ""}`}>{label}</small>
                  {reason && <span className="visually-hidden">{reason}</span>}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {filter.mode === "pick" && !lane && previewOf(state, slot) === undefined && <p className="chooser-note">{t.board.noPreview}</p>}
    </section>
  );
}
