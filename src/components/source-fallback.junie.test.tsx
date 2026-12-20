// Tests written by Junie.
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createFixtureSource } from "../data/source.ts";
import { I18nProvider, type Locale } from "../i18n";
import { SourceFallback } from "./SourceFallback.tsx";

function render(locale: Locale, fallback = true) {
  vi.stubGlobal("window", { localStorage: { getItem: () => locale, setItem: () => undefined } });
  const source = { ...createFixtureSource(), ...(fallback ? { fallback: { reason: "http-error" as const, status: 500 } } : {}) };
  return renderToStaticMarkup(<I18nProvider><SourceFallback source={source} /></I18nProvider>);
}

afterEach(() => vi.unstubAllGlobals());

describe("source fallback notice", () => {
  it("explains the fallback and remedy in English without exposing server details", () => {
    const html = render("en");
    expect(html).toContain('role="status"');
    expect(html).toContain('data-testid="source-fallback"');
    expect(html).toContain("Real data could not be read");
    expect(html).toContain("virtual demo data");
    expect(html).toContain("data folder the app was started with exists");
    expect(html).toContain("can be read");
    expect(html).toContain("reload");
    expect(html).not.toContain("500");
  });

  it("explains the fallback and remedy in Korean without exposing server details", () => {
    const html = render("ko");
    expect(html).toContain('role="status"');
    expect(html).toContain('data-testid="source-fallback"');
    expect(html).toContain("실제 데이터를 읽지 못했어요");
    expect(html).toContain("가상 데모 데이터");
    expect(html).toContain("앱을 시작할 때 지정한 데이터 폴더가 존재하고");
    expect(html).toContain("읽을 수 있는지");
    expect(html).toContain("새로고침");
    expect(html).not.toContain("500");
  });

  it("renders nothing for an intended fixture source", () => {
    expect(render("en", false)).toBe("");
  });
});
