import { useEffect, useMemo, useReducer, useRef, useState } from "react";
import { BanPickBoard } from "./components/BanPickBoard";
import { ConditionsBar } from "./components/ConditionsBar";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { Footer } from "./components/Footer";
import { LaneColumns } from "./components/LaneColumns";
import { Masthead } from "./components/Masthead";
import { RecordingProvider } from "./components/Recording";
import { SceneScreen } from "./components/SceneScreen";
import { ScreenNav } from "./components/ScreenNav";
import { SourceFallback } from "./components/SourceFallback";
import { chooseSource, type GameSource } from "./data/source";
import { I18nProvider, useI18n } from "./i18n";
import { championPool } from "./logic/candidates";
import { listTeams } from "./logic/teams";
import type { DraftMemo } from "./memo/memo";
import { createBrowserMemoStorage, type MemoStorage } from "./memo/storage";
import { POSITIONS, type GameRecord, type Position } from "./model/game-record";
import { createInitialState, createReducer, theirPicks } from "./state/app";
import { displayDraft } from "./state/pro";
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
  const baseline = useMemo(() => theirPicks(games, state.opponentId, state.range), [games, state.opponentId, state.range]);
  const ownTeam = useMemo(() => listTeams(games).find((team) => team.own)?.name ?? "Cloud9", [games]);
  const [memos, setMemos] = useState<DraftMemo[]>(() => storage.load());
  const evidenceHeading = useRef<HTMLHeadingElement>(null);
  const pageHeading = useRef<HTMLHeadingElement>(null);
  // The 95% intervals and the 15:00 values stay folded away until the coach opens them, for every lane at once.
  const [details, setDetails] = useState(false);

  // Moving to another screen starts it at the top and puts the focus on its heading, so a keyboard or screen-reader user starts
  // at the top of it, and so does everyone else: a page left scrolled by the screen before (a champion tile far down the board)
  // would cut the first screen of the next one, the screen it is built to be read from.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (window.scrollX || window.scrollY) window.scrollTo(0, 0);
    pageHeading.current?.focus({ preventScroll: true });
  }, [state.screen]);

  const windowName = t.conditions.windowName(state.window);
  const confirmed = Object.keys(state.draft.picks).length;
  const practicing = state.screen === "board" && state.boardMode === "pro";
  const shown = displayDraft(state.pro);
  const setup = shown.setup;
  const title =
    state.screen === "lanes"
      ? t.screens.lanes.title
      : state.screen === "board"
        ? practicing
          ? t.pro.title
          : t.board.title(t.position[state.draft.slot])
        : t.scene.title(t.lane[view.sceneLane]);
  const meta =
    state.screen === "lanes"
      ? t.screens.lanes.meta(view.opponent?.name ?? "", state.range.from, state.range.to, windowName)
      : state.screen === "board"
        ? practicing
          ? t.pro.meta(
              shown.actions.length,
              ownTeam,
              setup.oursSide === "blue" ? t.pro.setup.blue : t.pro.setup.red,
              setup.oursOrder === "first" ? t.pro.setup.first : t.pro.setup.second,
            )
          : t.board.meta(confirmed, state.range.from, state.range.to, windowName)
        : t.scene.meta(windowName);

  return (
    <>
      <ScreenNav screen={state.screen} dispatch={dispatch} />
      <main className="workspace" data-practice={practicing} id="main" data-screen={state.screen}>
        <div className="page-title">
          <div className="page-heading">
            <h1 tabIndex={-1} ref={pageHeading}>
              {title}
            </h1>
            {/* On the scene and in the practice the same words are already on the screen (the window pressed in the conditions beside
                and the game in the panel; the turn in the banner and the sides in the strip's legend). They stay for a screen reader and cost no line. */}
            <p className={state.screen === "scene" || practicing ? "page-meta visually-hidden" : "page-meta"} data-testid="page-meta">
              {meta}
            </p>
          </div>
          <ConditionsBar view={view} state={state} dispatch={dispatch} />
        </div>
        {state.screen === "lanes" && (
          <LaneColumns view={view} state={state} pools={pools} details={details} onDetails={setDetails} dispatch={dispatch} />
        )}
        {state.screen === "board" && (
          <BanPickBoard view={view} state={state} baseline={baseline} pools={pools} ownTeam={ownTeam} dispatch={dispatch} />
        )}
        {state.screen === "scene" && (
          <SceneScreen
            view={view}
            state={state}
            sourceKind={source.kind}
            memos={memos}
            storage={storage}
            onMemos={setMemos}
            dispatch={dispatch}
            headingRef={evidenceHeading}
            onReopened={() => evidenceHeading.current?.focus({ preventScroll: false })}
          />
        )}
      </main>
    </>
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
      <SourceFallback source={source} />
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
            <RecordingProvider><Workspace source={load.source} games={load.games} storage={storage} /></RecordingProvider>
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
