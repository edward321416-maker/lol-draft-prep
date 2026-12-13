import { describe, expect, it } from "vitest";
import { fixtureGames } from "../data/fixtures/games.ts";
import { buildMemo } from "../memo/memo.ts";
import { createInitialState, createReducer, previewOf, theirPicks, type Action, type AppState } from "./app.ts";
import { deriveView } from "./view.ts";

const reduce = createReducer(fixtureGames);
const run = (state: AppState, ...actions: Action[]) => actions.reduce(reduce, state);
const start = () => createInitialState(fixtureGames);

describe("the opponent's side of the board", () => {
  it("is the usual pick in every lane plus the usual jungler, the same baseline the lane comparison uses", () => {
    const picks = theirPicks(fixtureGames, "harbor-hawks", { from: "26.18", to: "26.20" });
    expect(picks).toEqual({ top: "Gnar", jungle: "Vi", mid: "Taliyah", adc: "Lucian", support: "Nami" });
    const view = deriveView(fixtureGames, start());
    expect(view.analyses.top.theirs).toEqual({ top: picks.top });
    expect(view.analyses.bot.theirs).toEqual({ adc: picks.adc, support: picks.support });
  });

  it("is empty for a team with no finished games in the range", () => {
    expect(theirPicks(fixtureGames, "nobody", { from: "26.18", to: "26.20" })).toEqual({});
  });
});

describe("opening the board from a lane", () => {
  it("starts on the lane comparison, with the bot lane's support slot under review and nothing picked or banned", () => {
    const state = start();
    expect(state.screen).toBe("lanes");
    expect(state.draft.slot).toBe("support");
    expect(state.draft.picks).toEqual({});
    expect(state.draft.bans).toEqual({ ours: [], theirs: [] });
  });

  it("opens on that lane's slot and keeps the lane's two candidates and which one is active", () => {
    const before = start();
    const state = run(before, { type: "setActive", lane: "bot", slot: 1 }, { type: "openBoard", lane: "bot" });
    expect(state.screen).toBe("board");
    expect(state.lane).toBe("bot");
    expect(state.draft.slot).toBe("support");
    expect(state.lanes.bot.slots).toEqual(before.lanes.bot.slots);
    expect(state.lanes.bot.active).toBe(1);
    expect(state.lanes.top).toEqual(before.lanes.top);
    expect(state.lanes.mid).toEqual(before.lanes.mid);
  });

  it("opens the top and mid lanes on their own slots", () => {
    expect(run(start(), { type: "openBoard", lane: "top" })).toMatchObject({ lane: "top", screen: "board", draft: { slot: "top" } });
    expect(run(start(), { type: "openBoard", lane: "mid" })).toMatchObject({ lane: "mid", screen: "board", draft: { slot: "mid" } });
  });

  it("reviews the ADC when the bot lane holds the support", () => {
    const state = run(start(), { type: "setFixedPosition", position: "support" }, { type: "openBoard", lane: "bot" });
    expect(state.draft.slot).toBe("adc");
    expect(state.lanes.bot.fixed).toBe("support");
  });
});

