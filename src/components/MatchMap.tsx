import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { MAP_URL } from "../champions/portraits";
import { useChampionName, useI18n } from "../i18n";
import { isMarkerLabelled, markerBounds, markerSpacing, spreadMarkers, type Overlay } from "../logic/markers";
import { formatClock, type Scene } from "../logic/scenes";
import { roster, viewPoint, zoomView } from "../logic/sceneFocus";
import type { GameRecord, Lane, Side } from "../model/game-record";
import { Face } from "./Face";

/** How closely the map is looked at when the coach asks for the fight: the part in view is a little over a third of the map. */
export const ZOOM_FACTOR = 2.4;

/** The map's width until it has been measured (and where nothing can be measured). */
const DEFAULT_MAP_WIDTH = 640;

interface MapRoom extends Overlay {
  width: number;
}

/** The map's width, and how far the key, the clock and the notes along its edges reach into it, in pixels, as drawn. */
function measureRoom(node: HTMLElement): MapRoom {
  const box = node.getBoundingClientRect();
  let top = 0;
  let bottom = 0;
  for (const part of node.querySelectorAll(".map-key, .map-badge")) top = Math.max(top, part.getBoundingClientRect().bottom - box.top);
  for (const part of node.querySelectorAll(".map-label, .map-zoom")) bottom = Math.max(bottom, box.bottom - part.getBoundingClientRect().top);
  return { width: Math.round(box.width), top: Math.ceil(top), bottom: Math.ceil(bottom) };
}

/**
 * Keeps the measured room up to date so that labels can be kept inside the map and clear of the key, the clock and the notes
 * whatever the screen and the language (the notes wrap on a narrow map): measured after every render and when the map is
 * resized. The state only changes when a number does, so this settles after one extra render.
 */
function useMapRoom() {
  const ref = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState<MapRoom | null>(null);
  const update = useCallback(() => {
    const node = ref.current;
    if (!node) return;
    const next = measureRoom(node);
    setRoom((previous) => (previous && previous.width === next.width && previous.top === next.top && previous.bottom === next.bottom ? previous : next));
  }, []);
  useLayoutEffect(update);
  useLayoutEffect(() => {
    const node = ref.current;
    if (!node || typeof ResizeObserver === "undefined") return;
    const watcher = new ResizeObserver(update);
    watcher.observe(node);
    return () => watcher.disconnect();
  }, [update]);
  return { ref, room };
}

/**
 * The players recorded at the moment of the open scene, on the Summoner's Rift minimap. Only recorded positions are
 * drawn: a player the data did not place is listed as not observed (in the list beside the map), and nothing is drawn
 * between two moments. Our candidates are circles and the opponent's champions are rounded squares, each with its
 * position on a badge and a star on the jungler being judged, so no team is told apart by colour alone. Portraits that would cover each other
 * are fanned apart a little, with a dot and a line left at the recorded point. Zooming only changes which part of the map is
 * in view: a player outside it is left out of the picture and stays in the list.
 */
