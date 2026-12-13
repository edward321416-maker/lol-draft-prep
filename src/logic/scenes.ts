import {
  DEFAULT_WINDOW_SECONDS,
  SIDES,
  type EarlyEvent,
  type GameRecord,
  type Lane,
  type Side,
} from "../model/game-record.ts";
import { isJungleFight } from "./judge.ts";

export interface Scene {
  /** Index of the event inside `game.earlyEvents`; stable for a record, so a memo can point at it. */
  eventIndex: number;
  event: EarlyEvent;
  /** A combat event where the opponent's jungler took part. */
  engages: boolean;
}

/** A fight stands for a kill when it is at the same second and names everyone the kill names, on both sides. */
function represents(fight: EarlyEvent, kill: EarlyEvent): boolean {
  return (
    fight.t === kill.t &&
    SIDES.every((side) => kill.participants[side].every((position) => fight.participants[side].includes(position)))
  );
}

/**
 * The lane's events inside the early window, oldest first. Events without a lane are not shown.
 * A derived `fight` stands for the kills it was built from, so a `kill` in the same lane at the same
 * second as a fight is left out; the fight keeps the participants.
 */
export function buildScenes(
  game: GameRecord,
  lane: Lane,
  opponentSide: Side,
  windowSeconds: number = DEFAULT_WINDOW_SECONDS,
): Scene[] {
  const inLane = game.earlyEvents
    .map((event, eventIndex) => ({
      eventIndex,
      event,
      engages: isJungleFight(event, lane, opponentSide),
    }))
    .filter(({ event }) => event.lane === lane && event.t >= 0 && event.t <= windowSeconds);
  const fights = inLane.filter(({ event }) => event.type === "fight").map(({ event }) => event);
  return inLane
    .filter(({ event }) => !(event.type === "kill" && fights.some((fight) => represents(fight, event))))
    .sort((a, b) => a.event.t - b.event.t || a.eventIndex - b.eventIndex);
}

/** The scene a stored event index points at, even when that event is shown as part of a fight. */
export function sceneForEvent(game: GameRecord, scenes: readonly Scene[], eventIndex: number): Scene | undefined {
  const exact = scenes.find((scene) => scene.eventIndex === eventIndex);
  if (exact) return exact;
  const event = game.earlyEvents[eventIndex];
  if (!event) return undefined;
  const sameMoment = scenes.filter((scene) => scene.event.t === event.t && scene.event.lane === event.lane);
  // A kill that was merged into a fight opens that fight, not whatever else happened at the same second.
  return sameMoment.find((scene) => scene.event.type === "fight" && represents(scene.event, event)) ?? sameMoment[0];
}

/** The first jungler fight, else the last scene (the end of what is recorded), else nothing. */
export function defaultScene(scenes: readonly Scene[]): Scene | undefined {
  return scenes.find((scene) => scene.engages) ?? scenes[scenes.length - 1];
}

export function formatClock(seconds: number): string {
  const whole = Math.max(0, Math.round(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}
