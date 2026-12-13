import { parseMemos, type DraftMemo } from "./memo.ts";

export const MEMO_STORAGE_KEY = "cloud9-draft-prep.memos.v1";

/**
 * Memos live in this browser's localStorage. When storage is blocked (private window, policy),
 * the page keeps them in memory and tells the coach they last only while the page is open.
 */
export interface MemoStorage {
  load(): DraftMemo[];
  /** Returns false when the browser refused the write. */
  save(memos: readonly DraftMemo[]): boolean;
}

export function createBrowserMemoStorage(): MemoStorage {
  return {
    load() {
      try {
        return parseMemos(window.localStorage.getItem(MEMO_STORAGE_KEY));
      } catch {
        return [];
      }
    },
    save(memos) {
      try {
        window.localStorage.setItem(MEMO_STORAGE_KEY, JSON.stringify(memos));
        return true;
      } catch {
        return false;
      }
    },
  };
}
