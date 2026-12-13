// Written by JetBrains Junie CLI 26.12.1 in an isolated folder that held only the pure logic and the virtual games
// (see docs/junie-usage.md). Reviewed and run in this repository by Claude; the test code below is Junie's, unchanged.
import { describe, expect, it } from "vitest";
import type { EarlyEvent, GameRecord, TeamEntry } from "../model/game-record.ts";
import { judgeLane } from "./judge.ts";
import { lanePressure } from "./pressure.ts";
import { buildScenes } from "./scenes.ts";

function team(id: string): TeamEntry {
  return {
    id,
    name: id,
    champions: { top: "Gnar", jungle: "Vi", mid: "Ahri", adc: "Jinx", support: "Lulu" },
  };
}

function event(overrides: Partial<EarlyEvent> = {}): EarlyEvent {
  return {
    t: 300,
    lane: "top",
    zone: "lane",
    type: "fight",
    participants: { blue: ["top", "jungle"], red: ["top"] },
    positions: { status: "none" },
    ...overrides,
  };
}

function game(overrides: Partial<GameRecord> = {}): GameRecord {
  return {
    schemaVersion: 1,
    gameId: "game",
    source: { provider: "virtual", seriesId: "series", gameId: "game" },
    league: "league-a",
    patch: "26.9",
    gameNumber: 1,
    status: "finished",
    teams: { blue: team("target"), red: team("other") },
    laneAssignment: { top: "confirmed", mid: "confirmed", bot: "confirmed" },
    earlyCoverage: { fromSeconds: 0, toSeconds: 600 },
    earlyEvents: [],
    ...overrides,
  };
}

function gamesWithIds(games: GameRecord[]): GameRecord[] {
  return games.map((record, index) => {
    const gameId = `game-${index}`;
    return { ...record, gameId, source: { ...record.source, gameId } };
  });
}

describe.each([600, 480])("judgeLane with a %i-second window", (windowSeconds) => {
  it("counts an event at the start of the window", () => {
    const fight = event({ t: 0 });
    expect(judgeLane(game({ earlyEvents: [fight] }), "blue", "top", windowSeconds)).toEqual({
      state: "involved",
      fights: [fight],
    });
  });

  it("counts an event exactly at the end of the window", () => {
    const fight = event({ t: windowSeconds });
    expect(judgeLane(game({ earlyEvents: [fight] }), "blue", "top", windowSeconds)).toEqual({
      state: "involved",
      fights: [fight],
    });
  });

  it("does not count an event one second after the window", () => {
    const fight = event({ t: windowSeconds + 1 });
    const record = game({ earlyCoverage: { fromSeconds: 0, toSeconds: windowSeconds + 1 }, earlyEvents: [fight] });
    expect(judgeLane(record, "blue", "top", windowSeconds)).toEqual({
      state: "no_fight",
      fights: [],
    });
  });

  it("reports no fight when coverage ends exactly at the window boundary", () => {
    const record = game({ earlyCoverage: { fromSeconds: 0, toSeconds: windowSeconds } });
    expect(judgeLane(record, "blue", "top", windowSeconds)).toEqual({ state: "no_fight", fights: [] });
  });

  it("counts a gank involving the judged side's jungler", () => {
    const gank = event({ type: "gank" });
    expect(judgeLane(game({ earlyEvents: [gank] }), "blue", "top", windowSeconds)).toEqual({
      state: "involved",
      fights: [gank],
    });
  });

  it.each(["kill", "fight", "dive"] as const)("counts a %s involving the judged side's jungler", (type) => {
    const combat = event({ type });
    expect(judgeLane(game({ earlyEvents: [combat] }), "blue", "top", windowSeconds)).toEqual({
      state: "involved",
      fights: [combat],
    });
  });

  it.each(["standoff", "rotation", "ward", "objective"] as const)(
    "does not count a %s involving the judged side's jungler",
    (type) => {
      expect(judgeLane(game({ earlyEvents: [event({ type })] }), "blue", "top", windowSeconds)).toEqual({
        state: "no_fight",
        fights: [],
      });
    },
  );

  it("does not count an event involving only the other side's jungler", () => {
    const fight = event({ participants: { blue: ["top"], red: ["top", "jungle"] } });
    const record = game({ earlyEvents: [fight] });
    expect(judgeLane(record, "blue", "top", windowSeconds)).toEqual({ state: "no_fight", fights: [] });
    expect(judgeLane(record, "red", "top", windowSeconds)).toEqual({ state: "involved", fights: [fight] });
  });

  it("does not count a fight in another lane", () => {
    const fight = event({ lane: "mid" });
    expect(judgeLane(game({ earlyEvents: [fight] }), "blue", "top", windowSeconds)).toEqual({
      state: "no_fight",
      fights: [],
    });
  });

  it("reports insufficient coverage when data ends early without a lane event", () => {
    const record = game({ earlyCoverage: { fromSeconds: 0, toSeconds: windowSeconds - 1 } });
    expect(judgeLane(record, "blue", "top", windowSeconds)).toEqual({
      state: "insufficient",
      reason: "coverage",
      fights: [],
    });
  });

  it("reports insufficient coverage when data starts after the window begins", () => {
    const record = game({ earlyCoverage: { fromSeconds: 1, toSeconds: windowSeconds } });
    expect(judgeLane(record, "blue", "top", windowSeconds)).toEqual({
      state: "insufficient",
      reason: "coverage",
      fights: [],
    });
  });

  it("counts an observed fight even when coverage ends early", () => {
    const fight = event({ t: 200 });
    const record = game({
      earlyCoverage: { fromSeconds: 0, toSeconds: 300 },
      earlyEvents: [fight],
    });
    expect(judgeLane(record, "blue", "top", windowSeconds)).toEqual({ state: "involved", fights: [fight] });
  });

  it.each(["unclear", "swapped"] as const)("reports an insufficient lane when its assignment is %s", (assignment) => {
    const record = game({
      laneAssignment: { top: assignment, mid: "confirmed", bot: "confirmed" },
      earlyEvents: [event()],
    });
    expect(judgeLane(record, "blue", "top", windowSeconds)).toEqual({
      state: "insufficient",
      reason: "lane",
      fights: [],
    });
  });
});

