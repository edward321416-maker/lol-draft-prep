import { describe, expect, it } from "vitest";
import { fixtureGames } from "../data/fixtures/games.ts";
import {
  championPool,
  expectedOpponentSet,
  popularChampions,
  holdPosition,
  setFixedChampion,
  suggestCandidates,
  swapCandidate,
  type LaneCandidates,
} from "./candidates.ts";
import { comparePatch, defaultPatchRange, listPatches, normalizeRange } from "./patch.ts";
import { defaultOpponent, listTeams } from "./teams.ts";

const range = { from: "26.18", to: "26.20" };

describe("swapCandidate", () => {
  it("replaces the single champion in top and mid", () => {
    expect(swapCandidate({ top: "Renekton" }, "top", undefined, "Rumble")).toEqual({ top: "Rumble" });
    expect(swapCandidate({ mid: "Ahri" }, "mid", undefined, "Syndra")).toEqual({ mid: "Syndra" });
  });

  it("keeps the fixed bot position and changes the other one", () => {
    const set = { adc: "Ezreal", support: "Braum" };
    expect(swapCandidate(set, "bot", "adc", "Lulu")).toEqual({ adc: "Ezreal", support: "Lulu" });
    expect(swapCandidate(set, "bot", "support", "Jinx")).toEqual({ adc: "Jinx", support: "Braum" });
  });

  it("does not modify its input", () => {
    const set = { adc: "Ezreal", support: "Braum" };
    swapCandidate(set, "bot", "adc", "Lulu");
    expect(set).toEqual({ adc: "Ezreal", support: "Braum" });
  });

  it("returns the set unchanged when the fixed position is missing or not in the lane", () => {
    const set = { adc: "Ezreal", support: "Braum" };
    expect(swapCandidate(set, "bot", undefined, "Lulu")).toBe(set);
    expect(swapCandidate(set, "bot", "top", "Lulu")).toBe(set);
  });
});

describe("bot lane holding", () => {
  const candidates: LaneCandidates = {
    slots: [
      { adc: "Ezreal", support: "Braum" },
      { adc: "Ezreal", support: "Karma" },
    ],
    fixed: "adc",
  };

  it("changes the held champion in both candidates", () => {
    expect(setFixedChampion(candidates, "Jinx").slots).toEqual([
      { adc: "Jinx", support: "Braum" },
      { adc: "Jinx", support: "Karma" },
    ]);
  });

  it("holds the support instead: the active candidate stays as it is", () => {
    const result = holdPosition(candidates, 1, "support", ["Ezreal", "Jinx", "Lucian"]);
    expect(result.fixed).toBe("support");
    expect(result.slots[1]).toEqual({ adc: "Ezreal", support: "Karma" });
    expect(result.slots[0]).toEqual({ adc: "Jinx", support: "Karma" });
  });
});

describe("what the opponent usually plays", () => {
  it("reads the most played champions from the opponent's games in the range", () => {
    expect(expectedOpponentSet(fixtureGames, "harbor-hawks", "top", range)?.set).toEqual({ top: "Gnar" });
    expect(expectedOpponentSet(fixtureGames, "harbor-hawks", "mid", range)?.set).toEqual({ mid: "Taliyah" });
    expect(expectedOpponentSet(fixtureGames, "harbor-hawks", "bot", range)?.set).toEqual({ adc: "Lucian", support: "Nami" });
  });

  it("ignores unfinished games and games outside the range", () => {
    expect(expectedOpponentSet(fixtureGames, "harbor-hawks", "bot", range)?.games).toBe(7);
    expect(expectedOpponentSet(fixtureGames, "harbor-hawks", "bot", { from: "20.1", to: "20.2" })).toBeNull();
  });

  it("is null for a team that is not in the data", () => {
    expect(expectedOpponentSet(fixtureGames, "nobody", "top", range)).toBeNull();
  });
});

