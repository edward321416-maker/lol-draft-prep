import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DDRAGON_VERSION } from "../champions/catalog.ts";
import type { Coverage } from "../data/coverage.ts";
import { createFixtureSource, createLocalSource, type GameSource } from "../data/source.ts";
import { I18nProvider, type Locale } from "../i18n";
import { RIOT_LEGAL_JIBBER_JABBER, RIOT_NOTICE } from "../legal.ts";
import { Footer } from "./Footer.tsx";
import { Masthead } from "./Masthead.tsx";

// The masthead's source label and the footer's "Screen scope and image sources" in both modes (virtual and real data) and both locales.
const coverage: Coverage = { leagues: ["LCK", "LEC", "LTA North"], teams: 31, patchFrom: "15.1", patchTo: "16.17" };
const real = (games = 1694, skipped = 0, covers: Coverage | null = coverage) => createLocalSource(games, skipped, undefined, covers ?? undefined, "grid");

function render(locale: Locale, source: GameSource | null, part: "masthead" | "footer") {
  vi.stubGlobal("window", { localStorage: { getItem: () => locale, setItem: () => undefined } });
  const element = part === "masthead" ? <Masthead source={source} /> : <Footer source={source} />;
  return renderToStaticMarkup(<I18nProvider>{element}</I18nProvider>);
}

const text = (html: string) => html.replace(/<[^>]*>/g, "\u0001").split("\u0001").filter(Boolean).join(" ");
const sourcesBody = (html: string) => /data-testid="sources-body">([^<]*)</.exec(html)![1]!;
const label = (html: string) => /class="sample-label"[^>]*>([^<]*)</.exec(html)?.[1];

/** How React writes text into markup. */
const escaped = (value: string) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#x27;");

afterEach(() => vi.unstubAllGlobals());

describe("the masthead's source label", () => {
  it("calls the invented demo games virtual, in both languages", () => {
    expect(label(render("en", createFixtureSource(), "masthead"))).toBe("Virtual data");
    expect(label(render("ko", createFixtureSource(), "masthead"))).toBe("가상 데이터");
  });

  it("calls real data GRID data and counts its games, in both languages", () => {
    expect(label(render("en", real(), "masthead"))).toBe("GRID data · 1694 games");
    expect(label(render("en", real(1), "masthead"))).toBe("GRID data · 1 game");
    expect(label(render("en", real(1694, 3), "masthead"))).toBe("GRID data · 1694 games, 3 skipped");
    expect(label(render("ko", real(), "masthead"))).toBe("GRID 데이터 · 1694세트");
    expect(label(render("ko", real(1694, 3), "masthead"))).toBe("GRID 데이터 · 1694세트, 3건 제외");
  });

  it("uses local data for an unlabelled source, and says nothing before the source is known", () => {
    for (const locale of ["en", "ko"] as const) {
      const html = render(locale, createLocalSource(1694, 0), "masthead");
      expect(html).toContain(locale === "en" ? "Local data" : "로컬 데이터");
      expect(render(locale, null, "masthead")).not.toContain("sample-label");
    }
  });
});

describe("the footer's screen scope and image sources", () => {
  it("says the teams, games and positions are virtual for the demo data, in both languages", () => {
    const en = render("en", createFixtureSource(), "footer");
    expect(sourcesBody(en)).toContain(`Data Dragon ${DDRAGON_VERSION} images; the rights belong to Riot Games. The teams, games and positions are virtual.`);
    expect(text(en)).toContain("The demo data is virtual: teams, leagues and games are invented. GRID data is not included.");
    const ko = render("ko", createFixtureSource(), "footer");
    expect(sourcesBody(ko)).toContain("팀, 경기, 위치는 모두 가상이에요.");
  });

  it("says where real data comes from, what it covers and that the raw files are not published, in English", () => {
    const html = render("en", real(), "footer");
    const body = sourcesBody(html);
    expect(body).toContain(`Champion portraits and the map are Riot Games Data Dragon ${DDRAGON_VERSION} images; the rights belong to Riot Games.`);
    expect(body).toContain("The teams, games and positions come from GRID esports data provided to Cloud9 x JetBrains hackathon participants.");
    expect(body).toContain("Coverage: 3 leagues (LCK, LEC, LTA North), 31 teams, patches 15.1 to 16.17.");
    expect(body).toContain("The raw GRID files are not published.");
    expect(body).not.toMatch(/virtual|invented/i);
    // No demo note either: that line is only for the invented games.
    expect(text(html)).not.toMatch(/virtual|invented|demo data/i);
  });

  it("says the same in Korean", () => {
    const html = render("ko", real(), "footer");
    const body = sourcesBody(html);
    expect(body).toContain(`Riot Games Data Dragon ${DDRAGON_VERSION} 이미지이며 권리는 Riot Games에 있어요.`);
    expect(body).toContain("팀, 경기, 위치는 Cloud9 x JetBrains 해커톤 참가자에게 제공된 GRID e스포츠 데이터에서 왔어요.");
    expect(body).toContain("범위: 리그 3개(LCK, LEC, LTA North), 팀 31개, 패치 15.1~16.17.");
    expect(body).toContain("GRID 원본 파일은 공개하지 않아요.");
    expect(text(html)).not.toMatch(/가상|만들어낸/);
  });

  it("leaves the coverage out, and nothing else, when the server did not say what the games cover", () => {
    const body = sourcesBody(render("en", real(1694, 0, null), "footer"));
    expect(body).toContain("hackathon participants. The raw GRID files are not published.");
    expect(body).not.toContain("Coverage:");
  });

  it("tells one league and one patch in the singular", () => {
    const one: Coverage = { leagues: ["LCK"], teams: 1, patchFrom: "16.1", patchTo: "16.1" };
    expect(sourcesBody(render("en", real(1, 0, one), "footer"))).toContain("Coverage: 1 league (LCK), 1 team, patch 16.1.");
    expect(sourcesBody(render("ko", real(1, 0, one), "footer"))).toContain("범위: 리그 1개(LCK), 팀 1개, 패치 16.1.");
  });

  it("claims nothing about the games before they are known", () => {
    for (const locale of ["en", "ko"] as const) {
      const body = sourcesBody(render(locale, null, "footer"));
      expect(body).not.toMatch(/virtual|GRID|가상/);
      expect(body).toContain(`Data Dragon ${DDRAGON_VERSION}`);
    }
  });

  it("keeps both Riot statements word for word in every mode", () => {
    for (const source of [createFixtureSource(), real(), null]) {
      for (const locale of ["en", "ko"] as const) {
        const html = render(locale, source, "footer");
        expect(html).toContain(`${escaped(RIOT_NOTICE)} ${escaped(RIOT_LEGAL_JIBBER_JABBER)}`);
      }
    }
  });
});
