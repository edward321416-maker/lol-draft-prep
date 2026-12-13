// Regression tests for the problems found by the Junie read-only review (docs/junie-usage.md, "Review findings").
import { describe, expect, it } from "vitest";
import type { EarlyEvent, GameRecord, Position, TeamEntry } from "../model/game-record.ts";
import { expectedOpponentSet, suggestCandidates } from "./candidates.ts";
import { judgeLane, sortEvidence, type JudgedMatch } from "./judge.ts";
import { tCritical95 } from "./laneLead.ts";
import { describePressure } from "./pressure.ts";
import { wilsonInterval } from "./sample.ts";
import { buildScenes, sceneForEvent } from "./scenes.ts";

const range = { from: "26.1", to: "26.30" };

function team(id: string, champions: Partial<Record<Position, string>> = {}): TeamEntry {
  return {
    id,
    name: id,
    champions: { top: "Gnar", jungle: "Vi", mid: "Ahri", adc: "Jinx", support: "Lulu", ...champions },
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

function game(id: string, overrides: Partial<GameRecord> = {}): GameRecord {
  return {
    schemaVersion: 1,
    gameId: id,
    source: { provider: "virtual", seriesId: "series", gameId: id },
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

/** A game of the opponent ("target", blue) against a team that plays the given bot pair. */
function botGame(id: string, adc: string, support: string): GameRecord {
  return game(id, { teams: { blue: team("target", { adc: "Lucian", support: "Nami" }), red: team("other", { adc, support }) } });
}

describe("wilsonInterval endpoints", () => {
  it("ends exactly at 1 when everyone was involved and exactly at 0 when no one was", () => {
    expect(wilsonInterval(5, 5)!.high).toBe(1);
    expect(wilsonInterval(0, 5)!.low).toBe(0);
    // Without snapping, plain floating-point arithmetic gives 0.9999999999999999 for these.
    for (const games of [4, 10, 14, 19, 34]) expect(wilsonInterval(games, games)!.high).toBe(1);
  });

  it("keeps the inner endpoint strictly inside the unit interval", () => {
    const all = wilsonInterval(5, 5)!;
    expect(all.low).toBeGreaterThan(0);
    expect(all.low).toBeLessThan(1);
  });
});

describe("pressure verdict at the ends of the scale", () => {
  const share = (involved: number, judged: number) => ({ involved, judged });

  it("calls a team that is involved in every game 'inline' with a league that is too", () => {
    const summary = describePressure({ team: share(4, 4), league: share(8, 8) });
    expect(summary.verdict).toBe("inline");
  });

  it("calls a team that is never involved 'inline' with a league that never is", () => {
    const summary = describePressure({ team: share(0, 4), league: share(0, 8) });
    expect(summary.verdict).toBe("inline");
  });
});

describe("tCritical95 with a fractional degree of freedom", () => {
  it("rounds down to the next smaller whole number instead of reading past the table", () => {
    expect(tCritical95(2.5)).toBe(tCritical95(2));
    expect(tCritical95(29.9)).toBe(tCritical95(29));
  });
});

describe("events before the start of the clock", () => {
  const early = event({ t: -5 });
  const record = game("g", { earlyEvents: [early] });

  it("are not a jungler fight", () => {
    expect(judgeLane(record, "blue", "top", 600)).toEqual({ state: "no_fight", fights: [] });
  });

  it("are not a scene", () => {
    expect(buildScenes(record, "top", "blue")).toEqual([]);
  });
});

describe("a kill beside a fight", () => {
  const fight = event({ t: 258, type: "fight", participants: { blue: ["top", "jungle"], red: ["top"] } });

  it("is folded into the fight when everyone in the kill is in the fight", () => {
    const kill = event({ t: 258, type: "kill", participants: { blue: ["top"], red: ["top"] } });
    const scenes = buildScenes(game("g", { earlyEvents: [fight, kill] }), "top", "blue");
    expect(scenes.map((scene) => scene.event.type)).toEqual(["fight"]);
  });

  it("stays when the kill names a player the fight does not", () => {
    const kill = event({ t: 258, type: "kill", participants: { blue: ["top"], red: ["top", "jungle"] } });
    const scenes = buildScenes(game("g", { earlyEvents: [fight, kill] }), "top", "blue");
    expect(scenes.map((scene) => scene.event.type).sort()).toEqual(["fight", "kill"]);
  });

  it("opens the fight it was folded into, not another event at the same second", () => {
    const standoff = event({ t: 258, type: "standoff", participants: { blue: ["top"], red: ["top"] } });
    const kill = event({ t: 258, type: "kill", participants: { blue: ["top"], red: ["top"] } });
    const record = game("g", { earlyEvents: [standoff, fight, kill] });
    const scenes = buildScenes(record, "top", "blue");
    expect(sceneForEvent(record, scenes, 2)?.event.type).toBe("fight");
  });
});

describe("sortEvidence", () => {
  it("orders two games with the same state and time by plain code-unit comparison of their ids", () => {
    const judged = (id: string): JudgedMatch =>
      ({ game: game(id), side: "blue", judgement: { state: "no_fight", fights: [] } }) as unknown as JudgedMatch;
    const order = sortEvidence([judged("b"), judged("B"), judged("a"), judged("A")]).map((m) => m.game.gameId);
    expect(order).toEqual(["A", "B", "a", "b"]);
  });
});

describe("the usual pick's runners-up", () => {
  it("lists every other set, not only the first three", () => {
    const supports = ["Nami", "Lulu", "Karma", "Braum", "Thresh"];
    const games = supports.map((support, index) =>
      game(`g${index}`, { teams: { blue: team("target", { support }), red: team("other") } }),
    );
    const usual = expectedOpponentSet(games, "target", "bot", range)!;
    expect(usual.others).toHaveLength(4);
  });
});

describe("suggested bot candidates", () => {
  const pool = { adc: ["Ashe", "Jinx", "Kaisa"], support: ["Jinx", "Nautilus", "Rakan"] } satisfies Partial<Record<Position, string[]>>;
  const theirs = { adc: "Lucian", support: "Nami" };

  it("hold the ADC that was met most often, not the ADC of the most common pair", () => {
    // Ezreal came with three different supports (3 games); Jinx with one support twice (2 games, the commonest pair).
    const games = [
      botGame("1", "Ezreal", "Braum"),
      botGame("2", "Ezreal", "Karma"),
      botGame("3", "Ezreal", "Lulu"),
      botGame("4", "Jinx", "Thresh"),
      botGame("5", "Jinx", "Thresh"),
    ];
    const { slots } = suggestCandidates(games, "target", "bot", theirs, range, pool);
    expect(slots.map((slot) => slot.adc)).toEqual(["Ezreal", "Ezreal"]);
  });

  it("never fill a support slot with the champion held as ADC", () => {
    const games = [botGame("1", "Jinx", "Thresh")];
    const { slots } = suggestCandidates(games, "target", "bot", theirs, range, pool);
    expect(slots[0]!.adc).toBe("Jinx");
    expect(slots.map((slot) => slot.support)).not.toContain("Jinx");
    expect(slots.map((slot) => slot.support)).toEqual(["Thresh", "Nautilus"]);
  });

  it("never fills both slots of the fallback with one champion when there is no history", () => {
    const { slots } = suggestCandidates([], "target", "bot", { adc: "Ashe", support: "Leona" }, range, {
      adc: ["Seraphine", "Jinx"],
      support: ["Seraphine", "Lulu"],
    });
    expect(slots[0]).toEqual({ adc: "Seraphine", support: "Lulu" });
    expect(slots[1]!.adc).toBe("Seraphine");
    expect(slots[1]!.support).not.toBe("Seraphine");
  });
});
