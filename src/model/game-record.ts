/**
 * The game record: the one structure the app (and any pipeline that feeds it) agrees on.
 * `schema/game-record.schema.json` is the machine-readable twin of these types; keep them in step.
 *
 * One record is one game (one map played inside a series). Only finished, valid games are counted.
 */

export const SCHEMA_VERSION = 1 as const;

export type Side = "blue" | "red";
export type Position = "top" | "jungle" | "mid" | "adc" | "support";
export type Lane = "top" | "mid" | "bot";

export const SIDES: readonly Side[] = ["blue", "red"];
export const POSITIONS: readonly Position[] = ["top", "jungle", "mid", "adc", "support"];
export const LANES: readonly Lane[] = ["top", "mid", "bot"];

/** Laners compared in each lane: top and mid are 1v1, bot is the ADC and support 2v2. */
export const LANE_POSITIONS: Readonly<Record<Lane, readonly Position[]>> = {
  top: ["top"],
  mid: ["mid"],
  bot: ["adc", "support"],
};

/** Champions by position for one team. Display names, e.g. "Kai'Sa", "Nunu & Willump". */
export type Champions = Record<Position, string>;

/** The champions of one lane, keyed by the lane's positions (one or two entries). */
export type LaneSet = Partial<Record<Position, string>>;

export interface TeamEntry {
  /** Stable team id inside the data set. */
  id: string;
  name: string;
  champions: Champions;
}

export type GameStatus =
  /** Played to the end with a valid result. The only status that is counted. */
  | "finished"
  /** Started but not completed (remake, disconnect, missing result, ...). */
  | "unfinished"
  /** Finished but unusable (broken feed, forfeited before play, ...). */
  | "invalid";

/**
 * Whether the pipeline could tell who stood in a lane.
 * `confirmed`: the two laners really met. `unclear`: positions could not be told apart.
 * `swapped`: a lane swap was seen. Anything but `confirmed` keeps that lane out of the jungler count.
 */
export type LaneAssignmentStatus = "confirmed" | "unclear" | "swapped";

export type EventType =
  // Combat: these can count as the jungler taking part in a lane fight.
  | "kill"
  | "fight"
  | "dive"
  | "gank"
  // Context: shown on the timeline, never counted.
  | "standoff"
  | "rotation"
  | "ward"
  | "objective";

export const COMBAT_EVENT_TYPES: readonly EventType[] = ["kill", "fight", "dive", "gank"];

/** Where on the lane the event happened. */
export type Zone = "lane" | "river" | "jungle" | "base";

export type Participants = Record<Side, Position[]>;

export interface PlayerPosition {
  side: Side;
  position: Position;
  /** Map coordinates, 0..1. Origin is the blue base corner (bottom left); x grows to the right, y grows up. */
  x: number;
  y: number;
}

/** Observed positions at the event time, or an explicit "no position". Some players may be missing. */
export type EventPositions =
  | { status: "observed"; players: PlayerPosition[] }
  | { status: "none" };

export interface EarlyEvent {
  /** Game clock in seconds. */
  t: number;
  /** The lane this event belongs to, or null when it is not tied to one of the three lanes. */
  lane: Lane | null;
  zone: Zone;
  type: EventType;
  /** Who took part, by team side and position. */
  participants: Participants;
  positions: EventPositions;
}

/** The game-clock window the early data really covers (seconds). Used to tell "no fight" from "no data". */
export interface EarlyCoverage {
  fromSeconds: number;
  toSeconds: number;
  /**
   * Optional. Game-clock second from which player movement is tracked; before it, positions exist at most
   * as a single snapshot at an event. When it is missing, the app assumes 0 for most sources and 120 for
   * "grid" (see src/logic/positions.ts).
   */
  positionsFromSeconds?: number;
}

export interface SourceIds {
  /** Where the record came from, for example "virtual" or "grid". */
  provider: string;
  /** Id of the series (the match) at the provider. */
  seriesId: string;
  /** Id of this game at the provider; enough to find the original. */
  gameId: string;
}

/** One lane at one moment: gold (total earned) and champion level, blue side minus red side. */
export interface LeadSnapshot {
  gold: number;
  level: number;
}

/** The lead at 10:00 and at 15:00 of game clock (the last observation at or before that second). */
export interface LeadPoint {
  at600: LeadSnapshot;
  at900: LeadSnapshot;
}

/**
 * Optional laning outcome of the game, blue minus red, whole numbers. Each entry is null unless that lane's
 * assignment is confirmed. `botAdc` compares the two ADCs; `botDuo` sums ADC and support on each side.
 */
export interface LaneLeads {
  top: LeadPoint | null;
  mid: LeadPoint | null;
  botAdc: LeadPoint | null;
  botDuo: LeadPoint | null;
}

export interface GameRecord {
  schemaVersion: typeof SCHEMA_VERSION;
  /** Unique inside the data set; used for memos and for reopening a game. */
  gameId: string;
  source: SourceIds;
  league: string;
  /** Patch as "major.minor", for example "26.19". */
  patch: string;
  /** Game number inside the series, starting at 1. */
  gameNumber: number;
  status: GameStatus;
  teams: Record<Side, TeamEntry>;
  laneAssignment: Record<Lane, LaneAssignmentStatus>;
  earlyCoverage: EarlyCoverage;
  earlyEvents: EarlyEvent[];
  /** Optional. Without it the app shows no gold lead for this game. */
  laneLeads?: LaneLeads;
}

/**
 * The windows of game clock the coach can count the opponent jungler's visits and fights in.
 * A window is the closed interval [0, W]: an event exactly at W counts, one a second later does not.
 */
export const WINDOW_OPTIONS = [600, 480] as const;
export type WindowSeconds = (typeof WINDOW_OPTIONS)[number];
/** The default window is the first 10 minutes. */
export const DEFAULT_WINDOW_SECONDS: WindowSeconds = 600;

/**
 * The gold lead of `laneLeads` is a snapshot at these moments of game clock. It does not depend on the window
 * above: switching the window never changes a lead.
 */
export const LEAD_SNAPSHOT_SECONDS = { at600: 600, at900: 900 } as const;

export function otherSide(side: Side): Side {
  return side === "blue" ? "red" : "blue";
}
