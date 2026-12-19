import { useMemo, useState, type Dispatch } from "react";
import { useChampionName, useI18n } from "../i18n";
import type { Messages } from "../i18n/en";
import {
  PRO_BANS_PER_TEAM,
  PRO_PICKS_PER_TEAM,
  PRO_TURNS,
  bansOf,
  firstPickTeam,
  isComplete,
  nextTurn,
  picksOf,
  refusalFor,
  sideOfTeam,
  teamOfTurn,
  unassignedPicks,
  type ProPhase,
  type ProRefusal,
  type ProTeam,
} from "../logic/proDraft";
import { LANES, POSITIONS, type Position } from "../model/game-record";
import type { Action, AppState } from "../state/app";
import { SeriesBar, useSeriesText } from "./SeriesBar";
import { displayDraft, positionsOfChampion, proTiles, type ProTile } from "../state/pro";
import type { AppView } from "../state/view";
import { Face } from "./Face";

const PHASES: readonly ProPhase[] = ["ban1", "pick1", "ban2", "pick2"];

type TeamName = (team: ProTeam) => string;

/** The one-sentence reason the next turn cannot take a champion or a lane position. */
function refusalText(t: Messages, nameOf: (name: string) => string, teamName: TeamName, refusal: ProRefusal): string {
  const reason = t.pro.reason;
  switch (refusal.kind) {
    case "complete":
      return reason.complete;
    case "taken":
      return refusal.use.kind === "ban"
        ? reason.takenBan(teamName(refusal.use.team), refusal.use.turn + 1)
        : reason.takenPick(teamName(refusal.use.team), refusal.use.turn + 1);
    case "positionTaken":
      return reason.positionTaken(t.position[refusal.position], nameOf(refusal.champion));
    case "banHasNoPosition":
      return reason.banHasNoPosition;
    case "notThisTurn":
      return reason.notThisTurn(refusal.asked + 1, refusal.expected + 1);
  }
}

/** How a team is named in a line: "Cloud9 · Blue · First pick". */
function useTeamLine(ownTeam: string, theirTeam: string, state: AppState) {
  const { t } = useI18n();
  const setup = state.pro.draft.setup;
  const first = firstPickTeam(setup);
  return (team: ProTeam) =>
    t.pro.strip.rowLabel(
      team === "ours" ? ownTeam : theirTeam,
      sideOfTeam(setup, team) === "blue" ? t.pro.setup.blue : t.pro.setup.red,
      first === team ? t.pro.setup.first : t.pro.setup.second,
    );
}

