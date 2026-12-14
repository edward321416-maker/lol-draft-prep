import { describe, expect, it } from "vitest";
import {
  PRO_TURNS,
  PRO_TURN_COUNT,
  applyAction,
  assignPosition,
  bansOf,
  changeOrder,
  changeSide,
  createProDraft,
  firstPickTeam,
  isComplete,
  laneOfDraft,
  nextTurn,
  picksOf,
  refusalFor,
  sideOfTeam,
  teamOfTurn,
  undoAction,
  usageOf,
  type ProDraft,
  type ProSetup,
  type ProTeam,
} from "./proDraft.ts";

const CHAMPIONS = [
  "Aatrox", "Ahri", "Azir", "Braum", "Camille", "Ezreal", "Fiora", "Gnar", "Hecarim", "Jayce",
  "Jinx", "Kai'Sa", "Karma", "Lucian", "Lulu", "Nami", "Ornn", "Renekton", "Rumble", "Syndra",
];

const SETUPS: ProSetup[] = [
  { oursSide: "blue", oursOrder: "first" },
  { oursSide: "blue", oursOrder: "second" },
  { oursSide: "red", oursOrder: "first" },
  { oursSide: "red", oursOrder: "second" },
];

/** Plays every turn with the next champion of the list and returns the finished draft. */
function playAll(setup: ProSetup): ProDraft {
  let draft = createProDraft(setup);
  for (const champion of CHAMPIONS) {
    const result = applyAction(draft, champion, null);
    if (!result.ok) throw new Error(`refused ${champion}: ${result.reason.kind}`);
    draft = result.draft;
  }
  return draft;
}

