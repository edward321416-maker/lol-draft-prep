import type { Dispatch } from "react";
import { useI18n } from "../i18n";
import type { Lane, Position } from "../model/game-record";
import type { Action, AppState } from "../state/app";
import type { AppView } from "../state/view";
import { leadEdge } from "../logic/decision";
import { CandidateCard, CandidateNotes, HoldControls, LaneLeads, laneControls, usualText } from "./candidateParts";
import { EdgeLine } from "./LaneColumns";
import { setLabel } from "./format";

/** Layout A: the candidates of the selected lane, side by side with the evidence. */
export function CandidatePanel({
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
  const lane: Lane = state.lane;
  const laneState = state.lanes[lane];
  const theirs = view.current.theirs;
  const usual = view.current.usual;
  const { fixed, heldChampion } = laneControls(lane, laneState);

  return (
    <section className="panel candidate-panel" aria-labelledby="candidate-title" data-lane={lane}>
      <h2 id="candidate-title">{t.candidates.title(t.lane[lane])}</h2>
      <p className="scope" data-testid="usual-pick" data-fact="usual">
        {theirs && usual ? usualText(t, lane, usual) : theirs ? t.candidates.against(setLabel(lane, theirs)) : "—"}
        {fixed && heldChampion ? ` · ${t.candidates.fixedNote(heldChampion, t.position[fixed])}` : ""}
      </p>

      {lane === "bot" && <HoldControls laneState={laneState} pools={pools} dispatch={dispatch} />}

      <div className="candidate-list">
        {([0, 1] as const).map((slot) => (
          <CandidateCard
            key={slot}
            lane={lane}
            slot={slot}
            analysis={view.candidates[slot]}
            laneState={laneState}
            pools={pools}
            team={view.opponent?.name ?? ""}
            dispatch={dispatch}
          />
        ))}
      </div>
      {view.hasLeads && (
        <LaneLeads lane={lane} first={view.candidates[0]} second={view.candidates[1]} details={details} testIdBase="lead" />
      )}
      {view.hasLeads && (
        <EdgeLine
          edge={leadEdge(view.candidates[0].lead, view.candidates[1].lead)}
          first={view.candidates[0]}
          second={view.candidates[1]}
        />
      )}
      <CandidateNotes windowSeconds={state.window} hasLeads={view.hasLeads} details={details} onDetails={onDetails} />
    </section>
  );
}
