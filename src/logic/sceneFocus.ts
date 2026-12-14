import {
  LANE_POSITIONS,
  POSITIONS,
  SIDES,
  type GameRecord,
  type Lane,
  type PlayerPosition,
  type Position,
  type Side,
} from "../model/game-record.ts";
import type { JudgedMatch } from "./judge.ts";
import type { Scene } from "./scenes.ts";

/**
 * What the match scene reads out of one evidence game: when the opponent's jungler first got involved, how far a scene is
 * from that moment, which scenes have recorded positions, a time axis whose spacing is the real elapsed time, who stood
 * where, and the part of the map to look at closely. Every number comes from the record; nothing is made up between two
 * recorded moments.
 */

/** The second of the jungler's first fight in the lane inside the window, or null when there was none (or it cannot be judged). */
export function firstInvolvementSeconds(row: JudgedMatch | null): number | null {
  if (!row || row.judgement.state !== "involved") return null;
  return row.judgement.fights[0]?.t ?? null;
}

export interface Delta {
  /** "none": there is no first involvement to measure from. */
  relation: "none" | "before" | "at" | "after";
  /** Whole seconds away from the first involvement (always positive; 0 at it). */
  seconds: number;
}

export function deltaFromFirst(seconds: number, first: number | null): Delta {
  if (first === null) return { relation: "none", seconds: 0 };
  const difference = Math.round(seconds - first);
  if (difference === 0) return { relation: "at", seconds: 0 };
  return { relation: difference < 0 ? "before" : "after", seconds: Math.abs(difference) };
}

/** A scene with recorded positions: someone was placed on the map. */
export function isObserved(scene: Scene): boolean {
  return scene.event.positions.status === "observed" && scene.event.positions.players.length > 0;
}

/**
 * The scene to go to from `index` when stepping through observations only: the nearest earlier (direction -1) or later
 * (+1) scene that has recorded positions. A scene without positions stays reachable from the list, but stepping skips it.
 */
export function stepObservation(scenes: readonly Scene[], index: number, direction: -1 | 1): number | null {
  for (let i = index + direction; i >= 0 && i < scenes.length; i += direction) {
    if (isObserved(scenes[i]!)) return i;
  }
  return null;
}

/** The index of the scene at the first involvement (the first scene where the jungler took part), or -1. */
export function firstInvolvementIndex(scenes: readonly Scene[], first: number | null): number {
  if (first === null) return -1;
  const exact = scenes.findIndex((scene) => scene.engages && Math.round(scene.event.t) === Math.round(first));
  return exact >= 0 ? exact : scenes.findIndex((scene) => scene.engages);
}

export interface TimeAxis {
  /** First and last second drawn. */
  start: number;
  end: number;
  /** True when the axis shows only part of the window: the rest of it has no scene of this lane. */
  partial: boolean;
  /** Where in the whole window the drawn part sits, as fractions. */
  windowFrom: number;
  windowTo: number;
}

const AXIS_MARGIN = 10;
const AXIS_STEP = 15;
const AXIS_MIN_SPAN = 60;

/**
 * The stretch of game clock the rail under the map draws: from a little before the earliest scene to a little after the
 * latest, rounded to quarter minutes, so that scenes seconds apart are not squeezed together and a scene twenty seconds
 * later is drawn twenty seconds later. Null when there is no scene.
 */
export function timeAxis(times: readonly number[], windowSeconds: number): TimeAxis | null {
  if (times.length === 0) return null;
  const low = Math.min(...times);
  const high = Math.max(...times);
  let start = Math.max(0, Math.floor((low - AXIS_MARGIN) / AXIS_STEP) * AXIS_STEP);
  let end = Math.max(start + AXIS_STEP, Math.ceil((high + AXIS_MARGIN) / AXIS_STEP) * AXIS_STEP);
  if (end - start < AXIS_MIN_SPAN) {
    const extra = AXIS_MIN_SPAN - (end - start);
    start = Math.max(0, start - Math.floor(extra / 2 / AXIS_STEP) * AXIS_STEP);
    end = start + Math.max(AXIS_MIN_SPAN, end - start);
  }
  const whole = Math.max(windowSeconds, end);
  return { start, end, partial: start > 0 || end < whole, windowFrom: start / whole, windowTo: end / whole };
}

/** Where a second sits on the axis, 0..1. */
export function axisPosition(axis: TimeAxis, seconds: number): number {
  return Math.min(1, Math.max(0, (seconds - axis.start) / (axis.end - axis.start)));
}

