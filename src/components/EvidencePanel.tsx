import { useEffect, useLayoutEffect, useRef, useState, type Dispatch, type ReactNode, type Ref } from "react";
import { useChampionName, useI18n } from "../i18n";
import type { Messages } from "../i18n/en";
import type { JudgedMatch } from "../logic/judge";
import { LANE_POSITIONS, otherSide, type Lane, type LaneSet } from "../model/game-record";
import { formatClock } from "../logic/scenes";
import { deltaFromFirst, firstInvolvementIndex, firstInvolvementSeconds, roster, stepObservation, timeAxis } from "../logic/sceneFocus";
import type { Action, AppState } from "../state/app";
import type { AppView } from "../state/view";
import { LaneSetFaces } from "./Face";
import { gameOptionLabel, sceneParticipants, sceneTitle, teamsLabel } from "./format";
import { MatchMap } from "./MatchMap";
import { MomentCard } from "./MomentCard";
import { VIDEO_ENABLED } from "../demo";
import { recordingText } from "../i18n/recording";
import { ConnectRecording, RecordingPlayer, useRecording, type PlayerActions } from "./Recording";
import { SceneRail } from "./SceneRail";
import { positionsTrackedFrom } from "../logic/positions";

const STEP_MS = 1250;
/** The map and the timeline sit side by side above this width (the grid is one column from 960px down). */
const SIDE_BY_SIDE = "(min-width: 961px)";
/** The four observations in the short example never need a nested scroll area. */
const SHORT_LIST = 4;
const LIST_MARGIN_BELOW = 12;

