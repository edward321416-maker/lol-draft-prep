import { describe, expect, it } from "vitest";
import { fixtureGames } from "../data/fixtures/games.ts";
import { buildMemo, parseMemos, resolveSceneIndex } from "../memo/memo.ts";
import { createInitialState, createReducer, type Action, type AppState } from "./app.ts";
import { deriveView } from "./view.ts";

const reduce = createReducer(fixtureGames);
const run = (state: AppState, ...actions: Action[]) => actions.reduce(reduce, state);

function start(): AppState {
  return createInitialState(fixtureGames);
}

describe("initial state", () => {
  it("starts on the opponent with the most games, the bot lane and the newest season", () => {
    const state = start();
    expect(state.opponentId).toBe("harbor-hawks");
    expect(state.lane).toBe("bot");
    expect(state.range).toEqual({ from: "26.18", to: "26.20" });
    expect(state.lanes.bot.slots).toEqual([
      { adc: "Ezreal", support: "Braum" },
      { adc: "Ezreal", support: "Karma" },
    ]);
  });

  it("shows all three lanes at once, each with its own numbers", () => {
    const view = deriveView(fixtureGames, start());
    expect(view.analyses.top.counts).toMatchObject({ involved: 1, judgeable: 3, matched: 4 });
    expect(view.analyses.mid.counts).toMatchObject({ involved: 2, judgeable: 2, matched: 3 });
    expect(view.analyses.bot.counts).toMatchObject({ involved: 2, judgeable: 3, matched: 3 });
  });
});

describe("lane and candidate changes", () => {
  it("changing the selected lane keeps the other two lane summaries", () => {
    const before = deriveView(fixtureGames, start());
    const after = deriveView(fixtureGames, run(start(), { type: "selectLane", lane: "top" }));
    expect(after.analyses.mid).toEqual(before.analyses.mid);
    expect(after.analyses.bot).toEqual(before.analyses.bot);
    expect(after.current.lane).toBe("top");
  });

  it("changing the support in the bot lane keeps the ADC and follows the changed candidate", () => {
    const state = run(start(), { type: "setCandidate", slot: 1, champion: "Lulu" });
    expect(state.lanes.bot.slots[1]).toEqual({ adc: "Ezreal", support: "Lulu" });
    expect(state.lanes.bot.active).toBe(1);
    const view = deriveView(fixtureGames, state);
    expect(view.current.scope).toBe("league");
    expect(view.current.counts.matched).toBe(0);
  });

  it("switching the active candidate changes the counts (2 of 3 and 2 of 2 in the default 10 minutes)", () => {
    const a = deriveView(fixtureGames, run(start(), { type: "setActive", slot: 0 }));
    const b = deriveView(fixtureGames, run(start(), { type: "setActive", slot: 1 }));
    expect([a.current.counts.involved, a.current.counts.judgeable]).toEqual([2, 3]);
    expect([b.current.counts.involved, b.current.counts.judgeable]).toEqual([2, 2]);
  });

  it("holding the support instead lets the ADC change", () => {
    const state = run(start(), { type: "setFixedPosition", position: "support" }, { type: "setCandidate", slot: 1, champion: "Jinx" });
    expect(state.lanes.bot.fixed).toBe("support");
    expect(state.lanes.bot.slots[1]?.adc).toBe("Jinx");
    expect(state.lanes.bot.slots[1]?.support).toBe(state.lanes.bot.slots[0]?.support);
  });

  it("a new opponent gets new starting candidates", () => {
    const state = run(start(), { type: "setOpponent", opponentId: "delta-drift" });
    expect(state.opponentId).toBe("delta-drift");
    expect(state.evidence).toEqual({ gameId: null, eventIndex: null });
  });

  it("keeps the patch range ordered", () => {
    const state = run(start(), { type: "setRange", moved: "from", patch: "26.20" }, { type: "setRange", moved: "to", patch: "25.23" });
    expect(state.range.from <= state.range.to).toBe(true);
  });
});

