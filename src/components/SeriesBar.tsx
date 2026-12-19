import { useRef, useState, type Dispatch } from "react";
import { useChampionName, useI18n } from "../i18n";
import { isComplete, picksOf, type ProDraft } from "../logic/proDraft";
import type { Action } from "../state/app";
import { practiceCounts, type ProState, type SeriesLength } from "../state/pro";
import { Face } from "./Face";

type Props = { pro: ProState; dispatch: Dispatch<Action>; ownTeam: string; theirTeam: string };

export function useSeriesText() {
  const { locale } = useI18n();
  const ko = locale === "ko";
  return {
    format: ko ? "연습 형식" : "Practice format",
    single: ko ? "단판" : "Single",
    restart: ko ? "이 세트 재시작" : "Restart game",
    newSeries: ko ? "새 시리즈" : "New series",
    clear: ko ? "이 상대와 연습한 모든 세트와 미리보기가 사라집니다." : "All games and previews for this opponent will be cleared.",
    start: ko ? "초기화 후 시작" : "Clear and start",
    game: (n: number) => ko ? n + "세트" : "Game " + n,
    history: ko ? "세트 검토 · 읽기 전용" : "Review · read only",
    resume: ko ? "현재 세트로" : "Resume game",
    next: ko ? "다음 세트로" : "Next game",
    hint: ko ? "넘어가면 라인 배정이 잠기고 양 팀의 픽 10명이 이후 세트에서 제외됩니다. 밴은 초기화됩니다." : "Advancing locks lane assignments, excludes both teams’ 10 picks for all later games and clears bans.",
    rules: ko ? "이전 세트에서 양 팀이 픽한 챔피언은 다시 픽하거나 밴할 수 없습니다. 밴은 매 세트 초기화됩니다." : "Neither team can pick or ban previous picks. Regular bans reset every game.",
    done: ko ? "전 세트 연습 완료" : "All games complete",
    locked: ko ? "누적 제외" : "Locked",
    left: ko ? "남은 후보" : "Available",
    bans: ko ? "밴" : "Bans",
    picks: ko ? "픽" : "Picks",
    close: ko ? "닫기" : "Close",
    memory: ko ? "상대별 진행 · 새로고침 시 초기화" : "Per opponent · lost on reload",
    noSample: ko ? "가상 경기 표본 없음" : "No sample games",
  };
}

function Rosters({ games, ownTeam, theirTeam }: { games: readonly ProDraft[]; ownTeam: string; theirTeam: string }) {
  const text = useSeriesText();
  const nameOf = useChampionName();
  const { t } = useI18n();
  return <div className="series-rosters">
    {games.map((game, i) => <section key={i}>
      <h4>{text.game(i + 1)} · {ownTeam} · {game.setup.oursSide === "red" ? t.pro.setup.red : t.pro.setup.blue} · {game.setup.oursOrder === "first" ? t.pro.setup.first : t.pro.setup.second}</h4>
      {(["ours", "theirs"] as const).map(team => <div className="series-line" key={team}>
        <strong>{team === "ours" ? ownTeam : theirTeam}</strong>
        {picksOf(game, team).map(pick => <span key={pick.turn}><Face size={30} name={pick.champion} tone={team} decorative />{nameOf(pick.champion)}</span>)}
      </div>)}
    </section>)}
  </div>;
}

export function SeriesBar({ pro, dispatch, ownTeam, theirTeam }: Props) {
  const text = useSeriesText();
  const { t } = useI18n();
  const [target, setTarget] = useState<SeriesLength>(1);
  const reset = useRef<HTMLDialogElement>(null);
  const exclusions = useRef<HTMLDialogElement>(null);
  const live = pro.history.length;
  const shown = pro.review ?? live;
  const reviewing = pro.review !== null;
  const multi = pro.format > 1;
  const counts = practiceCounts(pro);
  const formatLabel = (length: SeriesLength) => length === 1 ? text.single : "BO" + length;
  function changeSeries(format: SeriesLength) {
    if (live || pro.draft.actions.length || pro.preview) {
      setTarget(format);
      reset.current?.showModal();
    } else dispatch({ type: "proSeries", format });
  }
  const complete = multi && !reviewing && isComplete(pro.draft);
  const last = live + 1 === pro.format;
  return <>
    <div className="series-bar" data-testid="series" data-game={shown + 1}>
      {!reviewing && <div className="series-formats" role="group" aria-label={text.format}>
        {([1, 3, 5] as const).map(length => <button type="button" key={length} aria-pressed={pro.format === length}
          data-testid={"format-" + length} onClick={() => { if (pro.format !== length) changeSeries(length); }}>{formatLabel(length)}</button>)}
      </div>}
      {multi && <>
        <strong>Hard Fearless</strong>
        <div className="series-games">
          {Array.from({ length: pro.format }, (_, i) => <button type="button" key={i}
            data-testid={"game-" + (i + 1)} disabled={i > live} aria-current={i === shown ? "step" : undefined}
            aria-label={text.game(i + 1) + (i < live ? " · " + text.history : "")}
            onClick={() => dispatch({ type: "proReview", index: i === live ? null : i })}>
            {i === shown ? text.game(i + 1) : "G" + (i + 1)}
          </button>)}
        </div>
        <button type="button" className="series-locked" data-testid="locks" onClick={() => exclusions.current?.showModal()}>
          {text.locked} <b>{counts.excluded}</b> ↗
        </button>
      </>}
      <div className="series-counts" role="status">
        <span>{text.bans} <b data-testid="ban-count">{counts.bans}</b></span>
        <span>{text.picks} <b data-testid="pick-count">{counts.picks}</b></span>
        <strong>{text.left} <b data-testid="remaining">{counts.remaining}</b></strong>
      </div>
      <span className="series-memory">{text.memory}</span>
      {multi && !reviewing && <button type="button" data-testid="new-series" onClick={() => changeSeries(pro.format)}>{text.newSeries}</button>}
    </div>
    {complete && <div className="series-end panel" data-testid={last ? "summary" : "advance"}>
      {last ? <>
        <strong>{text.done} · {pro.format} / {pro.format} · {text.picks} {pro.format * 10}</strong>
        <details open><summary>{ownTeam} / {theirTeam}</summary>
          <Rosters games={[...pro.history, pro.draft]} ownTeam={ownTeam} theirTeam={theirTeam} />
        </details>
      </> : <>
        <span>{text.hint}</span>
        <button type="button" className="primary" data-testid="next-game" onClick={() => dispatch({ type: "proNext" })}>{text.next} →</button>
      </>}
    </div>}
    <dialog ref={reset} className="series-dialog reset" aria-label={text.newSeries}>
      <h3>{text.newSeries} · {formatLabel(target)}</h3>
      <p>{text.clear}</p>
      <button type="button" className="secondary" data-testid="cancel-series" onClick={() => reset.current?.close()}>{t.pro.reset.no}</button>{" "}
      <button type="button" className="secondary danger" data-testid="start-series" onClick={() => {
        reset.current?.close();
        dispatch({ type: "proSeries", format: target, confirmed: true });
      }}>{text.start}</button>
    </dialog>
    <dialog ref={exclusions} className="series-dialog" aria-label={text.locked}>
      <header><h3>{text.locked} · {counts.excluded}</h3>
        <button type="button" className="secondary" data-testid="close-locks" onClick={() => exclusions.current?.close()}>{text.close}</button>
      </header>
      <p>{text.rules}</p>
      <Rosters games={pro.history.slice(0, shown)} ownTeam={ownTeam} theirTeam={theirTeam} />
    </dialog>
  </>;
}

