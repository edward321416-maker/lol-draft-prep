import { describe, expect, it } from "vitest";
import { fixtureGames } from "../data/fixtures/games.ts";
import { PRO_TURNS, isComplete, picksOf, teamOfTurn } from "../logic/proDraft.ts";
import { buildMemo } from "../memo/memo.ts";
import type { Position } from "../model/game-record.ts";
import { createInitialState, createReducer, type Action, type AppState } from "./app.ts";
import { CHAMPIONS } from "../champions/catalog.ts";
import { practiceCounts, lockedPicks, proTiles } from "./pro.ts";
import { deriveView } from "./view.ts";
import { championPool } from "../logic/candidates.ts";

const reduce = createReducer(fixtureGames);
const run = (state: AppState, ...actions: Action[]) => actions.reduce(reduce, state);
const fresh = () => createInitialState(fixtureGames);
const pools = Object.fromEntries((["top", "jungle", "mid", "adc", "support"] as const).map((position) => [position, championPool(fixtureGames, position)])) as Record<Position, string[]>;

interface Plan {
  ours: [string, Position | null][];
  theirs: [string, Position | null][];
  bans: string[];
}

/** The picks the two teams make, in the order each team makes them, and ten bans. */
const PLAN: Plan = {
  ours: [["Renekton", "top"], ["Ezreal", "adc"], ["Lulu", "support"], ["Ahri", "mid"], ["Maokai", "jungle"]],
  theirs: [["Gnar", "top"], ["Lucian", "adc"], ["Pyke", "support"], ["Taliyah", "mid"], ["Vi", "jungle"]],
  bans: ["Aatrox", "Azir", "Braum", "Camille", "Fiora", "Hecarim", "Jayce", "Jinx", "Kai'Sa", "Karma"],
};

/** Plays turns [from, to) by the plan through the reducer's own actions: preview, lane, confirm. */
function play(state: AppState, from = 0, to = 20, plan: Plan = PLAN): AppState {
  let next = state;
  const used = { oursPick: 0, theirsPick: 0, ban: 0 };
  // Turns before `from` were played by the same plan, so the counters start where they stand.
  for (let index = 0; index < to; index += 1) {
    const turn = PRO_TURNS[index]!;
    const team = teamOfTurn(state.pro.draft.setup, turn);
    const pick = turn.kind === "pick" ? (team === "ours" ? plan.ours[used.oursPick++]! : plan.theirs[used.theirsPick++]!) : null;
    const champion = pick ? pick[0] : plan.bans[used.ban++]!;
    if (index < from) continue;
    next = run(
      next,
      { type: "proPreview", champion },
      ...(pick ? [{ type: "proPosition", position: pick[1] } as Action] : []),
      { type: "proConfirm" },
    );
    if (next.pro.draft.actions.length !== index + 1) throw new Error(`turn ${index + 1} (${champion}) was not played`);
  }
  return next;
}

describe("the practice is its own draft", () => {
  it("starts empty even when the free review already holds picks and bans, and never imports them", () => {
    let state = run(fresh(), { type: "goto", screen: "board" }, { type: "confirmPick" }, { type: "addBan", team: "theirs", champion: "Azir" });
    expect(Object.keys(state.draft.picks).length).toBeGreaterThan(0);
    expect(state.draft.bans.theirs).toEqual(["Azir"]);
    state = run(state, { type: "boardMode", mode: "pro" });
    expect(state.pro.draft.actions).toEqual([]);
    // Azir is free to ban in the practice: the free review's ban is not part of it.
    expect(proTiles(state.pro, pools).some((tile) => tile.champion === "Azir" && tile.selectable)).toBe(true);
  });

  it("leaves the free review untouched while the practice is played, and the other way round", () => {
    const start = run(fresh(), { type: "goto", screen: "board" }, { type: "addBan", team: "ours", champion: "Syndra" });
    const played = play(run(start, { type: "boardMode", mode: "pro" }), 0, 7);
    expect(played.draft).toBe(start.draft);
    const back = run(played, { type: "boardMode", mode: "free" }, { type: "addBan", team: "theirs", champion: "Orianna" });
    expect(back.pro).toBe(played.pro);
    expect(back.pro.draft.actions).toHaveLength(7);
  });

  it("keeps every played turn through mode switches and screen changes", () => {
    const played = play(run(fresh(), { type: "goto", screen: "board" }, { type: "boardMode", mode: "pro" }), 0, 9);
    const trip = run(
      played,
      { type: "boardMode", mode: "free" },
      { type: "goto", screen: "lanes" },
      { type: "boardMode", mode: "pro" },
      { type: "goto", screen: "board" },
      { type: "openScene" },
      { type: "goto", screen: "board" },
    );
    expect(trip.pro).toBe(played.pro);
    expect(trip.pro.draft.actions).toHaveLength(9);
    expect(trip.boardMode).toBe("pro");
  });

  it("plays twenty turns through to the end and takes the last one back", () => {
    const done = play(fresh());
    expect(isComplete(done.pro.draft)).toBe(true);
    const back = run(done, { type: "proUndo" });
    expect(back.pro.draft.actions).toHaveLength(19);
    expect(run(done, { type: "proPreview", champion: "Zed" }).pro.preview).toBeNull();
  });
});