function verdictText(t: Messages, nameOf: (name: string) => string, row: JudgedMatch, lane: Lane, windowSeconds: number): string {
  const { judgement, game, opponentSide } = row;
  switch (judgement.state) {
    case "involved":
      // A kill row next to a fight is the same moment: list each second once.
      return (row.scope === "league" ? t.evidence.verdict.reference : t.evidence.verdict.involved)(nameOf(game.teams[opponentSide].champions.jungle), [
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
 * The evidence game of the open lane and candidate (or of the practice combination): where it comes from (the opponent's own
 * game, or another team's game from the same league as a reference), the map at the open scene with the rail under it,
 * what that moment is and how far it is from the jungler's first involvement, and the key moments beside it. The game list
 * says when the jungler first got involved in each game; the map's badge says which scene is open: they are different times.
 * Nothing plays until the coach asks, and playback steps one scene at a time (it is not real time).
 */
export function EvidencePanel({
  view,
  state,
  dispatch,
  headingRef,
  lead,
  virtual,
  controls,
}: {
  view: AppView;
  state: AppState;
  dispatch: Dispatch<Action>;
  headingRef: Ref<HTMLHeadingElement>;
  /** Drawn before the heading in the panel's header row: the way back to the screen this one was opened from. */
  lead?: ReactNode;
  virtual: boolean;
  /** Drawn between the heading and the game picker: which candidate's games are shown. */
  controls?: ReactNode;
}) {
  const { t, locale } = useI18n();
  const text = recordingText[locale];
  const nameOf = useChampionName();
  const { rows, row, scenes, scene, missing } = view.sceneEvidence;
  const lane = view.sceneLane;
  const [playing, setPlaying] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  const [hover, setHover] = useState<string | null>(null);
  const [pinned, setPinned] = useState<string | null>(null);
  const sceneIndex = scene ? scenes.findIndex((s) => s.eventIndex === scene.eventIndex) : -1;
  const listRef = useRef<HTMLDivElement>(null);
  const gameId = row?.game.gameId;
  const highlight = hover ?? pinned;
  // A local file belongs to the exact evidence game, never to a slot or the current row number.
  const identity = row ? JSON.stringify([state.opponentId, row.scope, gameId, row.game.gameNumber, row.game.teams.blue.id, row.game.teams.red.id]) : "";
  const label = row ? [virtual ? text.virtual : null, teamsLabel(row.game, t.versus), text.gameNumber(row.game.gameNumber), row.game.patch, gameId].filter(Boolean).join(" · ") : "";
  const library = useRecording(identity);
  const recording = VIDEO_ENABLED ? library.recording : undefined;
  const player = useRef<PlayerActions>(null);
  const [mapMode, setMapMode] = useState(false);
  const showVideo = !!recording && !mapMode;
  function stop() {
    setPlaying(false);
    player.current?.pause();
  }

  // Playback: step to the next scene every moment until the last one.
  useEffect(() => {
    if (!playing || !row || recording) return;
    if (sceneIndex >= scenes.length - 1) {
      setPlaying(false);
      return;
    }
    const timer = setTimeout(() => {
      dispatch({ type: "selectScene", gameId: row.game.gameId, eventIndex: scenes[sceneIndex + 1]!.eventIndex });
    }, STEP_MS);
    return () => clearTimeout(timer);
  }, [playing, row, scenes, sceneIndex, dispatch, recording]);

  // Another game, lane, window or combination: stop playing, and let go of a player pointed at.
  const resetKey = JSON.stringify([identity, lane, state.window, view.combo, view.sceneOurs, view.sceneTheirs]);
  useLayoutEffect(() => {
    setPlaying(false);
    setMapMode(false);
    setPinned(null);
    setHover(null);
  }, [resetKey]);

  // Only the long list beside the map can scroll. Keep the selected row and its focus outline
  // in that list without moving the page or taking focus from the rail or step buttons.
  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list || scenes.length <= SHORT_LIST) return;
    const fit = () => {
      if (!window.matchMedia(SIDE_BY_SIDE).matches) {
        list.style.maxHeight = "";
        return;
      }
      const open = list.querySelector<HTMLElement>('[aria-pressed="true"]');
      if (!open) return;
      const pad = parseFloat(getComputedStyle(list).paddingTop);
      const top = list.getBoundingClientRect().top + window.scrollY;
      const available = Math.floor(window.innerHeight - top - LIST_MARGIN_BELOW);
      list.style.maxHeight = `${Math.max(available, open.offsetHeight + 2 * pad)}px`;
      const above = open.offsetTop - pad;
      const below = open.offsetTop + open.offsetHeight + pad - list.clientHeight;
      if (above < list.scrollTop) list.scrollTop = above;
      else if (below > list.scrollTop) list.scrollTop = below;
    };
    fit();
    window.addEventListener("resize", fit);
    const watcher = typeof ResizeObserver === "undefined" || !list.parentElement ? null : new ResizeObserver(fit);
    if (watcher && list.parentElement) watcher.observe(list.parentElement);
    return () => {
      window.removeEventListener("resize", fit);
      watcher?.disconnect();
      list.style.maxHeight = "";
    };
  }, [gameId, sceneIndex, scenes.length, showVideo]);

  const pick = (index: number, lead = false) => {
    const target = scenes[index];
    if (!row || !target) return;
    setPlaying(false);
    setPinned(null);
    if (recording) player.current?.jump(target.event.t, lead);
    dispatch({ type: "selectScene", gameId: row.game.gameId, eventIndex: target.eventIndex });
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

  const emptyText = view.sceneTheirs ? t.evidence.emptyNone : t.evidence.emptyNoPick;
  const trackedFrom = row ? positionsTrackedFrom(row.game) : 0;
  const reference = row?.scope === "league";
  const first = firstInvolvementSeconds(row);
  const firstIndex = firstInvolvementIndex(scenes, first);
  const opponent = view.opponent?.name ?? "";
  const entries = row && scene ? roster(row.game, scene, row.opponentSide, lane) : [];
  const canZoom = entries.some((entry) => entry.observed);
  const axis = timeAxis([...scenes.map((entry) => entry.event.t), ...(first !== null ? [first] : [])], state.window);
  const previous = scene ? stepObservation(scenes, sceneIndex, -1) : null;
  const following = scene ? stepObservation(scenes, sceneIndex, 1) : null;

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
          <div className="scene-meta">
            <div className="source-row">
              <span className={`source-tag ${reference ? "reference" : "own"}`} data-testid="source-tag">
                {reference ? t.scene.sourceReference : t.scene.sourceOwn}
              </span>
              <span className="source-count">
                {reference
                  ? t.scene.referenceCount(opponent, view.sceneCurrent.counts.matched, rows.length)
                  : t.scene.ownCount(view.sceneCurrent.counts.judgeable)}
              </span>
            </div>
            <h3 className="game-title">{teamsLabel(row.game, t.versus)}</h3>
            {VIDEO_ENABLED && <ConnectRecording key={resetKey} label={label} attached={!!recording} pause={stop} assign={file => {
              stop();
              setMapMode(false);
              library.assign(file);
            }} />}
            {reference && (
              <p className="similar visually-hidden" data-testid="league-reference">
                {t.evidence.referenceLine(teamsLabel(row.game, t.versus), row.game.patch)}
              </p>
            )}
            <p className="facts">
              {reference ? `${t.evidence.referenceNote} ` : ""}
              {t.evidence.gameFacts(row.game.teams.blue.name, row.game.teams.red.name, row.game.gameNumber, row.game.patch, row.game.league)}
            </p>
            <div className="combos">
              <LaneSetFaces lane={lane} set={gameSet(row, lane, "candidate")} tone="ours" size={28} />
              <span className="vs">{t.versus}</span>
              <LaneSetFaces lane={lane} set={gameSet(row, lane, "opponent")} tone={reference ? "reference" : "theirs"} size={28} />
            </div>
          </div>

          <div className="evidence-grid" data-video={showVideo} data-linked={!!recording}>
            <div className="map-col">
              {recording && <>
                <div className="clip-tools clip-views">
                  <button type="button" className="chip" data-testid="view-video" aria-pressed={showVideo} onClick={() => setMapMode(false)}>{text.video}</button>
                  <button type="button" className="chip" data-testid="view-map" aria-pressed={mapMode} onClick={() => { stop(); setMapMode(true); }}>{text.map}</button>
                  <button type="button" hidden={mapMode} className="secondary lead-in" data-testid="lead-in" disabled={firstIndex < 0} onClick={() => pick(firstIndex, true)}>
                    {firstIndex < 0 ? text.noFirst : text.lead}
                  </button>
                  <span>{text.manual}</span>
                </div>
                <RecordingPlayer key={resetKey} recording={recording} sceneTime={scene?.event.t} label={label} controls={player} mapMode={mapMode} />
              </>}
              <MatchMap game={row.game} scene={scene} opponentSide={row.opponentSide} lane={lane} trackedFrom={trackedFrom} zoomed={zoomed} highlight={highlight} />
              {scenes.length > 0 && scene && axis && (
                <div className="playback">
                  <div className="rail-controls">
                    {!recording && <button type="button" className="play" title={t.focus.byScene} onClick={togglePlay}>
                      {playing ? t.playback.pause : t.playback.play}
                    </button>}
                    <button
                      type="button"
                      data-testid="prev-observation"
                      aria-label={t.focus.nav.previous}
                      aria-disabled={previous === null}
                      title={previous === null ? t.focus.nav.noPrevious : t.focus.nav.skip}
                      onClick={() => {
                        if (previous !== null) pick(previous);
                      }}
                    >
                      ‹ {t.focus.nav.previousShort}
                    </button>
                    <button
                      type="button"
                      data-testid="next-observation"
                      aria-label={t.focus.nav.next}
                      aria-disabled={following === null}
                      title={following === null ? t.focus.nav.noNext : t.focus.nav.skip}
                      onClick={() => {
                        if (following !== null) pick(following);
                      }}
                    >
                      {t.focus.nav.nextShort} ›
                    </button>
                    <output>{recording && text.record + " · "}{t.playback.position(formatClock(scene.event.t), sceneIndex + 1, scenes.length)}</output>
                  </div>
                  <SceneRail
                    scenes={scenes}
                    index={sceneIndex}
                    axis={axis}
                    first={first}
                    trackedFrom={trackedFrom}
                    windowSeconds={state.window}
                    valueText={t.playback.valueText(formatClock(scene.event.t), sceneTitle(t, scene))}
                    titleOf={(entry) => sceneTitle(t, entry)}
                    onPick={pick}
                  />
                  {scenes.length === 1 && <p className="rail-note single">{t.focus.single}</p>}
                </div>
              )}
            </div>
            <div className={`timeline ${reference ? "reference" : "own"}`} data-scope={row.scope}>
              {recording && scene && <p className="fixed-record" data-testid="fixed-record">{text.record} {formatClock(scene.event.t)} · {text.memo}</p>}
              {scene && (
                <MomentCard
                  row={row}
                  scene={scene}
                  entries={entries}
                  first={first}
                  firstIndex={firstIndex}
                  zoomed={!showVideo && zoomed}
                  linked={!!recording}
                  canZoom={canZoom}
                  highlight={highlight}
                  onHover={setHover}
                  onPin={(key) => setPinned((current) => (current === key ? null : key))}
                  onZoom={() => {
                    if (recording) { stop(); setMapMode(true); }
                    setZoomed(value => showVideo || !value);
                  }}
                  onFirst={() => pick(firstIndex)}
                />
              )}
              <p className="verdict" data-state={row.judgement.state}>
                {verdictText(t, nameOf, row, lane, state.window)}
              </p>
              <div className="moments-head">
                <h4>{t.scene.keyEvents(t.lane[lane])}</h4>
                <span className="first-involvement" data-testid="first-involvement-time">
                  {t.scene.firstInvolvement} <time>{first !== null ? formatClock(first) : "—"}</time>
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
                <div className="event-list" role="group" aria-label={t.timeline.group} ref={listRef}>
                  {scenes.map((entry, index) => {
                    const names = sceneParticipants(t, row.game, row.opponentSide, entry, nameOf);
                    const current = scene?.eventIndex === entry.eventIndex;
                    const delta = deltaFromFirst(entry.event.t, first);
                    const deltaLabel =
                      delta.relation === "before"
                        ? t.focus.deltaBefore(delta.seconds)
                        : delta.relation === "after"
                          ? t.focus.deltaAfter(delta.seconds)
                          : delta.relation === "at"
                            ? t.focus.deltaAt
                            : null;
                    return (
                      <button
                        key={entry.eventIndex}
                        type="button"
                        className={`event${entry.engages ? " engage" : ""}`}
                        aria-pressed={current}
                        data-time={entry.event.t}
                        data-relation={delta.relation}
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
                          {(deltaLabel || names) && (
                            <small>
                              {deltaLabel && (
                                <span className="event-delta">
                                  {delta.relation === "before" ? "◂ " : delta.relation === "after" ? "▸ " : "● "}
                                  {deltaLabel}
                                </span>
                              )}
                              {deltaLabel && names ? " · " : ""}
                              {names}
                            </small>
                          )}
                        </span>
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
