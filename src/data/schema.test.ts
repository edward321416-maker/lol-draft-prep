import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { fixtureGames } from "./fixtures/games.ts";
import { validateRecord } from "./validate.ts";

const example = JSON.parse(
  readFileSync(new URL("../../schema/examples/virtual-game.example.json", import.meta.url), "utf8"),
);

function mutate(change: (record: any) => void): unknown {
  const copy = structuredClone(fixtureGames[0]);
  change(copy);
  return copy;
}

describe("game record schema", () => {
  it("accepts every virtual game after a JSON round trip", () => {
    for (const game of fixtureGames) {
      const result = validateRecord(JSON.parse(JSON.stringify(game)));
      expect(result.errors, game.gameId).toEqual([]);
    }
  });

  it("accepts the example record", () => {
    expect(validateRecord(example).errors).toEqual([]);
  });

  it("accepts an optional tracked-from second in the coverage window", () => {
    const record = structuredClone(fixtureGames[0]);
    record.earlyCoverage.positionsFromSeconds = 120;
    expect(validateRecord(record).errors).toEqual([]);
  });

  it("treats laneLeads as optional and allows a null entry per lane", () => {
    const record = structuredClone(fixtureGames[0]);
    delete record.laneLeads;
    expect(validateRecord(record).errors).toEqual([]);
    record.laneLeads = { top: null, mid: null, botAdc: null, botDuo: null };
    expect(validateRecord(record).errors).toEqual([]);
  });

  it("gives every virtual game a lead exactly for the lanes whose assignment is confirmed", () => {
    for (const game of fixtureGames) {
      expect(game.laneLeads, game.gameId).toBeDefined();
      expect(game.laneLeads!.top === null, `${game.gameId} top`).toBe(game.laneAssignment.top !== "confirmed");
      expect(game.laneLeads!.mid === null, `${game.gameId} mid`).toBe(game.laneAssignment.mid !== "confirmed");
      expect(game.laneLeads!.botAdc === null, `${game.gameId} bot`).toBe(game.laneAssignment.bot !== "confirmed");
      expect(game.laneLeads!.botDuo === null, `${game.gameId} duo`).toBe(game.laneAssignment.bot !== "confirmed");
    }
  });

  it("has unique game ids and, per game, unique source ids", () => {
    expect(new Set(fixtureGames.map((game) => game.gameId)).size).toBe(fixtureGames.length);
    expect(new Set(fixtureGames.map((game) => game.source.gameId)).size).toBe(fixtureGames.length);
  });

  it("uses only fictional teams", () => {
    const names = new Set(fixtureGames.flatMap((game) => [game.teams.blue.name, game.teams.red.name]));
    expect([...names].sort()).toEqual([
      "Copperline",
      "Delta Drift",
      "Harbor Hawks",
      "Iron Owls",
      "Kestrel Club",
      "Lantern Club",
      "Northwind",
      "Summit Foxes",
    ]);
  });

  it("covers the states the app has to show", () => {
    const events = fixtureGames.flatMap((game) => game.earlyEvents);
    expect(events.some((event) => event.positions.status === "none")).toBe(true);
    expect(events.some((event) => event.positions.status === "observed" && event.positions.players.length > 0)).toBe(true);
    expect(fixtureGames.some((game) => game.status === "unfinished")).toBe(true);
    expect(fixtureGames.some((game) => game.laneAssignment.mid === "swapped")).toBe(true);
    expect(fixtureGames.some((game) => game.laneAssignment.top === "unclear")).toBe(true);
    expect(fixtureGames.some((game) => game.earlyCoverage.toSeconds < 480)).toBe(true);
  });

  it.each([
    ["a missing field", (record: any) => delete record.patch],
    ["a malformed patch", (record: any) => (record.patch = "twenty-six")],
    ["an unknown field", (record: any) => (record.extra = true)],
    ["a missing champion", (record: any) => delete record.teams.blue.champions.support],
    ["an unknown position", (record: any) => (record.earlyEvents[0].participants.blue = ["carry"])],
    ["an unknown status", (record: any) => (record.status = "paused")],
    ["a lane assignment outside the list", (record: any) => (record.laneAssignment.top = "maybe")],
    ["a position outside the map", (record: any) => (record.earlyEvents[1].positions = { status: "observed", players: [{ side: "blue", position: "top", x: 1.4, y: 0.2 }] })],
    ["an observed position list without players", (record: any) => (record.earlyEvents[1].positions = { status: "observed" })],
    ["a game number of 0", (record: any) => (record.gameNumber = 0)],
    ["a negative tracked-from second", (record: any) => (record.earlyCoverage.positionsFromSeconds = -5)],
    ["a gold lead with decimals", (record: any) => (record.laneLeads.top = { at600: { gold: 10.5, level: 0 }, at900: { gold: 5, level: 0 } })],
    ["a lead with an extra field", (record: any) => (record.laneLeads.top = { at600: { gold: 1, level: 0, xp: 3 }, at900: { gold: 5, level: 0 } })],
    ["a lead point without 15:00", (record: any) => (record.laneLeads.mid = { at600: { gold: 1, level: 0 } })],
    ["a lead as text", (record: any) => (record.laneLeads.botAdc = { at600: { gold: "12", level: 0 }, at900: { gold: 5, level: 0 } })],
    ["laneLeads without botDuo", (record: any) => delete record.laneLeads.botDuo],
    ["laneLeads with an unknown lane", (record: any) => (record.laneLeads.jungle = null)],
  ])("rejects %s", (_name, change) => {
    const record = mutate(change);
    expect(validateRecord(record).valid).toBe(false);
  });
});