describe("what a click cannot do", () => {
  it("does not preview a champion that was already used, nor confirm without a preview", () => {
    const state = play(fresh(), 0, 1); // Aatrox is banned
    expect(run(state, { type: "proPreview", champion: "Aatrox" }).pro.preview).toBeNull();
    expect(run(state, { type: "proConfirm" })).toBe(state);
    const previewed = run(state, { type: "proPreview", champion: "Ahri" });
    expect(previewed.pro.preview).toBe("Ahri");
    // Previewing changes no turn.
    expect(previewed.pro.draft.actions).toHaveLength(1);
  });

  it("refuses a lane position the team already holds, and keeps the preview so it can be corrected", () => {
    const state = play(fresh(), 0, 7); // our first pick (Renekton, top) is turn 7
    const next = state.pro.draft.actions.length; // 7
    expect(PRO_TURNS[next]!.kind).toBe("pick");
    const tried = run(state, { type: "proPreview", champion: "Gnar" }, { type: "proPosition", position: "top" }, { type: "proConfirm" });
    // The next pick is the other team's: top is free for it. Move one more step and try our top again.
    expect(tried.pro.draft.actions).toHaveLength(8);
    const second = play(fresh(), 0, 10); // ours: Renekton (top) #1; theirs: Gnar (top), Lucian; our next pick is turn 11
    expect(PRO_TURNS[second.pro.draft.actions.length]!.kind).toBe("pick");
    const blocked = run(second, { type: "proPreview", champion: "Ahri" }, { type: "proPosition", position: "top" }, { type: "proConfirm" });
    expect(blocked.pro.draft.actions).toHaveLength(second.pro.draft.actions.length);
  });

  it("asks before the draft order changes under played turns, and never asks for the side", () => {
    const played = play(fresh(), 0, 5);
    expect(run(played, { type: "proSetup", oursOrder: "second" })).toBe(played);
    const flipped = run(played, { type: "proSetup", oursSide: "red" });
    expect(flipped.pro.draft.actions).toHaveLength(5);
    expect(flipped.pro.draft.setup.oursSide).toBe("red");
    const restarted = run(played, { type: "proSetup", oursOrder: "second", confirmRestart: true });
    expect(restarted.pro.draft.actions).toEqual([]);
    expect(restarted.pro.draft.setup.oursOrder).toBe("second");
    // A reset keeps the settings and empties the turns.
    const reset = run(played, { type: "proReset" });
    expect(reset.pro.draft.actions).toEqual([]);
    expect(reset.pro.draft.setup).toEqual(played.pro.draft.setup);
  });

  it("assigns and frees lane positions after the picks, and refuses a position the team already holds", () => {
    const done = play(fresh(), 0, 20, { ...PLAN, ours: PLAN.ours.map(([champion]) => [champion, null] as [string, Position | null]), theirs: PLAN.theirs.map(([champion]) => [champion, null] as [string, Position | null]) });
    const ours = picksOf(done.pro.draft, "ours");
    expect(ours.every((pick) => pick.position === null)).toBe(true);
    const one = run(done, { type: "proAssign", turn: ours[0]!.turn, position: "top" });
    expect(picksOf(one.pro.draft, "ours")[0]!.position).toBe("top");
    const clash = run(one, { type: "proAssign", turn: ours[1]!.turn, position: "top" });
    expect(clash).toBe(one);
  });
});

