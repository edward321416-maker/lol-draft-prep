import { OFFLINE_DEMO } from "../demo.ts";
import { parseMemos, type DraftMemo } from "./memo.ts";

/** The offline demo uses its own key, so it never reads, overwrites or deletes the memos the app itself saved. */
export const MEMO_STORAGE_KEY = OFFLINE_DEMO ? "cloud9-draft-prep.demo.memos.v1" : "cloud9-draft-prep.memos.v1";

/**
 * Memos live in this browser's localStorage. When storage is blocked (private window, policy, or an iframe with
 * `sandbox` and no `allow-same-origin`), the page keeps them in memory and tells the coach they last only while the page is open.
 */
export interface MemoStorage {
  /** False when the browser will not even open storage here, so the coach can be told before anything is saved. */
  available(): boolean;
  load(): DraftMemo[];
  /** Returns false when the browser refused the write. */
  save(memos: readonly DraftMemo[]): boolean;
}

export function createBrowserMemoStorage(): MemoStorage {
  return {
    available() {
      try {
        // Reading is enough to find out: a sandboxed frame throws on the property itself. Nothing is written.
        window.localStorage.getItem(MEMO_STORAGE_KEY);
        return true;
      } catch {
        return false;
      }
    },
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
