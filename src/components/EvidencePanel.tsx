import { useEffect, useState, type Dispatch, type ReactNode, type Ref } from "react";
import { useChampionName, useI18n } from "../i18n";
import type { Messages } from "../i18n/en";
import type { JudgedMatch } from "../logic/judge";
import { LANE_POSITIONS, otherSide, type Lane, type LaneSet } from "../model/game-record";
import { formatClock } from "../logic/scenes";
import type { Action, AppState } from "../state/app";
import type { AppView } from "../state/view";
import { Face, LaneSetFaces } from "./Face";
import { gameOptionLabel, sceneParticipants, sceneTitle, teamsLabel } from "./format";
import { MatchMap } from "./MatchMap";
import { positionsTrackedFrom } from "../logic/positions";

const STEP_MS = 1250;

function verdictText(t: Messages, nameOf: (name: string) => string, row: JudgedMatch, lane: Lane, windowSeconds: number): string {
  const { judgement, game, opponentSide } = row;
  switch (judgement.state) {
    case "involved":
      // A kill row next to a fight is the same moment: list each second once.
      return t.evidence.verdict.involved(nameOf(game.teams[opponentSide].champions.jungle), [
        ...new Set(judgement.fights.map((fight) => formatClock(fight.t))),
      ]);
    case "no_fight":
      return t.evidence.verdict.noFight(formatClock(windowSeconds));
    case "insufficient":
      if (judgement.reason === "lane") {
        return game.laneAssignment[lane] === "swapped" ? t.evidence.verdict.laneSwapped : t.evidence.verdict.laneUnclear;
      }
      return t.evidence.verdict.coverage(formatClock(game.earlyCoverage.toSeconds));
  }
}

/** The champions the game's two sides played in the lane. */
function gameSet(row: JudgedMatch, lane: Lane, side: "opponent" | "candidate"): LaneSet {
  const teamSide = side === "opponent" ? row.opponentSide : otherSide(row.opponentSide);
  const set: LaneSet = {};
  for (const position of LANE_POSITIONS[lane]) set[position] = row.game.teams[teamSide].champions[position];
  return set;
}

/**
 * The evidence game of the open lane and candidate: where it comes from (the opponent's own game, or another team's game
 * from the same league as a reference), the map at the open scene, the key moments, and the playback. The game list says
 * when the jungler first got involved in each game; the map's badge says which scene is open: they are different times.
 */
