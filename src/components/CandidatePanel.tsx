import type { Dispatch } from "react";
import { useI18n } from "../i18n";
import type { Messages } from "../i18n/en";
import type { LaneAnalysis } from "../logic/analysis";
import type { UsualPick } from "../logic/candidates";
import { LANE_POSITIONS, type Lane, type Position } from "../model/game-record";
import type { Action, AppState } from "../state/app";
import type { AppView } from "../state/view";
import type { LeadStat } from "../logic/laneLead";
import { MIN_SAMPLE_GAMES } from "../logic/sample";
import { setLabel, signed } from "./format";

function candidateCount(t: Messages, analysis: LaneAnalysis) {
  const { counts, theirs, scope, rows } = analysis;
  if (!theirs) return { main: <span>{t.laneCard.noGames}</span>, note: t.candidates.empty };
  if (counts.matched === 0) {
    return {
      main: <span>{t.candidates.noMatch}</span>,
      note: scope === "league" ? t.candidates.reference(rows.length) : t.candidates.noReference,
    };
  }
  if (counts.judgeable === 0) {
    return { main: <span>{t.candidates.allUnjudgeable(counts.matched)}</span>, note: null };
  }
  return {
    main: (
      <span>
        <strong>{counts.involved}</strong>
        <span className="denom">
          {" "}
          / {counts.judgeable} {t.candidates.games(counts.judgeable)}
        </span>
        {counts.judgeable < MIN_SAMPLE_GAMES && <span className="tag muted">{t.candidates.few}</span>}
      </span>
    ),
    note:
      counts.matched !== counts.judgeable ? t.candidates.judgeableOfMatched(counts.judgeable, counts.matched) : null,
  };
}

function interval(t: Messages, stat: LeadStat): string | null {
  return stat.low === null || stat.high === null ? null : t.candidates.lead.interval(signed(stat.low), signed(stat.high));
}

/** The candidate's gold lead over the opponent's usual pick, with how many games it stands on. */
function LeadBlock({ analysis, lane, slot }: { analysis: LaneAnalysis; lane: Lane; slot: number }) {
  const { t } = useI18n();
  const { lead } = analysis;
  if (!lead) return null;
  const copy = t.candidates.lead;
  const pair = copy.pair(lead.champions[0], lead.champions[1]);
  const label = lane === "bot" ? copy.labelAdc : copy.label;
  const stat = lead.at600;
  if (!stat) {
    return (
      <div className="lead muted" data-testid={`lead-${slot}`} title={copy.title}>
        <p className="lead-head">
          <span>{label}</span>
        </p>
        <p className="lead-detail">{copy.none(pair)}</p>
      </div>
    );
  }
  const few = stat.n < MIN_SAMPLE_GAMES;
  const pool = lead.pool === "league" ? lead.league : copy.poolAll;
  const later = lead.at900;
  const laterText = later ? `${signed(later.mean)}${interval(t, later) ? ` · ${interval(t, later)}` : ""}` : null;
  return (
    <div className={`lead${few ? " muted" : ""}`} data-testid={`lead-${slot}`} title={copy.title}>
      <p className="lead-head">
        <span>{label}</span>
        <strong>{signed(stat.mean)}</strong>
      </p>
      <p className="lead-detail">
        {interval(t, stat) && <>{interval(t, stat)} · </>}
        {copy.games(stat.n)}
        {few && <span className="tag muted">{copy.few}</span>}
      </p>
      <p className="lead-detail">
        {pair} · {pool}
      </p>
      {laterText && <p className="lead-detail lead-later">{copy.at900(laterText)}</p>}
    </div>
  );
}

/** "Usual pick Rumble · 8 of 47 games", then who it is tied with or who comes next. */
function usualText(t: Messages, lane: Lane, usual: UsualPick): string {
  const name = (set: UsualPick["set"]) => setLabel(lane, set);
  const head = t.candidates.usual(name(usual.set), usual.games, usual.total);
  const tied = usual.others.filter((other) => other.games === usual.games);
  if (tied.length > 0) return `${head} · ${t.candidates.usualTie(tied.map((other) => name(other.set)).join(", "))}`;
  const next = usual.others[0];
  return next ? `${head} · ${t.candidates.usualNext(`${name(next.set)} ${next.games}`)}` : head;
}

