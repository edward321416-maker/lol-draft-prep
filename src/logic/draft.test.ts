import { describe, expect, it } from "vitest";
import {
  MAX_BANS,
  addBan,
  clearPick,
  confirmPick,
  createDraft,
  exclusionFor,
  laneOfPosition,
  pickConflicts,
  removeBan,
  slotForLane,
  undo,
  type PickMap,
} from "./draft.ts";

const theirs: PickMap = { top: "Gnar", jungle: "Vi", mid: "Taliyah", adc: "Lucian", support: "Nami" };
const fresh = () => createDraft("support");

describe("slots and lanes", () => {
  it("maps a slot to its lane, and the jungle to none", () => {
    expect(laneOfPosition("top")).toBe("top");
    expect(laneOfPosition("mid")).toBe("mid");
    expect(laneOfPosition("adc")).toBe("bot");
    expect(laneOfPosition("support")).toBe("bot");
    expect(laneOfPosition("jungle")).toBeNull();
  });

  it("reviews the bot lane in the position that is not held", () => {
    expect(slotForLane("bot", "adc")).toBe("support");
    expect(slotForLane("bot", "support")).toBe("adc");
    expect(slotForLane("bot", undefined)).toBe("adc");
    expect(slotForLane("top", undefined)).toBe("top");
  });
});

describe("who can be chosen, and why not", () => {
  const pick = { mode: "pick", slot: "support" } as const;

  it("lets a free champion be chosen", () => {
    expect(exclusionFor("Braum", fresh(), theirs, pick)).toBeNull();
  });

  it("refuses what the opponent plays, naming the position", () => {
    expect(exclusionFor("Nami", fresh(), theirs, pick)).toEqual({ kind: "theirPick", position: "support" });
    expect(exclusionFor("Vi", fresh(), theirs, pick)).toEqual({ kind: "theirPick", position: "jungle" });
  });

  it("refuses what is already ours in another slot, but not the slot's own confirmed pick", () => {
    const draft = confirmPick(fresh(), "adc", "Ezreal", theirs);
    expect(exclusionFor("Ezreal", draft, theirs, pick)).toEqual({ kind: "ourPick", position: "adc" });
    const withSupport = confirmPick(draft, "support", "Braum", theirs);
    expect(exclusionFor("Braum", withSupport, theirs, pick)).toBeNull();
  });

  it("refuses a banned champion, whichever team banned it", () => {
    let draft = addBan(fresh(), "ours", "Lulu", theirs);
    draft = addBan(draft, "theirs", "Karma", theirs);
    expect(exclusionFor("Lulu", draft, theirs, pick)).toEqual({ kind: "ban", team: "ours" });
    expect(exclusionFor("Karma", draft, theirs, pick)).toEqual({ kind: "ban", team: "theirs" });
  });

  it("refuses the other candidate of the slot", () => {
    expect(exclusionFor("Lulu", fresh(), theirs, { ...pick, otherCandidate: { slot: 1, champion: "Lulu" } })).toEqual({
      kind: "otherCandidate",
      slot: 1,
    });
  });

  it("bans only champions that are free, once, and while the team has a free ban", () => {
    const ban = { mode: "banOurs" } as const;
    expect(exclusionFor("Nami", fresh(), theirs, ban)).toEqual({ kind: "theirPick", position: "support" });
    const picked = confirmPick(fresh(), "support", "Braum", theirs);
    expect(exclusionFor("Braum", picked, theirs, ban)).toEqual({ kind: "ourPick", position: "support" });
    const banned = addBan(fresh(), "theirs", "Karma", theirs);
    expect(exclusionFor("Karma", banned, theirs, ban)).toEqual({ kind: "ban", team: "theirs" });
    let full = fresh();
    for (const name of ["A1", "A2", "A3", "A4", "A5"]) full = addBan(full, "ours", name, theirs);
    expect(full.bans.ours).toHaveLength(MAX_BANS);
    expect(exclusionFor("A6", full, theirs, ban)).toEqual({ kind: "banFull", team: "ours" });
    expect(exclusionFor("A6", full, theirs, { mode: "banTheirs" })).toBeNull();
  });
});

