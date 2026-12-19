import { fixtureGames as virtualGames } from "../../src/data/fixtures/games.ts";
import type { EarlyEvent, GameRecord } from "../../src/model/game-record.ts";

/**
 * The virtual games with one change, for the long-list test: VG-011 (Delta Drift against Lantern Club, the League reference of
 * the Ezreal + Lulu bot lane) gets seven more bot-lane scenes after 4:18, so its list of scenes is eleven rows, more than the first
 * screen holds. Each new scene repeats the shape of one of the game's own events, a little later each time; every number is
 * invented like the rest of the virtual data.
 */
const LATER = [285, 320, 355, 390, 425, 460, 495];

export const fixtureGames: GameRecord[] = virtualGames.map((game) => {
  if (game.gameId !== "VG-011") return game;
  const shapes = game.earlyEvents.filter((event) => event.lane === "bot" && event.type !== "kill");
  const extra: EarlyEvent[] = LATER.map((t, index) => ({ ...shapes[index % shapes.length]!, t }));
  return {
    ...game,
    earlyEvents: [...game.earlyEvents, ...extra],
    earlyCoverage: { ...game.earlyCoverage, toSeconds: Math.max(game.earlyCoverage.toSeconds, 600) },
  };
});