export function EvidencePanel({
  view,
  state,
  dispatch,
  headingRef,
  lead,
  controls,
}: {
  view: AppView;
  state: AppState;
  dispatch: Dispatch<Action>;
  headingRef: Ref<HTMLHeadingElement>;
  /** Drawn before the heading in the panel's header row: the way back to the screen this one was opened from. */
  lead?: ReactNode;
  /** Drawn between the heading and the game picker: which candidate's games are shown. */
  controls?: ReactNode;
}) {
  const { t } = useI18n();
  const nameOf = useChampionName();
  const { rows, row, scenes, scene, missing } = view.evidence;
  const lane = state.lane;
  const [playing, setPlaying] = useState(false);
  const sceneIndex = scene ? scenes.findIndex((s) => s.eventIndex === scene.eventIndex) : -1;
  const gameId = row?.game.gameId;

  // Playback: step to the next scene every moment until the last one.
  useEffect(() => {
    if (!playing || !row) return;
    if (sceneIndex >= scenes.length - 1) {
      setPlaying(false);
      return;
    }
    const timer = setTimeout(() => {
      dispatch({ type: "selectScene", gameId: row.game.gameId, eventIndex: scenes[sceneIndex + 1]!.eventIndex });
    }, STEP_MS);
    return () => clearTimeout(timer);
  }, [playing, row, scenes, sceneIndex, dispatch]);

  // Another game, lane or candidate: stop playing.
  useEffect(() => {
    setPlaying(false);
  }, [gameId, lane]);

  const pick = (index: number) => {
    const next = scenes[index];
    if (!row || !next) return;
    setPlaying(false);
    dispatch({ type: "selectScene", gameId: row.game.gameId, eventIndex: next.eventIndex });
  };

  const togglePlay = () => {
    if (playing) {
      setPlaying(false);
      return;
    }
    if (!row || scenes.length === 0) return;
    dispatch({ type: "selectScene", gameId: row.game.gameId, eventIndex: scenes[0]!.eventIndex });
    setPlaying(true);
  };

  const emptyText = view.current.theirs ? t.evidence.emptyNone : t.evidence.emptyNoPick;
  const trackedFrom = row ? positionsTrackedFrom(row.game) : 0;
  const reference = row?.scope === "league";
  const firstFight = row?.judgement.state === "involved" ? row.judgement.fights[0] : undefined;
  const opponent = view.opponent?.name ?? "";

  return (
    <section className="panel evidence" aria-labelledby="evidence-title">
      <div className="section-title">
        {lead}
        <h2 id="evidence-title" tabIndex={-1} ref={headingRef}>
          {t.evidence.title}
        </h2>
        {controls}
        <div className="case-control">
          <label htmlFor="evidence-game-select">{t.evidence.gameSelect}</label>
          <select
            id="evidence-game-select"
            className="case-select"
            value={row?.game.gameId ?? ""}
            disabled={rows.length === 0}
            onChange={(event) => dispatch({ type: "selectGame", gameId: event.target.value })}
          >
            {rows.map((candidate) => (
              <option key={candidate.game.gameId} value={candidate.game.gameId}>
                {gameOptionLabel(t, candidate, lane)}
              </option>
            ))}
          </select>
        </div>
      </div>

      {missing && (
        <p className="notice" role="status">
          {t.evidence.memoMissing}
        </p>
      )}

      {!row ? (
        <div className="empty-state">{emptyText}</div>
      ) : (
        <>
          <div className="evidence-grid">
            <div className="map-col">
              <MatchMap game={row.game} scene={scene} opponentSide={row.opponentSide} trackedFrom={trackedFrom} />
              {scenes.length > 0 && scene && (
                <div className="playback">
                  <div className="rail-controls">
                    <button type="button" className="play" onClick={togglePlay}>
                      {playing ? t.playback.pause : t.playback.play}
                    </button>
                    <button type="button" aria-label={t.playback.previous} disabled={sceneIndex <= 0} onClick={() => pick(sceneIndex - 1)}>
                      ‹
                    </button>
                    <button type="button" aria-label={t.playback.next} disabled={sceneIndex >= scenes.length - 1} onClick={() => pick(sceneIndex + 1)}>
                      ›
                    </button>
                    <output>{t.playback.position(formatClock(scene.event.t), sceneIndex + 1, scenes.length)}</output>
                  </div>
                  <div className="rail">
                    <input
                      type="range"
                      min={0}
                      max={scenes.length - 1}
                      value={Math.max(sceneIndex, 0)}
                      aria-label={t.playback.slider}
                      aria-valuetext={t.playback.valueText(formatClock(scene.event.t), sceneTitle(t, scene))}
                      onChange={(event) => pick(Number(event.target.value))}
                    />
                    <ol className="rail-ticks" aria-hidden="true">
                      {scenes.map((entry, index) => (
                        <li
                          key={entry.eventIndex}
                          className={`${entry.engages ? "engage" : ""}${index === sceneIndex ? " current" : ""}`.trim()}
                          style={{ ["--p" as string]: scenes.length > 1 ? index / (scenes.length - 1) : 0 }}
                        >
                          {formatClock(entry.event.t)}
                        </li>
                      ))}
                    </ol>
                  </div>
                </div>
              )}
            </div>
            <div className={`timeline ${reference ? "reference" : "own"}`} data-scope={row.scope}>
              <div className="source-row">
                <span className={`source-tag ${reference ? "reference" : "own"}`} data-testid="source-tag">
                  {reference ? t.scene.sourceReference : t.scene.sourceOwn}
                </span>
                <span className="source-count">
                  {reference
                    ? t.scene.referenceCount(opponent, view.current.counts.matched, rows.length)
                    : t.scene.ownCount(view.current.counts.judgeable)}
                </span>
              </div>
              <h3 className="game-title">{teamsLabel(row.game, t.versus)}</h3>
              {reference && (
                <p className="similar visually-hidden" data-testid="league-reference">
                  {t.evidence.referenceLine(teamsLabel(row.game, t.versus), row.game.patch)}
                </p>
              )}
              {reference && <p className="facts">{t.evidence.referenceNote}</p>}
              <p className="facts">
                {t.evidence.gameFacts(row.game.teams.blue.name, row.game.teams.red.name, row.game.gameNumber, row.game.patch, row.game.league)}
              </p>
              <div className="combos">
                <LaneSetFaces lane={lane} set={gameSet(row, lane, "candidate")} tone="ours" size={36} />
                <span className="vs">{t.versus}</span>
                <LaneSetFaces lane={lane} set={gameSet(row, lane, "opponent")} tone={reference ? "reference" : "theirs"} size={36} />
              </div>
              <p className="verdict" data-state={row.judgement.state}>
                {verdictText(t, nameOf, row, lane, state.window)}
              </p>
              <div className="moments-head">
                <h4>{t.scene.keyEvents(t.lane[lane])}</h4>
                <span className="first-involvement" data-testid="first-involvement-time">
                  {t.scene.firstInvolvement} <time>{firstFight ? formatClock(firstFight.t) : "—"}</time>
                </span>
              </div>
              {trackedFrom > 0 && (
                <p className="gap-band" data-testid="position-gap">
                  {t.timeline.gapBand(formatClock(trackedFrom))}
                </p>
              )}
              {scenes.length === 0 ? (
                <p className="facts">{t.timeline.empty}</p>
              ) : (
                <div className="event-list" role="group" aria-label={t.timeline.group}>
                  {scenes.map((entry, index) => {
                    const names = sceneParticipants(t, row.game, row.opponentSide, entry, nameOf);
                    const current = scene?.eventIndex === entry.eventIndex;
                    return (
                      <button
                        key={entry.eventIndex}
                        type="button"
                        className={`event${entry.engages ? " engage" : ""}`}
                        aria-pressed={current}
                        data-time={entry.event.t}
                        onClick={() => pick(index)}
                      >
                        <time>{formatClock(entry.event.t)}</time>
                        <span className="event-body">
                          <strong>
                            {sceneTitle(t, entry)}
                            {entry.engages && entry.event.type !== "gank" && <span className="tag">{t.timeline.jungleTag}</span>}
                            {entry.event.positions.status === "none" ? (
                              <span className="tag muted">{t.timeline.noPositionTag}</span>
                            ) : (
                              entry.event.t < trackedFrom && <span className="tag muted">{t.timeline.snapshotTag}</span>
                            )}
                            {current && <span className="tag current">{t.scene.currentScene}</span>}
                          </strong>
                          {names && <small>{names}</small>}
                        </span>
                        {entry.engages && (
                          <Face name={row.game.teams[row.opponentSide].champions.jungle} position="jungle" size={30} tone="theirs" decorative />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

        </>
      )}
    </section>
  );
}