/** The quarter minutes inside the axis, for a ruler. */
export function axisMarks(axis: TimeAxis): number[] {
  const marks: number[] = [];
  for (let t = Math.ceil(axis.start / AXIS_STEP) * AXIS_STEP; t <= axis.end; t += AXIS_STEP) marks.push(t);
  return marks;
}

/** The scene whose time is nearest to a second (the earlier one when two are equally near), for a click or a drag on the rail. */
export function nearestScene(scenes: readonly Scene[], seconds: number): number {
  let best = 0;
  scenes.forEach((scene, index) => {
    if (Math.abs(scene.event.t - seconds) < Math.abs(scenes[best]!.event.t - seconds)) best = index;
  });
  return best;
}

export interface RosterEntry {
  key: string;
  side: Side;
  position: Position;
  champion: string;
  /** On the opponent's team (the team whose jungler is judged). */
  opponent: boolean;
  /** Named by the event as taking part. The others were recorded on the map at the same moment but are not part of it. */
  inEvent: boolean;
  /** Recorded on the map at this moment. A participant the data did not place is listed as not observed. */
  observed: boolean;
  /** One of the lane's own laners (top, mid, or the ADC and the support of the bot lane). */
  laner: boolean;
  /** The opponent's jungler: the one the whole scene is about. */
  jungler: boolean;
  x?: number;
  y?: number;
}

export const rosterKey = (side: Side, position: Position) => `${side}-${position}`;

/**
 * Everyone this moment names or places: the participants of the event, observed or not, and the other players recorded on
 * the map. Our team first, then the opponent's, each in lane order.
 */
export function roster(game: GameRecord, scene: Scene | null, opponentSide: Side, lane: Lane): RosterEntry[] {
  if (!scene) return [];
  const { event } = scene;
  const players: PlayerPosition[] = event.positions.status === "observed" ? event.positions.players : [];
  const entries: RosterEntry[] = [];
  const ordered = [...SIDES].sort((a, b) => Number(a === opponentSide) - Number(b === opponentSide));
  for (const side of ordered) {
    for (const position of POSITIONS) {
      const inEvent = event.participants[side].includes(position);
      const placed = players.find((player) => player.side === side && player.position === position);
      if (!inEvent && !placed) continue;
      entries.push({
        key: rosterKey(side, position),
        side,
        position,
        champion: game.teams[side].champions[position],
        opponent: side === opponentSide,
        inEvent,
        observed: Boolean(placed),
        laner: LANE_POSITIONS[lane].includes(position),
        jungler: side === opponentSide && position === "jungle",
        ...(placed ? { x: placed.x, y: placed.y } : {}),
      });
    }
  }
  return entries;
}

export interface ZoomView {
  /** The centre of the part of the map in view, in map coordinates (0..1, origin bottom left). */
  cx: number;
  cy: number;
  zoom: number;
}

/**
 * The part of the map to look at closely: centred on the middle of the participants' recorded positions (a point of view,
 * never drawn as if somebody stood there), kept inside the map. `zoom` 1 is the whole map.
 */
export function zoomView(entries: readonly RosterEntry[], zoom: number): ZoomView {
  const placed = entries.filter((entry) => entry.x !== undefined && entry.y !== undefined);
  const focus = placed.filter((entry) => entry.inEvent);
  const basis = focus.length > 0 ? focus : placed;
  if (zoom <= 1 || basis.length === 0) return { cx: 0.5, cy: 0.5, zoom: 1 };
  const cx = basis.reduce((sum, entry) => sum + entry.x!, 0) / basis.length;
  const cy = basis.reduce((sum, entry) => sum + entry.y!, 0) / basis.length;
  const half = 0.5 / zoom;
  return { cx: Math.min(1 - half, Math.max(half, cx)), cy: Math.min(1 - half, Math.max(half, cy)), zoom };
}

/** A recorded point in the zoomed view, 0..1 (origin bottom left), or null when it falls outside the part in view. */
export function viewPoint(view: ZoomView, x: number, y: number): { x: number; y: number } | null {
  const half = 0.5 / view.zoom;
  const px = (x - (view.cx - half)) * view.zoom;
  const py = (y - (view.cy - half)) * view.zoom;
  const margin = 0.02;
  if (px < -margin || px > 1 + margin || py < -margin || py > 1 + margin) return null;
  return { x: Math.min(1, Math.max(0, px)), y: Math.min(1, Math.max(0, py)) };
}
