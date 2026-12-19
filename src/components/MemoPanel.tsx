import { useState, type Dispatch } from "react";
import { VIDEO_ENABLED } from "../demo";
import type { SourceKind } from "../data/source";
import { useChampionName, useI18n } from "../i18n";
import { formatClock } from "../logic/scenes";
import { buildMemo, type DraftMemo } from "../memo/memo";
import type { MemoStorage } from "../memo/storage";
import type { Action, AppState } from "../state/app";
import type { AppView } from "../state/view";
import { setLabel, teamsLabel } from "./format";

let counter = 0;
function newId(): string {
  counter += 1;
  return `memo-${Date.now().toString(36)}-${counter}-${Math.random().toString(36).slice(2, 6)}`;
}

export function MemoPanel({
  view,
  state,
  sourceKind,
  memos,
  storage,
  onMemos,
  dispatch,
  onReopened,
}: {
  view: AppView;
  state: AppState;
  sourceKind: SourceKind;
  /** All memos in storage; only the ones for this source are listed. */
  memos: DraftMemo[];
  storage: MemoStorage;
  onMemos: (memos: DraftMemo[]) => void;
  dispatch: Dispatch<Action>;
  onReopened: () => void;
}) {
  const { t, locale } = useI18n();
  const nameOf = useChampionName();
  // Keep unsubmitted text with its exact matchup and game while switching recordings.
  const { row, scene } = view.sceneEvidence;
  const key = VIDEO_ENABLED ? JSON.stringify([state.opponentId, view.sceneLane, view.sceneOurs, view.sceneTheirs, row?.scope, row?.game.gameId, view.combo?.game]) : "draft";
  const [notes, setNotes] = useState<Record<string, string>>({});
  const text = notes[key] ?? "";
  const setText = (value: string) => setNotes(previous => ({ ...previous, [key]: value }));
  const [message, setMessage] = useState("");
  // Browser storage that is blocked from the start, or that refuses a write: memos then live in this screen's memory only.
  const [storageOpen] = useState(() => storage.available());
  const [writeFailed, setWriteFailed] = useState(false);
  const memoryOnly = !storageOpen || writeFailed;
  // The memo belongs to what the scene shows: the free review's candidate, or the practice combination.
  const lane = view.sceneLane;
  const visible = memos.filter((memo) => memo.sourceKind === sourceKind);

  const attached =
    row && scene
      ? t.memo.evidenceLine(teamsLabel(row.game, t.versus), row.game.patch, row.game.gameNumber, formatClock(scene.event.t))
      : row
        ? `${teamsLabel(row.game, t.versus)} · ${row.game.patch}`
        : null;

  // A plain button, not a form submission: a frame with `sandbox` and no `allow-forms` refuses to submit any form,
  // and saving a memo here sends nothing anywhere.
  function save() {
    if (!text.trim()) {
      setMessage(t.memo.emptyText);
      return;
    }
    if (!view.opponent) return;
    const memo = buildMemo({
      id: newId(),
      now: new Date(),
      text,
      sourceKind,
      opponent: { id: view.opponent.id, name: view.opponent.name, league: view.opponent.league },
      range: state.range,
      window: state.window,
      lane,
      ours: view.sceneOurs,
      theirs: view.sceneTheirs ?? {},
      fixed: lane === "bot" && !view.combo ? (state.lanes.bot.fixed ?? null) : null,
      row,
      scene,
    });
    const next = [memo, ...memos];
    const stored = storage.save(next);
    if (!stored) setWriteFailed(true);
    onMemos(next);
    setText("");
    setMessage(stored ? t.memo.saved : t.memo.savedSessionOnly);
  }

  function remove(id: string) {
    const next = memos.filter((memo) => memo.id !== id);
    storage.save(next);
    onMemos(next);
  }

  function reopen(memo: DraftMemo) {
    dispatch({ type: "restoreMemo", memo });
    setMessage(t.memo.reopened(memo.opponent.name));
    onReopened();
  }

  const dateFormat = new Intl.DateTimeFormat(locale === "ko" ? "ko-KR" : "en-US", {
    dateStyle: "medium",
    timeStyle: "short",
  });

  return (
    <div className="panel memo-panel">
      <div className="memo" id="memo">
        <label htmlFor="memo-text" id="memo-label">
          {t.memo.label(t.lane[lane])}
        </label>
        <textarea
          id="memo-text"
          rows={2}
          maxLength={400}
          placeholder={t.memo.placeholder}
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
        <button type="button" onClick={save}>
          {t.memo.save}
        </button>
        <p className="attached" data-testid="memo-attached">
          {row?.scope === "league" && <span className="tag ref">{t.evidence.referenceLabel}</span>}
          {attached ? t.memo.attached(attached) : t.memo.attachedNone}
        </p>
        <output className="saved" aria-live="polite">
          {message}
        </output>
      </div>

      {memoryOnly && (
        <p className="notice memo-note" role="status" data-testid="memory-only-note">
          {t.memo.memoryOnlyNote}
        </p>
      )}

      <h3 className="memo-list-title">{t.memo.listTitle}</h3>
      {visible.length === 0 ? (
        <p className="memo-empty">{t.memo.listEmpty}</p>
      ) : (
        <ul className="memo-list">
          {visible.map((memo) => (
            <li key={memo.id} className="memo-item" aria-label={t.memo.ariaItem(memo.opponent.name, t.lane[memo.lane])}>
              <div className="memo-head">
                <strong>
                  {memo.opponent.name} · {t.lane[memo.lane]}
                </strong>
                <span>
                  {t.memo.setsLine(setLabel(memo.lane, memo.ours, nameOf), setLabel(memo.lane, memo.theirs, nameOf) || "—")}
                </span>
              </div>
              <p className="memo-text">{memo.text}</p>
              <p className="memo-evidence">
                {memo.evidence ? (
                  <>
                    {memo.evidence.scope === "league" && <span className="tag ref">{t.evidence.referenceLabel}</span>}
                    {t.memo.evidenceLine(
                      `${memo.evidence.blueTeam} ${t.versus} ${memo.evidence.redTeam}`,
                      memo.evidence.patch,
                      memo.evidence.gameNumber,
                      memo.evidence.time === null ? "—" : formatClock(memo.evidence.time),
                    )}
                  </>
                ) : (
                  t.memo.noEvidence
                )}
              </p>
              <div className="memo-actions">
                <span className="memo-date">{t.memo.savedAt(dateFormat.format(new Date(memo.savedAt)))}</span>
                <button type="button" onClick={() => reopen(memo)}>
                  {t.memo.reopen}
                </button>
                <button type="button" className="quiet" onClick={() => remove(memo.id)}>
                  {t.memo.remove}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
