import { describe, expect, it } from "vitest";
import { fixtureGames } from "../data/fixtures/games.ts";
import { buildScenes, defaultScene, formatClock, sceneForEvent } from "./scenes.ts";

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

  it("marks a visit by the jungler (gank) as an engagement", () => {
    const scenes = buildScenes(game("VG-003"), "top", "blue");
    expect(scenes.map((scene) => [scene.event.t, scene.event.type, scene.engages])).toEqual([
      [100, "standoff", false],
      [188, "gank", true],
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

  it("shows a fight once when kills of the same lane share its second, and keeps the fight's participants", () => {
    const vg11 = game("VG-011");
    const bot = vg11.earlyEvents.filter((event) => event.lane === "bot");
    expect(bot.filter((event) => event.t === 258).map((event) => event.type).sort()).toEqual(["fight", "kill"]);
    const scenes = buildScenes(vg11, "bot", "red");
    expect(scenes.map((scene) => [scene.event.t, scene.event.type])).toEqual([
      [185, "standoff"],
      [205, "rotation"],
      [222, "dive"],
      [258, "fight"],
    ]);
    expect(scenes[3]?.event.participants.red).toContain("jungle");
  });

  it("keeps a kill that is not at the second of a fight, and a kill in another lane", () => {
    const base = game("VG-011");
    const kill = (t: number, lane: "bot" | "top") => ({ ...base.earlyEvents.find((e) => e.type === "kill")!, t, lane });
    const edited = { ...base, earlyEvents: [...base.earlyEvents, kill(259, "bot"), kill(258, "top")] };
    expect(buildScenes(edited, "bot", "red").map((scene) => scene.event.t)).toContain(259);
    expect(buildScenes(edited, "top", "red").map((scene) => scene.event.type)).toContain("kill");
  });

  it("finds the fight again from the index of a kill it replaced", () => {
    const vg11 = game("VG-011");
    const scenes = buildScenes(vg11, "bot", "red");
    const killIndex = vg11.earlyEvents.findIndex((event) => event.type === "kill");
    expect(scenes.some((scene) => scene.eventIndex === killIndex)).toBe(false);
    expect(sceneForEvent(vg11, scenes, killIndex)?.event.type).toBe("fight");
    expect(sceneForEvent(vg11, scenes, 999)).toBeUndefined();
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
