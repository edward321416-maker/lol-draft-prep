import {
  LANE_POSITIONS,
  SCHEMA_VERSION,
  type Champions,
  type EarlyEvent,
  type EventType,
  type GameRecord,
  type GameStatus,
  type Lane,
  type LaneAssignmentStatus,
  type LaneLeads,
  type LeadPoint,
  type PlayerPosition,
  type Position,
  type Side,
  type Zone,
} from "../../model/game-record.ts";

/**
 * Helpers that turn a short description of a virtual game into a full game record.
 * Everything here is invented: the teams, the leagues and the events. Champion names are real.
 */

export const TEAMS = {
  HAW: { id: "harbor-hawks", name: "Harbor Hawks" },
  DEL: { id: "delta-drift", name: "Delta Drift" },
  LAN: { id: "lantern-club", name: "Lantern Club" },
  NOR: { id: "northwind", name: "Northwind" },
  COP: { id: "copperline", name: "Copperline" },
  FOX: { id: "summit-foxes", name: "Summit Foxes" },
  OWL: { id: "iron-owls", name: "Iron Owls" },
  KES: { id: "kestrel-club", name: "Kestrel Club" },
} as const;

export type TeamKey = keyof typeof TEAMS;

export const LEAGUES = {
  harbor: "Harbor League",
  summit: "Summit League",
} as const;

export type LeagueKey = keyof typeof LEAGUES;

/** Event shorthand kinds. */
type Kind =
  | "S" // laners face each other
  | "R" // a jungler shows up in the river next to the lane
  | "W" // a jungler places a ward in the river
  | "K" // a fight in the lane without a jungler
  | "D" // a dive in the lane with a jungler
  | "F" // a fight in the river with a jungler
  | "G" // a gank in the lane
  | "Q" // a kill in the river (the same second as a fight there, to test that the fight is shown once)
  | "O"; // an objective that belongs to no lane

export interface Ev {
  kind: Kind;
  t: number;
  /** The team whose jungler takes part. */
  jg?: TeamKey;
  /** "none": no position was recorded. "partial": the jungler (or one laner) is missing. */
  pos?: "none" | "partial";
}

export const S = (t: number, pos?: Ev["pos"]): Ev => ({ kind: "S", t, pos });
export const R = (t: number, jg: TeamKey, pos?: Ev["pos"]): Ev => ({ kind: "R", t, jg, pos });
export const W = (t: number, jg: TeamKey, pos?: Ev["pos"]): Ev => ({ kind: "W", t, jg, pos });
export const K = (t: number, pos?: Ev["pos"]): Ev => ({ kind: "K", t, pos });
export const D = (t: number, jg: TeamKey, pos?: Ev["pos"]): Ev => ({ kind: "D", t, jg, pos });
export const F = (t: number, jg: TeamKey, pos?: Ev["pos"]): Ev => ({ kind: "F", t, jg, pos });
export const G = (t: number, jg: TeamKey, pos?: Ev["pos"]): Ev => ({ kind: "G", t, jg, pos });
export const Q = (t: number, jg: TeamKey, pos?: Ev["pos"]): Ev => ({ kind: "Q", t, jg, pos });
export const O = (t: number): Ev => ({ kind: "O", t });

export interface GameSpec {
  /** Number used to build the ids. */
  n: number;
  series: number;
  /** Game number inside the series. */
  game: number;
  league: LeagueKey;
  patch: string;
  /** Team and champions as "Top/Jungle/Mid/ADC/Support". */
  blue: [TeamKey, string];
  red: [TeamKey, string];
  status?: GameStatus;
  lanes?: Partial<Record<Lane, Ev[]>>;
  assignment?: Partial<Record<Lane, LaneAssignmentStatus>>;
  coverage?: [number, number];
}

/** The sketch map is 460 x 248; these are lane and river focus points on it (pixels, y down). */
const SKETCH = { width: 460, height: 248 };
const FOCUS: Record<Lane, [number, number]> = { top: [156, 48], mid: [230, 124], bot: [303, 201] };
const RIVER: Record<Lane, [number, number]> = { top: [150, 74], mid: [222, 118], bot: [281, 165] };

/** Unit step from the blue side towards the red side along each lane. */
const AXIS: Record<Lane, [number, number]> = { top: [1, 0], mid: [0.7071, -0.7071], bot: [1, 0] };
/** Where a jungler stands relative to the fight: towards the jungle side of the lane. */
const JUNGLE_OFFSET: Record<Lane, [number, number]> = { top: [0, 38], mid: [0, -38], bot: [0, -38] };