describe("previewing is not confirming", () => {
  const onBoard = () => run(start(), { type: "openBoard", lane: "bot" });

  it("previews the active candidate in the slot", () => {
    expect(previewOf(onBoard(), "support")).toBe("Braum");
    expect(previewOf(run(onBoard(), { type: "setActive", slot: 1 }), "support")).toBe("Karma");
  });

  it("switching or changing a candidate never touches picks, bans or the undo history", () => {
    const base = run(onBoard(), { type: "confirmPick" }, { type: "addBan", team: "ours", champion: "Lulu" });
    const after = run(
      base,
      { type: "setActive", slot: 1 },
      { type: "setCandidate", slot: 0, champion: "Thresh" },
      { type: "setActive", slot: 0 },
      { type: "chooser", filter: { query: "ka", showExcluded: true } },
    );
    expect(after.draft.picks).toEqual(base.draft.picks);
    expect(after.draft.bans).toEqual(base.draft.bans);
    expect(after.draft.history).toEqual(base.draft.history);
  });

  it("confirms the previewed champion, replaces it on a second confirmation, and undo brings the first back", () => {
    let state = run(onBoard(), { type: "confirmPick" });
    expect(state.draft.picks).toEqual({ support: "Braum" });
    state = run(state, { type: "setActive", slot: 1 });
    expect(state.draft.picks).toEqual({ support: "Braum" }); // switching alone changed nothing
    state = run(state, { type: "confirmPick" });
    expect(state.draft.picks).toEqual({ support: "Karma" });
    state = run(state, { type: "undoDraft" });
    expect(state.draft.picks).toEqual({ support: "Braum" });
    state = run(state, { type: "undoDraft" });
    expect(state.draft.picks).toEqual({});
  });

  it("does not confirm a champion that is banned or that the opponent plays, and changes nothing when it refuses", () => {
    const banned = run(onBoard(), { type: "addBan", team: "theirs", champion: "Braum" });
    expect(run(banned, { type: "confirmPick" })).toBe(banned);
    const theirs = run(onBoard(), { type: "setCandidate", slot: 0, champion: "Nami" }, { type: "confirmPick" });
    expect(theirs.draft.picks).toEqual({});
  });

  it("refuses to ban the opponent's pick or a champion we picked, and a champion twice", () => {
    let state = run(onBoard(), { type: "confirmPick" });
    state = run(state, { type: "addBan", team: "ours", champion: "Nami" });
    expect(state.draft.bans.ours).toEqual([]);
    state = run(state, { type: "addBan", team: "theirs", champion: "Braum" });
    expect(state.draft.bans.theirs).toEqual([]);
    state = run(state, { type: "addBan", team: "ours", champion: "Lulu" }, { type: "addBan", team: "theirs", champion: "Lulu" });
    expect(state.draft.bans).toEqual({ ours: ["Lulu"], theirs: [] });
  });

  it("allows five bans a team and no sixth", () => {
    let state = onBoard();
    for (const champion of ["Lulu", "Thresh", "Rell", "Nautilus", "Karma"]) state = run(state, { type: "addBan", team: "ours", champion });
    expect(state.draft.bans.ours).toHaveLength(5);
    const refused = run(state, { type: "addBan", team: "ours", champion: "Pyke" });
    expect(refused.draft.bans.ours).toHaveLength(5);
  });

  it("releases a pick and takes a ban back", () => {
    let state = run(onBoard(), { type: "confirmPick" }, { type: "addBan", team: "ours", champion: "Lulu" });
    state = run(state, { type: "clearPick", position: "support" }, { type: "removeBan", team: "ours", champion: "Lulu" });
    expect(state.draft.picks).toEqual({});
    expect(state.draft.bans.ours).toEqual([]);
    state = run(state, { type: "undoDraft" }, { type: "undoDraft" });
    expect(state.draft.picks).toEqual({ support: "Braum" });
    expect(state.draft.bans.ours).toEqual(["Lulu"]);
  });
});

describe("slots follow the lane, and the bot lane holds the partner", () => {
  it("moving to the ADC slot makes the lane hold the support, and the other way round", () => {
    let state = run(start(), { type: "openBoard", lane: "bot" }, { type: "selectSlot", position: "adc" });
    expect(state.lane).toBe("bot");
    expect(state.lanes.bot.fixed).toBe("support");
    state = run(state, { type: "selectSlot", position: "support" });
    expect(state.lanes.bot.fixed).toBe("adc");
  });

  it("holds the champion already confirmed for the other position", () => {
    let state = run(start(), { type: "openBoard", lane: "bot" }, { type: "selectSlot", position: "adc" });
    state = run(state, { type: "setCandidate", lane: "bot", slot: 0, champion: "Jinx" }, { type: "confirmPick" });
    expect(state.draft.picks).toEqual({ adc: "Jinx" });
    state = run(state, { type: "selectSlot", position: "support" });
    expect(state.lanes.bot.fixed).toBe("adc");
    expect(state.lanes.bot.slots.every((slot) => slot.adc === "Jinx")).toBe(true);
    expect(previewOf(state, "support")).toBeTruthy();
  });

  it("moving to another lane's slot selects that lane and closes the opened scene; the same lane keeps it", () => {
    const view = deriveView(fixtureGames, start());
    const base = run(start(), { type: "selectScene", gameId: view.evidence.row!.game.gameId, eventIndex: view.evidence.scene!.eventIndex });
    expect(run(base, { type: "selectSlot", position: "support" }).evidence).toEqual(base.evidence);
    const top = run(base, { type: "selectSlot", position: "top" });
    expect(top.lane).toBe("top");
    expect(top.evidence).toEqual({ gameId: null, eventIndex: null });
  });

  it("previews and confirms a jungle pick without a lane comparison, and refuses the opponent's jungler", () => {
    let state = run(start(), { type: "selectSlot", position: "jungle" });
    expect(state.lane).toBe("bot"); // the jungle has no lane of its own: the selected lane stays
    state = run(state, { type: "setJunglePreview", champion: "Maokai" }, { type: "confirmPick" });
    expect(state.draft.picks).toEqual({ jungle: "Maokai" });
    const refused = run(state, { type: "setJunglePreview", champion: "Vi" }, { type: "confirmPick" });
    expect(refused.draft.picks).toEqual({ jungle: "Maokai" });
  });

  it("a new opponent starts a new draft on the same slot", () => {
    const state = run(start(), { type: "openBoard", lane: "bot" }, { type: "confirmPick" }, { type: "setOpponent", opponentId: "delta-drift" });
    expect(state.draft.picks).toEqual({});
    expect(state.draft.slot).toBe("support");
  });
});

