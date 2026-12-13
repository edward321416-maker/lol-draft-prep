import { useEffect, useState, type Dispatch, type Ref } from "react";
import { useI18n } from "../i18n";
import type { Messages } from "../i18n/en";
import type { JudgedMatch } from "../logic/judge";
import type { Lane } from "../model/game-record";
import { formatClock } from "../logic/scenes";
import type { Action, AppState } from "../state/app";
import type { AppView } from "../state/view";
import { gameOptionLabel, sceneParticipants, sceneTitle, setLabel, teamsLabel } from "./format";
import { MatchMap } from "./MatchMap";
import { positionsTrackedFrom } from "../logic/positions";

const STEP_MS = 1250;

function verdictText(t: Messages, row: JudgedMatch, lane: Lane, windowSeconds: number): string {
  const { judgement, game, opponentSide } = row;
  switch (judgement.state) {
    case "involved":
      // A kill row next to a fight is the same moment: list each second once.
      return t.evidence.verdict.involved(game.teams[opponentSide].champions.jungle, [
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

export function EvidencePanel({
  view,
  state,
  dispatch,
  headingRef,
}: {
  view: AppView;
  state: AppState;
  dispatch: Dispatch<Action>;
  headingRef: Ref<HTMLHeadingElement>;
}) {
  const { t } = useI18n();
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
  const referenceTeams = row ? teamsLabel(row.game, t.versus) : "";
  const trackedFrom = row ? positionsTrackedFrom(row.game) : 0;

  return (
    <section className="panel evidence" aria-labelledby="evidence-title">
      <div className="section-title">
        <h2 id="evidence-title" tabIndex={-1} ref={headingRef}>
          {t.evidence.title}
        </h2>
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
        <div className="empty">{emptyText}</div>
      ) : (
        <>
          <div className="evidence-grid">
            <MatchMap
              game={row.game}
              lane={lane}
              scene={scene}
              opponentSide={row.opponentSide}
              trackedFrom={trackedFrom}
            />
            <div className="timeline">
              <h3>{setLabel(lane, view.current.ours)} {t.versus} {setLabel(lane, view.current.theirs)}</h3>
              {row.scope === "league" && (
                <p className="similar" data-testid="league-reference">
                  {t.evidence.referenceLine(referenceTeams, row.game.patch)}
                </p>
              )}
              {row.scope === "league" && <p className="facts">{t.evidence.referenceNote}</p>}
              <p className="facts">
                {t.evidence.gameFacts(
                  row.game.teams.blue.name,
                  row.game.teams.red.name,
                  row.game.gameNumber,
                  row.game.patch,
                  row.game.league,
                )}
              </p>
              <p className="verdict" data-state={row.judgement.state}>
                {verdictText(t, row, lane, state.window)}
              </p>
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
                    const names = sceneParticipants(t, row.game, row.opponentSide, entry);
                    return (
                      <button
                        key={entry.eventIndex}
                        type="button"
                        className={`event${entry.engages ? " engage" : ""}`}
                        aria-pressed={scene?.eventIndex === entry.eventIndex}
                        data-time={entry.event.t}
                        onClick={() => pick(index)}
                      >
                        <time>{formatClock(entry.event.t)}</time>
                        <span>
                          <strong>
                            {sceneTitle(t, entry)}
                            {entry.engages && entry.event.type !== "gank" && <span className="tag">{t.timeline.jungleTag}</span>}
                            {entry.event.positions.status === "none" ? (
                              <span className="tag muted">{t.timeline.noPositionTag}</span>
                            ) : (
                              entry.event.t < trackedFrom && <span className="tag muted">{t.timeline.snapshotTag}</span>
                            )}
                          </strong>
                          {names && <small>{names}</small>}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {scenes.length > 0 && scene && (
            <div className="playback">
              <button type="button" onClick={togglePlay}>
                {playing ? t.playback.pause : t.playback.play}
              </button>
              <button type="button" aria-label={t.playback.previous} disabled={sceneIndex <= 0} onClick={() => pick(sceneIndex - 1)}>
                ‹
              </button>
              <input
                type="range"
                min={0}
                max={scenes.length - 1}
                value={Math.max(sceneIndex, 0)}
                aria-label={t.playback.slider}
                aria-valuetext={t.playback.valueText(formatClock(scene.event.t), sceneTitle(t, scene))}
                onChange={(event) => pick(Number(event.target.value))}
              />
              <button type="button" aria-label={t.playback.next} disabled={sceneIndex >= scenes.length - 1} onClick={() => pick(sceneIndex + 1)}>
                ›
              </button>
              <output>{t.playback.position(formatClock(scene.event.t), sceneIndex + 1, scenes.length)}</output>
            </div>
          )}
        </>
      )}
    </section>
  );
}
