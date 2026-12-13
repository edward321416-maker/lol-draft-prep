import { describe, expect, it } from "vitest";
import { fixtureGames } from "../data/fixtures/games.ts";
import { POSITIONS, type Position } from "../model/game-record.ts";
import { championPool } from "../logic/candidates.ts";
import { createInitialState, createReducer, theirPicks, type Action, type AppState } from "./app.ts";
import { chooserTiles, slotRows } from "./board.ts";

const reduce = createReducer(fixtureGames);
const run = (state: AppState, ...actions: Action[]) => actions.reduce(reduce, state);
const pools = Object.fromEntries(POSITIONS.map((position) => [position, championPool(fixtureGames, position)])) as Record<Position, string[]>;
const baseline = (state: AppState) => theirPicks(fixtureGames, state.opponentId, state.range);
const board = () => run(createInitialState(fixtureGames), { type: "openBoard", lane: "bot" });
const tilesOf = (state: AppState) => chooserTiles(state, baseline(state), pools);
const statusOf = (state: AppState, champion: string) => tilesOf(state).find((tile) => tile.champion === champion)?.status;

describe("the chooser in pick mode", () => {
  it("lists the slot's position, the two candidates first, and hides what cannot be chosen", () => {
    const tiles = tilesOf(board());
    expect(tiles.slice(0, 2).map((tile) => [tile.champion, tile.status])).toEqual([
      ["Braum", "candidateA"],
      ["Karma", "candidateB"],
    ]);
    const names = tiles.map((tile) => tile.champion);
    expect(names).toEqual(expect.arrayContaining(["Lulu", "Thresh", "Rell"]));
    expect(names).not.toContain("Nami"); // the opponent plays it
    expect(names).not.toContain("Lucian"); // an ADC, not a support
  });

  it("explains every exclusion once asked, with the reason that applies", () => {
    let state = run(board(), { type: "addBan", team: "ours", champion: "Lulu" }, { type: "addBan", team: "theirs", champion: "Thresh" });
    state = run(state, { type: "chooser", filter: { showExcluded: true } });
    const byName = new Map(tilesOf(state).map((tile) => [tile.champion, tile]));
    expect(byName.get("Nami")).toMatchObject({ status: "theirPick", selectable: false, exclusion: { kind: "theirPick", position: "support" } });
    expect(byName.get("Lulu")).toMatchObject({ status: "ourBan", selectable: false, exclusion: { kind: "ban", team: "ours" } });
    expect(byName.get("Thresh")).toMatchObject({ status: "theirBan", selectable: false });
    expect(byName.get("Rell")).toMatchObject({ status: "available", selectable: true, exclusion: null });
  });

  it("marks the confirmed pick, and a champion confirmed elsewhere as ours in another slot", () => {
    let state = run(board(), { type: "confirmPick" });
    // confirmed and previewed at once: it reads "confirmed" (the candidate card says it is also candidate A) and there is nothing to click
    expect(tilesOf(state).find((tile) => tile.champion === "Braum")).toMatchObject({ status: "confirmed", selectable: false });
    state = run(state, { type: "setActive", slot: 1 });
    expect(statusOf(state, "Braum")).toBe("candidateA"); // still candidate A, so it cannot fill candidate B as well
    state = run(state, { type: "setCandidate", lane: "bot", slot: 0, champion: "Thresh" }, { type: "setActive", slot: 1 });
    expect(statusOf(state, "Braum")).toBe("confirmed"); // no longer a candidate: confirmed, and it can be previewed again
    expect(tilesOf(state).find((tile) => tile.champion === "Braum")?.selectable).toBe(true);
    const adc = run(state, { type: "selectSlot", position: "adc" }, { type: "chooser", filter: { showExcluded: true } });
    // the lane now holds the support, so the ADC slot lists ADCs and the opponent's Lucian is refused
    expect(statusOf(adc, "Lucian")).toBe("theirPick");
  });

  it("finds a champion by its Korean or English name", () => {
    let state = run(board(), { type: "chooser", filter: { query: "룰" } });
    expect(tilesOf(state).map((tile) => tile.champion)).toEqual(["Lulu"]);
    state = run(state, { type: "chooser", filter: { query: "KAR" } });
    expect(tilesOf(state).map((tile) => tile.champion)).toEqual(["Karma"]);
    state = run(state, { type: "chooser", filter: { query: "zzz" } });
    expect(tilesOf(state)).toEqual([]);
  });

  it("previews in the jungle slot, which has no candidates", () => {
    let state = run(board(), { type: "selectSlot", position: "jungle" }, { type: "setJunglePreview", champion: "Maokai" });
    expect(statusOf(state, "Maokai")).toBe("previewing");
    state = run(state, { type: "chooser", filter: { showExcluded: true } });
    expect(statusOf(state, "Vi")).toBe("theirPick");
  });
});

