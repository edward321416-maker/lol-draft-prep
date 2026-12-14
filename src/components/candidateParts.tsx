import type { Dispatch } from "react";
import { useChampionName, useI18n } from "../i18n";
import type { Messages } from "../i18n/en";
import type { LaneAnalysis } from "../logic/analysis";
import type { UsualPick } from "../logic/candidates";
import type { LaneLeadResult, LeadStat } from "../logic/laneLead";
import { MIN_SAMPLE_GAMES } from "../logic/sample";
import { LANE_POSITIONS, type Lane, type Position } from "../model/game-record";
import type { Action, LaneState } from "../state/app";
import { Face } from "./Face";
import { setLabel, signed, type NameOf } from "./format";

/** Which position a lane's candidates change, which one is held, and the held champion. */
export function laneControls(lane: Lane, laneState: LaneState) {
  const positions = LANE_POSITIONS[lane];
  const fixed = lane === "bot" ? laneState.fixed : undefined;
  const moving = positions.find((position) => position !== fixed) ?? positions[0]!;
  const heldChampion = fixed ? laneState.slots[0][fixed] : undefined;
  return { positions, fixed, moving, heldChampion };
}

/** "Usual pick Rumble · 8 of 47 games", then who it is tied with or who comes next. */
export function usualText(t: Messages, lane: Lane, usual: UsualPick, nameOf?: NameOf): string {
  const name = (set: UsualPick["set"]) => setLabel(lane, set, nameOf);
  const head = t.candidates.usual(name(usual.set), usual.games, usual.total);
  const tied = usual.others.filter((other) => other.games === usual.games);
  if (tied.length > 0) return `${head} · ${t.candidates.usualTie(tied.map((other) => name(other.set)).join(", "))}`;
  const next = usual.others[0];
  return next ? `${head} · ${t.candidates.usualNext(`${name(next.set)}\u00a0${next.games}`)}` : head;
}

/**
 * The exact-matchup `n / m` with what it counts, from the opponent's own games only:
 * the games in which their jungler came, out of the games with this matchup that can be judged.
 */
export function candidateCount(t: Messages, analysis: LaneAnalysis, team: string) {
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
  // What the count counts is written once for the lane (the line above the cards); a screen reader still hears it on each card.
  return {
    main: (
      <span>
        <strong>{counts.involved}</strong>
        <span className="denom">
          {" "}
          / {counts.judgeable} {t.candidates.games(counts.judgeable)}
        </span>
        <span className="visually-hidden">
          {" "}
          · {t.candidates.countLabel} · {t.candidates.countScope(team)}
        </span>
        {counts.judgeable < MIN_SAMPLE_GAMES && <span className="tag muted">{t.candidates.few}</span>}
      </span>
    ),
    note: counts.matched !== counts.judgeable ? t.candidates.judgeableShort(counts.judgeable, counts.matched) : null,
  };
}

export function leadInterval(t: Messages, stat: LeadStat): string | null {
  return stat.low === null || stat.high === null
    ? null
    : t.candidates.lead.interval(signed(stat.low), signed(stat.high));
}

/** The bot lane's candidates share one ADC lead when they have the same ADC: it is one number, not one per support. */
export function sharesLead(lane: Lane, first: LaneAnalysis, second: LaneAnalysis): boolean {
  return (
    lane === "bot" &&
    first.lead !== null &&
    second.lead !== null &&
    first.lead.champions[0] === second.lead.champions[0] &&
    first.lead.champions[1] === second.lead.champions[1]
  );
}

function LeadRow({
  lead,
  slot,
  shared,
  details,
  testId,
}: {
  lead: LaneLeadResult;
  slot: 0 | 1;
  shared: boolean;
  details: boolean;
  testId: string;
}) {
  const { t } = useI18n();
  const nameOf = useChampionName();
  const copy = t.candidates.lead;
  const pair = copy.pair(nameOf(lead.champions[0]), nameOf(lead.champions[1]));
  const stat = lead.at600;
  const slotMark = shared ? null : (
    <span className="slot" aria-hidden="true">
      {t.candidates.slot[slot]}
    </span>
  );
  if (!stat) {
    return (
      <div className="lead-row muted" data-testid={testId} data-fact="lead" data-slot={shared ? undefined : slot}>
        <p className="lead-row-head">
          {slotMark}
          <span className="lead-pair">{copy.none(pair)}</span>
        </p>
      </div>
    );
  }
  const few = stat.n < MIN_SAMPLE_GAMES;
  const pool = lead.pool === "league" ? lead.league : copy.poolAll;
  const later = lead.at900;
  const interval = leadInterval(t, stat);
  const laterInterval = later ? leadInterval(t, later) : null;
  return (
    <div
      className={`lead-row${few ? " muted" : ""}`}
      data-testid={testId}
      data-fact="lead"
      data-slot={shared ? undefined : slot}
    >
      <p className="lead-row-head">
        {slotMark}
        <span className="lead-pair">{pair}</span>
        <strong className="lead-value">{signed(stat.mean)}</strong>
      </p>
      <p className="lead-row-meta">
        {copy.scope(stat.n, pool)}
        {few && <span className="tag muted">{copy.few}</span>}
      </p>
      {shared && <p className="lead-row-meta">{copy.shared}</p>}
      {details && (
        <p className="lead-row-detail" data-testid={`${testId}-details`}>
          {interval}
          {later && (
            <>
              {interval ? " · " : ""}
              {copy.at900(`${signed(later.mean)}${laterInterval ? ` · ${laterInterval}` : ""}`)}
            </>
          )}
        </p>
      )}
    </div>
  );
}

