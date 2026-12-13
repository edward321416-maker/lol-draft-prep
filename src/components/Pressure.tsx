import { useI18n } from "../i18n";
import { describePressure, type LanePressure } from "../logic/pressure";
import { MIN_SAMPLE_GAMES } from "../logic/sample";

const percent = (share: number) => Math.round(share * 100);

/**
 * How often the opponent's jungler came or fought in this lane over all its games, with a 95% interval,
 * next to the league's share and whether the two really differ. The bar shows the team's share as the fill and the
 * league's share as a tick.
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
      {team.judged === 0 ? (
        <span className="pressure-head">
          <span className="pressure-label">{t.laneCard.pressure}</span> {t.laneCard.pressureNone}
        </span>
      ) : (
        <>
          <span className="pressure-head">
            <span className="pressure-label">{t.laneCard.pressure}</span> <strong>{t.laneCard.pressureValue(team.involved, team.judged)}</strong>
            {few && <span className="tag muted">{t.laneCard.pressureFew}</span>}
          </span>
          <span className="pressure-bar" aria-hidden="true">
            <span className="pressure-fill" style={{ width: `${percent(summary.teamShare ?? 0)}%` }} />
            {summary.leagueShare !== null && <span className="pressure-mark" style={{ left: `${percent(summary.leagueShare)}%` }} />}
          </span>
          <span className="pressure-foot">
            {summary.leagueShare !== null && <span>{t.laneCard.pressureLeague(percent(summary.leagueShare))}</span>}
            {details && summary.interval && (
              <span className="pressure-interval">
                {t.laneCard.pressureInterval(percent(summary.interval.low), percent(summary.interval.high))}
              </span>
            )}
            {summary.verdict && (
              <span className={`tag pressure-verdict ${summary.verdict}`}>{t.laneCard.pressureVerdict[summary.verdict]}</span>
            )}
          </span>
        </>
      )}
    </span>
  );
}
