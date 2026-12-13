import { OFFLINE_DEMO } from "../demo.ts";
import type { GameRecord } from "../model/game-record.ts";
import { fixtureGames } from "./fixtures/games.ts";

export type SourceKind = "fixture" | "local";

/** Where game records come from. The screen only ever talks to this interface. */
export interface GameSource {
  readonly kind: SourceKind;
  /** True when the games are invented (the fixture source). The masthead says so. */
  readonly virtual: boolean;
  /** Local source only: how many records were loaded and how many were left out as invalid. */
  readonly counts?: { games: number; skipped: number };
  loadGames(): Promise<GameRecord[]>;
}

/** Virtual games committed in this repository. */
export function createFixtureSource(games: readonly GameRecord[] = fixtureGames): GameSource {
  return {
    kind: "fixture",
    virtual: true,
    loadGames: () => Promise.resolve([...games]),
  };
}

type Fetch = (input: string) => Promise<Pick<Response, "ok" | "status" | "json">>;

/** Reads derived records through the dev-server endpoint (see server/vitePlugin.ts). */
export function createLocalSource(count: number, skipped: number, fetchJson: Fetch = fetch): GameSource {
  return {
    kind: "local",
    virtual: false,
    counts: { games: count, skipped },
    async loadGames() {
      const response = await fetchJson("/api/games");
      if (!response.ok) throw new Error(`Local data endpoint answered ${response.status}`);
      const body = (await response.json()) as { games?: GameRecord[] };
      return body.games ?? [];
    },
  };
}

/**
 * The local source when the server was started with DRAFT_PREP_DATA_DIR, otherwise the fixtures.
 * A static build (no endpoint) also lands on the fixtures.
 */
export async function chooseSource(fetchJson: Fetch = fetch): Promise<GameSource> {
  // The offline demo holds its games itself and never asks a server.
  if (OFFLINE_DEMO) return createFixtureSource();
  try {
    const response = await fetchJson("/api/source");
    if (response.ok) {
      const body = (await response.json()) as { kind?: string; games?: number; skipped?: number };
      if (body.kind === "local") return createLocalSource(body.games ?? 0, body.skipped ?? 0, fetchJson);
    }
  } catch {
    // No endpoint: use the fixtures.
  }
  return createFixtureSource();
}
