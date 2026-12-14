import { describe, expect, it } from "vitest";
import { fixtureGames } from "../data/fixtures/games.ts";
import { judgeLane, type JudgedMatch } from "./judge.ts";
import { buildScenes } from "./scenes.ts";
import {
  axisMarks,
  axisPosition,
  deltaFromFirst,
  firstInvolvementIndex,
  firstInvolvementSeconds,
  isObserved,
  nearestScene,
  roster,
  stepObservation,
  timeAxis,
  viewPoint,
  zoomView,
} from "./sceneFocus.ts";

const game = (id: string) => fixtureGames.find((entry) => entry.gameId === id)!;

/** The League reference game the demo opens: Delta Drift against Lantern Club, Lantern's jungler judged. */
const reference = game("VG-011");
const judgedReference: JudgedMatch = {
  game: reference,
  opponentSide: "red",
  scope: "league",
  judgement: judgeLane(reference, "red", "bot", 600),
};
const scenes = buildScenes(reference, "bot", "red", 600);

describe("the first involvement and the distance from it", () => {
  it("is the second of the jungler's first fight in the lane, from the judged game", () => {
    expect(scenes.map((scene) => scene.event.t)).toEqual([185, 205, 222, 258]);
    expect(firstInvolvementSeconds(judgedReference)).toBe(222);
    expect(firstInvolvementIndex(scenes, 222)).toBe(2);
  });

  it("is nothing when the jungler never fought, or the game cannot be judged", () => {
    const quiet = game("VG-007"); // the early data stops at 8:00: a missing fight proves nothing at 10 minutes
    const judged: JudgedMatch = { game: quiet, opponentSide: "blue", scope: "opponent", judgement: judgeLane(quiet, "blue", "bot", 600) };
    expect(judged.judgement.state).toBe("insufficient");
    expect(firstInvolvementSeconds(judged)).toBeNull();
    expect(firstInvolvementSeconds(null)).toBeNull();
    expect(firstInvolvementIndex(scenes, null)).toBe(-1);
  });

  it("says how many seconds before, at or after the first involvement a scene is", () => {
    expect(deltaFromFirst(205, 222)).toEqual({ relation: "before", seconds: 17 });
    expect(deltaFromFirst(222, 222)).toEqual({ relation: "at", seconds: 0 });
    expect(deltaFromFirst(258, 222)).toEqual({ relation: "after", seconds: 36 });
    expect(deltaFromFirst(258, null)).toEqual({ relation: "none", seconds: 0 });
  });
});

describe("the time axis", () => {
  it("draws quarter minutes around the scenes, so that unequal gaps look unequal", () => {
    const axis = timeAxis(scenes.map((scene) => scene.event.t), 600)!;
    expect(axis).toMatchObject({ start: 165, end: 270, partial: true });
    expect(axisMarks(axis)).toEqual([165, 180, 195, 210, 225, 240, 255, 270]);
    const [a, b, c, d] = scenes.map((scene) => axisPosition(axis, scene.event.t));
    // 3:05 -> 3:25 is 20 seconds, 3:25 -> 3:42 is 17, 3:42 -> 4:18 is 36: the drawn gaps keep those proportions.
    expect((b! - a!) / (c! - b!)).toBeCloseTo(20 / 17, 5);
    expect((d! - c!) / (c! - b!)).toBeCloseTo(36 / 17, 5);
  });

  it("is never narrower than a minute, and a single scene still has room around it", () => {
    const axis = timeAxis([258], 600)!;
    expect(axis.end - axis.start).toBeGreaterThanOrEqual(60);
    expect(axis.start).toBeLessThanOrEqual(258);
    expect(axis.end).toBeGreaterThanOrEqual(258);
    expect(timeAxis([], 600)).toBeNull();
  });

  it("stays inside the game clock and says when it draws only part of the window", () => {
    const early = timeAxis([2, 10], 600)!;
    expect(early.start).toBe(0);
    expect(early.partial).toBe(true);
    const wide = timeAxis([0, 600], 600)!;
    expect(wide).toMatchObject({ start: 0, partial: false });
    expect(wide.end).toBeGreaterThanOrEqual(600);
  });

  it("maps a click or a drag on the rail to the nearest scene in time", () => {
    expect(nearestScene(scenes, 190)).toBe(0);
    expect(nearestScene(scenes, 213)).toBe(1); // 8 from 3:25 and 9 from 3:42
    expect(nearestScene(scenes, 240)).toBe(2); // 18 from 3:42, 18 from 4:18: the earlier one
    expect(nearestScene(scenes, 600)).toBe(3);
  });
});

