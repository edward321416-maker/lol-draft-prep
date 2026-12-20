// Tests written by Junie.
import { describe, expect, it } from "vitest";
import { fixtureGames } from "./fixtures/games.ts";
import { inferProvider, parseProvider } from "./provider.ts";

const game = (provider: string) => ({ ...fixtureGames[0]!, source: { ...fixtureGames[0]!.source, provider } });

describe("the provider of a set of games", () => {
  it("returns the provider when all games have the same provider", () => {
    expect(inferProvider([game("grid"), game("grid")])).toBe("grid");
  });

  it("does not claim a provider when games have different providers", () => {
    expect(inferProvider([game("grid"), game("virtual")])).toBeUndefined();
  });

  it("does not claim a provider for an empty set", () => {
    expect(inferProvider([])).toBeUndefined();
  });
});

describe("a provider received over the wire", () => {
  it("keeps a non-empty string exactly as received", () => {
    expect(parseProvider("grid")).toBe("grid");
    expect(parseProvider("GRID")).toBe("GRID");
  });

  it("drops empty strings and non-string values", () => {
    for (const value of ["", undefined, null, 0, false, {}, []]) {
      expect(parseProvider(value)).toBeUndefined();
    }
  });
});