describe("moving between the screens", () => {
  it("remembers where the match scene was opened from, so back leads there", () => {
    const fromBoard = run(start(), { type: "openBoard", lane: "bot" }, { type: "openScene" });
    expect(fromBoard).toMatchObject({ screen: "scene", sceneFrom: "board" });
    const fromLanes = run(start(), { type: "openScene", lane: "top" });
    expect(fromLanes).toMatchObject({ screen: "scene", sceneFrom: "lanes", lane: "top" });
    expect(run(fromBoard, { type: "goto", screen: "scene" })).toBe(fromBoard);
  });

  it("brings the board back exactly as it was left: picks, bans, filter, candidates, game and scene", () => {
    let state = run(
      start(),
      { type: "openBoard", lane: "bot" },
      { type: "confirmPick" },
      { type: "addBan", team: "ours", champion: "Lulu" },
      { type: "addBan", team: "theirs", champion: "Thresh" },
      { type: "chooser", filter: { query: "kar", showExcluded: true, mode: "banOurs" } },
      { type: "setCandidate", lane: "bot", slot: 1, champion: "Lulu" },
    );
    const view = deriveView(fixtureGames, state);
    state = run(state, { type: "selectScene", gameId: view.evidence.row!.game.gameId, eventIndex: view.evidence.scene!.eventIndex });
    const left = state;
    state = run(state, { type: "openScene" }, { type: "goto", screen: "board" });
    expect(state.screen).toBe("board");
    expect(state.draft).toEqual(left.draft);
    expect(state.lanes).toEqual(left.lanes);
    expect(state.evidence).toEqual(left.evidence);
    expect(state.window).toBe(left.window);
    expect(state.range).toEqual(left.range);
  });

  it("reopening a memo shows the match scene and leaves picks and bans alone", () => {
    const base = run(start(), { type: "openBoard", lane: "bot" }, { type: "confirmPick" }, { type: "addBan", team: "ours", champion: "Lulu" });
    const view = deriveView(fixtureGames, base);
    const memo = buildMemo({
      id: "m",
      now: new Date("2026-12-13T09:00:00Z"),
      text: "note",
      sourceKind: "fixture",
      opponent: { id: "harbor-hawks", name: "Harbor Hawks", league: "Harbor League" },
      range: base.range,
      window: 600,
      lane: "bot",
      ours: view.ours.bot,
      theirs: view.current.theirs!,
      fixed: "adc",
      row: view.evidence.row,
      scene: view.evidence.scene,
    });
    const elsewhere = run(base, { type: "goto", screen: "lanes" }, { type: "selectLane", lane: "top" });
    const restored = run(elsewhere, { type: "restoreMemo", memo });
    expect(restored.screen).toBe("scene");
    expect(restored.sceneFrom).toBe("lanes");
    expect(restored.lane).toBe("bot");
    expect(restored.draft.slot).toBe("support");
    expect(restored.draft.picks).toEqual(base.draft.picks);
    expect(restored.draft.bans).toEqual(base.draft.bans);
  });
});
