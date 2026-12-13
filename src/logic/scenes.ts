import {
  EARLY_WINDOW_SECONDS,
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

/** The lane's events inside the early window, oldest first. Events without a lane are not shown. */
export function buildScenes(
  game: GameRecord,
  lane: Lane,
  opponentSide: Side,
  windowSeconds: number = EARLY_WINDOW_SECONDS,
): Scene[] {
  return game.earlyEvents
    .map((event, eventIndex) => ({
      eventIndex,
      event,
      engages: isJungleFight(event, lane, opponentSide),
    }))
    .filter(({ event }) => event.lane === lane && event.t <= windowSeconds)
    .sort((a, b) => a.event.t - b.event.t || a.eventIndex - b.eventIndex);
}

/** The first jungler fight, else the last scene (the end of what is recorded), else nothing. */
export function defaultScene(scenes: readonly Scene[]): Scene | undefined {
  return scenes.find((scene) => scene.engages) ?? scenes[scenes.length - 1];
}

export function formatClock(seconds: number): string {
  const whole = Math.max(0, Math.round(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}
