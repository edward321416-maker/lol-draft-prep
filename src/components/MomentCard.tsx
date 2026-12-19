import { useChampionName, useI18n } from "../i18n";
import type { JudgedMatch } from "../logic/judge";
import { deltaFromFirst, type RosterEntry } from "../logic/sceneFocus";
import { formatClock, type Scene } from "../logic/scenes";
import { Face } from "./Face";
import { sceneTitle } from "./format";

/**
 * What the map shows right now, said in words: the clock, how far it is from the jungler's first involvement (before, at
 * or after, in seconds), what happened and where, and a list of everyone on the map. The list is the way to read the map
 * for people who cannot see it and for portraits that overlap: a row can be pointed at to draw its player larger on the map.
 * Every number comes from the record.
 */
export function MomentCard({
  row,
  scene,
  entries,
  first,
  firstIndex,
  zoomed,
  canZoom,
  linked,
  highlight,
  onHover,
  onPin,
  onZoom,
  onFirst,
}: {
  row: JudgedMatch;
  scene: Scene;
  entries: readonly RosterEntry[];
  /** The second of the first involvement, or null when there is none. */
  first: number | null;
  /** The scene to jump to for it, or -1. */
  firstIndex: number;
  zoomed: boolean;
  canZoom: boolean;
  linked: boolean;
  highlight: string | null;
  onHover: (key: string | null) => void;
  onPin: (key: string) => void;
  onZoom: () => void;
  onFirst: () => void;
}) {
  const { t } = useI18n();
  const nameOf = useChampionName();
  const delta = deltaFromFirst(scene.event.t, first);
  const deltaText =
    delta.relation === "before"
      ? t.focus.deltaBefore(delta.seconds)
      : delta.relation === "after"
        ? t.focus.deltaAfter(delta.seconds)
        : delta.relation === "at"
          ? t.focus.deltaAt
          : t.focus.deltaNone;
  const mark = delta.relation === "before" ? "◂" : delta.relation === "after" ? "▸" : delta.relation === "at" ? "●" : "–";
  const observed = entries.filter((entry) => entry.observed).length;
  const missing = entries.filter((entry) => entry.inEvent && !entry.observed);
  const whyNoFirst =
    first !== null
      ? null
      : row.judgement.state === "no_fight"
        ? t.focus.noFirstNoFight
        : t.focus.noFirstUnjudged;

  const side = (opponent: boolean) => entries.filter((entry) => entry.opponent === opponent);
  const group = (opponent: boolean) => {
    const list = side(opponent);
    if (list.length === 0) return null;
    return (
      <div className="roster-row" data-team={opponent ? "theirs" : "ours"}>
        <span className="roster-team">{opponent ? t.focus.roster.theirs : t.focus.roster.ours}</span>
        <ul>
          {list.map((entry) => (
            <li key={entry.key}>
              <button
                type="button"
                className={`roster-chip ${entry.opponent ? "opp" : "own"}${entry.inEvent ? "" : " nearby"}${entry.observed ? "" : " unrecorded"}${entry.jungler ? " jungler" : ""}`}
                data-key={entry.key}
                data-position={entry.position}
                data-in-event={entry.inEvent}
                data-observed={entry.observed}
                aria-pressed={highlight === entry.key}
                aria-label={`${nameOf(entry.champion)}, ${t.position[entry.position]}${entry.jungler ? `, ${t.focus.roster.jungler}` : ""}${entry.inEvent ? "" : `, ${t.focus.roster.nearby}`}${entry.observed ? "" : `, ${t.focus.roster.notObserved}`}`}
                title={t.focus.roster.showOnMap(nameOf(entry.champion))}
                onMouseEnter={() => onHover(entry.key)}
                onMouseLeave={() => onHover(null)}
                onFocus={() => onHover(entry.key)}
                onBlur={() => onHover(null)}
                onClick={() => onPin(entry.key)}
              >
                <Face name={entry.champion} position={entry.position} size={24} tone={entry.opponent ? "theirs" : "ours"} decorative />
                <span className="chip-name">{nameOf(entry.champion)}</span>
                <span className="chip-role" aria-hidden="true">
                  {entry.jungler ? "★ " : ""}
                  {t.focus.glyph[entry.position]}
                  {!entry.observed ? " ?" : ""}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    );
  };

  return (
    <section className="moment" aria-label={t.focus.now} data-testid="moment" data-relation={delta.relation}>
      {/* A screen reader hears one short line when the scene changes, not the whole list of players again. */}
      <p className="visually-hidden" role="status" data-testid="moment-live">
        {formatClock(scene.event.t)} · {deltaText} · {sceneTitle(t, scene)} · {observed > 0 ? t.focus.recorded(observed) : t.focus.noneRecorded}
      </p>
      <div className="moment-head">
        <time className="moment-clock">{formatClock(scene.event.t)}</time>
        <span className="delta" data-relation={delta.relation} data-testid="scene-delta">
          <i aria-hidden="true">{mark}</i> {deltaText}
        </span>
        <span className="moment-actions">
          <button
            type="button"
            className="secondary"
            data-testid="go-first"
            aria-disabled={firstIndex < 0}
            title={firstIndex < 0 ? t.focus.nav.firstNone : t.focus.jumpTo(formatClock(first ?? 0))}
            onClick={() => {
              if (firstIndex >= 0) onFirst();
            }}
          >
            ★ {first !== null ? t.focus.nav.first(formatClock(first)) : t.focus.nav.firstNone}
          </button>
          <button
            type="button"
            className="secondary"
            data-testid="zoom-toggle"
            aria-pressed={zoomed}
            aria-disabled={!canZoom}
            title={canZoom ? undefined : t.focus.zoom.needs}
            onClick={() => {
              if (canZoom) onZoom();
            }}
          >
            {zoomed ? t.focus.zoom.out : linked ? t.focus.zoom.map : t.focus.zoom.in}
          </button>
        </span>
      </div>
      {/* What happened, and on the same line how many players the record puts on the map: it is the count of the list below. */}
      <div className="moment-line">
        <h3 className="moment-title">
          {sceneTitle(t, scene)}
          {scene.engages && scene.event.type !== "gank" && <span className="tag">{t.timeline.jungleTag}</span>}
        </h3>
        <p className="moment-note">
          {observed > 0 ? t.focus.recorded(observed) : t.focus.noneRecorded}
          {missing.length > 0 ? ` · ${t.focus.notRecorded(missing.map((entry) => nameOf(entry.champion)).join(", "))}` : ""}
        </p>
      </div>
      {whyNoFirst && <p className="moment-why">{whyNoFirst}</p>}
      <div className="roster" role="group" aria-label={t.focus.roster.title} title={t.focus.roster.shapes}>
        {group(false)}
        {group(true)}
      </div>
    </section>
  );
}
