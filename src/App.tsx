import { useEffect, useMemo, useReducer, useRef, useState } from "react";
import { CandidatePanel } from "./components/CandidatePanel";
import { DecisionTable } from "./components/DecisionTable";
import { LaneColumns } from "./components/LaneColumns";
import { ConditionsBar } from "./components/ConditionsBar";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { EvidencePanel } from "./components/EvidencePanel";
import { Footer } from "./components/Footer";
import { LaneBoard } from "./components/LaneBoard";
import { MemoPanel } from "./components/MemoPanel";
import { Masthead } from "./components/Masthead";
import { chooseSource, type GameSource } from "./data/source";
import { I18nProvider, useI18n } from "./i18n";
import { championPool } from "./logic/candidates";
import type { DraftMemo } from "./memo/memo";
import { createBrowserMemoStorage, type MemoStorage } from "./memo/storage";
import { POSITIONS, type GameRecord, type Position } from "./model/game-record";
import { createInitialState, createReducer } from "./state/app";
import { deriveView } from "./state/view";

type Load =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; source: GameSource; games: GameRecord[] };

type Layout = "a" | "b" | "c";

/**
 * The screen layout. The adopted one is c (three lane columns with both candidates each). The two other candidates of the
 * design comparison stay reachable for `npm run design:compare`: ?layout=a (lane strip and side panel), ?layout=b (table).
 */
function readLayout(): Layout {
  const value = new URLSearchParams(window.location.search).get("layout");
  return value === "a" || value === "b" ? value : "c";
}

function Workspace({ source, games, storage }: { source: GameSource; games: GameRecord[]; storage: MemoStorage }) {
  const { t } = useI18n();
  const reducer = useMemo(() => createReducer(games), [games]);
  const [state, dispatch] = useReducer(reducer, games, createInitialState);
  const view = useMemo(() => deriveView(games, state), [games, state]);
  const pools = useMemo(() => {
    const result = {} as Record<Position, string[]>;
    for (const position of POSITIONS) result[position] = championPool(games, position);
    return result;
  }, [games]);
  const [memos, setMemos] = useState<DraftMemo[]>(() => storage.load());
  const evidenceHeading = useRef<HTMLHeadingElement>(null);
  // The 95% intervals and the 15:00 values stay folded away until the coach opens them, for every lane at once.
  const [details, setDetails] = useState(false);
  const layout = readLayout();

  return (
    <main className="workspace" id="main">
      <div className="page-title">
        <h1>{t.pageTitle}</h1>
        <ConditionsBar view={view} state={state} dispatch={dispatch} />
      </div>
      {layout === "a" && <LaneBoard view={view} state={state} details={details} dispatch={dispatch} />}
      {layout === "b" && (
        <DecisionTable view={view} state={state} pools={pools} details={details} onDetails={setDetails} dispatch={dispatch} />
      )}
      {layout === "c" && (
        <LaneColumns view={view} state={state} pools={pools} details={details} onDetails={setDetails} dispatch={dispatch} />
      )}
      <div className={layout === "a" ? "work-grid" : "work-grid single"}>
        {layout === "a" && (
          <CandidatePanel
            view={view}
            state={state}
            pools={pools}
            details={details}
            onDetails={setDetails}
            dispatch={dispatch}
          />
        )}
        <EvidencePanel view={view} state={state} dispatch={dispatch} headingRef={evidenceHeading} />
      </div>
      <MemoPanel
        view={view}
        state={state}
        sourceKind={source.kind}
        memos={memos}
        storage={storage}
        onMemos={setMemos}
        dispatch={dispatch}
        onReopened={() => evidenceHeading.current?.focus({ preventScroll: false })}
      />
    </main>
  );
}

function Shell({ storage }: { storage: MemoStorage }) {
  const { t } = useI18n();
  const [load, setLoad] = useState<Load>({ status: "loading" });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const source = await chooseSource();
        const games = await source.loadGames();
        if (!cancelled) setLoad({ status: "ready", source, games });
      } catch (error) {
        if (!cancelled) setLoad({ status: "error", message: error instanceof Error ? error.message : String(error) });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const source = load.status === "ready" ? load.source : null;
  return (
    <>
      <a className="skip-link" href="#main">
        {t.skipToContent}
      </a>
      <Masthead source={source} />
      {load.status === "loading" && (
        <p className="status-line" role="status">
          {t.loading}
        </p>
      )}
      {load.status === "error" && (
        <p className="status-line error" role="alert">
          {t.loadFailed(load.message)}
        </p>
      )}
      {load.status === "ready" &&
        (load.games.length === 0 ? (
          <p className="status-line" role="status">
            {t.noGames}
          </p>
        ) : (
          <ErrorBoundary>
            <Workspace source={load.source} games={load.games} storage={storage} />
          </ErrorBoundary>
        ))}
      <Footer source={source} />
    </>
  );
}

export function App() {
  const storage = useMemo(() => createBrowserMemoStorage(), []);
  return (
    <I18nProvider>
      <Shell storage={storage} />
    </I18nProvider>
  );
}
