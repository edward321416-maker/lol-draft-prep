import { useI18n } from "../i18n";
import { formatClock, type Scene } from "../logic/scenes";
import {
  otherSide,
  type GameRecord,
  type Lane,
  type PlayerPosition,
  type Position,
  type Side,
} from "../model/game-record";

const WIDTH = 460;
const HEIGHT = 248;
/** Room around the sketch so markers near the map edge are not cut off. */
const MARGIN = 16;

type Point = [number, number];

/** A smooth path through the points (the same curve the preview sketch used). */
function smooth(points: Point[]): string {
  const [first, ...rest] = points;
  if (!first) return "";
  let d = `M${first[0]} ${first[1]}`;
  for (let i = 0; i < rest.length - 1; i += 1) {
    const [x, y] = rest[i]!;
    const [nextX, nextY] = rest[i + 1]!;
    d += ` Q${x} ${y} ${(x + nextX) / 2} ${(y + nextY) / 2}`;
  }
  const last = rest[rest.length - 1] ?? first;
  return `${d} L${last[0]} ${last[1]}`;
}

const RIVER: Point[] = [[92, 0], [145, 64], [185, 95], [252, 139], [283, 167], [330, 248]];
const ROUTES: Record<Lane, Point[]> = {
  top: [[45, 198], [62, 67], [107, 48], [329, 46], [406, 52]],
  mid: [[63, 202], [141, 160], [228, 124], [313, 83], [397, 50]],
  bot: [[48, 203], [120, 207], [348, 202], [399, 164], [414, 57]],
};
const TOWERS: Point[] = [[81, 119], [98, 182], [132, 56], [274, 102], [373, 87], [374, 194]];
const LABEL_AT: Record<Lane, Point> = { top: [121, 71], mid: [192, 147], bot: [356, 223] };

const GRID_PATH = (() => {
  const parts: string[] = [];
  for (let x = -MARGIN + 7; x <= WIDTH + MARGIN; x += 23) parts.push(`M${x} ${-MARGIN}V${HEIGHT + MARGIN}`);
  for (let y = -MARGIN + 7; y <= HEIGHT + MARGIN; y += 23) parts.push(`M${-MARGIN} ${y}H${WIDTH + MARGIN}`);
  return parts.join("");
})();

const LETTER: Record<Position, string> = { top: "T", jungle: "J", mid: "M", adc: "A", support: "S" };

/** Map coordinates (0..1, origin bottom left) to the sketch. */
function toSketch(player: { x: number; y: number }): Point {
  return [player.x * WIDTH, (1 - player.y) * HEIGHT];
}