describe("lanePressure", () => {
  const range = { from: "26.9", to: "26.10" };

  it("counts each team's side separately and includes the target outside the selected league", () => {
    const games = gamesWithIds([
      game({ earlyEvents: [event(), event({ participants: { blue: ["top"], red: ["jungle"] } })] }),
      game({
        teams: { blue: team("other"), red: team("target") },
        earlyEvents: [event({ participants: { blue: [], red: ["jungle"] } })],
      }),
      game({ teams: { blue: team("third"), red: team("fourth") }, earlyEvents: [event()] }),
      game({ league: "league-b", earlyEvents: [event()] }),
    ]);
    expect(lanePressure(games, "target", "league-a", "top", range, 600)).toEqual({
      team: { involved: 3, judged: 3 },
      league: { involved: 4, judged: 6 },
    });
  });

  it("counts only finished games", () => {
    const games = gamesWithIds([
      game({ earlyEvents: [event()] }),
      game({ status: "unfinished", earlyEvents: [event()] }),
      game({ status: "invalid", earlyEvents: [event()] }),
    ]);
    expect(lanePressure(games, "target", "league-a", "top", range, 600)).toEqual({
      team: { involved: 1, judged: 1 },
      league: { involved: 1, judged: 2 },
    });
  });

  it("counts only games inside the inclusive patch range", () => {
    const games = gamesWithIds(["26.8", "26.9", "26.10", "26.11"].map((patch) =>
      game({ patch, earlyEvents: [event()] }),
    ));
    expect(lanePressure(games, "target", "league-a", "top", range, 600)).toEqual({
      team: { involved: 2, judged: 2 },
      league: { involved: 2, judged: 4 },
    });
  });

  it("excludes insufficient lane and coverage judgments from the denominator", () => {
    const games = gamesWithIds([
      game({ earlyEvents: [event()] }),
      game(),
      game({ earlyCoverage: { fromSeconds: 0, toSeconds: 400 } }),
      game({ laneAssignment: { top: "unclear", mid: "confirmed", bot: "confirmed" }, earlyEvents: [event()] }),
      game({ laneAssignment: { top: "swapped", mid: "confirmed", bot: "confirmed" } }),
    ]);
    expect(lanePressure(games, "target", "league-a", "top", range, 600)).toEqual({
      team: { involved: 1, judged: 2 },
      league: { involved: 1, judged: 4 },
    });
  });

  it("changes the team and league counts for the same games when the window changes", () => {
    const games = gamesWithIds([
      game({ earlyEvents: [event({ t: 500 })] }),
      game({ earlyEvents: [event({ t: 400 })] }),
      game({ earlyCoverage: { fromSeconds: 0, toSeconds: 500 } }),
    ]);
    expect(lanePressure(games, "target", "league-a", "top", range, 600)).toEqual({
      team: { involved: 2, judged: 2 },
      league: { involved: 2, judged: 4 },
    });
    expect(lanePressure(games, "target", "league-a", "top", range, 480)).toEqual({
      team: { involved: 1, judged: 3 },
      league: { involved: 1, judged: 6 },
    });
  });
});

describe.each([600, 480])("buildScenes with a %i-second window", (windowSeconds) => {
  it("lists events through the window boundary but not after it", () => {
    const atEnd = event({ t: windowSeconds, type: "ward" });
    const earlier = event({ t: 100, type: "rotation" });
    const record = game({
      earlyCoverage: { fromSeconds: 0, toSeconds: windowSeconds + 1 },
      earlyEvents: [event({ t: windowSeconds + 1 }), atEnd, earlier, event({ lane: "mid" })],
    });
    expect(buildScenes(record, "top", "blue", windowSeconds)).toEqual([
      { eventIndex: 2, event: earlier, engages: false },
      { eventIndex: 1, event: atEnd, engages: false },
    ]);
  });

  it("omits a simultaneous kill in the same lane and keeps the fight's participants", () => {
    const kill = event({ t: 200, type: "kill" });
    const fight = event({
      t: 200,
      type: "fight",
      participants: { blue: ["top", "jungle"], red: ["top", "jungle"] },
    });
    const otherKill = event({ t: 201, type: "kill" });
    const record = game({ earlyEvents: [kill, fight, otherKill] });
    const scenes = buildScenes(record, "top", "blue", windowSeconds);
    expect(scenes).toEqual([
      { eventIndex: 1, event: fight, engages: true },
      { eventIndex: 2, event: otherKill, engages: true },
    ]);
    expect(scenes[0]?.event.participants).toEqual({ blue: ["top", "jungle"], red: ["top", "jungle"] });
  });

  it("keeps a kill when the simultaneous fight is in another lane", () => {
    const kill = event({ t: 200, type: "kill" });
    const record = game({ earlyEvents: [kill, event({ t: 200, lane: "mid", type: "fight" })] });
    expect(buildScenes(record, "top", "blue", windowSeconds)).toEqual([
      { eventIndex: 0, event: kill, engages: true },
    ]);
  });
});