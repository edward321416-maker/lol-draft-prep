import type { Dispatch } from "react";
import { useI18n } from "../i18n";
import { leadEdge } from "../logic/decision";
import { LANES, type Lane, type Position } from "../model/game-record";
import type { Action, AppState } from "../state/app";
import type { AppView } from "../state/view";
import { CandidateCard, CandidateNotes, HoldControls, LaneLeads, usualText } from "./candidateParts";
import { setLabel } from "./format";
import { Pressure } from "./LaneBoard";
import { EdgeLine } from "./LaneColumns";

/** Layout B: one table, a row per lane, so the same facts line up across lanes. */
export function DecisionTable({
  view,
  state,
  pools,
  details,
  onDetails,
  dispatch,
}: {
  view: AppView;
  state: AppState;
  pools: Record<Position, string[]>;
  details: boolean;
  onDetails: (open: boolean) => void;
  dispatch: Dispatch<Action>;
}) {
  const { t } = useI18n();
  const copy = t.decision.columns;
  return (
    <>
    <div className="panel decision-table" id="lanes">
      <table aria-label={t.lanesGroup}>
        <thead>
          <tr>
            <th scope="col">{copy.lane}</th>
            <th scope="col">{copy.usual}</th>
            <th scope="col">{copy.candidateA}</th>
            <th scope="col">{copy.candidateB}</th>
            <th scope="col">{copy.edge}</th>
          </tr>
        </thead>
        <tbody>
          {LANES.map((lane: Lane) => {
            const laneState = state.lanes[lane];
            const [first, second] = view.candidatesByLane[lane];
            const analysis = view.analyses[lane];
            const selected = state.lane === lane;
            return (
              <tr key={lane} className={selected ? "selected" : undefined} data-lane={lane}>
                <th scope="row" data-label={copy.lane}>
                  <button
                    type="button"
                    className="lane-column-head"
                    aria-pressed={selected}
                    onClick={() => dispatch({ type: "selectLane", lane })}
                  >
                    <span className="lane-name">{t.lane[lane]}</span>
                    <span className="lane-column-state">
                      {selected ? t.decision.showingScenes : t.decision.showScenes}
                    </span>
                  </button>
                  {lane === "bot" && <HoldControls laneState={laneState} pools={pools} dispatch={dispatch} />}
                </th>
                <td data-label={copy.usual}>
                  <p className="scope" data-testid={`usual-pick-${lane}`} data-fact="usual">
                    {analysis.theirs && analysis.usual
                      ? usualText(t, lane, analysis.usual)
                      : analysis.theirs
                        ? t.candidates.against(setLabel(lane, analysis.theirs))
                        : "—"}
                  </p>
                  <Pressure pressure={view.pressures[lane]} windowSeconds={state.window} details={details} />
                </td>
                {([0, 1] as const).map((slot) => (
                  <td key={slot} data-label={slot === 0 ? copy.candidateA : copy.candidateB}>
                    <CandidateCard
                      lane={lane}
                      slot={slot}
                      analysis={slot === 0 ? first : second}
                      laneState={laneState}
                      pools={pools}
                      team={view.opponent?.name ?? ""}
                      dispatch={dispatch}
                    />
                  </td>
                ))}
                <td data-label={copy.edge}>
                  {view.hasLeads && (
                    <LaneLeads lane={lane} first={first} second={second} details={details} testIdBase={`lead-${lane}`} />
                  )}
                  {view.hasLeads && <EdgeLine edge={leadEdge(first.lead, second.lead)} first={first} second={second} />}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
    <CandidateNotes windowSeconds={state.window} hasLeads={view.hasLeads} details={details} onDetails={onDetails} />
    </>
  );
}
