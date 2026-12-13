import type { Dispatch } from "react";
import { useI18n } from "../i18n";
import type { Messages } from "../i18n/en";
import type { LaneAnalysis } from "../logic/analysis";
import type { UsualPick } from "../logic/candidates";
import type { LeadStat } from "../logic/laneLead";
import { MIN_SAMPLE_GAMES } from "../logic/sample";
import { LANE_POSITIONS, type Lane, type Position } from "../model/game-record";
import type { Action, LaneState } from "../state/app";
import { setLabel, signed } from "./format";

/** Which position a lane's candidates change, which one is held, and the held champion. */
export function laneControls(lane: Lane, laneState: LaneState) {
  const positions = LANE_POSITIONS[lane];
  const fixed = lane === "bot" ? laneState.fixed : undefined;
  const moving = positions.find((position) => position !== fixed) ?? positions[0]!;
  const heldChampion = fixed ? laneState.slots[0][fixed] : undefined;
  return { positions, fixed, moving, heldChampion };
}

/** "Usual pick Rumble · 8 of 47 games", then who it is tied with or who comes next. */
export function usualText(t: Messages, lane: Lane, usual: UsualPick): string {
  const name = (set: UsualPick["set"]) => setLabel(lane, set);
  const head = t.candidates.usual(name(usual.set), usual.games, usual.total);
  const tied = usual.others.filter((other) => other.games === usual.games);
  if (tied.length > 0) return `${head} · ${t.candidates.usualTie(tied.map((other) => name(other.set)).join(", "))}`;
  const next = usual.others[0];
  return next ? `${head} · ${t.candidates.usualNext(`${name(next.set)} ${next.games}`)}` : head;
}

/** The exact-matchup `n / m` with its notes, from the opponent's own games only. */
export function candidateCount(t: Messages, analysis: LaneAnalysis) {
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

export function leadInterval(t: Messages, stat: LeadStat): string | null {
  return stat.low === null || stat.high === null
    ? null
    : t.candidates.lead.interval(signed(stat.low), signed(stat.high));
}

/** The candidate's gold lead over the opponent's usual pick, with how many games it stands on. */
export function LeadBlock({ analysis, lane, testId }: { analysis: LaneAnalysis; lane: Lane; testId: string }) {
  const { t } = useI18n();
  const { lead } = analysis;
  if (!lead) return null;
  const copy = t.candidates.lead;
  const pair = copy.pair(lead.champions[0], lead.champions[1]);
  const label = lane === "bot" ? copy.labelAdc : copy.label;
  const stat = lead.at600;
  if (!stat) {
    return (
      <div className="lead muted" data-testid={testId} data-fact="lead" title={copy.title}>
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
  const laterText = later
    ? `${signed(later.mean)}${leadInterval(t, later) ? ` · ${leadInterval(t, later)}` : ""}`
    : null;
  return (
    <div className={`lead${few ? " muted" : ""}`} data-testid={testId} data-fact="lead" title={copy.title}>
      <p className="lead-head">
        <span>{label}</span>
        <strong>{signed(stat.mean)}</strong>
      </p>
      <p className="lead-detail">
        {leadInterval(t, stat) && <>{leadInterval(t, stat)} · </>}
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

/** The bot lane: which position stays and with which champion. */
export function HoldControls({
  laneState,
  pools,
  dispatch,
}: {
  laneState: LaneState;
  pools: Record<Position, string[]>;
  dispatch: Dispatch<Action>;
}) {
  const { t } = useI18n();
  const { positions, fixed, heldChampion } = laneControls("bot", laneState);
  if (!fixed) return null;
  return (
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
  );
}

/** One candidate of one lane: the champion picker, `n / m`, the gold lead, and the button that opens its games. */
export function CandidateCard({
  lane,
  slot,
  analysis,
  laneState,
  pools,
  hasLeads,
  leadTestId,
  dispatch,
}: {
  lane: Lane;
  slot: 0 | 1;
  analysis: LaneAnalysis;
  laneState: LaneState;
  pools: Record<Position, string[]>;
  hasLeads: boolean;
  leadTestId: string;
  dispatch: Dispatch<Action>;
}) {
  const { t } = useI18n();
  const { moving } = laneControls(lane, laneState);
  const active = laneState.active === slot;
  const other = laneState.slots[slot === 0 ? 1 : 0][moving];
  const current = laneState.slots[slot][moving] ?? "";
  const { main, note } = candidateCount(t, analysis);
  return (
    <div className={`candidate${active ? " active" : ""}`} data-slot={slot} data-lane={lane}>
      <div className="candidate-line">
        <span className="slot" aria-hidden="true">
          {t.candidates.slot[slot]}
        </span>
        <select
          aria-label={t.candidates.pick(t.candidates.slot[slot], t.position[moving])}
          value={current}
          onChange={(event) => dispatch({ type: "setCandidate", lane, slot, champion: event.target.value })}
        >
          {pools[moving].map((champion) => (
            <option key={champion} value={champion} disabled={champion === other}>
              {champion}
            </option>
          ))}
        </select>
      </div>
      <div className="candidate-data" data-fact="count">
        {main}
        <button
          type="button"
          className="evidence-choice"
          aria-pressed={active}
          aria-label={`${active ? t.candidates.selected : t.candidates.viewGames}: ${t.candidates.slot[slot]}`}
          onClick={() => dispatch({ type: "setActive", lane, slot })}
        >
          {active ? t.candidates.selected : t.candidates.viewGames}
        </button>
      </div>
      {note && <p className="candidate-note">{note}</p>}
      {hasLeads && <LeadBlock analysis={analysis} lane={lane} testId={leadTestId} />}
    </div>
  );
}

/** The two footnotes of the candidate comparison: what `n / m` counts, and that the gold lead is a snapshot. */
export function CandidateNotes({ windowSeconds, hasLeads }: { windowSeconds: number; hasLeads: boolean }) {
  const { t } = useI18n();
  return (
    <div className="candidate-notes">
      <p className="unit">
        <strong>{t.candidates.unit(t.conditions.windowName(windowSeconds))}</strong>
      </p>
      {hasLeads && <p className="unit lead-unit">{t.candidates.lead.unit}</p>}
    </div>
  );
}