/**
 * The gold lead of both candidates of a lane: a control group of games by any team with the same pair of champions,
 * a different population from the opponent's own games counted on the candidate cards. When both bot candidates have the
 * same ADC the lead is one shared row, so it cannot be read as a per-support number.
 */
export function LaneLeads({
  lane,
  first,
  second,
  details,
  testIdBase,
}: {
  lane: Lane;
  first: LaneAnalysis;
  second: LaneAnalysis;
  details: boolean;
  testIdBase: string;
}) {
  const { t } = useI18n();
  const copy = t.candidates.lead;
  const shared = sharesLead(lane, first, second);
  return (
    <div className="lane-leads">
      {(first.lead || second.lead) && (
        <>
          <p className="leads-title" title={copy.title}>
            {lane === "bot" ? copy.groupAdc : copy.group}
          </p>
          <div className="lead-grid">
            {shared ? (
              <LeadRow lead={first.lead!} slot={0} shared details={details} testId={`${testIdBase}-shared`} />
            ) : (
              ([first, second] as const).map(
                (analysis, slot) =>
                  analysis.lead && (
                    <LeadRow
                      key={slot}
                      lead={analysis.lead}
                      slot={slot as 0 | 1}
                      shared={false}
                      details={details}
                      testId={`${testIdBase}-${slot}`}
                    />
                  ),
              )
            )}
          </div>
        </>
      )}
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
  const nameOf = useChampionName();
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
            {nameOf(champion)}
          </option>
        ))}
      </select>
    </div>
  );
}

/**
 * One candidate of one lane, drawn as one column of an A | B pair: the portrait with the button that says whether its games are
 * the ones shown, the champion picker, and `n / m`. The two columns of a lane share their rows, so the numbers line up.
 */
export function CandidateCard({
  lane,
  slot,
  analysis,
  laneState,
  pools,
  team,
  dispatch,
}: {
  lane: Lane;
  slot: 0 | 1;
  analysis: LaneAnalysis;
  laneState: LaneState;
  pools: Record<Position, string[]>;
  /** The opponent's name, so the count says whose games it counts. */
  team: string;
  dispatch: Dispatch<Action>;
}) {
  const { t } = useI18n();
  const nameOf = useChampionName();
  const { moving } = laneControls(lane, laneState);
  const active = laneState.active === slot;
  const other = laneState.slots[slot === 0 ? 1 : 0][moving];
  const current = laneState.slots[slot][moving] ?? "";
  const { main, note } = candidateCount(t, analysis, team);
  return (
    <div className={`candidate${active ? " active" : ""}`} data-slot={slot} data-lane={lane}>
      <div className="candidate-line">
        <span className="slot" aria-hidden="true">
          {t.candidates.slot[slot]}
        </span>
        {current && <Face name={current} position={moving} size={36} tone="ours" decorative />}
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
      <select
        aria-label={t.candidates.pick(t.candidates.slot[slot], t.position[moving])}
        value={current}
        onChange={(event) => dispatch({ type: "setCandidate", lane, slot, champion: event.target.value })}
      >
        {pools[moving].map((champion) => (
          <option key={champion} value={champion} disabled={champion === other}>
            {nameOf(champion)}
          </option>
        ))}
      </select>
      <div className="candidate-data" data-fact="count">
        {main}
      </div>
      {note && <p className="candidate-note">{note}</p>}
    </div>
  );
}

/** The footnotes of the candidate comparison: what `n / m` counts, what the gold lead is, and the details switch. */
export function CandidateNotes({
  windowSeconds,
  hasLeads,
  details,
  onDetails,
}: {
  windowSeconds: number;
  hasLeads: boolean;
  details: boolean;
  onDetails: (open: boolean) => void;
}) {
  const { t } = useI18n();
  return (
    <div className="candidate-notes">
      <div className="notes-text">
        <p className="unit">
          <strong>{t.candidates.unit(t.conditions.windowName(windowSeconds))}</strong>
        </p>
        {hasLeads && <p className="unit lead-unit">{t.candidates.lead.unit}</p>}
      </div>
      <button type="button" className="chip details-toggle" aria-pressed={details} onClick={() => onDetails(!details)}>
        {details ? t.candidates.lead.hideDetails : t.candidates.lead.showDetails}
      </button>
    </div>
  );
}