const SIGN: Record<Side, number> = { blue: -1, red: 1 };

function clamp(value: number): number {
  return Math.round(Math.min(0.98, Math.max(0.02, value)) * 1000) / 1000;
}

function champions(spec: string): Champions {
  const [top, jungle, mid, adc, support] = spec.split("/");
  if (!top || !jungle || !mid || !adc || !support) throw new Error(`Bad champion spec: ${spec}`);
  return { top, jungle, mid, adc, support };
}

function sideOf(key: TeamKey | undefined, blue: TeamKey): Side {
  return key === blue ? "blue" : "red";
}

/** Distance from the focus along the lane axis, in sketch pixels. Supports stand further back. */
function reach(lane: Lane, position: Position): number {
  if (lane !== "bot") return 26;
  return position === "support" ? 56 : 28;
}

function place(side: Side, position: Position, lane: Lane, zone: Zone, t: number): PlayerPosition {
  const [baseX, baseY] = zone === "river" ? RIVER[lane] : FOCUS[lane];
  // A little deterministic wobble so two events do not draw the same picture.
  const wobble = ((t * 7) % 5) - 2;
  let dx: number;
  let dy: number;
  if (position === "jungle") {
    [dx, dy] = JUNGLE_OFFSET[lane];
    dx += SIGN[side] * 6;
  } else {
    const [ax, ay] = AXIS[lane];
    const distance = SIGN[side] * reach(lane, position);
    dx = ax * distance;
    dy = ay * distance;
  }
  const x = (baseX + dx + wobble) / SKETCH.width;
  const y = 1 - (baseY + dy - wobble) / SKETCH.height;
  return { side, position, x: clamp(x), y: clamp(y) };
}

function laneParticipants(lane: Lane): Position[] {
  return [...LANE_POSITIONS[lane]];
}

function buildEvent(lane: Lane | null, ev: Ev, blue: TeamKey): EarlyEvent {
  const jgSide = sideOf(ev.jg, blue);
  const participants = { blue: [] as Position[], red: [] as Position[] };
  let type: EventType;
  let zone: Zone;
  const laners = lane ? laneParticipants(lane) : [];
  switch (ev.kind) {
    case "S":
      type = "standoff";
      zone = "lane";
      participants.blue = [...laners];
      participants.red = [...laners];
      break;
    case "R":
      type = "rotation";
      zone = "river";
      participants[jgSide] = ["jungle"];
      break;
    case "W":
      type = "ward";
      zone = "river";
      participants[jgSide] = ["jungle"];
      break;
    case "K":
      type = "fight";
      zone = "lane";
      participants.blue = [...laners];
      participants.red = [...laners];
      break;
    case "D":
      type = "dive";
      zone = "lane";
      participants.blue = [...laners];
      participants.red = [...laners];
      participants[jgSide] = [...laners, "jungle"];
      break;
    case "G":
      type = "gank";
      zone = "lane";
      participants.blue = [...laners];
      participants.red = [...laners];
      participants[jgSide] = [...laners, "jungle"];
      break;
    case "F":
      type = "fight";
      zone = "river";
      participants.blue = [...laners];
      participants.red = [...laners];
      participants[jgSide] = [...laners, "jungle"];
      break;
    case "Q":
      type = "kill";
      zone = "river";
      participants.blue = [...laners];
      participants.red = [...laners];
      participants[jgSide] = [...laners, "jungle"];
      break;
    case "O":
      type = "objective";
      zone = "jungle";
      break;
  }

  if (ev.pos === "none" || !lane) {
    return { t: ev.t, lane, zone, type, participants, positions: { status: "none" } };
  }

  const players: PlayerPosition[] = [];
  for (const side of ["blue", "red"] as const) {
    for (const position of participants[side]) players.push(place(side, position, lane, zone, ev.t));
  }
  if (ev.kind === "R" || ev.kind === "W") {
    // The jungler is the only participant, but the laners are still on the map where they stand.
    for (const side of ["blue", "red"] as const) {
      for (const position of laners) players.push(place(side, position, lane, "lane", ev.t));
    }
  }
  if (ev.pos === "partial") {
    // One player was not seen: the jungler when there is one, otherwise the last player listed.
    const missing = players.findIndex((p) => p.position === "jungle");
    players.splice(missing >= 0 ? missing : players.length - 1, 1);
  }
  return { t: ev.t, lane, zone, type, participants, positions: { status: "observed", players } };
}

