import { describe, expect, it } from "vitest";
import { fixtureGames } from "./fixtures/games.ts";
import { chooseSource, createFixtureSource, dataUrl } from "./source.ts";

const answer = (body: unknown, ok = true, status = 200) => () =>
  Promise.resolve({ ok, status, json: () => Promise.resolve(body) });

describe("game sources", () => {
  it("the fixture source serves the virtual games and says they are virtual", async () => {
    const source = createFixtureSource();
    expect(source.kind).toBe("fixture");
    expect(source.virtual).toBe(true);
    expect(await source.loadGames()).toHaveLength(fixtureGames.length);
  });

  it("uses the fixtures when the endpoint says no data folder is set", async () => {
    const source = await chooseSource(answer({ kind: "fixture" }));
    expect(source.kind).toBe("fixture");
  });

  it("uses the fixtures when there is no endpoint at all (a static build)", async () => {
    const source = await chooseSource(() => Promise.reject(new Error("offline")));
    expect(source.kind).toBe("fixture");
    const notFound = await chooseSource(answer({}, false, 404));
    expect(notFound.kind).toBe("fixture");
  });

  it("uses the local source when the server has a data folder, and loads its games", async () => {
    const calls: string[] = [];
    const fetchJson = (url: string) => {
      calls.push(url);
      return url === "/api/source"
        ? answer({ kind: "local", games: 2, skipped: 1 })()
        : answer({ games: fixtureGames.slice(0, 2) })();
    };
    const source = await chooseSource(fetchJson);
    expect(source.kind).toBe("local");
    expect(source.virtual).toBe(false);
    expect(source.counts).toEqual({ games: 2, skipped: 1 });
    expect(await source.loadGames()).toHaveLength(2);
    expect(calls).toEqual(["/api/source", "/api/games"]);
  });

  it("reports a failing data endpoint instead of showing an empty screen", async () => {
    const fetchJson = (url: string) =>
      url === "/api/source" ? answer({ kind: "local", games: 1, skipped: 0 })() : answer({}, false, 500)();
    const source = await chooseSource(fetchJson);
    await expect(source.loadGames()).rejects.toThrow(/500/);
  });

  it("carries what the games cover from the endpoint to the source, and ignores a coverage that is malformed", async () => {
    const coverage = { leagues: ["LCK", "LEC"], teams: 12, patchFrom: "15.1", patchTo: "16.2" };
    const withCoverage = await chooseSource(answer({ kind: "local", games: 5, skipped: 0, coverage }));
    expect(withCoverage.coverage).toEqual(coverage);
    const malformed = await chooseSource(answer({ kind: "local", games: 5, skipped: 0, coverage: { leagues: "LCK" } }));
    expect(malformed.kind).toBe("local");
    expect(malformed.coverage).toBeUndefined();
    const without = await chooseSource(answer({ kind: "local", games: 5, skipped: 0 }));
    expect(without.coverage).toBeUndefined();
    expect(createFixtureSource().coverage).toBeUndefined();
  });

  it("asks the dev server routes unless it is the static site build", () => {
    expect(dataUrl("source")).toBe("/api/source");
    expect(dataUrl("games")).toBe("/api/games");
  });
});
