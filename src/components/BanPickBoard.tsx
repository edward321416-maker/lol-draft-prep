import { useEffect, useState, type Dispatch, type ReactNode } from "react";
import { useChampionName, useI18n } from "../i18n";
import type { Messages } from "../i18n/en";
import type { LaneAnalysis } from "../logic/analysis";
import { MAX_BANS, exclusionFor, laneOfPosition, type PickMap, type TeamKey } from "../logic/draft";
import { formatClock } from "../logic/scenes";
import { MIN_SAMPLE_GAMES } from "../logic/sample";
import { LANE_POSITIONS, type Position } from "../model/game-record";
import { previewOf, type Action, type AppState } from "../state/app";
import { slotRows, type SlotRow } from "../state/board";
import type { AppView } from "../state/view";
import { ChampionChooser, exclusionText } from "./ChampionChooser";
import { Face, LaneSetFaces } from "./Face";
import { ModeSwitch, ProBoard } from "./ProBoard";

/** What a candidate card says: the opponent's own games first; the League reference only when there are none. */
function cardNumbers(t: Messages, analysis: LaneAnalysis) {
  const { counts, theirs, scope, rows } = analysis;
  if (!theirs) return { headline: "—", sub: t.board.summaryNoPick, few: false };
  if (counts.matched === 0) {
    return { headline: t.board.cardNone, sub: scope === "league" ? t.board.cardReference(rows.length) : t.board.cardNoReference, few: false };
  }
  if (counts.judgeable === 0) return { headline: t.board.cardUnjudgeable, sub: t.board.cardOwnScope(counts.matched), few: false };
  return {
    headline: t.board.cardOwn(counts.involved, counts.judgeable),
    label: t.board.cardOwnLabel,
    sub:
      counts.matched !== counts.judgeable
        ? `${t.board.cardOwnScope(counts.matched)} · ${t.candidates.judgeableShort(counts.judgeable, counts.matched)}`
        : t.board.cardOwnScope(counts.matched),
    few: counts.judgeable < MIN_SAMPLE_GAMES,
  };
}

