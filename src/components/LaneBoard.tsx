import type { Dispatch, ReactNode } from "react";
import { useI18n } from "../i18n";
import type { LaneAnalysis } from "../logic/analysis";
import { LANES, type Lane } from "../model/game-record";
import type { Action, AppState } from "../state/app";
import type { AppView } from "../state/view";
import { shareOf, type LanePressure } from "../logic/pressure";
import { MIN_LEAD_GAMES } from "../logic/laneLead";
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

/** How often the opponent's jungler came or fought in this lane over all its games, next to the league's share. */
function Pressure({ pressure }: { pressure: LanePressure }) {
  const { t } = useI18n();
  const { team, league } = pressure;
  const leagueShare = shareOf(league);
  return (
    <span
      className={`lane-pressure${team.judged < MIN_LEAD_GAMES ? " few" : ""}`}
      title={t.laneCard.pressureTitle}
      data-testid="lane-pressure"
    >
      <span className="pressure-label">{t.laneCard.pressure}</span>{" "}
      {team.judged === 0 ? (
        t.laneCard.pressureNone
      ) : (
        <>
          <strong>{t.laneCard.pressureValue(team.involved, team.judged)}</strong>
          {team.judged < MIN_LEAD_GAMES && <span className="tag muted">{t.laneCard.pressureFew}</span>}
          {leagueShare !== null && ` · ${t.laneCard.pressureLeague(Math.round(leagueShare * 100))}`}
        </>
      )}
    </span>
  );
}

export function LaneBoard({
  view,
  state,
  dispatch,
}: {
  view: AppView;
  state: AppState;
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
            aria-pressed={state.lane === lane}
            onClick={() => dispatch({ type: "selectLane", lane })}
          >
            <span className="lane-name">{t.lane[lane]}</span>
            <span className="matchup">
              <span>{setLabel(lane, analysis.ours)}</span>
              <span className="versus">{t.versus}</span>
              <span>{analysis.theirs ? setLabel(lane, analysis.theirs) : "—"}</span>
            </span>
            <span className="lane-rate">
              {rate}
              <small>{t.laneCard.unit}</small>
            </span>
            <Pressure pressure={view.pressures[lane]} />
            <span className="lane-note">{note}</span>
          </button>
        );
      })}
    </div>
  );
}