describe("a practice combination in the match scene", () => {
  const complete = () => play(fresh());

  it("shows the games with exactly the chosen matchup, not the opponent's usual pick", () => {
    const state = complete();
    const view = deriveView(fixtureGames, state);
    // Ezreal + Lulu against Lucian + Pyke: the one League game between other teams that has exactly that pair is VG-013.
    expect(view.proLanes.bot.match).toBe("league");
    expect(view.proLanes.bot.analysis!.rows.map((row) => row.game.gameId)).toEqual(["VG-013"]);
    const opened = run(state, { type: "openComboScene", lane: "bot" });
    const scene = deriveView(fixtureGames, opened);
    expect(opened.screen).toBe("scene");
    expect(scene.combo).toEqual({ lane: "bot", ours: { adc: "Ezreal", support: "Lulu" }, theirs: { adc: "Lucian", support: "Pyke" } });
    expect(scene.sceneLane).toBe("bot");
    expect(scene.sceneEvidence.rows.map((row) => row.game.gameId)).toEqual(["VG-013"]);
    expect(scene.sceneEvidence.row?.opponentSide).toBe("red");
    expect(scene.sceneTheirs).toEqual({ adc: "Lucian", support: "Pyke" });
    // The free review's evidence (Lucian + Nami, the usual pick) is a different game and is not what the scene shows.
    expect(scene.evidence.rows.map((row) => row.game.gameId)).not.toEqual(["VG-013"]);
  });

  it("says plainly when the exact matchup has no game, and when the opponent's own games are the evidence", () => {
    const view = deriveView(fixtureGames, complete());
    // Renekton against Gnar: the Harbor Hawks have played it themselves.
    expect(view.proLanes.top.match).toBe("opponent");
    expect(view.proLanes.top.analysis!.counts.matched).toBeGreaterThan(0);
    const oddOnes = play(fresh(), 0, 20, { ...PLAN, ours: [["Renekton", "top"], ["Ezreal", "adc"], ["Lulu", "support"], ["Syndra", "mid"], ["Maokai", "jungle"]], theirs: [["Gnar", "top"], ["Lucian", "adc"], ["Pyke", "support"], ["Ornn", "mid"], ["Vi", "jungle"]] });
    const mid = deriveView(fixtureGames, oddOnes).proLanes.mid;
    expect(mid.match).toBe("none");
    expect(mid.analysis!.rows).toEqual([]);
    expect(mid.analysis!.counts.matched).toBe(0);
  });

  it("does not match a lane that is not full on both teams, and the scene refuses to open on it", () => {
    const part = play(fresh(), 0, 8); // one pick each at most
    const view = deriveView(fixtureGames, part);
    expect(view.proLanes.bot.match).toBe("incomplete");
    expect(view.proLanes.bot.analysis).toBeNull();
    expect(run(part, { type: "openComboScene", lane: "bot" })).toBe(part);
    // A draft with no lane assigned at all has no matchup in any lane.
    const flex = play(fresh(), 0, 20, { ...PLAN, ours: PLAN.ours.map(([champion]) => [champion, null] as [string, Position | null]) });
    expect(deriveView(fixtureGames, flex).proLanes.top.match).toBe("incomplete");
    expect(run(flex, { type: "openComboScene", lane: "top" })).toBe(flex);
  });

  it("is left when the free review opens its own scene or changes its candidate, and comes back with the board", () => {
    const opened = run(complete(), { type: "openComboScene", lane: "bot" });
    expect(opened.sceneCombo).not.toBeNull();
    expect(opened.sceneFrom).toBe("lanes");
    // "Back" from the scene keeps the practice as it was.
    const back = run(opened, { type: "goto", screen: "board" });
    expect(back.pro).toBe(opened.pro);
    expect(run(opened, { type: "setActive", slot: 1 }).sceneCombo).toBeNull();
    expect(run(opened, { type: "setCandidate", slot: 0, champion: "Karma" }).sceneCombo).toBeNull();
    expect(run(opened, { type: "selectLane", lane: "top" }).sceneCombo).toBeNull();
    expect(run(opened, { type: "goto", screen: "board" }, { type: "openScene" }).sceneCombo).toBeNull();
    expect(run(opened, { type: "closeCombo" }).sceneCombo).toBeNull();
    // The window and the opponent only re-read the evidence: the combination stays.
    expect(run(opened, { type: "setWindow", window: 480 }).sceneCombo).not.toBeNull();
  });

  it("reopens a memo made on a practice combination on that combination", () => {
    const opened = run(complete(), { type: "openComboScene", lane: "bot" });
    const view = deriveView(fixtureGames, opened);
    const memo = buildMemo({
      id: "m1",
      now: new Date("2026-12-14T00:00:00Z"),
      text: "pyke support",
      sourceKind: "fixture",
      opponent: { id: view.opponent!.id, name: view.opponent!.name, league: view.opponent!.league },
      range: opened.range,
      window: opened.window,
      lane: "bot",
      ours: view.sceneOurs,
      theirs: view.sceneTheirs ?? {},
      fixed: null,
      row: view.sceneEvidence.row,
      scene: view.sceneEvidence.scene,
    });
    const restored = run(fresh(), { type: "restoreMemo", memo });
    expect(restored.sceneCombo).toEqual({ lane: "bot", ours: { adc: "Ezreal", support: "Lulu" }, theirs: { adc: "Lucian", support: "Pyke" } });
    expect(deriveView(fixtureGames, restored).sceneEvidence.row?.game.gameId).toBe("VG-013");
  });
});