describe("jungler window", () => {
  const eight = (state: AppState) => run(state, { type: "setWindow", window: 480 });

  it("starts on the first 10 minutes", () => {
    expect(start().window).toBe(600);
  });

  it("updates the exact-matchup counts, the pressure and the evidence when switched, and back again", () => {
    const ten = deriveView(fixtureGames, run(start(), { type: "setActive", slot: 1 }));
    const eightView = deriveView(fixtureGames, eight(run(start(), { type: "setActive", slot: 1 })));
    // Ezreal + Karma: a visit at 9:20 counts in 10 minutes only.
    expect([ten.current.counts.involved, ten.current.counts.judgeable]).toEqual([2, 2]);
    expect([eightView.current.counts.involved, eightView.current.counts.judgeable]).toEqual([1, 2]);
    expect(ten.pressures.bot.team).toEqual({ involved: 4, judged: 7 });
    expect(eightView.pressures.bot.team).toEqual({ involved: 3, judged: 8 });
    expect(ten.pressures.top.team.involved).toBe(eightView.pressures.top.team.involved + 1);
    const back = deriveView(fixtureGames, run(eight(start()), { type: "setWindow", window: 600 }));
    expect(back.pressures).toEqual(deriveView(fixtureGames, start()).pressures);
  });

  it("separates 'not enough early data' from 'no fight' by the window", () => {
    // VG-007 is recorded only to 8:00: a real "no fight" for 8 minutes, a gap for 10.
    const top = (window: 480 | 600) =>
      deriveView(
        fixtureGames,
        run(
          start(),
          { type: "selectLane", lane: "top" },
          { type: "setCandidate", slot: 1, champion: "Rumble" },
          { type: "setWindow", window },
        ),
      );
    const find = (view: ReturnType<typeof top>) =>
      view.evidence.rows.find((row) => row.game.gameId === "VG-007")!.judgement;
    expect(find(top(480)).state).toBe("no_fight");
    expect(find(top(600))).toMatchObject({ state: "insufficient", reason: "coverage" });
  });

  it("never changes the 10:00 and 15:00 gold lead", () => {
    const ten = deriveView(fixtureGames, start());
    const eightView = deriveView(fixtureGames, eight(start()));
    for (const lane of ["top", "mid", "bot"] as const) {
      expect(eightView.analyses[lane].lead).toEqual(ten.analyses[lane].lead);
    }
  });

  it("falls back to the default game when the window changes the list", () => {
    const state = run(start(), { type: "selectGame", gameId: "VG-006" }, { type: "setWindow", window: 480 });
    expect(state.evidence).toEqual({ gameId: null, eventIndex: null });
  });

  it("restores the window of a memo, and treats an old memo without one as 8 minutes", () => {
    const base = start();
    const view = deriveView(fixtureGames, base);
    const memo = buildMemo({
      id: "m",
      now: new Date("2026-12-13T09:00:00Z"),
      text: "note",
      sourceKind: "fixture",
      opponent: { id: "harbor-hawks", name: "Harbor Hawks", league: "Harbor League" },
      range: base.range,
      window: 480,
      lane: "bot",
      ours: view.ours.bot,
      theirs: view.current.theirs!,
      fixed: "adc",
      row: view.evidence.row,
      scene: view.evidence.scene,
    });
    expect(run(start(), { type: "restoreMemo", memo }).window).toBe(480);
    const { window: _unused, ...old } = memo;
    expect(run(start(), { type: "restoreMemo", memo: old }).window).toBe(480);
    expect(parseMemos(JSON.stringify([old]))).toHaveLength(1);
    expect(parseMemos(JSON.stringify([{ ...old, window: 123 }]))).toHaveLength(0);
  });
});

describe("evidence selection", () => {
  it("opens the first jungler fight of the best game by default", () => {
    const view = deriveView(fixtureGames, start());
    expect(view.evidence.row?.game.gameId).toBe("VG-001");
    expect(view.evidence.scene?.event.t).toBe(222);
  });

  it("falls back to the first game when the selected game is not in the list any more", () => {
    const state = run(start(), { type: "selectGame", gameId: "VG-999" });
    const view = deriveView(fixtureGames, state);
    expect(view.evidence.row?.game.gameId).toBe("VG-001");
    expect(view.evidence.missing).toBe(true);
  });
});

