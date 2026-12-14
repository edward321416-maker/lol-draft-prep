import type { Dispatch } from "react";
import { useChampionName, useI18n } from "../i18n";
import type { LaneAnalysis } from "../logic/analysis";
import { leadEdge, type LeadEdge } from "../logic/decision";
import { LANES, LANE_POSITIONS, type Lane, type Position } from "../model/game-record";
import type { Action, AppState } from "../state/app";
import type { AppView } from "../state/view";
import { CandidateCard, CandidateNotes, HoldControls, LaneLeads, usualText } from "./candidateParts";
import { Face } from "./Face";
import { setLabel, signed } from "./format";
import { Pressure } from "./Pressure";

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
 * The lane comparison, where the app opens: the three lanes as equal columns, each with both candidates, so all six can be
 * compared without switching. Every column has the same rows (head with the way into the board and the scene, usual pick,
 * pressure, hold or caption with the line that says what the numbers count, the A | B pair, gold lead, edge line) and the
 * rows line up across the columns. A and B are two columns of one row, so their names and numbers sit side by side; the
 * buttons beside the lane name carry the lane and its two candidates to the ban-pick board or to the match scene.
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
  const nameOf = useChampionName();
  const team = view.opponent?.name ?? "";
  return (
    <>
      <div className="lane-columns" id="lanes" role="group" aria-label={t.lanesGroup}>
        {LANES.map((lane: Lane) => {
          const laneState = state.lanes[lane];
          const [first, second] = view.candidatesByLane[lane];
          const analysis = view.analyses[lane];
          const selected = state.lane === lane;
          const theirPositions = LANE_POSITIONS[lane].filter((position) => analysis.theirs?.[position]);
          return (
            <section key={lane} className={`lane-column${selected ? " selected" : ""}`} data-lane={lane} aria-label={t.lane[lane]}>
              <header className="lane-head">
                <h2 className="lane-name">{t.lane[lane]}</h2>
                <div className="lane-actions">
                  <button type="button" className="primary" onClick={() => dispatch({ type: "openBoard", lane })}>
                    {t.screens.lanes.reviewDraft(t.lane[lane])}
                  </button>
                  <button type="button" className="secondary" onClick={() => dispatch({ type: "openScene", lane })}>
                    {t.screens.lanes.openScene(t.lane[lane])}
                  </button>
                </div>
              </header>
              <p className="scope usual" data-testid={`usual-pick-${lane}`} data-fact="usual">
                <span className="usual-faces">
                  {theirPositions.map((position) => (
                    <Face key={position} name={analysis.theirs![position]!} position={position} size={36} tone="theirs" decorative />
                  ))}
                </span>
                <span className="usual-text">
                  {analysis.theirs && analysis.usual
                    ? usualText(t, lane, analysis.usual, nameOf)
                    : analysis.theirs
                      ? t.candidates.against(setLabel(lane, analysis.theirs, nameOf))
                      : "—"}
                </span>
              </p>
              <Pressure pressure={view.pressures[lane]} windowSeconds={state.window} details={details} />
              <div className="compare-head">
                {lane === "bot" ? (
                  <HoldControls laneState={laneState} pools={pools} dispatch={dispatch} />
                ) : (
                  <p className="compare-caption">{t.candidates.compare(t.lane[lane])}</p>
                )}
                <p className="count-unit">{t.candidates.unitHead(team)}</p>
              </div>
              <div className="candidate-pair">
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
              </div>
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