/** Cloud9's side and draft order, set apart from each other, and the start-over button that asks first. */
function Setup({ state, dispatch }: { state: AppState; dispatch: Dispatch<Action> }) {
  const { t } = useI18n();
  const { draft } = state.pro;
  const played = draft.actions.length;
  const changed = played > 0 || state.pro.preview !== null;
  const text = useSeriesText();
  const [pendingOrder, setPendingOrder] = useState<"first" | "second" | null>(null);
  const [resetting, setResetting] = useState(false);
  const chip = (pressed: boolean, label: string, onClick: () => void, testId: string) => (
    <button type="button" className="chip" aria-pressed={pressed} data-testid={testId} onClick={onClick}>
      {label}
    </button>
  );
  return (
    <section className="pro-setup panel" aria-label={t.pro.setup.title} data-testid="pro-setup">
      <h2 className="visually-hidden">{t.pro.setup.title}</h2>
      <div className="pro-setup-groups">
        <div className="pro-setup-group" role="group" aria-label={t.pro.setup.side}>
          <span className="pro-setup-label">{t.pro.setup.side}</span>
          {chip(draft.setup.oursSide === "blue", t.pro.setup.blue, () => dispatch({ type: "proSetup", oursSide: "blue" }), "side-blue")}
          {chip(draft.setup.oursSide === "red", t.pro.setup.red, () => dispatch({ type: "proSetup", oursSide: "red" }), "side-red")}
        </div>
        <div className="pro-setup-group" role="group" aria-label={t.pro.setup.order}>
          <span className="pro-setup-label">{t.pro.setup.order}</span>
          {chip(
            draft.setup.oursOrder === "first",
            t.pro.setup.first,
            () => (draft.setup.oursOrder === "first" ? setPendingOrder(null) : !changed ? dispatch({ type: "proSetup", oursOrder: "first" }) : setPendingOrder("first")),
            "order-first",
          )}
          {chip(
            draft.setup.oursOrder === "second",
            t.pro.setup.second,
            () => (draft.setup.oursOrder === "second" ? setPendingOrder(null) : !changed ? dispatch({ type: "proSetup", oursOrder: "second" }) : setPendingOrder("second")),
            "order-second",
          )}
        </div>
        <div className="pro-setup-reset">
          {resetting ? (
            <span className="pro-confirm-ask" role="alertdialog" aria-label={t.pro.reset.ask(played)}>
              <span>{t.pro.reset.ask(played)}</span>
              <button
                type="button"
                className="secondary danger"
                data-testid="reset-yes"
                onClick={() => {
                  dispatch({ type: "proReset" });
                  setResetting(false);
                }}
              >
                {t.pro.reset.yes}
              </button>
              <button type="button" className="secondary" onClick={() => setResetting(false)}>
                {t.pro.reset.no}
              </button>
            </span>
          ) : (
            <button
              type="button"
              className="secondary"
              data-testid="reset-pro"
              aria-disabled={!changed}
              title={!changed ? t.pro.reset.empty : undefined}
              onClick={() => {
                if (changed) setResetting(true);
              }}
            >
              {state.pro.format === 1 ? t.pro.reset.button : text.restart}
            </button>
          )}
        </div>
      </div>
      <p className="pro-setup-note visually-hidden">{t.pro.setup.note}</p>
      {pendingOrder && changed && (
        <p className="pro-restart notice" role="alertdialog" aria-label={t.pro.setup.restartAsk(played)} data-testid="restart-ask">
          <span>{t.pro.setup.restartAsk(played)}</span>
          <button
            type="button"
            className="secondary danger"
            data-testid="restart-yes"
            onClick={() => {
              dispatch({ type: "proSetup", oursOrder: pendingOrder, confirmRestart: true });
              setPendingOrder(null);
            }}
          >
            {t.pro.setup.restart}
          </button>
          <button type="button" className="secondary" onClick={() => setPendingOrder(null)}>
            {t.pro.setup.keep}
          </button>
        </p>
      )}
    </section>
  );
}

/**
 * The twenty turns at a glance, in four phases: each turn is one cell, in the row of the side that acts, with the champion
 * once it is played. A team that acts several times in a row has its cells joined and labelled.
 */
