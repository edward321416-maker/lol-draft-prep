import { describe, expect, it } from "vitest";
import { fixtureGames } from "../data/fixtures/games.ts";
import { expectedOpponentSet } from "./candidates.ts";
import { describePressure } from "./pressure.ts";
import { MIN_SAMPLE_GAMES, wilsonInterval } from "./sample.ts";

describe("wilsonInterval", () => {
  it("gives the textbook interval for a middling share", () => {
    const interval = wilsonInterval(10, 20)!;
    expect(interval.low).toBeCloseTo(0.299, 2);
    expect(interval.high).toBeCloseTo(0.701, 2);
  });

  it("stays inside 0..1 and is wide for a small sample", () => {
    const none = wilsonInterval(0, 5)!;
    expect(none.low).toBe(0);
    expect(none.high).toBeGreaterThan(0.4);
    const all = wilsonInterval(5, 5)!;
    expect(all.high).toBeCloseTo(1, 5);
    expect(all.low).toBeLessThan(0.6);
  });

  it("narrows as the sample grows and has nothing for no games", () => {
    const small = wilsonInterval(2, 10)!;
    const large = wilsonInterval(20, 100)!;
    expect(large.high - large.low).toBeLessThan(small.high - small.low);
    expect(wilsonInterval(0, 0)).toBeNull();
  });

  it("uses the sample threshold of five games", () => {
    expect(MIN_SAMPLE_GAMES).toBe(5);
  });
});

describe("describePressure", () => {
  const share = (involved: number, judged: number) => ({ involved, judged });

  it("says the opponent is above or below the league only when the league share is outside the interval", () => {
    expect(describePressure({ team: share(24, 48), league: share(100, 424) }).verdict).toBe("above");
    expect(describePressure({ team: share(2, 60), league: share(100, 424) }).verdict).toBe("below");
    expect(describePressure({ team: share(10, 48), league: share(100, 424) }).verdict).toBe("inline");
  });

  it("calls a small sample in line with the league, because its interval is wide", () => {
    expect(describePressure({ team: share(1, 4), league: share(100, 424) }).verdict).toBe("inline");
  });

  it("has no verdict without games on either side", () => {
    expect(describePressure({ team: share(0, 0), league: share(10, 100) })).toMatchObject({
      teamShare: null,
      interval: null,
      verdict: null,
    });
    expect(describePressure({ team: share(1, 10), league: share(0, 0) }).verdict).toBeNull();
  });
});

describe("the usual pick", () => {
  const range = { from: "26.18", to: "26.20" };

  it("tells how many of the opponent's games it covers, and who follows", () => {
    const top = expectedOpponentSet(fixtureGames, "harbor-hawks", "top", range)!;
    expect(top.set).toEqual({ top: "Gnar" });
    expect(top.games).toBeGreaterThan(top.others[0]!.games);
    expect(top.total).toBe(top.games + top.others.reduce((sum, other) => sum + other.games, 0));
    expect(top.others[0]!.set).toEqual({ top: "Jax" });
  });

  it("shows a pick that is only a plurality as such", () => {
    const bot = expectedOpponentSet(fixtureGames, "harbor-hawks", "bot", range)!;
    expect(bot.games).toBeLessThan(bot.total);
    expect(bot.others.length).toBeGreaterThan(0);
  });

  it("is null when the opponent has no game in the range", () => {
    expect(expectedOpponentSet(fixtureGames, "harbor-hawks", "top", { from: "1.1", to: "1.2" })).toBeNull();
  });
});
