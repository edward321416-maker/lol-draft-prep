import { afterEach, describe, expect, it, vi } from "vitest";
import type { DraftMemo } from "./memo.ts";
import { createBrowserMemoStorage, MEMO_STORAGE_KEY } from "./storage.ts";

const memo: DraftMemo = {
  id: "memo-1",
  savedAt: "2026-12-13T09:00:00.000Z",
  sourceKind: "fixture",
  text: "Lulu peels the first dive.",
  opponent: { id: "harbor-hawks", name: "Harbor Hawks", league: "Harbor League" },
  range: { from: "26.18", to: "26.20" },
  window: 600,
  lane: "bot",
  ours: { adc: "Ezreal", support: "Lulu" },
  theirs: { adc: "Lucian", support: "Nami" },
  fixed: "adc",
  evidence: null,
};

/** A window whose localStorage behaves like the one handed to the code. */
function stubWindow(localStorage: () => Storage) {
  vi.stubGlobal("window", {
    get localStorage() {
      return localStorage();
    },
  });
}

function openStorage() {
  const data = new Map<string, string>();
  const calls = { set: 0 };
  const storage = {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      calls.set += 1;
      data.set(key, value);
    },
  } as unknown as Storage;
  return { data, calls, storage };
}

afterEach(() => vi.unstubAllGlobals());

describe("browser memo storage", () => {
  it("is available, saves and loads when the browser opens storage", () => {
    const { storage, data } = openStorage();
    stubWindow(() => storage);
    const memos = createBrowserMemoStorage();
    expect(memos.available()).toBe(true);
    expect(memos.load()).toEqual([]);
    expect(memos.save([memo])).toBe(true);
    expect(JSON.parse(data.get(MEMO_STORAGE_KEY)!)).toEqual([memo]);
    expect(memos.load()).toEqual([memo]);
  });

  it("checking availability never writes anything", () => {
    const { storage, calls } = openStorage();
    stubWindow(() => storage);
    createBrowserMemoStorage().available();
    expect(calls.set).toBe(0);
  });

  it("is not available in a sandboxed frame, where reading window.localStorage throws, and then loads nothing and refuses to save", () => {
    stubWindow(() => {
      throw new DOMException("The document is sandboxed and lacks the 'allow-same-origin' flag.", "SecurityError");
    });
    const memos = createBrowserMemoStorage();
    expect(memos.available()).toBe(false);
    expect(memos.load()).toEqual([]);
    expect(memos.save([memo])).toBe(false);
  });

  it("is available but reports a refused write when the browser will not store (quota, policy)", () => {
    const { storage, data } = openStorage();
    storage.setItem = () => {
      throw new DOMException("The quota has been exceeded.", "QuotaExceededError");
    };
    stubWindow(() => storage);
    const memos = createBrowserMemoStorage();
    expect(memos.available()).toBe(true);
    expect(memos.save([memo])).toBe(false);
    expect(data.size).toBe(0);
  });

  it("keeps reading memos saved before this change: no new field is required", () => {
    const { storage, data } = openStorage();
    const { window: _window, ...old } = memo;
    data.set(MEMO_STORAGE_KEY, JSON.stringify([old]));
    stubWindow(() => storage);
    expect(createBrowserMemoStorage().load()).toEqual([old]);
  });
});