function DraftStrip({ state, ownTeam, theirTeam, onMessage }: { state: AppState; ownTeam: string; theirTeam: string; onMessage: (text: string | null) => void }) {
  const { t } = useI18n();
  const nameOf = useChampionName();
  const { draft } = state.pro;
  const setup = draft.setup;
  const next = nextTurn(draft);
  const teamName: TeamName = (team) => (team === "ours" ? ownTeam : theirTeam);
  const rowOf = (team: ProTeam) => (sideOfTeam(setup, team) === "blue" ? 1 : 2);
  const teamLine = useTeamLine(ownTeam, theirTeam, state);
  const blueTeam: ProTeam = setup.oursSide === "blue" ? "ours" : "theirs";
  const redTeam: ProTeam = blueTeam === "ours" ? "theirs" : "ours";
  return (
    <section className="pro-strip panel" aria-label={t.pro.strip.title} data-testid="pro-strip">
      <div className="strip-head">
        <h2>{t.pro.strip.title}</h2>
        <p>{t.pro.strip.note}</p>
        <ul className="strip-legend">
          {[blueTeam, redTeam].map((team) => (
            <li key={team} data-team={team} data-side={sideOfTeam(setup, team)}>
              <span className="legend-dot" aria-hidden="true" />
              {teamLine(team)}
            </li>
          ))}
        </ul>
      </div>
      <ol className="strip-phases">
        {PHASES.map((phase) => {
          const turns = PRO_TURNS.filter((turn) => turn.phase === phase);
          return (
            <li key={phase} className="strip-phase" data-phase={phase}>
              <h3>{t.pro.phase[phase]}</h3>
              <ol className="strip-cells" style={{ gridTemplateColumns: `repeat(${turns.length}, minmax(0, 1fr))` }}>
                {turns.map((turn, column) => {
                  const team = teamOfTurn(setup, turn);
                  const action = draft.actions[turn.index];
                  const state = action ? "played" : next?.index === turn.index ? "current" : "open";
                  const kind = turn.kind === "ban" ? t.pro.strip.kindBan : t.pro.strip.kindPick;
                  const stateText = action ? nameOf(action.champion) : state === "current" ? t.pro.strip.current : t.pro.strip.open;
                  const previous = turns[column - 1];
                  const following = turns[column + 1];
                  const joinedBefore = previous !== undefined && previous.who === turn.who;
                  const joinedAfter = following !== undefined && following.who === turn.who;
                  return (
                    <li
                      key={turn.index}
                      className={`strip-cell${joinedBefore ? " join-before" : ""}${joinedAfter ? " join-after" : ""}`}
                      data-turn={turn.index + 1}
                      data-team={team}
                      data-kind={turn.kind}
                      data-state={state}
                      data-run-label={turn.runLength > 1 && turn.runIndex === 1 ? t.pro.strip.run(turn.runLength) : undefined}
                      style={{ gridColumn: column + 1, gridRow: rowOf(team) }}
                    >
                      <button
                        type="button"
                        className="strip-button"
                        tabIndex={state === "current" ? 0 : -1}
                        aria-label={`${t.pro.strip.cell(turn.index + 1, t.pro.phase[phase], teamName(team), kind, stateText)}${turn.runLength > 1 ? ` · ${t.pro.strip.run(turn.runLength)}` : ""}`}
                        aria-current={state === "current" ? "step" : undefined}
                        aria-disabled={state !== "current"}
                        onClick={() => {
                          if (state === "played") onMessage(t.pro.strip.past(turn.index + 1));
                          else if (state === "open" && next) onMessage(t.pro.strip.future(turn.index + 1, next.index + 1));
                          else onMessage(null);
                        }}
                      >
                        {action ? (
                          <Face name={action.champion} size={30} tone={team} struck={turn.kind === "ban"} decorative />
                        ) : (
                          <span className="strip-n">{turn.index + 1}</span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ol>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** Whose turn it is, which ban or pick of the draft it is, a run of picks by one team, and who acts next. */
function NowBanner({ state, ownTeam, theirTeam }: { state: AppState; ownTeam: string; theirTeam: string }) {
  const { t } = useI18n();
  const { draft } = state.pro;
  const turn = nextTurn(draft);
  const teamName: TeamName = (team) => (team === "ours" ? ownTeam : theirTeam);
  const setup = draft.setup;
  if (!turn) {
    return (
      <section className="pro-now complete" aria-live="polite" data-testid="pro-now" data-complete="true">
        <strong>{t.pro.now.complete}</strong>
        <span>{t.pro.now.completeNote}</span>
      </section>
    );
  }
  const team = teamOfTurn(setup, turn);
  const following = PRO_TURNS[turn.index + 1];
  const nextTeam = following ? teamOfTurn(setup, following) : null;
  const side = sideOfTeam(setup, team) === "blue" ? t.pro.setup.blue : t.pro.setup.red;
  return (
    <section className="pro-now" aria-live="polite" data-testid="pro-now" data-team={team} data-kind={turn.kind} data-turn={turn.index + 1}>
      <span className="now-turn">{t.pro.now.turn(turn.index + 1)}</span>
      <strong className="now-act">{turn.kind === "ban" ? t.pro.now.actBan(teamName(team)) : t.pro.now.actPick(teamName(team))}</strong>
      <span className="now-side" data-team={team}>
        {side}
      </span>
      <span className="now-phase">
        {t.pro.phase[turn.phase]} · {turn.kind === "ban" ? t.pro.now.numberedBan(turn.number) : t.pro.now.numberedPick(turn.number)}
      </span>
      {turn.runLength > 1 && <span className="now-run">{t.pro.now.run(teamName(team), turn.runIndex, turn.runLength)}</span>}
      <span className="now-next">
        {following && nextTeam
          ? t.pro.now.next(teamName(nextTeam), following.kind === "ban" ? t.pro.now.verbBan : t.pro.now.verbPick)
          : t.pro.now.last}
      </span>
    </section>
  );
}

/**
 * The two ways the board works, side by side: the free review (a slot at a time against the opponent's usual picks) and
 * the pro-order practice (all twenty turns). Each keeps its own state while the coach switches.
 */
export function ModeSwitch({ mode, dispatch }: { mode: "free" | "pro"; dispatch: Dispatch<Action> }) {
  const { t } = useI18n();
  return (
    <div className="mode-switch" role="group" aria-label={t.pro.mode.group} data-testid="mode-switch" data-mode={mode}>
      {(["free", "pro"] as const).map((entry) => (
        <button
          key={entry}
          type="button"
          className="mode-card"
          aria-pressed={mode === entry}
          data-mode={entry}
          data-testid={`mode-${entry}`}
          onClick={() => dispatch({ type: "boardMode", mode: entry })}
        >
          <b>{entry === "free" ? t.pro.mode.free : t.pro.mode.pro}</b>
          <small className={mode === "pro" ? "visually-hidden" : undefined}>{entry === "free" ? t.pro.mode.freeHint : t.pro.mode.proHint}</small>
        </button>
      ))}
    </div>
  );
}

/** One team: its bans in the order they were made, and its picks in the order they were made, each with the lane it is assigned to. */
function TeamColumn({
  team,
  name,
  state,
  dispatch,
}: {
  team: ProTeam;
  name: string;
  state: AppState;
  dispatch: Dispatch<Action>;
}) {
  const { t } = useI18n();
  const nameOf = useChampionName();
  const { draft } = state.pro;
  const setup = draft.setup;
  const turn = nextTurn(draft);
  const acting = turn !== null && teamOfTurn(setup, turn) === team;
  const side = sideOfTeam(setup, team);
  const picks = picksOf(draft, team);
  const bans = bansOf(draft, team);
  const missing = unassignedPicks(draft, team).length;
  const rows = Array.from({ length: PRO_PICKS_PER_TEAM }, (_, index) => picks[index]);
  return (
    <section
      className={`panel team pro-team ${team}${acting ? " acting" : ""}`}
      aria-label={name}
      data-team={team}
      data-side={side}
      data-acting={acting}
    >
      <header className="team-head">
        <h2>{name}</h2>
        <span className="side-tag" data-side={side}>
          {side === "blue" ? t.pro.setup.blue : t.pro.setup.red} · {firstPickTeam(setup) === team ? t.pro.setup.first : t.pro.setup.second}
        </span>
        {acting && <span className="acting-tag">{t.pro.panel.acting}</span>}
      </header>
      <div className="pro-bans" data-testid={`pro-bans-${team}`}>
        <h3>
          {t.pro.panel.bans} <span>{t.board.bansCount(bans.length, PRO_BANS_PER_TEAM)}</span>
        </h3>
        <ul className="ban-list">
          {Array.from({ length: PRO_BANS_PER_TEAM }, (_, index) => {
            const ban = bans[index];
            return (
              <li key={index} className={`pro-ban${ban ? " filled" : ""}`} data-champion={ban?.champion}>
                {ban ? (
                  <>
                    <Face name={ban.champion} size={34} tone={team} struck decorative />
                    <span className="ban-name">{nameOf(ban.champion)}</span>
                  </>
                ) : (
                  <span className="ban-open">{t.pro.panel.banOpen}</span>
                )}
              </li>
            );
          })}
        </ul>
      </div>
      <div className="pro-picks" data-testid={`pro-picks-${team}`}>
        <h3>
          {t.pro.panel.picks} {missing > 0 && <span className="lane-missing">{t.pro.panel.unassigned(missing)}</span>}
        </h3>
        <ol className="picks">
          {rows.map((pick, index) =>
            pick ? (
              <li key={pick.turn} className="pro-pick filled" data-champion={pick.champion} data-turn={pick.turn + 1} data-pick-number={pick.number}>
                <span className="pick-no" title={t.pro.panel.overall(pick.number)}>
                  <b>{pick.number}</b>
                  <small>{t.pro.panel.overall(pick.number)}</small>
                </span>
                <Face name={pick.champion} position={pick.position ?? undefined} size={40} tone={team} decorative />
                <span className="pick-text">
                  <b>{nameOf(pick.champion)}</b>
                  <label className="pick-lane">
                    <span className="visually-hidden">{t.pro.panel.laneLabel(nameOf(pick.champion))}</span>
                    <select disabled={state.pro.review !== null}
                      value={pick.position ?? ""}
                      data-testid={`lane-select-${team}-${pick.turn + 1}`}
                      onChange={(event) =>
                        dispatch({ type: "proAssign", turn: pick.turn, position: (event.target.value || null) as Position | null })
                      }
                    >
                      <option value="">{t.pro.panel.laneOpen}</option>
                      {POSITIONS.map((position) => {
                        const holder = picks.find((other) => other.position === position && other.turn !== pick.turn);
                        return (
                          <option key={position} value={position} disabled={holder !== undefined}>
                            {holder ? t.pro.panel.laneTaken(t.position[position], nameOf(holder.champion)) : t.position[position]}
                          </option>
                        );
                      })}
                    </select>
                  </label>
                </span>
              </li>
            ) : (
              <li key={`open-${index}`} className="pro-pick open">
                <span className="pick-no">
                  <b aria-hidden="true">–</b>
                </span>
                <span className="face empty" style={{ ["--sz" as string]: "40px" }} aria-hidden="true">
                  +
                </span>
                <span className="pick-text">
                  <small>{t.pro.panel.empty}</small>
                </span>
              </li>
            ),
          )}
        </ol>
        <p className="pick-note">{t.pro.panel.laneNote}</p>
      </div>
    </section>
  );
}

/** The champions of the catalog for this turn: search, a position filter that only narrows the list, and one tile each. */
function ProChooser({ state, pools, dispatch, teamName }: { teamName: TeamName; state: AppState; pools: Record<Position, string[]>; dispatch: Dispatch<Action> }) {
  const { t, locale } = useI18n();
  const nameOf = useChampionName();
  const { pro } = state;
  const complete = isComplete(pro.draft);
  const tiles = useMemo(() => {
    const list = proTiles(pro, pools);
    return [...list].sort((a, b) => nameOf(a.champion).localeCompare(nameOf(b.champion), locale === "ko" ? "ko" : "en"));
  }, [pro, pools, nameOf, locale]);
  const flexCount = tiles.filter((tile) => tile.flex).length;
  const text = useSeriesText();
  const tileLabel = (tile: ProTile) => t.pro.chooser.tile[tile.status];
  const tileReason = (tile: ProTile) => {
    if (tile.lock) return text.game(tile.lock.game) + " · " + teamName(tile.lock.team);
    if (!tile.refusal) return null;
    return tile.refusal.kind === "taken"
      ? tile.refusal.use.kind === "ban"
        ? t.pro.reason.takenBan(tile.refusal.use.team === "ours" ? t.chooser.teamOursBan : t.chooser.teamTheirsBan, tile.refusal.use.turn + 1)
        : t.pro.reason.takenPick(tile.refusal.use.team === "ours" ? t.chooser.teamOursBan : t.chooser.teamTheirsBan, tile.refusal.use.turn + 1)
      : t.pro.reason.complete;
  };
  return (
    <section className="chooser pro-chooser" aria-label={t.pro.chooser.title} data-testid="pro-chooser">
      <div className="chooser-head">
        <h3 className="visually-hidden">{t.pro.chooser.title}</h3>
        <label className="search">
          <span className="visually-hidden">{t.chooser.search}</span>
          <input
            id="chooser-search"
            type="search"
            value={pro.filter.query}
            placeholder={t.chooser.searchPlaceholder}
            onChange={(event) => dispatch({ type: "proFilter", filter: { query: event.target.value } })}
          />
        </label>
        <div className="seg tabs" role="group" aria-label={t.chooser.positions}>
          {(["all", ...POSITIONS] as const).map((position) => (
            <button
              key={position}
              type="button"
              className="chip"
              aria-pressed={pro.filter.position === position}
              data-position={position}
              onClick={() => dispatch({ type: "proFilter", filter: { position } })}
            >
              {position === "all" ? t.chooser.allPositions : t.position[position]}
            </button>
          ))}
        </div>
      </div>
      <div className="chooser-foot">
        <p className="chooser-note">{t.pro.chooser.count(tiles.length, flexCount)}</p>
        <label className="check">
          <input
            type="checkbox"
            checked={pro.filter.showExcluded}
            onChange={(event) => dispatch({ type: "proFilter", filter: { showExcluded: event.target.checked } })}
          />
          {t.chooser.showExcluded}
        </label>
      </div>
      {complete ? (
        <p className="chooser-empty">{t.pro.chooser.over}</p>
      ) : tiles.length === 0 ? (
        <p className="chooser-empty">{t.pro.chooser.none}</p>
      ) : (
        <ul className="tiles">
          {tiles.map((tile) => {
            const reason = tileReason(tile);
            return (
              <li key={tile.champion}>
                <button
                  type="button"
                  className="tile"
                  data-champion={tile.champion}
                  data-status={tile.lock ? "locked" : tile.status}
                  data-selectable={tile.selectable}
                  data-flex={tile.flex}
                  aria-disabled={!tile.selectable}
                  title={reason ?? (!tile.positions.length ? text.noSample : tile.flex ? tile.positions.map((position) => t.position[position]).join(" · ") : nameOf(tile.champion))}
                  onClick={() => {
                    if (tile.selectable) dispatch({ type: "proPreview", champion: tile.champion });
                  }}
                >
                  <Face name={tile.champion} size={40} struck={tile.status === "ourBan" || tile.status === "theirBan"} decorative />
                  <span className="tile-name">{nameOf(tile.champion)}</span>
                  {tile.flex && <small className="tile-flex">{t.pro.chooser.flex}</small>}
                  <small className={`tile-status${tile.status === "available" && !tile.lock ? " visually-hidden" : ""}`}>{tile.lock ? reason : tileLabel(tile)}</small>
                  {reason && !tile.lock && <span className="visually-hidden">{reason}</span>}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <p className="chooser-note pro-filter-note">{t.pro.chooser.filterNote}</p>
    </section>
  );
}

/** The decision of the turn: the previewed champion, the one strong confirm button with undo beside it, and the lane of a pick. */
function Decision({ state, ownTeam, theirTeam, message, dispatch, pools }: { pools: Record<Position, string[]>; state: AppState; ownTeam: string; theirTeam: string; message: string | null; dispatch: Dispatch<Action> }) {
  const { t } = useI18n();
  const nameOf = useChampionName();
  const { pro } = state;
  const { draft } = pro;
  const turn = nextTurn(draft);
  const teamName: TeamName = (team) => (team === "ours" ? ownTeam : theirTeam);
  const text = useSeriesText();
  const preview = pro.preview;
  const team = turn ? teamOfTurn(draft.setup, turn) : null;
  const picks = team ? picksOf(draft, team) : [];
  const undo = (
    <button
      type="button"
      className="secondary"
      data-testid="pro-undo"
      aria-disabled={draft.actions.length === 0}
      aria-label={draft.actions.length === 0 ? t.pro.decide.undoEmpty : t.pro.decide.undoLast}
      title={draft.actions.length === 0 ? t.pro.decide.undoEmpty : t.pro.decide.undoLast}
      onClick={() => {
        if (draft.actions.length > 0) dispatch({ type: "proUndo" });
      }}
    >
      ↶ {t.pro.decide.undo}
    </button>
  );
  if (!turn || !team) {
    // The draft is over: nothing is left to decide; the last turn can still be taken back.
    return (
      <section className="pro-decision done" aria-label={t.pro.decide.title} data-testid="pro-decision">
        <div className="confirm-actions">{undo}</div>
      </section>
    );
  }
  const blockedBy: ProRefusal | null = preview
    ? refusalFor(draft, preview) ??
      (turn.kind === "pick" && pro.previewPosition
        ? (() => {
            const holder = picks.find((pick) => pick.position === pro.previewPosition);
            return holder ? ({ kind: "positionTaken", position: pro.previewPosition, champion: holder.champion } as ProRefusal) : null;
          })()
        : null)
    : null;
  const noSample = preview && !positionsOfChampion(pools, preview).length;
  const canConfirm = preview !== null && blockedBy === null;
  const note = blockedBy ? t.pro.decide.blocked(refusalText(t, nameOf, teamName, blockedBy)) : (message ?? (noSample ? text.noSample : t.pro.decide.previewNote));
  return (
    <section className="pro-decision" aria-label={t.pro.decide.title} data-testid="pro-decision">
      <div className="pro-decision-main">
        <div className="pro-preview" data-testid="pro-preview" data-empty={preview === null}>
          {preview ? (
            <>
              <Face name={preview} size={48} tone={team} decorative />
              <span className="preview-text">
                <small>{t.pro.decide.previewing}</small>
                <b>{nameOf(preview)}</b>
              </span>
            </>
          ) : (
            <>
              <span className="face empty" style={{ ["--sz" as string]: "48px" }} aria-hidden="true">
                +
              </span>
              <span className="preview-text empty">{t.pro.decide.noPreview}</span>
            </>
          )}
        </div>
        <div className="pro-decision-act">
          <div className="confirm-actions">
            <button
              type="button"
              className="confirm primary"
              data-testid="pro-confirm"
              aria-disabled={!canConfirm}
              onClick={() => {
                if (canConfirm) dispatch({ type: "proConfirm" });
              }}
            >
              {preview ? (turn.kind === "ban" ? t.pro.decide.confirmBan(teamName(team), nameOf(preview)) : t.pro.decide.confirmPick(teamName(team), nameOf(preview))) : t.pro.decide.confirmIdle}
            </button>
            {undo}
          </div>
        </div>
      </div>
      <p className={`confirm-note${blockedBy ? " blocked" : ""}`} role="status" data-testid="pro-note">
        {note}
      </p>
      {turn.kind === "ban" && (
        <p className="pro-lane-choice none" data-testid="pro-lane-none">
          {t.pro.reason.banHasNoPosition}
        </p>
      )}
      {turn.kind === "pick" && (
        <div className="pro-lane-choice" role="group" aria-label={t.pro.decide.laneTitle}>
          <span className="pro-setup-label" title={t.pro.decide.laneTitle}>
            {t.pro.decide.laneShort}
          </span>
          <div className="seg">
            {POSITIONS.map((position) => {
              const holder = picks.find((pick) => pick.position === position);
              return (
                <button
                  key={position}
                  type="button"
                  className="chip"
                  data-position={position}
                  aria-pressed={pro.previewPosition === position}
                  aria-disabled={holder !== undefined}
                  title={holder ? t.pro.reason.positionTaken(t.position[position], nameOf(holder.champion)) : undefined}
                  onClick={() => {
                    if (!holder) dispatch({ type: "proPosition", position: pro.previewPosition === position ? null : position });
                  }}
                >
                  {t.position[position]}
                </button>
              );
            })}
            <button type="button" className="chip" data-position="none" aria-pressed={pro.previewPosition === null} onClick={() => dispatch({ type: "proPosition", position: null })}>
              {t.pro.decide.laneNone}
            </button>
          </div>
          <small className="visually-hidden">{t.pro.decide.laneHint}</small>
        </div>
      )}
    </section>
  );
}

/** Each lane as the two teams' assigned picks make it, and what the games say about exactly that matchup. */
function Results({ view, ownTeam, theirTeam, dispatch }: { view: AppView; ownTeam: string; theirTeam: string; dispatch: Dispatch<Action> }) {
  const { t } = useI18n();
  const nameOf = useChampionName();
  const teamName: TeamName = (team) => (team === "ours" ? ownTeam : theirTeam);
  return (
    <section className="pro-results" aria-label={t.pro.result.title} data-testid="pro-results">
      <h3>{t.pro.result.title}</h3>
      <p className="results-intro">{t.pro.result.intro}</p>
      <ul className="pro-lanes">
        {LANES.map((lane) => {
          const item = view.proLanes[lane];
          const sets = (set: typeof item.ours, tone: "ours" | "theirs") =>
            (lane === "bot" ? (["adc", "support"] as const) : ([lane] as const)).map((position) => {
              const champion = (set as Record<string, string | undefined>)[position];
              return champion ? (
                <span key={position} className="lane-champion" data-position={position}>
                  <Face name={champion} position={position} size={28} tone={tone} decorative />
                  {nameOf(champion)}
                </span>
              ) : (
                <span key={position} className="lane-champion missing" data-position={position}>
                  <span className="face empty" style={{ ["--sz" as string]: "28px" }} aria-hidden="true">
                    ?
                  </span>
                  {t.position[position]}
                </span>
              );
            });
          const missingList = item.missing.map((entry) => t.pro.result.teamPosition(teamName(entry.team), t.position[entry.position])).join(", ");
          const analysis = item.analysis;
          const status =
            item.match === "incomplete"
              ? t.pro.result.needLanes(missingList)
              : item.match === "none"
                ? t.pro.result.none
                : item.match === "opponent"
                  ? `${t.pro.result.opponent(analysis!.counts.matched)}${analysis!.counts.judgeable > 0 ? ` · ${t.pro.result.opponentDetail(analysis!.counts.involved, analysis!.counts.judgeable)}` : ""}`
                  : t.pro.result.league(analysis!.rows.length);
          const openable = item.match === "opponent" || item.match === "league";
          return (
            <li key={lane} className="pro-lane" data-lane={lane} data-match={item.match}>
              <div className="pro-lane-name">{t.lane[lane]}</div>
              <div className="pro-lane-sets">
                <span className="lane-side ours">{sets(item.ours, "ours")}</span>
                <span className="vs">{t.versus}</span>
                <span className="lane-side theirs">{sets(item.theirs, "theirs")}</span>
              </div>
              <p className="pro-lane-status" data-testid={`result-${lane}`}>
                {status}
              </p>
              <button
                type="button"
                className="secondary"
                data-testid={`open-combo-${lane}`}
                aria-label={t.pro.result.openLabel(t.lane[lane])}
                aria-disabled={!openable}
                onClick={() => {
                  if (openable) dispatch({ type: "openComboScene", lane });
                }}
              >
                {t.pro.result.open} ↗
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/**
 * The pro-order practice: the settings of our side and draft order, the strip of the twenty turns, who acts now, both teams
 * with their bans and picks, the decision of the turn with the champion chooser beside it, and the lane matchups.
 */
export function ProBoard({
  view,
  state,
  pools,
  ownTeam,
  dispatch,
}: {
  view: AppView;
  state: AppState;
  pools: Record<Position, string[]>;
  ownTeam: string;
  dispatch: Dispatch<Action>;
}) {
  const { t } = useI18n();
  const theirTeam = view.opponent?.name ?? "";
  const [message, setMessage] = useState<string | null>(null);
  const text = useSeriesText();
  const draft = displayDraft(state.pro);
  const shown = { ...state, pro: { ...state.pro, draft } };
  const reviewing = state.pro.review !== null;
  const complete = isComplete(draft);
  const blueTeam: ProTeam = draft.setup.oursSide === "blue" ? "ours" : "theirs";
  const redTeam: ProTeam = blueTeam === "ours" ? "theirs" : "ours";
  const teamName: TeamName = (team) => (team === "ours" ? ownTeam : theirTeam);
  return (
    <div className="pro-board" data-testid="pro-board" data-complete={complete} data-played={draft.actions.length}>
      <div className="pro-top">
        <ModeSwitch mode="pro" dispatch={dispatch} />
        {reviewing ? <div className="review-banner panel">
          <strong>{text.game(state.pro.review! + 1)} · {text.history}</strong>
          <button type="button" className="secondary" data-testid="resume" onClick={() => dispatch({ type: "proReview", index: null })}>{text.resume} · {text.game(state.pro.history.length + 1)}</button>
        </div> : <Setup key={state.pro.history.length + "-" + state.pro.format} state={state} dispatch={dispatch} />}
      </div>
      <SeriesBar pro={state.pro} dispatch={dispatch} ownTeam={ownTeam} theirTeam={theirTeam} />
      <DraftStrip state={shown} ownTeam={ownTeam} theirTeam={theirTeam} onMessage={setMessage} />
      <NowBanner state={shown} ownTeam={ownTeam} theirTeam={theirTeam} />
      <div className="pro-grid">
        <TeamColumn team={blueTeam} name={teamName(blueTeam)} state={shown} dispatch={dispatch} />
        <section className="panel pro-center" aria-label={t.pro.decide.title}>
          {!reviewing && <Decision pools={pools} state={state} ownTeam={ownTeam} theirTeam={theirTeam} message={message} dispatch={dispatch} />}
          {complete ? (
            <Results view={view} ownTeam={ownTeam} theirTeam={theirTeam} dispatch={dispatch} />
          ) : (
            <>
              <ProChooser teamName={teamName} state={state} pools={pools} dispatch={dispatch} />
              {draft.actions.length > 0 && <Results view={view} ownTeam={ownTeam} theirTeam={theirTeam} dispatch={dispatch} />}
            </>
          )}
        </section>
        <TeamColumn team={redTeam} name={teamName(redTeam)} state={shown} dispatch={dispatch} />
      </div>
    </div>
  );
}
