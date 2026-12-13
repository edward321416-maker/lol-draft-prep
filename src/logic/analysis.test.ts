import { describe, expect, it } from "vitest";
import { fixtureGames } from "../data/fixtures/games.ts";
import type { GameRecord, LaneSet } from "../model/game-record.ts";
import { analyzeLane } from "./analysis.ts";
import { swapCandidate } from "./candidates.ts";
import { findLeagueReferences, findOpponentMatches, resolveMatches, type MatchQuery } from "./matching.ts";
import { defaultPatchRange, listPatches } from "./patch.ts";

const hawks = { id: "harbor-hawks", league: "Harbor League" };
const range = defaultPatchRange(listPatches(fixtureGames)); // 26.18 - 26.20
const bot = (adc: string, support: string): LaneSet => ({ adc, support });

function ids(rows: { game: GameRecord }[]): string[] {
  return rows.map((row) => row.game.gameId).sort();
}

describe("fixture scenario", () => {
  it("uses every patch of the newest season by default", () => {
    expect(range).toEqual({ from: "26.18", to: "26.20" });
  });

  it("counts Ezreal + Braum as 2 of 3 games", () => {
    const braum = analyzeLane(fixtureGames, hawks, "bot", bot("Ezreal", "Braum"), range);
    expect(braum.scope).toBe("opponent");
    expect(braum.counts).toEqual({ matched: 3, judgeable: 3, involved: 2, noFight: 1, insufficient: 0 });
    // Evidence order: earliest jungler fight first, then the quiet game.
    expect(braum.rows.map((row) => row.game.gameId)).toEqual(["VG-001", "VG-003", "VG-006"]);
    expect(braum.rows[0]?.judgement.fights[0]?.t).toBe(222);
  });

  it("shows matched and judgeable counts apart for Ezreal + Karma (1 of 2 in 8 minutes, 3 matched)", () => {
    const karma = analyzeLane(fixtureGames, hawks, "bot", bot("Ezreal", "Karma"), range, 480);
    expect(karma.counts).toEqual({ matched: 3, judgeable: 2, involved: 1, noFight: 1, insufficient: 1 });
    expect(karma.rows[0]?.judgement.fights[0]?.t).toBe(258);
    // The game cut off at 3:00 is "not enough early data", not "no fight".
    const cutOff = karma.rows.find((row) => row.game.gameId === "VG-004");
    expect(cutOff?.judgement).toMatchObject({ state: "insufficient", reason: "coverage" });
  });

  it("keeps lanes with an unclear assignment or a lane swap out of the count", () => {
    const renekton = analyzeLane(fixtureGames, hawks, "top", { top: "Renekton" }, range);
    expect(renekton.counts).toMatchObject({ matched: 4, judgeable: 3, involved: 1 });
    // VG-005 has a recorded fight, but the top lane is "unclear": it cannot count.
    const unclear = renekton.rows.find((row) => row.game.gameId === "VG-005");
    expect(unclear?.game.earlyEvents.some((event) => event.lane === "top" && event.type === "fight")).toBe(true);
    expect(unclear?.judgement).toMatchObject({ state: "insufficient", reason: "lane", fights: [] });

    const ahri = analyzeLane(fixtureGames, hawks, "mid", { mid: "Ahri" }, range);
    expect(ahri.counts).toMatchObject({ matched: 3, judgeable: 2, involved: 2 });
    expect(ahri.rows.find((row) => row.game.gameId === "VG-006")?.judgement.reason).toBe("lane");
  });

  it("does not count a lane fight without the jungler as involvement", () => {
    const braum = analyzeLane(fixtureGames, hawks, "bot", bot("Ezreal", "Braum"), range);
    const quiet = braum.rows.find((row) => row.game.gameId === "VG-006");
    expect(quiet?.game.earlyEvents.some((event) => event.lane === "bot" && event.type === "fight")).toBe(true);
    expect(quiet?.judgement.state).toBe("no_fight");
  });

  it("counts a game once however many jungler fights it holds", () => {
    // VG-011 has a dive (3:42) and a river fight (4:18) in the bot lane.
    const reference = analyzeLane(fixtureGames, hawks, "bot", bot("Ezreal", "Lulu"), range);
    const game = reference.rows.find((row) => row.game.gameId === "VG-011");
    // The kill row next to the 4:18 fight is another event of the same moment.
    expect([...new Set(game?.judgement.fights.map((fight) => fight.t))]).toEqual([222, 258]);
    expect(game?.judgement.state).toBe("involved");
  });

  it("counts Ezreal + Karma as 2 of 2 in the default 10 minutes: a visit at 9:20 comes in", () => {
    const karma = analyzeLane(fixtureGames, hawks, "bot", bot("Ezreal", "Karma"), range);
    expect(karma.counts).toEqual({ matched: 3, judgeable: 2, involved: 2, noFight: 0, insufficient: 1 });
    expect(karma.rows.map((row) => row.game.gameId)).toEqual(["VG-002", "VG-005", "VG-004"]);
  });

  it("does not let the window cut a fight: only a fight after the window does not count", () => {
    const late: GameRecord = structuredClone(fixtureGames.find((game) => game.gameId === "VG-001")!);
    const moveDive = (t: number) => {
      late.earlyEvents = late.earlyEvents.map((event) =>
        event.lane === "bot" && event.type === "dive" ? { ...event, t } : event,
      );
    };
    const judge = (windowSeconds: number) =>
      analyzeLane([late], { id: "harbor-hawks", league: "Harbor League" }, "bot", bot("Ezreal", "Braum"), {
        from: "26.18",
        to: "26.18",
      }, windowSeconds).rows[0]?.judgement.state;
    moveDive(600);
    expect(judge(600)).toBe("involved"); // exactly at the boundary counts
    expect(judge(480)).toBe("no_fight");
    moveDive(601);
    expect(judge(600)).toBe("no_fight");
  });
});

