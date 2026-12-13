import type { Dispatch } from "react";
import { useI18n } from "../i18n";
import type { Messages } from "../i18n/en";
import type { LaneAnalysis } from "../logic/analysis";
import { LANE_POSITIONS, type Lane, type Position } from "../model/game-record";
import type { Action, AppState } from "../state/app";
import type { AppView } from "../state/view";
import { setLabel } from "./format";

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
      </span>
    ),
    note:
      counts.matched !== counts.judgeable ? t.candidates.judgeableOfMatched(counts.judgeable, counts.matched) : null,
  };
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
  const positions = LANE_POSITIONS[lane];
  const fixed = lane === "bot" ? laneState.fixed : undefined;
  const moving = positions.find((position) => position !== fixed) ?? positions[0]!;
  const heldChampion = fixed ? laneState.slots[0][fixed] : undefined;

  return (
    <section className="panel candidate-panel" aria-labelledby="candidate-title">
      <h2 id="candidate-title">{t.candidates.title(t.lane[lane])}</h2>
      <p className="scope">
        {theirs ? t.candidates.against(setLabel(lane, theirs)) : "—"}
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
            </div>
          );
        })}
      </div>
      <p className="unit">
        <strong>{t.candidates.unit}</strong>
      </p>
    </section>
  );
}
