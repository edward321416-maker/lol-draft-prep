import { describe, expect, it } from "vitest";
import { fixtureGames } from "../data/fixtures/games.ts";
import { en } from "../i18n/en.ts";
import { buildScenes } from "../logic/scenes.ts";
import { sceneTitle, signed } from "./format.ts";

describe("sceneTitle", () => {
  // VG-003: the Hawks (blue) send their jungler to the top lane at 3:08.
  const game = fixtureGames.find((g) => g.gameId === "VG-003")!;

  it("calls a visit by the opponent's jungler 'Opponent jungler arrives'", () => {
    const visit = buildScenes(game, "top", "blue").find((scene) => scene.event.type === "gank")!;
    expect(sceneTitle(en, visit)).toBe("Opponent jungler arrives · in lane");
  });

  it("calls the same visit seen from the other side 'Candidate-side jungler arrives'", () => {
    const visit = buildScenes(game, "top", "red").find((scene) => scene.event.type === "gank")!;
    expect(visit.engages).toBe(false);
    expect(sceneTitle(en, visit)).toBe("Candidate-side jungler arrives · in lane");
  });

  it("names other events by their type and place", () => {
    const standoff = buildScenes(game, "top", "blue")[0]!;
    expect(sceneTitle(en, standoff)).toBe("Lane standoff · in lane");
  });
});

describe("signed", () => {
  it("writes a plus for a lead, a minus for a deficit and a bare zero", () => {
    expect(signed(138.4)).toBe("+138");
    expect(signed(-52.6)).toBe("-53");
    expect(signed(0)).toBe("0");
    expect(signed(-0.2)).toBe("0");
  });
});