describe("hard Fearless", () => {
  const series = () => run(fresh(), { type: "proSeries", format: 5 });
  it("seals only a completed game and reopens bans, with side and order independent of history", () => {
    const start = series();
    const partial = play(start, 0, 19);
    expect(run(partial, { type: "proNext" })).toBe(partial);
    const done = play(partial, 19);
    const next = run(done, { type: "proNext" }, { type: "proSetup", oursSide: "red", oursOrder: "second" });
    expect(next.pro.history).toEqual([done.pro.draft]);
    expect(practiceCounts(next.pro)).toEqual({ excluded: 10, bans: 0, picks: 0, remaining: 163 });
    expect(lockedPicks(next.pro).get("Lulu")).toEqual({ game: 1, team: "ours" });
    expect(lockedPicks(next.pro).get("Pyke")).toEqual({ game: 1, team: "theirs" });
    for (const champion of ["Lulu", "룰루", "Pyke", "Renekton", "Gnar", "103", "Unknown"]) {
      expect(run(next, { type: "proPreview", champion })).toBe(next);
    }
    const search = run(next, { type: "proFilter", filter: { query: "룰루" } });
    expect(proTiles(search.pro, pools)[0]).toMatchObject({ selectable: false, lock: { game: 1, team: "ours" } });
    const pickTurn = play(next, 0, 6);
    expect(practiceCounts(pickTurn.pro)).toEqual({ excluded: 10, bans: 6, picks: 0, remaining: 157 });
    expect(run(pickTurn, { type: "proPreview", champion: "Gnar" })).toBe(pickTurn);
    expect(run(pickTurn, { type: "proReset" }).pro.history).toBe(next.pro.history);
    expect(run(pickTurn, { type: "proSetup", oursOrder: "first", confirmRestart: true }).pro.history).toBe(next.pro.history);
    expect(run(next, { type: "proUndo" })).toBe(next);
  });

  it("keeps history, preview and team identity through read-only review and opponent changes", () => {
    const live = run(play(series()), { type: "proNext" }, { type: "proPreview", champion: "Aatrox" });
    expect(run(live, { type: "proSeries", format: 3 })).toBe(live);
    const past = run(live, { type: "proReview", index: 0 });
    expect(run(past, { type: "proReset" }, { type: "proConfirm" }, { type: "proUndo" }, { type: "proNext" },
      { type: "proAssign", turn: 6, position: null }, { type: "proSeries", format: 1, confirmed: true })).toBe(past);
    expect(run(past, { type: "openComboScene", lane: "bot" }).sceneCombo?.game).toBe(1);
    const other = run(past, { type: "setOpponent", opponentId: "another" });
    expect(other.pro.history).toEqual([]);
    const restored = run(other, { type: "setOpponent", opponentId: live.opponentId }, { type: "proReview", index: null });
    expect(restored.pro).toEqual(live.pro);
    expect(run(restored, { type: "proSeries", format: 3, confirmed: true }).pro.history).toEqual([]);
  });

  it("plays five games, reusing only the same ten bans, without double subtraction", () => {
    expect(CHAMPIONS).toHaveLength(173);
    let state = series();
    const available = CHAMPIONS.filter(c => !PLAN.bans.includes(c.en));
    for (let i = 0; i < 5; i++) {
      expect(practiceCounts(state.pro).remaining).toBe(173 - i * 10);
      const picks = available.slice(i * 10, i * 10 + 10).map((c): [string, null] => [c.en, null]);
      state = play(state, 0, 20, { bans: PLAN.bans, ours: picks.slice(0, 5), theirs: picks.slice(5) });
      expect(practiceCounts(state.pro)).toEqual({ excluded: i * 10, bans: 10, picks: 10, remaining: 153 - i * 10 });
      if (i < 4) state = run(state, { type: "proNext" });
    }
    expect(run(state, { type: "proNext" })).toBe(state);
  });
});
