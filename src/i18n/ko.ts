import type { Messages } from "./en";

/** Korean strings. Champion names, team names and league names come from the data and stay as they are. */
export const ko: Messages = {
  appName: "Cloud9 Draft Prep",
  pageTitle: "라인 스카우팅",
  skipToContent: "라인 비교로 건너뛰기",
  loading: "경기를 불러오는 중…",
  loadFailed: (message) => `경기를 불러오지 못했어요: ${message}`,
  noGames: "데이터 소스에 경기가 없어요.",

  source: {
    virtual: "가상 데이터",
    local: "로컬 데이터",
    localDetail: (games, skipped) => `로컬 데이터 · ${games}세트${skipped > 0 ? `, ${skipped}건 제외` : ""}`,
    virtualHint: "팀, 리그, 경기는 모두 데모용으로 만든 가상 자료예요.",
  },
  language: { label: "언어", switchTo: "English" },

  conditions: {
    group: "경기 조건",
    opponent: "상대 팀",
    opponentOption: (team, league) => `${team} · ${league}`,
    patchFrom: "패치 범위",
    patchTo: "~",
    patchToAria: "패치 범위 끝",
    earlyWindow: "초반 8분",
  },

  position: {
    top: "탑",
    jungle: "정글",
    mid: "미드",
    adc: "원딜",
    support: "서포터",
  },
  lane: { top: "탑", mid: "미드", bot: "바텀" },
  lanesGroup: "비교할 라인",
  versus: "vs",

  laneCard: {
    unit: "상대 정글 교전",
    noGames: "표본 없음",
    notEnoughData: "기록 부족",
    judgeableOfMatched: (judgeable, matched) => `일치 ${matched}세트 중 ${judgeable}세트 판정`,
    matchedOnly: (matched) => `일치 ${matched}세트`,
    reference: (n) => `리그 참고 ${n}세트`,
    noReference: "리그에도 없음",
    noOpponentPick: "이 패치에 상대 경기 없음",
  },

  candidates: {
    title: (lane) => `${lane} 후보 비교`,
    against: (theirs) => `상대 ${theirs}`,
    fixedNote: (champion, position) => `${position} ${champion} 고정`,
    slot: { 0: "A", 1: "B" },
    pick: (slot, position) => `후보 ${slot} ${position}`,
    games: () => "세트",
    viewGames: "경기 보기",
    selected: "선택 중",
    noMatch: "이 구도의 상대 경기 0세트",
    judgeableOfMatched: (judgeable, matched) => `일치 ${matched}세트 중 ${judgeable}세트 판정 가능`,
    allUnjudgeable: (matched) => `일치 ${matched}세트 모두 초반 기록이 부족해요`,
    reference: (n) => `리그 참고 ${n}세트`,
    noReference: "같은 리그에도 이 구도의 경기가 없어요",
    unit: "상대 정글 교전 세트 / 초반을 판정할 수 있는 일치 세트",
    holdLabel: "고정할 포지션",
    heldChampion: (position) => `고정 ${position}`,
    empty: "이 패치 범위에 상대가 치른 경기가 없어서 비교할 기준 픽이 없어요.",
  },

  evidence: {
    title: "경기 장면",
    gameSelect: "근거 경기",
    gameOption: (teams, game, patch, status, reference) =>
      `${reference ? "리그 참고 · " : ""}${teams} · ${game}세트 · ${patch} · ${status}`,
    status: {
      fightAt: (clock) => `정글 교전 ${clock}`,
      noFight: "교전 기록 없음",
      coverage: "초반 기록 부족",
      laneUnclear: "라인 불명확",
      laneSwapped: "라인 스왑",
    },
    emptyNone:
      "이 패치 범위에서 상대 리그에도 같은 구도의 경기가 없어요. 다른 후보를 고르거나 패치 범위를 넓혀 보세요.",
    emptyNoPick: "비교할 기준이 없어요. 이 패치 범위에 상대가 치른 경기가 없어요.",
    referenceLabel: "리그 참고",
    referenceLine: (teams, patch) => `리그 참고 · ${teams} · 패치 ${patch}`,
    referenceNote: "다른 팀의 경기예요. 상대의 집계는 0세트로 유지돼요.",
    gameFacts: (blue, red, game, patch, league) => `${blue}(블루) vs ${red}(레드) · ${game}세트 · 패치 ${patch} · ${league}`,
    verdict: {
      involved: (champion, clocks) => `상대 정글러(${champion})가 ${clocks.join(", ")}에 교전에 관여해요.`,
      noFight: (window) => `초반 ${window} 동안 이 라인에서 정글 교전이 기록되지 않았어요.`,
      coverage: (until) => `초반 기록이 ${until}까지만 있어서, 교전이 없다고 판단할 수 없어요.`,
      laneUnclear: "이 세트는 라인 구도가 불명확해서 집계에서 뺐어요.",
      laneSwapped: "이 세트에서는 라인 스왑이 확인되어 집계에서 뺐어요.",
    },
    memoMissing: "이 메모의 경기가 현재 결과에 없어요. 상대, 패치, 후보를 확인해 주세요.",
  },

  map: {
    label: "경기 상황 스케치",
    ariaLabel: (clock, summary) => `${clock}의 위치. ${summary}`,
    key: { ours: "후보 조합", theirs: "상대" },
    noPosition: "이 시점에는 기록된 위치가 없어요",
    notObserved: (list) => `관측되지 않음: ${list}`,
    laneName: { top: "탑", mid: "미드", bot: "바텀" },
  },

  timeline: {
    group: "교전 전후 시점",
    empty: "이 세트의 이 라인에는 기록된 이벤트가 없어요.",
    noPositionTag: "위치 없음",
    jungleTag: "정글 관여",
    zone: { lane: "라인", river: "강가", jungle: "정글", base: "기지" },
    type: {
      kill: "킬",
      fight: "교전",
      dive: "포탑 다이브",
      gank: "갱킹",
      standoff: "라인 대치",
      rotation: "정글러 이동",
      ward: "와드 설치",
      objective: "오브젝트",
    },
  },

  playback: {
    play: "▶ 재생",
    pause: "Ⅱ 일시 정지",
    previous: "이전 장면",
    next: "다음 장면",
    slider: "장면",
    position: (clock, index, total) => `${clock} · ${index} / ${total}장면`,
    valueText: (clock, label) => `${clock} ${label}`,
  },

  memo: {
    label: (lane) => `${lane} 밴픽 메모`,
    placeholder: "후보와 대응을 기록하세요",
    save: "메모 저장",
    attached: (evidence) => `함께 저장: ${evidence}`,
    attachedNone: "열려 있는 근거 경기가 없어서 메모만 저장돼요.",
    saved: "위에 표시된 경기와 시각을 묶어 저장했어요.",
    savedSessionOnly: "브라우저 저장소를 쓸 수 없어서 이 화면을 열어 둔 동안만 저장돼요.",
    emptyText: "저장하기 전에 메모를 적어 주세요.",
    listTitle: "저장한 메모",
    listEmpty: "저장한 메모가 아직 없어요.",
    evidenceLine: (teams, patch, game, clock) => `${teams} · 패치 ${patch} · ${game}세트 · ${clock}`,
    noEvidence: "근거 경기 없음",
    reopen: "다시 열기",
    remove: "삭제",
    reopened: (opponent) => `${opponent} 메모를 다시 열었어요.`,
    setsLine: (ours, theirs) => `${ours} vs ${theirs}`,
    savedAt: (date) => `${date} 저장`,
    ariaItem: (opponent, lane) => `메모: ${opponent}, ${lane}`,
  },

  footer: {
    dataNote: "데모 데이터는 가상이에요. 팀, 리그, 경기는 모두 만들어낸 자료이며 GRID 데이터는 들어 있지 않아요.",
  },
};
