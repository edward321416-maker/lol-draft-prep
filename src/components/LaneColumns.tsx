import type { Dispatch } from "react";
import { useI18n } from "../i18n";
import type { LaneAnalysis } from "../logic/analysis";
import { leadEdge, type LeadEdge } from "../logic/decision";
import { LANES, type Lane, type Position } from "../model/game-record";
import type { Action, AppState } from "../state/app";
import type { AppView } from "../state/view";
import { CandidateCard, CandidateNotes, HoldControls, LaneLeads, usualText } from "./candidateParts";
import { setLabel, signed } from "./format";
import { Pressure } from "./LaneBoard";

/** One sentence on which candidate the gold lead favours, and how much weight that deserves. */
export function EdgeLine({ edge, first, second }: { edge: LeadEdge; first: LaneAnalysis; second: LaneAnalysis }) {
  const { t } = useI18n();
  const copy = t.decision;
  let text: string;
  if (edge.leader !== null) {
    const ahead = edge.leader === 0 ? first : second;
    const behind = edge.leader === 0 ? second : first;
    const values: [string, string] = [signed(ahead.lead!.at600!.mean), signed(behind.lead!.at600!.mean)];
    text = (edge.kind === "clear" ? copy.clear : copy.slight)(t.candidates.slot[edge.leader], ...values);
  } else if (edge.reason === "same") text = copy.same;
  else if (edge.reason === "few") text = copy.few;
  else if (edge.reason === "missing") text = copy.missing;
  else if (edge.reason === "population") text = copy.population;
  else text = copy.level;
  return (
    <p className={`edge ${edge.kind}`} data-testid="edge-line" data-kind={edge.kind} data-fact="edge">
      {text}
    </p>
  );
}

/**
 * Layout C: the three lanes as equal columns, each with both candidates, so all six can be compared without switching.
 * Every column has the same rows (head, usual pick, pressure, hold or caption, candidate A, candidate B, gold lead, edge),
 * and the rows line up across the columns.
 */
export function LaneColumns({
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
  const team = view.opponent?.name ?? "";
  return (
    <>
      <div className="lane-columns" id="lanes" role="group" aria-label={t.lanesGroup}>
        {LANES.map((lane: Lane) => {
          const laneState = state.lanes[lane];
          const [first, second] = view.candidatesByLane[lane];
          const analysis = view.analyses[lane];
          const selected = state.lane === lane;
          return (
            <section key={lane} className={`lane-column${selected ? " selected" : ""}`} data-lane={lane} aria-label={t.lane[lane]}>
              <button
                type="button"
                className="lane-column-head"
                aria-pressed={selected}
                onClick={() => dispatch({ type: "selectLane", lane })}
              >
                <span className="lane-name">{t.lane[lane]}</span>
                <span className="lane-column-state">{selected ? t.decision.showingScenes : t.decision.showScenes}</span>
              </button>
              <p className="scope" data-testid={`usual-pick-${lane}`} data-fact="usual">
                {analysis.theirs && analysis.usual
                  ? usualText(t, lane, analysis.usual)
                  : analysis.theirs
                    ? t.candidates.against(setLabel(lane, analysis.theirs))
                    : "—"}
              </p>
              <Pressure pressure={view.pressures[lane]} windowSeconds={state.window} details={details} />
              {lane === "bot" ? (
                <HoldControls laneState={laneState} pools={pools} dispatch={dispatch} />
              ) : (
                <p className="compare-caption">{t.candidates.compare(t.lane[lane])}</p>
              )}
              {([0, 1] as const).map((slot) => (
                <CandidateCard
                  key={slot}
                  lane={lane}
                  slot={slot}
                  analysis={slot === 0 ? first : second}
                  laneState={laneState}
                  pools={pools}
                  team={team}
                  dispatch={dispatch}
                />
              ))}
              {view.hasLeads ? (
                <LaneLeads lane={lane} first={first} second={second} details={details} testIdBase={`lead-${lane}`} />
              ) : (
                <div className="lane-leads" />
              )}
              {view.hasLeads ? (
                <EdgeLine edge={leadEdge(first.lead, second.lead)} first={first} second={second} />
              ) : (
                <div />
              )}
            </section>
          );
        })}
      </div>
      <CandidateNotes windowSeconds={state.window} hasLeads={view.hasLeads} details={details} onDetails={onDetails} />
    </>
  );
}
