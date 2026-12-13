import type { Dispatch } from "react";
import { useI18n } from "../i18n";
import { WINDOW_OPTIONS } from "../model/game-record";
import { groupByLeague } from "../logic/teams";
import type { Action, AppState } from "../state/app";
import type { AppView } from "../state/view";

export function ConditionsBar({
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
    <div className="conditions" role="group" aria-label={t.conditions.group}>
      <div className="field">
        <label htmlFor="opponent-select">{t.conditions.opponent}</label>
        <select
          id="opponent-select"
          value={state.opponentId}
          onChange={(event) => dispatch({ type: "setOpponent", opponentId: event.target.value })}
        >
          {groupByLeague(view.teams, view.ownLeague).map((group) => (
            <optgroup key={group.league} label={group.league}>
              {group.teams.map((team) => (
                <option key={team.id} value={team.id}>
                  {t.conditions.opponentOption(team.name, team.league)}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </div>
      <div className="field">
        <label htmlFor="patch-from-select">{t.conditions.patchFrom}</label>
        <select
          id="patch-from-select"
          value={state.range.from}
          onChange={(event) => dispatch({ type: "setRange", moved: "from", patch: event.target.value })}
        >
          {view.patches.map((patch) => (
            <option key={patch} value={patch}>
              {patch}
            </option>
          ))}
        </select>
      </div>
      <div className="field">
        <span aria-hidden="true">{t.conditions.patchTo}</span>
        <select
          aria-label={t.conditions.patchToAria}
          value={state.range.to}
          onChange={(event) => dispatch({ type: "setRange", moved: "to", patch: event.target.value })}
        >
          {view.patches.map((patch) => (
            <option key={patch} value={patch}>
              {patch}
            </option>
          ))}
        </select>
      </div>
      <div className="field window-field" role="group" aria-label={t.conditions.windowGroup} title={t.conditions.windowHint}>
        <span>{t.conditions.windowLabel}</span>
        <div className="hold-position">
          {WINDOW_OPTIONS.map((seconds) => (
            <button
              key={seconds}
              type="button"
              className="chip"
              aria-pressed={state.window === seconds}
              onClick={() => dispatch({ type: "setWindow", window: seconds })}
            >
              {t.conditions.windowOption(seconds)}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