describe("stepping through observations", () => {
  it("goes to the nearest scene with recorded positions and skips one without", () => {
    // VG-002: the bot lane has a rotation at 4:00 with no position recorded.
    const unobserved = game("VG-002");
    const list = buildScenes(unobserved, "bot", "blue", 600);
    expect(list.map((scene) => [scene.event.t, isObserved(scene)])).toEqual([
      [180, true],
      [240, false],
      [258, true],
    ]);
    expect(stepObservation(list, 0, 1)).toBe(2);
    expect(stepObservation(list, 2, -1)).toBe(0);
    expect(stepObservation(list, 1, 1)).toBe(2);
    expect(stepObservation(list, 1, -1)).toBe(0);
    expect(stepObservation(list, 2, 1)).toBeNull();
    expect(stepObservation(list, 0, -1)).toBeNull();
  });

  it("has nowhere to go from a single scene", () => {
    const single = buildScenes(game("VG-004"), "top", "red", 600);
    expect(single).toHaveLength(1);
    expect(stepObservation(single, 0, 1)).toBeNull();
    expect(stepObservation(single, 0, -1)).toBeNull();
  });
});

describe("who is on the map", () => {
  it("lists our team first and then the opponent's, marks the judged jungler and the lane's own laners", () => {
    const entries = roster(reference, scenes[2]!, "red", "bot");
    expect(entries.map((entry) => `${entry.opponent ? "opp" : "our"}:${entry.position}:${entry.champion}`)).toEqual([
      "our:adc:Ezreal",
      "our:support:Lulu",
      "opp:jungle:Nidalee",
      "opp:adc:Lucian",
      "opp:support:Nami",
    ]);
    const jungler = entries.find((entry) => entry.jungler)!;
    expect(jungler.champion).toBe("Nidalee");
    expect(jungler.opponent).toBe(true);
    expect(entries.filter((entry) => entry.laner).map((entry) => entry.champion)).toEqual(["Ezreal", "Lulu", "Lucian", "Nami"]);
    expect(entries.every((entry) => entry.inEvent && entry.observed)).toBe(true);
  });

  it("lists everyone recorded on the map at a rotation, but only the jungler as taking part", () => {
    const entries = roster(reference, scenes[1]!, "red", "bot");
    expect(entries.filter((entry) => entry.inEvent).map((entry) => entry.champion)).toEqual(["Nidalee"]);
    expect(entries.map((entry) => entry.champion).sort()).toEqual(["Ezreal", "Lucian", "Lulu", "Nami", "Nidalee"].sort());
  });

  it("lists a participant the data did not place as not observed, with no position", () => {
    // VG-002 at 4:18 (258): the jungler of the Hawks is not seen.
    const partial = game("VG-002");
    const list = buildScenes(partial, "bot", "blue", 600);
    const entries = roster(partial, list[2]!, "blue", "bot");
    const jungler = entries.find((entry) => entry.jungler)!;
    expect(jungler.inEvent).toBe(true);
    expect(jungler.observed).toBe(false);
    expect(jungler.x).toBeUndefined();
  });

  it("has no one at a moment with no scene", () => {
    expect(roster(reference, null, "red", "bot")).toEqual([]);
  });
});

describe("the part of the map in view", () => {
  const entries = roster(reference, scenes[2]!, "red", "bot");

  it("is the whole map at zoom 1", () => {
    expect(zoomView(entries, 1)).toEqual({ cx: 0.5, cy: 0.5, zoom: 1 });
    expect(viewPoint(zoomView(entries, 1), 0.25, 0.75)).toEqual({ x: 0.25, y: 0.75 });
  });

  it("centres on the participants and stays inside the map", () => {
    const view = zoomView(entries, 2.4);
    const half = 0.5 / 2.4;
    expect(view.zoom).toBe(2.4);
    expect(view.cx).toBeGreaterThanOrEqual(half);
    expect(view.cx).toBeLessThanOrEqual(1 - half);
    expect(view.cy).toBeGreaterThanOrEqual(half);
    expect(view.cy).toBeLessThanOrEqual(1 - half);
    // Everyone who fought is inside the part in view.
    for (const entry of entries.filter((item) => item.inEvent && item.observed)) {
      expect(viewPoint(view, entry.x!, entry.y!), entry.champion).not.toBeNull();
    }
  });

  it("leaves out a point that falls outside the part in view instead of drawing it somewhere else", () => {
    const view = zoomView(entries, 4);
    expect(viewPoint(view, 0.02, 0.98)).toBeNull();
  });
});