export function MatchMap({
  game,
  scene,
  opponentSide,
  lane,
  trackedFrom,
  zoomed,
  highlight,
}: {
  game: GameRecord;
  scene: Scene | null;
  opponentSide: Side;
  lane: Lane;
  /** Game-clock second from which the feed tracks movement; earlier scenes are a single snapshot. */
  trackedFrom: number;
  /** Look closely at the people of this moment instead of the whole map. */
  zoomed: boolean;
  /** The player the list points at: drawn larger, the others stepped back. */
  highlight: string | null;
}) {
  const { t } = useI18n();
  const nameOf = useChampionName();
  const { ref, room } = useMapRoom();
  const event = scene?.event;
  const entries = roster(game, scene, opponentSide, lane);
  const observed = entries.filter((entry) => entry.observed);
  const hasPositions = observed.length > 0;
  const engages = scene?.engages ?? false;
  const view = zoomView(entries, zoomed && hasPositions ? ZOOM_FACTOR : 1);

  // What is in view, with the display position that keeps portraits apart.
  const inView = observed.flatMap((entry) => {
    const point = viewPoint(view, entry.x!, entry.y!);
    return point ? [{ entry, ...point }] : [];
  });
  const outside = observed.length - inView.length;
  // Portraits stay where their labels, the key, the clock and the notes along the edges leave room for them.
  const mapWidth = room?.width || DEFAULT_MAP_WIDTH;
  const placed = spreadMarkers(
    // The name is drawn under every portrait on a wide map, and under the jungler's and highlighted player's on any map (see app.css).
    inView.map(({ entry, x, y }) => ({ id: entry.key, x, y, labelled: isMarkerLabelled(mapWidth, entry.jungler, highlight === entry.key) })),
    undefined,
    markerBounds(mapWidth, view.zoom > 1, room ?? undefined),
    markerSpacing(mapWidth),
  );
  const placement = new Map(placed.map((marker) => [marker.id, marker]));
  // Everyone observed is drawn; the ones named in the event are drawn in full and last, so they are on top.
  const ordered = [...inView].sort((a, b) => Number(a.entry.inEvent) - Number(b.entry.inEvent));

  // Players the event names but the data did not place.
  const missing = entries.filter((entry) => entry.inEvent && !entry.observed);
  const missingText = missing.map((entry) => `${entry.opponent ? t.map.key.theirs : t.map.key.ours} ${t.position[entry.position].toLowerCase()}`);

  const summary = (side: Side) =>
    observed
      .filter((entry) => entry.side === side)
      .map((entry) => `${nameOf(entry.champion)} (${t.position[entry.position]})`)
      .join(", ");
  const ourSide: Side = opponentSide === "blue" ? "red" : "blue";
  const ariaLabel = event
    ? t.map.ariaLabel(
        formatClock(event.t),
        hasPositions ? `${t.map.key.ours}: ${summary(ourSide)}. ${t.map.key.theirs}: ${summary(opponentSide)}.` : t.map.noPosition,
      )
    : t.map.label;

  const half = 0.5 / view.zoom;
  const terrain =
    view.zoom > 1
      ? { transformOrigin: "0 0", transform: `scale(${view.zoom}) translate(${-(view.cx - half) * 100}%, ${-(1 - view.cy - half) * 100}%)` }
      : undefined;

  return (
    <div
      ref={ref}
      className={`map${view.zoom > 1 ? " zoomed" : ""}${highlight ? " has-highlight" : ""}`}
      data-testid="match-map"
      data-zoom={view.zoom}
      role="img"
      aria-label={ariaLabel}
    >
      {MAP_URL && <img className="terrain" src={MAP_URL} alt="" draggable={false} style={terrain} />}
      <div className="terrain-shade" aria-hidden="true" />

      <svg className="leaders" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        {placed
          .filter((marker) => marker.moved)
          .map((marker) => (
            <g key={marker.id}>
              <line x1={marker.x * 100} y1={(1 - marker.y) * 100} x2={marker.displayX * 100} y2={(1 - marker.displayY) * 100} vectorEffect="non-scaling-stroke" />
              <circle cx={marker.x * 100} cy={(1 - marker.y) * 100} r="0.9" />
            </g>
          ))}
      </svg>

      {ordered.map(({ entry }) => {
        const spot = placement.get(entry.key)!;
        const full = entry.inEvent;
        return (
          <span
            key={entry.key}
            className={`marker ${entry.opponent ? "opp" : "own"}${full ? "" : " dim"}${entry.jungler ? " jungler" : ""}${entry.jungler && engages && full ? " jg" : ""}${highlight === entry.key ? " hl" : ""}${entry.laner ? " laner" : ""}`}
            style={{ left: `${spot.displayX * 100}%`, top: `${(1 - spot.displayY) * 100}%` }}
            data-key={entry.key}
            data-side={entry.opponent ? "opponent" : "candidate"}
            data-position={entry.position}
            data-in-event={full}
            data-x={entry.x}
            data-y={entry.y}
            data-moved={spot.moved}
            title={`${entry.opponent ? t.map.key.theirs : t.map.key.ours}: ${nameOf(entry.champion)} (${t.position[entry.position]})`}
          >
            <span className="marker-body">
              <Face name={entry.champion} position={entry.position} size={40} tone={entry.opponent ? "theirs" : "ours"} decorative />
              <i className="pos-badge" aria-hidden="true">
                {t.focus.glyph[entry.position]}
              </i>
              {entry.jungler && (
                <i className="star" aria-hidden="true">
                  ★
                </i>
              )}
            </span>
            <b>{nameOf(entry.champion)}</b>
          </span>
        );
      })}

      <div className="map-key" aria-hidden="true">
        <span className="own">{t.map.key.ours}</span>
        <span className="opp">{t.map.key.theirs}</span>
        <span className="star-key">{t.focus.roster.jungler}</span>
      </div>
      {event && (
        <div className="map-badge">
          <span className="map-badge-label">{t.scene.currentScene}</span>
          <time className="map-clock" dateTime={`PT${Math.floor(event.t / 60)}M${event.t % 60}S`}>
            {formatClock(event.t)}
          </time>
        </div>
      )}
      {event && !hasPositions && <p className="map-empty">{t.map.noPosition}</p>}
      {!event && <p className="map-empty">{trackedFrom > 0 ? t.map.noSceneTracked(formatClock(trackedFrom)) : t.map.noScene}</p>}
      {view.zoom > 1 && (
        <p className="map-zoom" data-testid="map-zoom-note">
          {t.focus.zoom.state(view.zoom)}
          {outside > 0 ? ` · ${t.focus.zoom.hidden(outside)}` : ""}
        </p>
      )}
      <p className="map-label">
        {missing.length
          ? t.map.notObserved(missingText.join(", "))
          : event && event.t < trackedFrom
            ? t.map.beforeTracking(formatClock(trackedFrom))
            : hasPositions
              ? `${t.scene.mapNote}${observed.some((entry) => !entry.inEvent) ? ` ${t.map.others}` : ""}`
              : t.map.label}
      </p>
    </div>
  );
}
