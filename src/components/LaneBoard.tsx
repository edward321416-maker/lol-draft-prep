import type { Dispatch, ReactNode } from "react";
import { useI18n } from "../i18n";
import type { LaneAnalysis } from "../logic/analysis";
import { LANES, type Lane } from "../model/game-record";
import type { Action, AppState } from "../state/app";
import type { AppView } from "../state/view";
import { describePressure, type LanePressure } from "../logic/pressure";
import { MIN_SAMPLE_GAMES } from "../logic/sample";
import { setLabel } from "./format";

/** The numbers and the one-line note a lane card shows, from the opponent's own games only. */
export function laneSummary(
  t: ReturnType<typeof useI18n>["t"],
  analysis: LaneAnalysis,
): { rate: ReactNode; note: string | null } {
  const { counts, theirs, scope, rows } = analysis;
  if (!theirs) return { rate: <span className="rate-text">{t.laneCard.noGames}</span>, note: t.laneCard.noOpponentPick };
  if (counts.matched === 0) {
    return {
      rate: <span className="rate-text">{t.laneCard.noGames}</span>,
      note: scope === "league" ? t.laneCard.reference(rows.length) : t.laneCard.noReference,
    };
  }
  if (counts.judgeable === 0) {
    return {
      rate: <span className="rate-text">{t.laneCard.notEnoughData}</span>,
      note: t.laneCard.matchedOnly(counts.matched),
    };
  }
  return {
    rate: (
      <>
        <strong>{counts.involved}</strong> / {counts.judgeable}
      </>
    ),
    note:
      counts.matched !== counts.judgeable ? t.laneCard.judgeableOfMatched(counts.judgeable, counts.matched) : null,
  };
}

const percent = (share: number) => Math.round(share * 100);

/**
 * How often the opponent's jungler came or fought in this lane over all its games, with a 95% interval,
 * next to the league's share and whether the two really differ.
 */
export function Pressure({
  pressure,
  windowSeconds,
  details = false,
}: {
  pressure: LanePressure;
  windowSeconds: number;
  /** Show the 95% interval; it is folded away until the coach asks for the details. */
  details?: boolean;
}) {
  const { t } = useI18n();
  const { team } = pressure;
  const summary = describePressure(pressure);
  const few = team.judged < MIN_SAMPLE_GAMES;
  return (
    <span
      className={`lane-pressure${few ? " few" : ""}`}
      title={t.laneCard.pressureTitle(t.conditions.windowName(windowSeconds))}
      data-testid="lane-pressure"
      data-fact="pressure"
    >
      <span className="pressure-label">{t.laneCard.pressure}</span>{" "}
      {team.judged === 0 ? (
        t.laneCard.pressureNone
      ) : (
        <>
          <strong>{t.laneCard.pressureValue(team.involved, team.judged)}</strong>
          {few && <span className="tag muted">{t.laneCard.pressureFew}</span>}
          {details && summary.interval && (
            <span className="pressure-interval">
              {" "}
              · {t.laneCard.pressureInterval(percent(summary.interval.low), percent(summary.interval.high))}
            </span>
          )}
          {summary.leagueShare !== null && ` · ${t.laneCard.pressureLeague(percent(summary.leagueShare))}`}
          {summary.verdict && (
            <span className={`tag pressure-verdict ${summary.verdict}`}>{t.laneCard.pressureVerdict[summary.verdict]}</span>
          )}
        </>
      )}
    </span>
  );
}

export function LaneBoard({
  view,
  state,
  details,
  dispatch,
}: {
  view: AppView;
  state: AppState;
  details: boolean;
  dispatch: Dispatch<Action>;
}) {
  const { t } = useI18n();
  return (
    <div className="lane-board" id="lanes" role="group" aria-label={t.lanesGroup}>
      {LANES.map((lane: Lane) => {
        const analysis = view.analyses[lane];
        const { rate, note } = laneSummary(t, analysis);
        return (
          <button
            key={lane}
            type="button"
            className="lane"
            data-lane={lane}
            data-slot={state.lanes[lane].active}
            aria-pressed={state.lane === lane}
            onClick={() => dispatch({ type: "selectLane", lane })}
          >
            <span className="lane-name">{t.lane[lane]}</span>
            <span className="matchup">
              <span>{setLabel(lane, analysis.ours)}</span>
              <span className="versus">{t.versus}</span>
              <span>{analysis.theirs ? setLabel(lane, analysis.theirs) : "—"}</span>
            </span>
            <span className="lane-rate" data-fact="count">
              {rate}
              <small>{t.laneCard.unit(t.conditions.windowName(state.window))}</small>
            </span>
            <Pressure pressure={view.pressures[lane]} windowSeconds={state.window} details={details} />
            <span className="lane-note">{note}</span>
          </button>
        );
      })}
    </div>
  );
}