/** A small deterministic random generator, so the virtual leads never change between runs. */
function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Plausible laning outcome: noise of a few hundred gold, nudged towards the side whose jungler fought in the lane.
 * Blue minus red. The numbers are invented.
 */
function leadPoint(random: () => number, edge: number, scale: number): LeadPoint {
  const gold600 = Math.round((random() - 0.5) * 2 * 520 * scale + edge);
  const gold900 = Math.round(gold600 * 1.6 + (random() - 0.5) * 300 * scale);
  const clamp = (value: number, limit: number) => Math.max(-limit, Math.min(limit, value));
  return {
    at600: { gold: gold600, level: clamp(Math.round(gold600 / 450), 2) },
    at900: { gold: gold900, level: clamp(Math.round(gold900 / 500), 3) },
  };
}

function buildLaneLeads(spec: GameSpec, lanes: Record<Lane, Ev[]>, blue: TeamKey): LaneLeads {
  const random = seeded(spec.n * 7919);
  const confirmed = (lane: Lane) => (spec.assignment?.[lane] ?? "confirmed") === "confirmed";
  const edge = (lane: Lane) => {
    let total = 0;
    for (const ev of lanes[lane]) {
      if (!ev.jg || !["D", "F", "G", "Q"].includes(ev.kind)) continue;
      total += ev.jg === blue ? 130 : -130;
    }
    return Math.max(-260, Math.min(260, total));
  };
  const top = confirmed("top") ? leadPoint(random, edge("top"), 1) : null;
  const mid = confirmed("mid") ? leadPoint(random, edge("mid"), 0.85) : null;
  const botAdc = confirmed("bot") ? leadPoint(random, edge("bot"), 1) : null;
  const botDuo: LeadPoint | null = botAdc
    ? {
        at600: {
          gold: Math.round(botAdc.at600.gold * 1.35 + (random() - 0.5) * 160),
          level: Math.max(-3, Math.min(3, botAdc.at600.level + Math.round((random() - 0.5) * 2))),
        },
        at900: {
          gold: Math.round(botAdc.at900.gold * 1.35 + (random() - 0.5) * 200),
          level: Math.max(-4, Math.min(4, botAdc.at900.level + Math.round((random() - 0.5) * 2))),
        },
      }
    : null;
  return { top, mid, botAdc, botDuo };
}

export function buildGame(spec: GameSpec): GameRecord {
  const [blueKey, blueChamps] = spec.blue;
  const [redKey, redChamps] = spec.red;
  const id = `VG-${String(spec.n).padStart(3, "0")}`;
  const seriesId = `VS-${String(spec.series).padStart(2, "0")}`;
  const lanes: Record<Lane, Ev[]> = {
    top: spec.lanes?.top ?? [S(120)],
    mid: spec.lanes?.mid ?? [S(130)],
    bot: spec.lanes?.bot ?? [S(140)],
  };
  const earlyEvents: EarlyEvent[] = [];
  for (const lane of ["top", "mid", "bot"] as const) {
    for (const ev of lanes[lane]) earlyEvents.push(buildEvent(ev.kind === "O" ? null : lane, ev, blueKey));
  }
  const [from, to] = spec.coverage ?? [0, 600];
  return {
    schemaVersion: SCHEMA_VERSION,
    gameId: id,
    source: { provider: "virtual", seriesId, gameId: `${seriesId}-G${spec.game}` },
    league: LEAGUES[spec.league],
    patch: spec.patch,
    gameNumber: spec.game,
    status: spec.status ?? "finished",
    teams: {
      blue: { ...TEAMS[blueKey], champions: champions(blueChamps) },
      red: { ...TEAMS[redKey], champions: champions(redChamps) },
    },
    laneAssignment: {
      top: spec.assignment?.top ?? "confirmed",
      mid: spec.assignment?.mid ?? "confirmed",
      bot: spec.assignment?.bot ?? "confirmed",
    },
    earlyCoverage: { fromSeconds: from, toSeconds: to },
    earlyEvents,
    laneLeads: buildLaneLeads(spec, lanes, blueKey),
  };
}
