import { MAP_URL } from "../champions/portraits";
import { useChampionName, useI18n } from "../i18n";
import { spreadMarkers } from "../logic/markers";
import { formatClock, type Scene } from "../logic/scenes";
import { otherSide, type GameRecord, type PlayerPosition, type Side } from "../model/game-record";
import { Face } from "./Face";

const key = (player: { side: Side; position: string }) => `${player.side}-${player.position}`;

/**
 * The players recorded at the moment of the open scene, on the Summoner's Rift minimap. Only recorded positions are
 * drawn: a player the data did not place is listed as not observed, and nothing is drawn between two moments. Portraits
 * that would cover each other are fanned apart a little, with a dot and a line left at the recorded point.
 */
export function MatchMap({
  game,
  scene,
  opponentSide,
  trackedFrom,
}: {
  game: GameRecord;
  scene: Scene | null;
  opponentSide: Side;
  /** Game-clock second from which the feed tracks movement; earlier scenes are a single snapshot. */
  trackedFrom: number;
}) {
  const { t } = useI18n();
  const nameOf = useChampionName();
  const event = scene?.event;
  const players: PlayerPosition[] = event?.positions.status === "observed" ? event.positions.players : [];
  const hasPositions = players.length > 0;
  const engages = scene?.engages ?? false;

  // Players the event names but the data did not place.
  const missing: string[] = [];
  if (event && event.positions.status === "observed") {
    for (const side of ["blue", "red"] as const) {
      for (const position of event.participants[side]) {
        if (!players.some((p) => p.side === side && p.position === position)) {
          const owner = side === opponentSide ? t.map.key.theirs : t.map.key.ours;
          missing.push(`${owner} ${t.position[position].toLowerCase()}`);
        }
      }
    }
  }

  // Everyone observed is drawn; only the players named in the event are drawn in full.
  const inEvent = (player: PlayerPosition) => event?.participants[player.side].includes(player.position) ?? false;
  const placed = spreadMarkers(players.map((player) => ({ id: key(player), x: player.x, y: player.y })));
  const placement = new Map(placed.map((marker) => [marker.id, marker]));
  const ordered = [...players].sort((a, b) => Number(inEvent(a)) - Number(inEvent(b)));

  const summary = (side: Side) =>
    players
      .filter((p) => p.side === side)
      .map((p) => `${nameOf(game.teams[side].champions[p.position])} (${t.position[p.position]})`)
      .join(", ");
  const ariaLabel = event
    ? t.map.ariaLabel(
        formatClock(event.t),
        hasPositions
          ? `${t.map.key.ours}: ${summary(otherSide(opponentSide))}. ${t.map.key.theirs}: ${summary(opponentSide)}.`
          : t.map.noPosition,
      )
    : t.map.label;

  return (
    <div className="map" data-testid="match-map" role="img" aria-label={ariaLabel}>
      {MAP_URL && <img className="terrain" src={MAP_URL} alt="" draggable={false} />}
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

      {ordered.map((player) => {
        const spot = placement.get(key(player))!;
        const theirs = player.side === opponentSide;
        const champion = game.teams[player.side].champions[player.position];
        const full = inEvent(player);
        return (
          <span
            key={key(player)}
            className={`marker${theirs ? " opp" : ""}${full ? "" : " dim"}${player.position === "jungle" && theirs && engages && full ? " jg" : ""}`}
            style={{ left: `${spot.displayX * 100}%`, top: `${(1 - spot.displayY) * 100}%` }}
            data-side={theirs ? "opponent" : "candidate"}
            data-position={player.position}
            data-in-event={full}
            data-x={player.x}
            data-y={player.y}
            data-moved={spot.moved}
            title={`${theirs ? t.map.key.theirs : t.map.key.ours}: ${nameOf(champion)} (${t.position[player.position]})`}
          >
            <Face name={champion} position={player.position} size={40} tone={theirs ? "theirs" : "ours"} decorative />
            <b>{nameOf(champion)}</b>
          </span>
        );
      })}

      <div className="map-key" aria-hidden="true">
        <span>{t.map.key.ours}</span>
        <span className="away">{t.map.key.theirs}</span>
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
      {!event && (
        <p className="map-empty">{trackedFrom > 0 ? t.map.noSceneTracked(formatClock(trackedFrom)) : t.map.noScene}</p>
      )}
      <p className="map-label">
        {missing.length
          ? t.map.notObserved(missing.join(", "))
          : event && event.t < trackedFrom
            ? t.map.beforeTracking(formatClock(trackedFrom))
            : hasPositions
              ? `${t.scene.mapNote}${players.some((p) => !inEvent(p)) ? ` ${t.map.others}` : ""}`
              : t.map.label}
      </p>
    </div>
  );
}
