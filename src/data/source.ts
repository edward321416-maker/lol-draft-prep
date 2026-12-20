import { OFFLINE_DEMO } from "../demo.ts";
import type { GameRecord } from "../model/game-record.ts";
import { parseCoverage, type Coverage } from "./coverage.ts";
import { fixtureGames } from "./fixtures/games.ts";
import { parseProvider } from "./provider.ts";

declare const __STATIC_DATA__: boolean | undefined;

/**
 * True only in the static real-data site (`npm run build:site`). There the two answers of the dev-server endpoint are
 * plain files next to the page (api/source.json and api/games.json, under the site's base path).
 */
const STATIC_DATA: boolean = typeof __STATIC_DATA__ !== "undefined" && __STATIC_DATA__;

/** Where an answer of the data endpoint lives: the dev-server route, or the file of the static site. */
export function dataUrl(name: "source" | "games"): string {
  return STATIC_DATA ? `${import.meta.env.BASE_URL}api/${name}.json` : `/api/${name}`;
}

export type SourceKind = "fixture" | "local";

/** Where game records come from. The screen only ever talks to this interface. */
export interface GameSource {
  readonly kind: SourceKind;
  /** True when the games are invented (the fixture source). The masthead says so. */
  readonly virtual: boolean;
  /** Local source only: how many records were loaded and how many were left out as invalid. */
  readonly counts?: { games: number; skipped: number };
  /** Local source only: which leagues, teams and patches the games cover (for the footer). Absent when the server did not say. */
  readonly coverage?: Coverage;
  /** Local source only: the provider named by the records, when known. */
  readonly provider?: string;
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
export function createLocalSource(count: number, skipped: number, fetchJson: Fetch = fetch, coverage?: Coverage, provider?: string): GameSource {
  return {
    kind: "local",
    virtual: false,
    counts: { games: count, skipped },
    ...(coverage ? { coverage } : {}),
    ...(provider ? { provider } : {}),
    async loadGames() {
      const response = await fetchJson(dataUrl("games"));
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
    const response = await fetchJson(dataUrl("source"));
    if (response.ok) {
      const body = (await response.json()) as { kind?: string; games?: number; skipped?: number; coverage?: unknown; provider?: unknown };
      if (body.kind === "local") return createLocalSource(body.games ?? 0, body.skipped ?? 0, fetchJson, parseCoverage(body.coverage), parseProvider(body.provider));
    }
  } catch {
    // No endpoint: use the fixtures.
  }
  return createFixtureSource();
}