describe("confirming, releasing and banning", () => {
  it("confirms a pick in a slot and remembers the order picks were confirmed in", () => {
    let draft = confirmPick(fresh(), "adc", "Ezreal", theirs);
    draft = confirmPick(draft, "mid", "Ahri", theirs);
    draft = confirmPick(draft, "support", "Braum", theirs);
    expect(draft.picks).toEqual({ adc: "Ezreal", mid: "Ahri", support: "Braum" });
    expect(draft.order).toEqual(["adc", "mid", "support"]);
  });

  it("replaces what was confirmed in a slot and moves it to the end of the order", () => {
    let draft = confirmPick(fresh(), "adc", "Ezreal", theirs);
    draft = confirmPick(draft, "support", "Braum", theirs);
    draft = confirmPick(draft, "adc", "Jinx", theirs);
    expect(draft.picks).toEqual({ adc: "Jinx", support: "Braum" });
    expect(draft.order).toEqual(["support", "adc"]);
  });

  it("returns the very same draft when a pick is refused, so a refused click changes nothing", () => {
    const draft = addBan(fresh(), "ours", "Lulu", theirs);
    expect(confirmPick(draft, "support", "Lulu", theirs)).toBe(draft);
    expect(confirmPick(draft, "support", "Nami", theirs)).toBe(draft);
    expect(addBan(draft, "theirs", "Lulu", theirs)).toBe(draft);
  });

  it("does not record a history step for confirming the pick that is already there", () => {
    const draft = confirmPick(fresh(), "support", "Braum", theirs);
    expect(confirmPick(draft, "support", "Braum", theirs)).toBe(draft);
  });

  it("releases a confirmed pick", () => {
    const draft = clearPick(confirmPick(fresh(), "support", "Braum", theirs), "support");
    expect(draft.picks).toEqual({});
    expect(draft.order).toEqual([]);
    expect(clearPick(draft, "support")).toBe(draft);
  });

  it("adds and removes bans", () => {
    let draft = addBan(fresh(), "ours", "Lulu", theirs);
    draft = addBan(draft, "ours", "Karma", theirs);
    expect(draft.bans.ours).toEqual(["Lulu", "Karma"]);
    draft = removeBan(draft, "ours", "Lulu");
    expect(draft.bans.ours).toEqual(["Karma"]);
    expect(removeBan(draft, "ours", "Lulu")).toBe(draft);
  });
});

describe("undo", () => {
  it("takes back the last pick, then the one before it, and stops when there is nothing left", () => {
    let draft = confirmPick(fresh(), "adc", "Ezreal", theirs);
    draft = confirmPick(draft, "support", "Braum", theirs);
    draft = addBan(draft, "theirs", "Lulu", theirs);
    draft = undo(draft);
    expect(draft.bans.theirs).toEqual([]);
    expect(draft.picks).toEqual({ adc: "Ezreal", support: "Braum" });
    draft = undo(draft);
    expect(draft.picks).toEqual({ adc: "Ezreal" });
    draft = undo(draft);
    expect(draft.picks).toEqual({});
    expect(draft.order).toEqual([]);
    expect(undo(draft)).toBe(draft);
  });

  it("brings back a released pick and a removed ban", () => {
    let draft = confirmPick(fresh(), "support", "Braum", theirs);
    draft = clearPick(draft, "support");
    expect(undo(draft).picks).toEqual({ support: "Braum" });
    let banned = addBan(fresh(), "ours", "Lulu", theirs);
    banned = removeBan(banned, "ours", "Lulu");
    expect(undo(banned).bans.ours).toEqual(["Lulu"]);
  });

  it("does not touch the slot under review, the filter or the jungle preview", () => {
    let draft = confirmPick(fresh(), "support", "Braum", theirs);
    draft = { ...draft, slot: "top", junglePreview: "Maokai", filter: { mode: "banOurs", query: "ka", showExcluded: true, banPosition: "mid" } };
    const undone = undo(draft);
    expect(undone.slot).toBe("top");
    expect(undone.junglePreview).toBe("Maokai");
    expect(undone.filter).toEqual({ mode: "banOurs", query: "ka", showExcluded: true, banPosition: "mid" });
  });

  it("never changes the draft it was given", () => {
    const draft = confirmPick(fresh(), "support", "Braum", theirs);
    const copy = structuredClone(draft);
    undo(draft);
    addBan(draft, "ours", "Karma", theirs);
    confirmPick(draft, "adc", "Ezreal", theirs);
    expect(draft).toEqual(copy);
  });
});

describe("conflicts with the opponent's picks", () => {
  it("finds our picks that the opponent now plays", () => {
    const draft = confirmPick(fresh(), "support", "Braum", theirs);
    expect(pickConflicts(draft, theirs)).toEqual([]);
    expect(pickConflicts(draft, { ...theirs, top: "Braum" })).toEqual(["support"]);
  });
});