describe("the chooser in ban mode", () => {
  const banMode = (mode: "banOurs" | "banTheirs") => run(board(), { type: "chooser", filter: { mode, showExcluded: true } });

  it("lists every position, or one when a position is chosen", () => {
    const state = banMode("banOurs");
    expect(tilesOf(state).map((tile) => tile.champion)).toEqual(expect.arrayContaining(["Gnar", "Maokai", "Ahri", "Ezreal", "Braum"]));
    const mid = run(state, { type: "chooser", filter: { banPosition: "mid" } });
    expect(tilesOf(mid).map((tile) => tile.champion).sort()).toEqual([...pools.mid].sort());
  });

  it("refuses the opponent's picks, our picks and champions already banned, with the reason", () => {
    let state = run(banMode("banOurs"), { type: "confirmPick" }, { type: "addBan", team: "theirs", champion: "Lulu" });
    const byName = new Map(tilesOf(state).map((tile) => [tile.champion, tile]));
    expect(byName.get("Lucian")?.status).toBe("theirPick");
    expect(byName.get("Braum")?.status).toBe("ourPick");
    expect(byName.get("Lulu")?.status).toBe("theirBan");
    expect(byName.get("Ahri")).toMatchObject({ status: "available", selectable: true });
    state = run(state, { type: "chooser", filter: { showExcluded: false } });
    expect(tilesOf(state).map((tile) => tile.champion)).not.toContain("Lucian");
  });

  it("says the bans are full once five are placed", () => {
    let state = banMode("banOurs");
    for (const champion of ["Ahri", "Azir", "Orianna", "Syndra", "Jax"]) state = run(state, { type: "addBan", team: "ours", champion });
    expect(statusOf(state, "Poppy")).toBe("banFull");
    expect(tilesOf(state).some((tile) => tile.selectable)).toBe(false);
    expect(tilesOf(run(state, { type: "chooser", filter: { mode: "banTheirs" } })).some((tile) => tile.selectable)).toBe(true);
  });
});

describe("the rows of the two teams", () => {
  it("shows the opponent's usual picks, and ours as open until something is previewed or confirmed", () => {
    const state = board();
    const rows = slotRows(state, baseline(state));
    expect(rows.theirs.map((row) => [row.position, row.champion, row.status])).toEqual([
      ["top", "Gnar", "baseline"],
      ["jungle", "Vi", "baseline"],
      ["mid", "Taliyah", "baseline"],
      ["adc", "Lucian", "baseline"],
      ["support", "Nami", "baseline"],
    ]);
    expect(rows.ours.find((row) => row.position === "support")).toMatchObject({ champion: "Braum", status: "reviewing" });
    expect(rows.ours.filter((row) => row.status === "empty").map((row) => row.position)).toEqual(["top", "jungle", "mid", "adc"]);
  });

  it("shows a confirmed pick as confirmed, with its order, and keeps it while another champion is previewed", () => {
    let state = run(board(), { type: "confirmPick" });
    expect(slotRows(state, baseline(state)).ours.find((row) => row.position === "support")).toMatchObject({
      champion: "Braum",
      status: "confirmed",
      order: 1,
    });
    state = run(state, { type: "setActive", slot: 1 });
    expect(slotRows(state, baseline(state)).ours.find((row) => row.position === "support")).toMatchObject({
      champion: "Karma",
      status: "reviewing",
      confirmed: "Braum",
    });
  });
});