export function CandidatePanel({
  view,
  state,
  pools,
  dispatch,
}: {
  view: AppView;
  state: AppState;
  pools: Record<Position, string[]>;
  dispatch: Dispatch<Action>;
}) {
  const { t } = useI18n();
  const lane: Lane = state.lane;
  const laneState = state.lanes[lane];
  const theirs = view.current.theirs;
  const usual = view.current.usual;
  const positions = LANE_POSITIONS[lane];
  const fixed = lane === "bot" ? laneState.fixed : undefined;
  const moving = positions.find((position) => position !== fixed) ?? positions[0]!;
  const heldChampion = fixed ? laneState.slots[0][fixed] : undefined;

  return (
    <section className="panel candidate-panel" aria-labelledby="candidate-title">
      <h2 id="candidate-title">{t.candidates.title(t.lane[lane])}</h2>
      <p className="scope" data-testid="usual-pick">
        {theirs && usual ? usualText(t, lane, usual) : theirs ? t.candidates.against(setLabel(lane, theirs)) : "—"}
        {fixed && heldChampion ? ` · ${t.candidates.fixedNote(heldChampion, t.position[fixed])}` : ""}
      </p>

      {lane === "bot" && fixed && (
        <div className="hold" role="group" aria-label={t.candidates.holdLabel}>
          <span className="hold-label">{t.candidates.holdLabel}</span>
          <div className="hold-position">
            {positions.map((position) => (
              <button
                key={position}
                type="button"
                className="chip"
                aria-pressed={fixed === position}
                onClick={() => dispatch({ type: "setFixedPosition", position })}
              >
                {t.position[position]}
              </button>
            ))}
          </div>
          <select
            aria-label={t.candidates.heldChampion(t.position[fixed])}
            value={heldChampion ?? ""}
            onChange={(event) => dispatch({ type: "setFixedChampion", champion: event.target.value })}
          >
            {pools[fixed].map((champion) => (
              <option key={champion} value={champion}>
                {champion}
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="candidate-list">
        {([0, 1] as const).map((slot) => {
          const analysis = view.candidates[slot];
          const active = laneState.active === slot;
          const other = laneState.slots[slot === 0 ? 1 : 0][moving];
          const current = laneState.slots[slot][moving] ?? "";
          const { main, note } = candidateCount(t, analysis);
          return (
            <div key={slot} className={`candidate${active ? " active" : ""}`} data-slot={slot}>
              <div className="candidate-line">
                <span className="slot" aria-hidden="true">
                  {t.candidates.slot[slot]}
                </span>
                <select
                  aria-label={t.candidates.pick(t.candidates.slot[slot], t.position[moving])}
                  value={current}
                  onChange={(event) => dispatch({ type: "setCandidate", slot, champion: event.target.value })}
                >
                  {pools[moving].map((champion) => (
                    <option key={champion} value={champion} disabled={champion === other}>
                      {champion}
                    </option>
                  ))}
                </select>
              </div>
              <div className="candidate-data">
                {main}
                <button
                  type="button"
                  className="evidence-choice"
                  aria-pressed={active}
                  aria-label={`${active ? t.candidates.selected : t.candidates.viewGames}: ${t.candidates.slot[slot]}`}
                  onClick={() => dispatch({ type: "setActive", slot })}
                >
                  {active ? t.candidates.selected : t.candidates.viewGames}
                </button>
              </div>
              {note && <p className="candidate-note">{note}</p>}
              {view.hasLeads && <LeadBlock analysis={analysis} lane={lane} slot={slot} />}
            </div>
          );
        })}
      </div>
      <p className="unit">
        <strong>{t.candidates.unit(t.conditions.windowName(state.window))}</strong>
      </p>
      {view.hasLeads && <p className="unit lead-unit">{t.candidates.lead.unit}</p>}
    </section>
  );
}