/** Whether the screen is as narrow as the layout where the centre comes first and the teams sit under it. */
function useNarrowBoard(): boolean {
  const query = "(max-width: 1100px)";
  const [narrow, setNarrow] = useState(() => typeof window !== "undefined" && window.matchMedia(query).matches);
  useEffect(() => {
    const media = window.matchMedia(query);
    const update = () => setNarrow(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  return narrow;
}

function TeamPanel({
  side,
  title,
  rows,
  bans,
  state,
  dispatch,
  lead,
}: {
  side: "ours" | "theirs";
  title: string;
  rows: SlotRow[];
  bans: string[];
  state: AppState;
  dispatch: Dispatch<Action>;
  /** Drawn at the top of the panel, before its header. */
  lead?: ReactNode;
}) {
  const { t } = useI18n();
  const nameOf = useChampionName();
  const team: TeamKey = side;
  const teamName = side === "ours" ? t.chooser.teamOursBan : t.chooser.teamTheirsBan;
  return (
    <section className={`panel team ${side}`} aria-label={title} data-side={side}>
      {lead}
      <header className="team-head">
        <h2>{title}</h2>
        <span className="side-tag">{side === "ours" ? t.board.ours : t.board.theirs}</span>
      </header>
      <ul className="picks">
        {rows.map((row) => {
          const current = side === "ours" && state.draft.slot === row.position;
          const statusText =
            row.status === "confirmed" && row.order ? `${t.board.status.confirmed} · ${t.board.order(row.order)}` : t.board.status[row.status];
          const body = (
            <>
              <span className="order" aria-hidden="true">
                {t.position[row.position].slice(0, 3)}
              </span>
              {row.champion ? (
                <Face name={row.champion} position={row.position} size={40} tone={side} decorative />
              ) : (
                <span className="face empty" style={{ ["--sz" as string]: "40px" }} aria-hidden="true">
                  +
                </span>
              )}
              <span className="pick-text">
                <b>{row.champion ? nameOf(row.champion) : t.board.status.empty}</b>
                <small>
                  {t.position[row.position]}
                  {row.status === "reviewing" && row.confirmed ? ` · ${t.board.status.confirmed}: ${nameOf(row.confirmed)}` : ""}
                </small>
              </span>
              <span className={`status ${row.status}`}>{statusText}</span>
            </>
          );
          return (
            <li
              key={row.position}
              className={`pick-row${current ? " current" : ""}`}
              data-side={side}
              data-position={row.position}
              data-status={row.status}
            >
              {side === "ours" ? (
                <button
                  type="button"
                  className="pick-main"
                  aria-current={current ? "true" : undefined}
                  aria-label={`${t.board.slotLabel(t.position[row.position])}: ${row.champion ? nameOf(row.champion) : t.board.status.empty}, ${statusText}`}
                  onClick={() => dispatch({ type: "selectSlot", position: row.position })}
                >
                  {body}
                </button>
              ) : (
                <div className="pick-main">{body}</div>
              )}
              {side === "ours" && row.confirmed && (
                <button
                  type="button"
                  className="release"
                  aria-label={t.board.release(nameOf(row.confirmed))}
                  title={t.board.release(nameOf(row.confirmed))}
                  onClick={() => dispatch({ type: "clearPick", position: row.position })}
                >
                  ×
                </button>
              )}
            </li>
          );
        })}
      </ul>
      <div className="bans" data-testid={`bans-${side}`}>
        <div className="bans-head">
          <h3>{t.board.bansTitle}</h3>
          <span>{t.board.bansCount(bans.length, MAX_BANS)}</span>
        </div>
        <ul className="ban-list">
          {Array.from({ length: MAX_BANS }, (_, index) => {
            const champion = bans[index];
            return (
              <li key={index}>
                {champion ? (
                  <button
                    type="button"
                    className="ban-slot filled"
                    data-champion={champion}
                    aria-label={t.board.banRemove(nameOf(champion))}
                    title={t.board.banRemove(nameOf(champion))}
                    onClick={() => dispatch({ type: "removeBan", team, champion })}
                  >
                    <Face name={champion} size={34} struck decorative />
                    <span className="ban-name">{nameOf(champion)}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    className="ban-slot empty"
                    aria-label={t.board.banSlotEmpty(teamName)}
                    title={t.board.banSlotEmpty(teamName)}
                    onClick={() => {
                      dispatch({ type: "chooser", filter: { mode: side === "ours" ? "banOurs" : "banTheirs" } });
                      window.setTimeout(() => document.getElementById("chooser-search")?.focus(), 0);
                    }}
                  >
                    +
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}

/**
 * The ban-pick board of one set: our five picks and bans on the left, the opponent's on the right, and in the middle the
 * slot under review. The middle compares the lane's two candidates with the numbers of the lane comparison, previews the
 * active one, and confirms it only on request. Choosing a candidate never changes a pick or a ban.
 */
export function BanPickBoard({
  view,
  state,
  baseline,
  pools,
  ownTeam,
  dispatch,
}: {
  view: AppView;
  state: AppState;
  baseline: PickMap;
  pools: Record<Position, string[]>;
  ownTeam: string;
  dispatch: Dispatch<Action>;
}) {
  const { t } = useI18n();
  const nameOf = useChampionName();
  const narrow = useNarrowBoard();
  if (state.boardMode === "pro") {
    return (
      <div className="board" data-testid="board" data-mode="pro">
        <ProBoard key={state.opponentId} view={view} state={state} pools={pools} ownTeam={ownTeam} dispatch={dispatch} />
      </div>
    );
  }
  const { draft } = state;
  const slot = draft.slot;
  const lane = laneOfPosition(slot);
  const rows = slotRows(state, baseline);
  const preview = previewOf(state, slot);
  const confirmed = draft.picks[slot];
  const block = preview ? exclusionFor(preview, draft, baseline, { mode: "pick", slot }) : null;
  const analysis = lane ? view.analyses[lane] : null;
  const evidence = view.evidence;
  const row = evidence.row;
  const involved = row?.judgement.state === "involved" ? row.judgement.fights[0] : undefined;
  const windowName = t.conditions.windowName(state.window);
  const theirTeam = view.opponent?.name ?? "";

  return (
    <div className="board" data-testid="board" data-mode="free">
      <div className="board-grid">
        {narrow && <ModeSwitch mode="free" dispatch={dispatch} />}
        <TeamPanel
          side="ours"
          title={ownTeam}
          rows={rows.ours}
          bans={draft.bans.ours}
          state={state}
          dispatch={dispatch}
          lead={narrow ? undefined : <ModeSwitch mode="free" dispatch={dispatch} />}
        />

        <section className="panel board-center" aria-label={lane ? t.board.centerTitle(t.lane[lane]) : t.board.jungleTitle}>
          <header className="center-head">
            <div className="center-title">
              <h2>{lane ? t.board.centerTitle(t.lane[lane]) : t.board.jungleTitle}</h2>
              {lane && <span className="window-tag">{t.board.windowTag(windowName)}</span>}
            </div>
            {lane && analysis && (
              <div className="vsline" aria-label={t.board.previewing}>
                <LaneSetFaces lane={lane} set={view.ours[lane]} tone="ours" size={36} />
                <span className="vs">{t.versus}</span>
                {analysis.theirs ? <LaneSetFaces lane={lane} set={analysis.theirs} tone="theirs" size={36} /> : <span className="vs">—</span>}
              </div>
            )}
          </header>

          {lane && analysis ? (
            <>
              <div className="cand-cards" role="group" aria-label={t.candidates.title(t.lane[lane])}>
                {([0, 1] as const).map((index) => {
                  const candidate = view.candidatesByLane[lane][index];
                  const position = LANE_POSITIONS[lane].find((p) => p !== state.lanes[lane].fixed) ?? LANE_POSITIONS[lane][0]!;
                  const champion = state.lanes[lane].slots[index][position] ?? "";
                  const numbers = cardNumbers(t, candidate);
                  const active = state.lanes[lane].active === index;
                  return (
                    <button
                      key={index}
                      type="button"
                      className={`cand-card${active ? " active" : ""}`}
                      data-slot={index}
                      aria-pressed={active}
                      onClick={() => dispatch({ type: "setActive", lane, slot: index })}
                    >
                      <span className="cand-top">
                        {champion && <Face name={champion} position={position} size={44} tone="ours" decorative />}
                        <span className="cand-name">
                          <small>{t.board.candidate(t.candidates.slot[index])}</small>
                          <b>{champion ? nameOf(champion) : "—"}</b>
                        </span>
                        {active && <span className="badge">{t.board.previewing}</span>}
                      </span>
                      <span className="cand-stat">
                        <strong>{numbers.headline}</strong>
                        {"label" in numbers && numbers.label && <span className="cand-label">{numbers.label}</span>}
                        {numbers.few && <span className="tag muted">{t.board.cardFew}</span>}
                      </span>
                      <small className="cand-sub">{numbers.sub}</small>
                    </button>
                  );
                })}
              </div>

              <div className={`evidence-line ${analysis.scope === "league" ? "reference" : "own"}`} data-testid="board-summary" data-scope={analysis.scope}>
                {analysis.scope === "none" ? (
                  <p>{analysis.theirs ? t.board.summaryEmpty : t.board.summaryNoPick}</p>
                ) : (
                  <>
                    <span className={`source-tag ${analysis.scope === "league" ? "reference" : "own"}`}>
                      {analysis.scope === "league" ? t.board.sourceReference : t.board.sourceOwn}
                    </span>
                    <p>
                      {analysis.scope === "league"
                        ? t.board.summaryReference(analysis.rows.length)
                        : analysis.counts.judgeable > 0
                          ? t.board.summaryOwn(analysis.counts.involved, analysis.counts.judgeable)
                          : t.board.cardUnjudgeable}
                    </p>
                  </>
                )}
                {row && (
                  <>
                    <div className="first-involvement">
                      {row.judgement.state === "involved" && involved ? (
                        <>
                          <Face name={row.game.teams[row.opponentSide].champions.jungle} position="jungle" size={32} tone="theirs" decorative />
                          <span data-testid="first-involvement">
                            {t.board.firstInvolvement(nameOf(row.game.teams[row.opponentSide].champions.jungle), formatClock(involved.t))}
                          </span>
                        </>
                      ) : (
                        <span>{t.board.noInvolvement}</span>
                      )}
                    </div>
                    <button type="button" className="secondary scene-link" data-testid="open-scene" onClick={() => dispatch({ type: "openScene" })}>
                      {t.board.openScene} ↗
                    </button>
                  </>
                )}
              </div>
            </>
          ) : (
            <div className="jungle-center">
              <p className="chooser-note">{t.board.jungleNote}</p>
              <div className="vsline">
                {preview ? <Face name={preview} position="jungle" size={60} tone="ours" decorative /> : <span className="face empty" style={{ ["--sz" as string]: "60px" }}>+</span>}
                <span className="vs">{t.versus}</span>
                {baseline.jungle ? <Face name={baseline.jungle} position="jungle" size={60} tone="theirs" decorative /> : <span className="vs">—</span>}
              </div>
            </div>
          )}

          <div className="confirm-bar">
            <div className="confirm-actions">
              {preview && preview === confirmed ? (
                <button type="button" className="confirm done" data-testid="confirm-pick" aria-disabled="true">
                  ✓ {t.board.confirmed(nameOf(preview))}
                </button>
              ) : (
                <button
                  type="button"
                  className="confirm primary"
                  data-testid="confirm-pick"
                  aria-disabled={!preview || block !== null}
                  onClick={() => {
                    if (preview && !block) dispatch({ type: "confirmPick" });
                  }}
                >
                  {preview ? t.board.confirm(nameOf(preview), t.position[slot]) : t.board.noPreview}
                </button>
              )}
              <button
                type="button"
                className="secondary"
                data-testid="undo-draft"
                aria-disabled={draft.history.length === 0}
                title={draft.history.length === 0 ? t.board.undoEmpty : t.board.undoLast}
                onClick={() => {
                  if (draft.history.length > 0) dispatch({ type: "undoDraft" });
                }}
              >
                ↶ {t.board.undo}
              </button>
            </div>
            <p className={`confirm-note${block ? " blocked" : ""}`} role="status" data-testid="confirm-note">
              {block ? t.board.confirmBlocked(exclusionText(t, block)) : t.board.previewNote}
            </p>
          </div>

          <ChampionChooser state={state} baseline={baseline} pools={pools} dispatch={dispatch} />
        </section>

        <TeamPanel side="theirs" title={theirTeam} rows={rows.theirs} bans={draft.bans.theirs} state={state} dispatch={dispatch} />
      </div>

      <div className="screen-foot">
        <span>{t.board.hint}</span>
        <button type="button" className="secondary" onClick={() => dispatch({ type: "goto", screen: "lanes" })}>
          {t.board.toLanes}
        </button>
      </div>
    </div>
  );
}