describe("starting candidates", () => {
  const pool = {
    top: championPool(fixtureGames, "top"),
    mid: championPool(fixtureGames, "mid"),
    adc: championPool(fixtureGames, "adc"),
    support: championPool(fixtureGames, "support"),
  };

  it("proposes the champions that most often met the opponent's usual pick", () => {
    const top = suggestCandidates(fixtureGames, "harbor-hawks", "top", { top: "Gnar" }, range, pool);
    expect(top.slots).toEqual([{ top: "Renekton" }, { top: "Rumble" }]);
    const mid = suggestCandidates(fixtureGames, "harbor-hawks", "mid", { mid: "Taliyah" }, range, pool);
    expect(mid.slots).toEqual([{ mid: "Ahri" }, { mid: "Orianna" }]);
  });

  it("holds the most common ADC in the bot lane and varies the support", () => {
    const bot = suggestCandidates(fixtureGames, "harbor-hawks", "bot", { adc: "Lucian", support: "Nami" }, range, pool);
    expect(bot.fixed).toBe("adc");
    expect(bot.slots).toEqual([
      { adc: "Ezreal", support: "Braum" },
      { adc: "Ezreal", support: "Karma" },
    ]);
  });

  it("never fills a slot with the opponent's own pick", () => {
    const top = suggestCandidates(fixtureGames, "nobody", "top", { top: "Aatrox" }, range, { top: ["Aatrox", "Bard", "Camille"] });
    expect(top.slots).toEqual([{ top: "Bard" }, { top: "Camille" }]);
    const bot = suggestCandidates(fixtureGames, "nobody", "bot", { adc: "Jinx", support: "Lulu" }, range, {
      adc: ["Jinx", "Ashe"],
      support: ["Lulu", "Bard", "Nami"],
    });
    expect(bot.slots).toEqual([
      { adc: "Ashe", support: "Bard" },
      { adc: "Ashe", support: "Nami" },
    ]);
  });

  it("falls back to the champion pool when there is no history", () => {
    const top = suggestCandidates(fixtureGames, "nobody", "top", null, range, pool);
    expect(top.slots[0].top).toBe(pool.top[0]);
    expect(top.slots[1].top).toBe(pool.top[1]);
  });
});

describe("popular champions", () => {
  it("orders by how often they were played in the range, then the rest alphabetically", () => {
    const pool = championPool(fixtureGames, "support");
    const popular = popularChampions(fixtureGames, "support", range, pool);
    expect(popular.slice(0, 2)).toEqual(["Nami", "Braum"]);
    expect(popular).toHaveLength(pool.length);
    expect(new Set(popular).size).toBe(pool.length);
  });

  it("falls back to the alphabetical pool when nothing was played in the range", () => {
    const pool = championPool(fixtureGames, "top");
    expect(popularChampions(fixtureGames, "top", { from: "1.0", to: "1.1" }, pool)).toEqual(pool);
  });
});

describe("champion pool", () => {
  it("lists every champion seen at a position, once, alphabetically", () => {
    const supports = championPool(fixtureGames, "support");
    expect(supports).toEqual([...new Set(supports)].sort((a, b) => a.localeCompare(b)));
    expect(supports).toContain("Lulu");
    expect(supports).toContain("Nami");
  });
});

describe("patches", () => {
  it("orders by number, not by text", () => {
    expect(comparePatch("26.9", "26.10")).toBeLessThan(0);
    expect(listPatches(fixtureGames)).toEqual(["25.23", "26.18", "26.19", "26.20"]);
  });

  it("defaults to every patch of the newest season", () => {
    expect(defaultPatchRange(listPatches(fixtureGames))).toEqual(range);
    expect(defaultPatchRange(["26.1", "26.2"])).toEqual({ from: "26.1", to: "26.2" });
    expect(defaultPatchRange(["15.9", "15.10", "16.2", "16.4"])).toEqual({ from: "16.2", to: "16.4" });
    expect(defaultPatchRange(["16.14", "15.3", "16.2", "15.12"])).toEqual({ from: "16.2", to: "16.14" });
    expect(defaultPatchRange([])).toEqual({ from: "0.0", to: "0.0" });
  });

  it("keeps the range ordered when one end is moved past the other", () => {
    expect(normalizeRange({ from: "26.20", to: "26.18" }, "from")).toEqual({ from: "26.20", to: "26.20" });
    expect(normalizeRange({ from: "26.20", to: "26.18" }, "to")).toEqual({ from: "26.18", to: "26.18" });
  });
});

describe("teams", () => {
  it("lists the teams with their league and picks the one with the most games first", () => {
    const teams = listTeams(fixtureGames);
    expect(teams.map((team) => team.name)).toEqual([
      "Copperline",
      "Delta Drift",
      "Harbor Hawks",
      "Iron Owls",
      "Kestrel Club",
      "Lantern Club",
      "Northwind",
      "Summit Foxes",
    ]);
    expect(teams.find((team) => team.id === "harbor-hawks")?.league).toBe("Harbor League");
    expect(teams.find((team) => team.id === "iron-owls")?.league).toBe("Summit League");
    expect(defaultOpponent(teams)?.id).toBe("harbor-hawks");
  });
});
