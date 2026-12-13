import { useEffect, useMemo, useReducer, useRef, useState } from "react";
import { CandidatePanel } from "./components/CandidatePanel";
import { ConditionsBar } from "./components/ConditionsBar";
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

  return (
    <main className="workspace" id="main">
      <div className="page-title">
        <h1>{t.pageTitle}</h1>
        <ConditionsBar view={view} state={state} dispatch={dispatch} />
      </div>
      <LaneBoard view={view} state={state} dispatch={dispatch} />
      <div className="work-grid">
        <CandidatePanel view={view} state={state} pools={pools} dispatch={dispatch} />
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
          <Workspace source={load.source} games={load.games} storage={storage} />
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
