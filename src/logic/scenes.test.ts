import { describe, expect, it } from "vitest";
import { fixtureGames } from "../data/fixtures/games.ts";
import { buildScenes, defaultScene, formatClock } from "./scenes.ts";

const game = (id: string) => fixtureGames.find((g) => g.gameId === id)!;

describe("buildScenes", () => {
  it("lists one lane's events in clock order and leaves out other lanes and lane-less events", () => {
    const scenes = buildScenes(game("VG-001"), "mid", "red");
    expect(scenes.map((scene) => scene.event.t)).toEqual([150, 190, 204]);
    expect(scenes.every((scene) => scene.event.lane === "mid")).toBe(true);
  });

  it("marks only combat events with the opponent's jungler as engagements", () => {
    const scenes = buildScenes(game("VG-001"), "bot", "red");
    expect(scenes.map((scene) => [scene.event.t, scene.event.type, scene.engages])).toEqual([
      [170, "standoff", false],
      [205, "rotation", false],
      [222, "dive", true],
    ]);
  });

  it("keeps a scene without positions in the list", () => {
    const scenes = buildScenes(game("VG-002"), "bot", "blue");
    const noPosition = scenes.find((scene) => scene.event.positions.status === "none");
    expect(noPosition?.event.t).toBe(240);
    expect(scenes).toHaveLength(3);
  });

  it("shows the jungler as not observed in a partial scene", () => {
    const fight = buildScenes(game("VG-002"), "bot", "blue").find((scene) => scene.event.t === 258)!;
    expect(fight.event.positions.status).toBe("observed");
    if (fight.event.positions.status !== "observed") return;
    expect(fight.event.positions.players.some((p) => p.position === "jungle")).toBe(false);
    expect(fight.event.participants.blue).toContain("jungle");
  });

  it("stops at the early window", () => {
    expect(buildScenes(game("VG-001"), "bot", "red", 210).map((scene) => scene.event.t)).toEqual([170, 205]);
  });

  it("opens on the first jungler fight, else on the last recorded scene", () => {
    expect(defaultScene(buildScenes(game("VG-011"), "bot", "red"))?.event.t).toBe(222);
    expect(defaultScene(buildScenes(game("VG-006"), "bot", "red"))?.event.t).toBe(280);
    expect(defaultScene([])).toBeUndefined();
  });
});

describe("formatClock", () => {
  it("writes minutes and zero-padded seconds", () => {
    expect(formatClock(222)).toBe("3:42");
    expect(formatClock(258)).toBe("4:18");
    expect(formatClock(480)).toBe("8:00");
    expect(formatClock(5)).toBe("0:05");
  });
});