describe("league reference", () => {
  const ezLulu = bot("Ezreal", "Lulu");

  it("leaves the opponent's own count at 0 and returns only same-league games of other teams", () => {
    const result = analyzeLane(fixtureGames, hawks, "bot", ezLulu, range);
    expect(result.scope).toBe("league");
    expect(result.counts).toEqual({ matched: 0, judgeable: 0, involved: 0, noFight: 0, insufficient: 0 });
    // VG-011 (Delta Drift v Lantern Club) and VG-012 (Northwind v Copperline) only.
    expect(result.rows.map((row) => row.game.gameId)).toEqual(["VG-011", "VG-012"]);
    expect(result.rows.every((row) => row.scope === "league")).toBe(true);
    const first = result.rows[0]!.game;
    expect([first.teams.blue.name, first.teams.red.name]).toEqual(["Delta Drift", "Lantern Club"]);
    expect(first.patch).toBe("26.19");
  });

  it("judges the jungler of the side that played the opponent's champions", () => {
    const result = analyzeLane(fixtureGames, hawks, "bot", ezLulu, range);
    const first = result.rows[0]!;
    expect(first.opponentSide).toBe("red"); // Lantern Club played Lucian + Nami
    expect(first.judgement.state).toBe("involved");
  });

  const query: MatchQuery = {
    opponentId: hawks.id,
    league: hawks.league,
    lane: "bot",
    ours: ezLulu,
    theirs: bot("Lucian", "Nami"),
    range,
  };

  it("excludes a different support, another league, an unfinished game, the opponent's own game and other patches", () => {
    const widened = { from: "25.23", to: "26.20" };
    expect(ids(findLeagueReferences(fixtureGames, query))).toEqual(["VG-011", "VG-012"]);
    // Only the patch range brings VG-017 in.
    expect(ids(findLeagueReferences(fixtureGames, { ...query, range: widened }))).toEqual([
      "VG-011",
      "VG-012",
      "VG-017",
    ]);
    // Never: VG-013 (Pyke), VG-014 (Summit League), VG-015 (unfinished), VG-016 (Hawks play Ezreal + Lulu).
    const everything = ids(findLeagueReferences(fixtureGames, { ...query, range: { from: "0.0", to: "99.99" } }));
    for (const excluded of ["VG-013", "VG-014", "VG-015", "VG-016"]) expect(everything).not.toContain(excluded);
  });

  it("only searches the league when the opponent has no match of their own", () => {
    const own = resolveMatches(fixtureGames, { ...query, ours: bot("Ezreal", "Braum") });
    expect(own.scope).toBe("opponent");
    expect(own.matches.every((match) => match.game.teams[match.opponentSide].id === hawks.id)).toBe(true);
  });

  it("says plainly when the league has nothing either", () => {
    const result = analyzeLane(fixtureGames, hawks, "top", { top: "Kennen" }, range);
    expect(result.scope).toBe("none");
    expect(result.rows).toEqual([]);
    expect(result.counts.matched).toBe(0);
  });

  it("needs a complete lane set on both sides", () => {
    expect(findOpponentMatches(fixtureGames, { ...query, ours: { adc: "Ezreal" } })).toEqual([]);
    expect(findLeagueReferences(fixtureGames, { ...query, theirs: { adc: "Lucian" } })).toEqual([]);
  });
});

describe("patch range", () => {
  it("adds the older Ezreal + Braum game when the range is widened", () => {
    const widened = analyzeLane(fixtureGames, hawks, "bot", bot("Ezreal", "Braum"), { from: "25.23", to: "26.20" });
    expect(widened.counts).toMatchObject({ matched: 4, judgeable: 4, involved: 3 });
  });

  it("returns no matches for an opponent with no games in the range", () => {
    const result = analyzeLane(fixtureGames, hawks, "bot", bot("Ezreal", "Braum"), { from: "20.1", to: "20.2" });
    expect(result.scope).toBe("none");
    expect(result.theirs).toBeNull();
  });
});

describe("exact matchup", () => {
  it("needs the same champions in the same positions on both sides", () => {
    const query: MatchQuery = {
      opponentId: hawks.id,
      league: hawks.league,
      lane: "bot",
      ours: bot("Braum", "Ezreal"), // swapped positions: Braum as ADC, Ezreal as support
      theirs: bot("Lucian", "Nami"),
      range,
    };
    expect(findOpponentMatches(fixtureGames, query)).toEqual([]);
    expect(findOpponentMatches(fixtureGames, { ...query, ours: bot("Ezreal", "Braum") })).toHaveLength(3);
    expect(findOpponentMatches(fixtureGames, { ...query, ours: bot("Ezreal", "Braum"), theirs: bot("Lucian", "Pyke") })).toEqual([]);
  });

  it("swap helper: fixing the ADC changes the support and the other way round", () => {
    const set = bot("Ezreal", "Braum");
    expect(swapCandidate(set, "bot", "adc", "Lulu")).toEqual(bot("Ezreal", "Lulu"));
    expect(swapCandidate(set, "bot", "support", "Jinx")).toEqual(bot("Jinx", "Braum"));
  });
});