describe("draft memo", () => {
  function referenceState(): AppState {
    // Ezreal + Lulu is a League reference; pick its 4:18 scene (event time 258).
    const withLulu = run(start(), { type: "setCandidate", slot: 1, champion: "Lulu" });
    const view = deriveView(fixtureGames, withLulu);
    const scene = view.evidence.scenes.find((s) => s.event.t === 258)!;
    return run(withLulu, { type: "selectScene", gameId: view.evidence.row!.game.gameId, eventIndex: scene.eventIndex });
  }

  function saveMemo(state: AppState) {
    const view = deriveView(fixtureGames, state);
    return buildMemo({
      id: "memo-1",
      now: new Date("2026-12-13T09:00:00Z"),
      text: "  Dive the first back.  ",
      sourceKind: "fixture",
      opponent: { id: "harbor-hawks", name: "Harbor Hawks", league: "Harbor League" },
      range: state.range,
      window: state.window,
      lane: state.lane,
      ours: view.ours.bot,
      theirs: view.current.theirs!,
      fixed: state.lanes.bot.fixed ?? null,
      row: view.evidence.row,
      scene: view.evidence.scene,
    });
  }

  it("stores opponent, lane, both champion sets, game and time", () => {
    const memo = saveMemo(referenceState());
    expect(memo).toMatchObject({
      text: "Dive the first back.",
      lane: "bot",
      opponent: { id: "harbor-hawks", name: "Harbor Hawks" },
      ours: { adc: "Ezreal", support: "Lulu" },
      theirs: { adc: "Lucian", support: "Nami" },
      evidence: {
        gameId: "VG-011",
        time: 258,
        scope: "league",
        blueTeam: "Delta Drift",
        redTeam: "Lantern Club",
        patch: "26.19",
      },
    });
  });

  it("reopens the original game and time after the candidates changed", () => {
    const memo = saveMemo(referenceState());
    // The coach moves on: another candidate, another lane.
    let state = run(referenceState(), { type: "setCandidate", slot: 1, champion: "Karma" }, { type: "selectLane", lane: "top" });
    expect(deriveView(fixtureGames, state).evidence.row?.game.gameId).not.toBe("VG-011");

    state = run(state, { type: "restoreMemo", memo });
    const view = deriveView(fixtureGames, state);
    expect(state.lane).toBe("bot");
    expect(state.lanes.bot.slots[state.lanes.bot.active]).toEqual({ adc: "Ezreal", support: "Lulu" });
    expect(view.current.scope).toBe("league");
    expect(view.evidence.row?.game.gameId).toBe("VG-011");
    expect(view.evidence.scene?.event.t).toBe(258);
    expect(view.evidence.missing).toBe(false);
  });

  it("reopens a League reference memo with its game, time, source, patch range, window and both champion sets", () => {
    // Saved on a narrower patch range and the 8-minute window, from a League reference game of another league's teams.
    const narrow = run(
      start(),
      { type: "setRange", moved: "from", patch: "26.19" },
      { type: "setWindow", window: 480 },
      { type: "setCandidate", slot: 1, champion: "Lulu" },
    );
    const view = deriveView(fixtureGames, narrow);
    const scene = view.evidence.scenes.find((s) => s.event.t === 258)!;
    const saved = run(narrow, { type: "selectScene", gameId: view.evidence.row!.game.gameId, eventIndex: scene.eventIndex });
    const memo = saveMemo(saved);
    expect(memo).toMatchObject({
      range: { from: "26.19", to: "26.20" },
      window: 480,
      ours: { adc: "Ezreal", support: "Lulu" },
      theirs: { adc: "Lucian", support: "Nami" },
      evidence: {
        gameId: "VG-011",
        time: 258,
        scope: "league",
        league: "Harbor League",
        blueTeam: "Delta Drift",
        redTeam: "Lantern Club",
        patch: "26.19",
        gameNumber: 1,
      },
    });
    const untouched = structuredClone(memo);

    // The coach moves on to another opponent, range, window and lane, then reopens the memo.
    const elsewhere = run(
      start(),
      { type: "setOpponent", opponentId: "delta-drift" },
      { type: "setWindow", window: 600 },
      { type: "selectLane", lane: "top" },
    );
    expect(elsewhere.range).not.toEqual(memo.range);
    const restored = run(elsewhere, { type: "restoreMemo", memo });
    const after = deriveView(fixtureGames, restored);

    expect(restored.opponentId).toBe("harbor-hawks");
    expect(restored.range).toEqual({ from: "26.19", to: "26.20" });
    expect(restored.window).toBe(480);
    expect(restored.lane).toBe("bot");
    expect(restored.lanes.bot.slots[restored.lanes.bot.active]).toEqual({ adc: "Ezreal", support: "Lulu" });
    expect(after.evidence.row?.scope).toBe("league");
    expect(after.evidence.row?.game.gameId).toBe("VG-011");
    expect(after.evidence.scene?.event.t).toBe(258);
    expect(after.current.counts.matched).toBe(0);
    // Reopening never edits the memo: not its text, not its evidence.
    expect(memo).toEqual(untouched);
    expect(parseMemos(JSON.stringify([memo]))).toEqual([untouched]);
  });

  it("restores into the other candidate when the memo's set is already one of the two", () => {
    const base = run(start(), { type: "setActive", slot: 1 });
    const memo = saveMemo(base);
    const state = run(base, { type: "setActive", slot: 0 }, { type: "restoreMemo", memo });
    expect(state.lanes.bot.active).toBe(1);
    expect(state.lanes.bot.slots[1]).toEqual({ adc: "Ezreal", support: "Karma" });
  });

  it("finds the scene again by clock time when the event order changed", () => {
    const memo = saveMemo(referenceState());
    const game = fixtureGames.find((g) => g.gameId === "VG-011")!;
    const shuffled = { ...game, earlyEvents: [...game.earlyEvents].reverse() };
    const index = resolveSceneIndex(shuffled, "bot", memo.evidence!);
    expect(shuffled.earlyEvents[index!]?.t).toBe(258);
  });

  it("reopening a memo of another opponent brings that opponent back with fresh candidates in the other lanes", () => {
    const memo = saveMemo(referenceState());
    const elsewhere = run(start(), { type: "setOpponent", opponentId: "delta-drift" }, { type: "selectLane", lane: "mid" });
    const state = run(elsewhere, { type: "restoreMemo", memo });
    expect(state.opponentId).toBe("harbor-hawks");
    expect(state.lane).toBe("bot");
    expect(state.lanes.top.slots).toEqual(start().lanes.top.slots);
    expect(deriveView(fixtureGames, state).evidence.row?.game.gameId).toBe("VG-011");
  });

  it("round-trips through storage text and drops damaged entries", () => {
    const memo = saveMemo(referenceState());
    const raw = JSON.stringify([memo, { id: "broken" }, "text", null]);
    expect(parseMemos(raw)).toEqual([memo]);
    expect(parseMemos("{ not json")).toEqual([]);
    expect(parseMemos(null)).toEqual([]);
  });
});
