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
export function dataUrl(name: "source" | "games", staticData = STATIC_DATA): string {
  return staticData ? `${import.meta.env.BASE_URL}api/${name}.json` : `/api/${name}`;
}

export type SourceKind = "fixture" | "local";
export type SourceFallback = { reason: "http-error" | "unavailable" | "invalid-response"; status?: number };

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
  /** Fixture source only: why real data could not be read, without the server's potentially sensitive message. */
  readonly fallback?: SourceFallback;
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
export function createLocalSource(count: number, skipped: number, fetchJson: Fetch = fetch, coverage?: Coverage, provider?: string, staticData = STATIC_DATA): GameSource {
  return {
    kind: "local",
    virtual: false,
    counts: { games: count, skipped },
    ...(coverage ? { coverage } : {}),
    ...(provider ? { provider } : {}),
    async loadGames() {
      const response = await fetchJson(dataUrl("games", staticData));
      if (!response.ok) throw new Error(`Local data endpoint answered ${response.status}`);
      const body = (await response.json()) as { games?: GameRecord[] };
      return body.games ?? [];
    },
  };
}

/**
 * The local source when the server was started with DRAFT_PREP_DATA_DIR, otherwise the fixtures.
 * A plain static build with no endpoint, or the endpoint's own { kind: "fixture" }, quietly uses virtual games.
 * An endpoint error, or an unreadable or missing source file in the static real-data site, uses virtual games
 * with a fallback notice and console warning.
 */
export async function chooseSource(fetchJson: Fetch = fetch, { staticData = STATIC_DATA }: { staticData?: boolean } = {}): Promise<GameSource> {
  // The offline demo holds its games itself and never asks a server.
  if (OFFLINE_DEMO) return createFixtureSource();
  let response: Awaited<ReturnType<Fetch>>;
  try {
    response = await fetchJson(dataUrl("source", staticData));
  } catch {
    return staticData ? fallbackSource({ reason: "unavailable" }) : createFixtureSource();
  }

  let body: { kind?: string; games?: number; skipped?: number; coverage?: unknown; provider?: unknown; error?: unknown } | null = null;
  try {
    body = await response.json();
  } catch {
    // Error responses need not contain JSON, and a plain static build may return HTML.
  }
  const error = typeof body?.error === "string" ? body.error : undefined;
  // A 404 without an endpoint error is the ordinary no-endpoint static build.
  if (!response.ok && response.status === 404 && !staticData && !error) return createFixtureSource();
  if (!response.ok) return fallbackSource({ reason: "http-error", status: response.status }, error);
  if (body?.kind === "local") return createLocalSource(body.games ?? 0, body.skipped ?? 0, fetchJson, parseCoverage(body.coverage), parseProvider(body.provider), staticData);
  if (staticData) return fallbackSource({ reason: "invalid-response", status: response.status }, error);
  return createFixtureSource();
}

function fallbackSource(fallback: SourceFallback, error?: string): GameSource {
  const status = fallback.status === undefined ? "" : ` (HTTP ${fallback.status})`;
  console.warn(`Real data could not be read${status}; using virtual demo data instead.${error ? ` Server error: ${error}` : ""}`);
  return { ...createFixtureSource(), fallback };
}
