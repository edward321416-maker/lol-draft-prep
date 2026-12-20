// Tests written by Junie.
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DDRAGON_VERSION } from "../champions/catalog.ts";
import { createLocalSource, type GameSource } from "../data/source.ts";
import { I18nProvider, type Locale } from "../i18n";
import { Footer } from "./Footer.tsx";
import { Masthead } from "./Masthead.tsx";

const coverage = { leagues: ["Harbor"], teams: 2, patchFrom: "26.1", patchTo: "26.1" };
const local = (provider?: string, games = 1694, skipped = 0) => createLocalSource(games, skipped, undefined, coverage, provider);

function render(locale: Locale, source: GameSource, part: "masthead" | "footer") {
  vi.stubGlobal("window", { localStorage: { getItem: () => locale, setItem: () => undefined } });
  return renderToStaticMarkup(<I18nProvider>{part === "masthead" ? <Masthead source={source} /> : <Footer source={source} />}</I18nProvider>);
}

const label = (html: string) => /class="sample-label"[^>]*>([^<]*)</.exec(html)?.[1];
const body = (html: string) => /data-testid="sources-body">([^<]*)</.exec(html)![1]!;

afterEach(() => vi.unstubAllGlobals());

describe("provider-aware chrome", () => {
  it("keeps GRID masthead labels in both languages for the grid provider", () => {
    expect(label(render("en", local("grid", 1, 3), "masthead"))).toBe("GRID data · 1 game, 3 skipped");
    expect(label(render("ko", local("grid", 1694, 3), "masthead"))).toBe("GRID 데이터 · 1694세트, 3건 제외");
  });

  it("uses local masthead labels in both languages for other or missing providers", () => {
    for (const provider of ["other", "GRID", undefined]) {
      expect(label(render("en", local(provider, 1, 3), "masthead"))).toBe("Local data · 1 game, 3 skipped");
      expect(label(render("ko", local(provider, 1694, 3), "masthead"))).toBe("로컬 데이터 · 1694세트, 3건 제외");
    }
  });

  it("uses provider-aware masthead labels when counts are absent", () => {
    for (const [provider, en, ko] of [["grid", "GRID data", "GRID 데이터"], ["other", "Local data", "로컬 데이터"], [undefined, "Local data", "로컬 데이터"]] as const) {
      const source = { ...local(provider), counts: undefined };
      expect(label(render("en", source, "masthead"))).toBe(en);
      expect(label(render("ko", source, "masthead"))).toBe(ko);
    }
  });

  it("keeps the GRID footer and coverage in both languages for the grid provider", () => {
    const en = body(render("en", local("grid"), "footer"));
    const ko = body(render("ko", local("grid"), "footer"));
    expect(en).toContain("come from GRID esports data");
    expect(en).toContain("Coverage: 1 league (Harbor), 2 teams, patch 26.1.");
    expect(ko).toContain("GRID e스포츠 데이터에서 왔어요.");
    expect(ko).toContain("범위: 리그 1개(Harbor), 팀 2개, 패치 26.1.");
  });

  it("uses neutral local-folder footer text and coverage for other or missing providers in both languages", () => {
    for (const provider of ["other", undefined]) {
      const en = body(render("en", local(provider), "footer"));
      const ko = body(render("ko", local(provider), "footer"));
      expect(en).toContain("The teams, games and positions are read from a local data folder on this machine; their provider is not stated.");
      expect(ko).toContain("팀, 경기, 위치는 이 컴퓨터의 로컬 데이터 폴더에서 읽으며 제공자는 명시되지 않았어요.");
      expect(en).toContain("Coverage: 1 league (Harbor), 2 teams, patch 26.1.");
      expect(ko).toContain("범위: 리그 1개(Harbor), 팀 2개, 패치 26.1.");
      expect(en).toContain(`Data Dragon ${DDRAGON_VERSION}`);
      expect(ko).toContain(`Data Dragon ${DDRAGON_VERSION}`);
      expect(en).toContain("These screens help prepare a draft from past games; they are not a replay and not a game analysis.");
      expect(ko).toContain("리플레이나 경기 분석이 아니에요.");
      expect(en).not.toMatch(/GRID|virtual|invented/i);
      expect(ko).not.toMatch(/GRID|가상|만들어낸/);
    }
  });

  it("omits coverage when it was not supplied for a local folder", () => {
    const source = createLocalSource(1, 0);
    expect(body(render("en", source, "footer"))).not.toContain("Coverage:");
    expect(body(render("ko", source, "footer"))).not.toContain("범위:");
  });
});