export function MatchMap({
  game,
  lane,
  scene,
  opponentSide,
  trackedFrom,
}: {
  game: GameRecord;
  lane: Lane;
  scene: Scene | null;
  opponentSide: Side;
  /** Game-clock second from which the feed tracks movement; earlier scenes are a single snapshot. */
  trackedFrom: number;
}) {
  const { t } = useI18n();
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

  // Everyone observed is drawn; only the players named in the event are drawn in full and frame the halo.
  const inEvent = (player: PlayerPosition) => event?.participants[player.side].includes(player.position) ?? false;
  const involved = players.filter(inEvent);
  const focusPlayers = involved.length > 0 ? involved : players;
  const points = focusPlayers.map(toSketch);
  const center: Point | null = points.length
    ? [points.reduce((sum, p) => sum + p[0], 0) / points.length, points.reduce((sum, p) => sum + p[1], 0) / points.length]
    : null;
  const ordered = [...players].sort((a, b) => Number(inEvent(a)) - Number(inEvent(b)));

  const haloRadius = center
    ? Math.min(90, Math.max(engages ? 40 : 32, Math.max(...points.map((p) => Math.hypot(p[0] - center[0], p[1] - center[1]))) + 14))
    : 0;

  const summary = (side: Side) =>
    players
      .filter((p) => p.side === side)
      .map((p) => `${game.teams[side].champions[p.position]} (${t.position[p.position]})`)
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
    <div className="map">
      <svg viewBox={`${-MARGIN} ${-MARGIN} ${WIDTH + 2 * MARGIN} ${HEIGHT + 2 * MARGIN}`} role="img" aria-label={ariaLabel} data-testid="match-map">
        <rect x={-MARGIN} y={-MARGIN} width={WIDTH + 2 * MARGIN} height={HEIGHT + 2 * MARGIN} fill="#192d42" />
        <path d={GRID_PATH} stroke="#24394e" strokeWidth="0.6" fill="none" />
        <path d={smooth(RIVER)} stroke="#2a4866" strokeWidth="39" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        <path d={smooth(RIVER)} stroke="#365d79" strokeWidth="1.7" fill="none" strokeLinecap="round" />
        {(Object.keys(ROUTES) as Lane[]).map((key) => (
          <g key={key}>
            <path d={smooth(ROUTES[key])} stroke={key === lane ? "#3a6b8b" : "#344b62"} strokeWidth="22" fill="none" strokeLinecap="round" strokeLinejoin="round" />
            <path d={smooth(ROUTES[key])} stroke={key === lane ? "#78add0" : "#57718c"} strokeWidth="1.7" fill="none" strokeLinecap="round" />
            <text x={LABEL_AT[key][0]} y={LABEL_AT[key][1]} fill="#c1cfde" fontSize="11" fontWeight={key === lane ? 700 : 400}>
              {t.map.laneName[key]}
            </text>
          </g>
        ))}
        {TOWERS.map(([x, y]) => (
          <rect key={`${x}-${y}`} x={x - 3} y={y - 3} width="6" height="6" fill="#4c6d80" />
        ))}

        {center && (
          <circle
            cx={center[0]}
            cy={center[1]}
            r={haloRadius}
            fill={engages ? "#ffb1802b" : "#8ac5fc1a"}
            stroke={engages ? "#fbbb83" : "#7caec9"}
            strokeWidth="1.3"
          />
        )}

        {ordered.map((player) => {
          const [x, y] = toSketch(player);
          const theirs = player.side === opponentSide;
          const champion = game.teams[player.side].champions[player.position];
          const full = inEvent(player);
          const color = theirs ? (player.position === "jungle" && engages && full ? "#ffcc8e" : "#ffb985") : "#9bcaff";
          return (
            <g
              key={`${player.side}-${player.position}`}
              transform={`translate(${x} ${y})${full ? "" : " scale(0.7)"}`}
              opacity={full ? 1 : 0.55}
              data-side={theirs ? "opponent" : "candidate"}
              data-position={player.position}
              data-in-event={full}
            >
              <title>{`${theirs ? t.map.key.theirs : t.map.key.ours}: ${champion} (${t.position[player.position]})`}</title>
              <circle r="13" fill="#13263a" />
              <circle r="10" fill={color} />
              <text y="3.5" textAnchor="middle" fontSize="10" fontWeight="700" fill="#172941">
                {LETTER[player.position]}
              </text>
            </g>
          );
        })}
      </svg>

      <div className="map-key" aria-hidden="true">
        <span>{t.map.key.ours}</span>
        <span className="away">{t.map.key.theirs}</span>
      </div>
      {event && (
        <div className="map-badge">
          <span className="map-badge-label">{t.map.sceneLabel}</span>
          <time className="map-clock" dateTime={`PT${Math.floor(event.t / 60)}M${event.t % 60}S`}>
            {formatClock(event.t)}
          </time>
        </div>
      )}
      {event && !hasPositions && <p className="map-empty">{t.map.noPosition}</p>}
      {!event && (
        <p className="map-empty">
          {trackedFrom > 0 ? t.map.noSceneTracked(formatClock(trackedFrom)) : t.map.noScene}
        </p>
      )}
      <p className="map-label">
        {missing.length
          ? t.map.notObserved(missing.join(", "))
          : event && event.t < trackedFrom
            ? t.map.beforeTracking(formatClock(trackedFrom))
            : hasPositions && involved.length < players.length
              ? `${t.map.label} · ${t.map.others}`
              : t.map.label}
      </p>
    </div>
  );
}
