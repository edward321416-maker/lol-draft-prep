import type { Dispatch, Ref } from "react";
import type { SourceKind } from "../data/source";
import { useChampionName, useI18n } from "../i18n";
import type { DraftMemo } from "../memo/memo";
import type { MemoStorage } from "../memo/storage";
import { LANE_POSITIONS } from "../model/game-record";
import type { Action, AppState } from "../state/app";
import type { AppView } from "../state/view";
import { EvidencePanel } from "./EvidencePanel";
import { Face } from "./Face";
import { setLabel } from "./format";
import { MemoPanel } from "./MemoPanel";

/**
 * The match scene: the evidence game of the open lane and candidate, and the memo that is saved with it. It opens from a
 * lane column or from the board, and "back" leads to the screen it was opened from, with everything as it was left.
 */
export function SceneScreen({
  view,
  state,
  sourceKind,
  memos,
  storage,
  onMemos,
  dispatch,
  headingRef,
  onReopened,
}: {
  view: AppView;
  state: AppState;
  sourceKind: SourceKind;
  memos: DraftMemo[];
  storage: MemoStorage;
  onMemos: (memos: DraftMemo[]) => void;
  dispatch: Dispatch<Action>;
  headingRef: Ref<HTMLHeadingElement>;
  onReopened: () => void;
}) {
  const { t } = useI18n();
  const nameOf = useChampionName();
  const lane = state.lane;
  const laneState = state.lanes[lane];
  const moving = LANE_POSITIONS[lane].find((position) => position !== laneState.fixed) ?? LANE_POSITIONS[lane][0]!;

  return (
    <div className="scene-screen" data-testid="scene-screen">
      <EvidencePanel
        virtual={sourceKind === "fixture"}
        view={view}
        state={state}
        dispatch={dispatch}
        headingRef={headingRef}
        lead={
          <button type="button" className="secondary back-link" data-testid="scene-back" onClick={() => dispatch({ type: "goto", screen: state.sceneFrom })}>
            {t.scene.back[state.sceneFrom]}
          </button>
        }
        controls={
          view.combo ? (
            <div className="combo-badge" data-testid="combo-badge">
              <b>{t.pro.combo.badge}{view.combo.game && " · G" + view.combo.game}</b>
              <span>{t.pro.combo.sets(setLabel(view.combo.lane, view.combo.ours, nameOf), setLabel(view.combo.lane, view.combo.theirs, nameOf))}</span>
              <button type="button" className="secondary" data-testid="close-combo" onClick={() => dispatch({ type: "closeCombo" })}>
                {t.pro.combo.back}
              </button>
            </div>
          ) : (
          <div className="candidate-switch" role="group" aria-label={t.scene.candidates}>
            <span className="switch-label" aria-hidden="true">
              {t.scene.candidates}
            </span>
            {([0, 1] as const).map((slot) => {
              const champion = laneState.slots[slot][moving] ?? "";
              const active = laneState.active === slot;
              return (
                <button
                  key={slot}
                  type="button"
                  className="chip candidate-chip"
                  aria-pressed={active}
                  data-slot={slot}
                  onClick={() => dispatch({ type: "setActive", lane, slot })}
                >
                  {champion && <Face name={champion} position={moving} size={28} tone="ours" decorative />}
                  <span>
                    <small>{t.candidates.slot[slot]}</small> {champion ? nameOf(champion) : "—"}
                  </span>
                </button>
              );
            })}
          </div>
          )
        }
      />

      <MemoPanel
        view={view}
        state={state}
        sourceKind={sourceKind}
        memos={memos}
        storage={storage}
        onMemos={onMemos}
        dispatch={dispatch}
        onReopened={onReopened}
      />

    </div>
  );
}
