import { describe, expect, it } from "vitest";
import { describeCoverage, parseCoverage } from "./coverage.ts";
import { fixtureGames } from "./fixtures/games.ts";
import type { GameRecord } from "../model/game-record.ts";

const game = (league: string, patch: string, blue: string, red: string): GameRecord => {
  const base = fixtureGames[0]!;
  return { ...base, league, patch, teams: { blue: { ...base.teams.blue, id: blue }, red: { ...base.teams.red, id: red } } };
};

describe("describeCoverage", () => {
  it("names the leagues, counts the teams and orders the patches as numbers", () => {
    const coverage = describeCoverage([
      game("LEC", "15.10", "a", "b"),
      game("LCK", "15.9", "a", "c"),
      game("LEC", "16.2", "d", "b"),
    ]);
    expect(coverage).toEqual({ leagues: ["LCK", "LEC"], teams: 4, patchFrom: "15.9", patchTo: "16.2" });
  });

  it("is absent for no games, and works for one", () => {
    expect(describeCoverage([])).toBeUndefined();
    expect(describeCoverage([game("LCK", "15.1", "a", "b")])).toEqual({ leagues: ["LCK"], teams: 2, patchFrom: "15.1", patchTo: "15.1" });
  });

  it("describes the virtual games too", () => {
    const coverage = describeCoverage(fixtureGames)!;
    expect(coverage.leagues.length).toBeGreaterThan(0);
    expect(coverage.teams).toBeGreaterThan(1);
  });
});

describe("parseCoverage", () => {
  const good = { leagues: ["LCK"], teams: 3, patchFrom: "15.1", patchTo: "15.9" };

  it("keeps a well formed coverage and drops anything else", () => {
    expect(parseCoverage(good)).toEqual(good);
    expect(parseCoverage(undefined)).toBeUndefined();
    expect(parseCoverage(null)).toBeUndefined();
    expect(parseCoverage("LCK")).toBeUndefined();
    expect(parseCoverage({ ...good, leagues: "LCK" })).toBeUndefined();
    expect(parseCoverage({ ...good, leagues: [] })).toBeUndefined();
    expect(parseCoverage({ ...good, leagues: [1] })).toBeUndefined();
    expect(parseCoverage({ ...good, teams: -1 })).toBeUndefined();
    expect(parseCoverage({ ...good, teams: 2.5 })).toBeUndefined();
    expect(parseCoverage({ ...good, patchTo: "" })).toBeUndefined();
  });
});
