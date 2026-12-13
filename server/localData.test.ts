import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { fixtureGames } from "../src/data/fixtures/games";
import { loadLocalGames } from "./localData";

let dir: string;

beforeEach(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), "draft-prep-data-"));
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe("loadLocalGames", () => {
  it("reads single records, arrays and nested folders", async () => {
    await writeFile(path.join(dir, "one.json"), JSON.stringify(fixtureGames[0]));
    await writeFile(path.join(dir, "many.json"), JSON.stringify([fixtureGames[1], fixtureGames[2]]));
    await mkdir(path.join(dir, "nested"));
    await writeFile(path.join(dir, "nested", "deep.json"), JSON.stringify(fixtureGames[3]));
    await writeFile(path.join(dir, "notes.txt"), "not a record");

    const result = await loadLocalGames(dir);
    expect(result.games.map((game) => game.gameId).sort()).toEqual(["VG-001", "VG-002", "VG-003", "VG-004"]);
    expect(result.skipped).toBe(0);
  });

  it("skips records that fail the schema, broken JSON and repeated ids, and says why", async () => {
    const broken = { ...fixtureGames[0], patch: "not a patch" };
    await writeFile(path.join(dir, "a.json"), JSON.stringify(fixtureGames[1]));
    await writeFile(path.join(dir, "b.json"), JSON.stringify(broken));
    await writeFile(path.join(dir, "c.json"), "{ nope");
    await writeFile(path.join(dir, "d.json"), JSON.stringify(fixtureGames[1]));

    const result = await loadLocalGames(dir);
    expect(result.games.map((game) => game.gameId)).toEqual(["VG-002"]);
    expect(result.skipped).toBe(3);
    expect(result.problems.join("\n")).toMatch(/b\.json.*patch/);
    expect(result.problems.join("\n")).toMatch(/c\.json: not valid JSON/);
    expect(result.problems.join("\n")).toMatch(/d\.json: repeated gameId VG-002/);
  });

  it("fails clearly when the folder is missing", async () => {
    await expect(loadLocalGames(path.join(dir, "missing"))).rejects.toThrow();
  });
});