describe("the twenty turns", () => {
  it("are 1st bans F S F S F S, 1st picks F S S F F S, 2nd bans S F S F, 2nd picks S F F S", () => {
    expect(PRO_TURN_COUNT).toBe(20);
    const letters = (phase: string) => PRO_TURNS.filter((turn) => turn.phase === phase).map((turn) => turn.who).join("");
    expect(letters("ban1")).toBe("FSFSFS");
    expect(letters("pick1")).toBe("FSSFFS");
    expect(letters("ban2")).toBe("SFSF");
    expect(letters("pick2")).toBe("SFFS");
    expect(PRO_TURNS.map((turn) => turn.kind).join(",")).toBe(
      ["ban", "ban", "ban", "ban", "ban", "ban", "pick", "pick", "pick", "pick", "pick", "pick", "ban", "ban", "ban", "ban", "pick", "pick", "pick", "pick"].join(","),
    );
  });

  it("give each team five bans and five picks, and the first-pick team overall picks 1, 4, 5, 8 and 9", () => {
    for (const kind of ["ban", "pick"] as const) {
      for (const who of ["F", "S"] as const) {
        expect(PRO_TURNS.filter((turn) => turn.kind === kind && turn.who === who)).toHaveLength(5);
      }
    }
    const pickNumbers = (who: "F" | "S") => PRO_TURNS.filter((turn) => turn.kind === "pick" && turn.who === who).map((turn) => turn.number);
    expect(pickNumbers("F")).toEqual([1, 4, 5, 8, 9]);
    expect(pickNumbers("S")).toEqual([2, 3, 6, 7, 10]);
  });

  it("number the bans and picks 1..10 and each team's own 1..5", () => {
    expect(PRO_TURNS.filter((turn) => turn.kind === "ban").map((turn) => turn.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(PRO_TURNS.filter((turn) => turn.kind === "pick").map((turn) => turn.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    for (const who of ["F", "S"] as const) {
      expect(PRO_TURNS.filter((turn) => turn.kind === "pick" && turn.who === who).map((turn) => turn.teamNumber)).toEqual([1, 2, 3, 4, 5]);
    }
  });

  it("say when a team acts twice in a row inside a phase", () => {
    const picks = PRO_TURNS.filter((turn) => turn.phase === "pick1");
    expect(picks.map((turn) => `${turn.who}${turn.runIndex}/${turn.runLength}`)).toEqual(["F1/1", "S1/2", "S2/2", "F1/2", "F2/2", "S1/1"]);
    const second = PRO_TURNS.filter((turn) => turn.phase === "pick2");
    expect(second.map((turn) => `${turn.who}${turn.runIndex}/${turn.runLength}`)).toEqual(["S1/1", "F1/2", "F2/2", "S1/1"]);
    // Bans alternate: nobody bans twice in a row.
    expect(PRO_TURNS.filter((turn) => turn.kind === "ban").every((turn) => turn.runLength === 1)).toBe(true);
  });
});

describe("side and draft order are independent", () => {
  it.each(SETUPS)("with our team on %j", (setup) => {
    const draft = createProDraft(setup);
    expect(sideOfTeam(setup, "ours")).toBe(setup.oursSide);
    expect(sideOfTeam(setup, "theirs")).toBe(setup.oursSide === "blue" ? "red" : "blue");
    expect(firstPickTeam(setup)).toBe(setup.oursOrder === "first" ? "ours" : "theirs");
    // Whoever picks first acts in the first turn, whatever side it is on.
    expect(teamOfTurn(setup, PRO_TURNS[0]!)).toBe(firstPickTeam(setup));
    expect(teamOfTurn(setup, PRO_TURNS[1]!)).not.toBe(firstPickTeam(setup));
    expect(nextTurn(draft)?.index).toBe(0);
  });

  it("plays the same twenty turns by the same teams for both sides when the draft order is the same", () => {
    const blue = PRO_TURNS.map((turn) => teamOfTurn({ oursSide: "blue", oursOrder: "second" }, turn));
    const red = PRO_TURNS.map((turn) => teamOfTurn({ oursSide: "red", oursOrder: "second" }, turn));
    expect(red).toEqual(blue);
  });

  it.each(SETUPS)("finishes with five bans and five picks for each team, %j", (setup) => {
    const draft = playAll(setup);
    expect(isComplete(draft)).toBe(true);
    expect(draft.actions).toHaveLength(20);
    for (const team of ["ours", "theirs"] as ProTeam[]) {
      expect(bansOf(draft, team)).toHaveLength(5);
      expect(picksOf(draft, team)).toHaveLength(5);
    }
    // The first-pick team's picks carry the overall numbers 1, 4, 5, 8, 9.
    const first = firstPickTeam(setup);
    expect(picksOf(draft, first).map((pick) => pick.number)).toEqual([1, 4, 5, 8, 9]);
    expect(nextTurn(draft)).toBeNull();
  });

  it("lets the side change at any time and keeps what was played", () => {
    const first = applyAction(createProDraft({ oursSide: "blue", oursOrder: "second" }), "Ahri", null);
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    const flipped = changeSide(first.draft, "red");
    expect(flipped.actions).toEqual(first.draft.actions);
    expect(sideOfTeam(flipped.setup, "ours")).toBe("red");
    expect(teamOfTurn(flipped.setup, PRO_TURNS[0]!)).toBe("theirs");
  });

  it("starts over when the draft order changes, because who acts in every turn changes with it", () => {
    const first = applyAction(createProDraft({ oursSide: "blue", oursOrder: "first" }), "Ahri", null);
    if (!first.ok) throw new Error("refused");
    const changed = changeOrder(first.draft, "second");
    expect(changed.actions).toEqual([]);
    expect(changed.setup).toEqual({ oursSide: "blue", oursOrder: "second" });
    // Choosing the order it already has changes nothing.
    expect(changeOrder(first.draft, "first")).toBe(first.draft);
  });
});

describe("what is refused, and why", () => {
  const start = () => createProDraft({ oursSide: "blue", oursOrder: "first" });

  it("never lets a champion be banned or picked twice, by either team", () => {
    const one = applyAction(start(), "Ahri", null);
    if (!one.ok) throw new Error("refused");
    const again = applyAction(one.draft, "Ahri", null);
    expect(again).toEqual({ ok: false, reason: { kind: "taken", champion: "Ahri", use: { turn: 0, team: "ours", kind: "ban" } } });
    expect(refusalFor(one.draft, "Ahri")).toEqual({ kind: "taken", champion: "Ahri", use: { turn: 0, team: "ours", kind: "ban" } });
    expect(usageOf(one.draft, "Ahri")).toEqual({ turn: 0, team: "ours", kind: "ban" });
    expect(usageOf(one.draft, "Azir")).toBeNull();
  });

  it("refuses a pick of a champion the other team banned", () => {
    let draft = start();
    for (const champion of ["Ahri", "Azir", "Braum", "Camille", "Ezreal", "Fiora"]) {
      const result = applyAction(draft, champion, null);
      if (!result.ok) throw new Error("refused");
      draft = result.draft;
    }
    expect(nextTurn(draft)?.kind).toBe("pick");
    const refused = applyAction(draft, "Azir", "mid");
    expect(refused.ok).toBe(false);
    if (!refused.ok) expect(refused.reason.kind).toBe("taken");
  });

  it("refuses an action addressed to a turn that is not the one to play, and changes nothing", () => {
    const draft = start();
    expect(applyAction(draft, "Ahri", null, 3)).toEqual({ ok: false, reason: { kind: "notThisTurn", asked: 3, expected: 0 } });
    expect(draft.actions).toEqual([]);
    const ok = applyAction(draft, "Ahri", null, 0);
    expect(ok.ok).toBe(true);
  });

  it("gives a ban no lane position", () => {
    expect(applyAction(start(), "Ahri", "mid")).toEqual({ ok: false, reason: { kind: "banHasNoPosition" } });
  });

  it("refuses everything after the twentieth turn", () => {
    const done = playAll({ oursSide: "blue", oursOrder: "first" });
    expect(applyAction(done, "Zed", null)).toEqual({ ok: false, reason: { kind: "complete" } });
    expect(refusalFor(done, "Zed")).toEqual({ kind: "complete" });
  });
});

describe("undo", () => {
  it("takes back the last turn and makes it playable again, one at a time", () => {
    const done = playAll({ oursSide: "red", oursOrder: "second" });
    const back = undoAction(done);
    expect(back.actions).toHaveLength(19);
    expect(isComplete(back)).toBe(false);
    expect(nextTurn(back)?.index).toBe(19);
    // The champion of the taken-back turn can be chosen again, by the same turn.
    const last = done.actions[19]!.champion;
    expect(refusalFor(back, last)).toBeNull();
    expect(undoAction(createProDraft({ oursSide: "blue", oursOrder: "first" })).actions).toEqual([]);
  });
});

describe("lane assignment is apart from the pick number", () => {
  it("keeps a pick's number when its lane is assigned or changed", () => {
    const done = playAll({ oursSide: "blue", oursOrder: "first" });
    const picks = picksOf(done, "ours");
    expect(picks.map((pick) => pick.position)).toEqual([null, null, null, null, null]);
    const assigned = assignPosition(done, picks[0]!.turn, "adc");
    if (!assigned.ok) throw new Error("refused");
    const after = picksOf(assigned.draft, "ours");
    expect(after[0]).toMatchObject({ number: 1, position: "adc" });
    expect(after.map((pick) => pick.number)).toEqual([1, 4, 5, 8, 9]);
  });

  it("refuses a lane position that another pick of the same team holds, but not the other team's", () => {
    const done = playAll({ oursSide: "blue", oursOrder: "first" });
    const ours = picksOf(done, "ours");
    const theirs = picksOf(done, "theirs");
    const first = assignPosition(done, ours[0]!.turn, "mid");
    if (!first.ok) throw new Error("refused");
    expect(assignPosition(first.draft, ours[1]!.turn, "mid")).toEqual({ ok: false, reason: { kind: "positionTaken", position: "mid", champion: ours[0]!.champion } });
    expect(assignPosition(first.draft, theirs[0]!.turn, "mid").ok).toBe(true);
    // Freeing the lane lets another pick take it.
    const freed = assignPosition(first.draft, ours[0]!.turn, null);
    if (!freed.ok) throw new Error("refused");
    expect(assignPosition(freed.draft, ours[1]!.turn, "mid").ok).toBe(true);
    // Assigning the same lane to the pick that already holds it is fine.
    expect(assignPosition(first.draft, ours[0]!.turn, "mid").ok).toBe(true);
  });

  it("refuses a pick on a lane position the team already holds while the draft is still going", () => {
    let draft = createProDraft({ oursSide: "blue", oursOrder: "first" });
    for (const champion of CHAMPIONS.slice(0, 6)) {
      const result = applyAction(draft, champion, null);
      if (!result.ok) throw new Error("refused");
      draft = result.draft;
    }
    const first = applyAction(draft, "Lulu", "support"); // turn 6: our first pick
    if (!first.ok) throw new Error("refused");
    const second = applyAction(first.draft, "Nami", "support"); // turn 7: their first pick, a different team
    expect(second.ok).toBe(true);
    if (!second.ok) return;
    const third = applyAction(second.draft, "Karma", "support"); // turn 8: their second pick: their support is taken
    expect(third).toEqual({ ok: false, reason: { kind: "positionTaken", position: "support", champion: "Nami" } });
  });

  it("builds a lane from the assigned picks of both teams and says what is missing", () => {
    const done = playAll({ oursSide: "blue", oursOrder: "first" });
    const ours = picksOf(done, "ours");
    const theirs = picksOf(done, "theirs");
    let draft = done;
    const assign = (turn: number, position: "top" | "adc" | "support") => {
      const result = assignPosition(draft, turn, position);
      if (!result.ok) throw new Error("refused");
      draft = result.draft;
    };
    assign(ours[0]!.turn, "top");
    expect(laneOfDraft(draft, "top")).toMatchObject({ ours: { top: ours[0]!.champion }, theirs: {}, missing: [{ team: "theirs", position: "top" }] });
    assign(theirs[0]!.turn, "top");
    const top = laneOfDraft(draft, "top");
    expect(top.missing).toEqual([]);
    expect(top.theirs).toEqual({ top: theirs[0]!.champion });
    assign(ours[1]!.turn, "adc");
    const bot = laneOfDraft(draft, "bot");
    expect(bot.ours).toEqual({ adc: ours[1]!.champion });
    expect(bot.missing).toEqual([
      { team: "ours", position: "support" },
      { team: "theirs", position: "adc" },
      { team: "theirs", position: "support" },
    ]);
  });
});
