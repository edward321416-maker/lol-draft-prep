import type { GameSource } from "../data/source";
import { useI18n } from "../i18n";

export function Masthead({ source }: { source: GameSource | null }) {
  const { t, locale, setLocale } = useI18n();
  const next = locale === "en" ? "ko" : "en";
  return (
    <header className="mast">
      <div className="mast-inner">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true" />
          {t.appName}
        </div>
        {/* The screen tabs are drawn here (see ScreenNav), so the brand, the screens and the language share one bar. */}
        <div className="mast-nav" id="mast-nav" />
        <div className="mast-tools">
          {source && (
            <span className="sample-label" title={source.virtual ? t.source.virtualHint : undefined}>
              {source.virtual
                ? t.source.virtual
                : source.provider === "grid"
                  ? source.counts ? t.source.localDetail(source.counts.games, source.counts.skipped) : t.source.local
                  : source.counts ? t.source.otherLocalDetail(source.counts.games, source.counts.skipped) : t.source.otherLocal}
            </span>
          )}
          <button
            type="button"
            className="locale-switch"
            lang={next}
            aria-label={`${t.language.label}: ${t.language.switchTo}`}
            onClick={() => setLocale(next)}
          >
            {t.language.switchTo}
          </button>
        </div>
      </div>
    </header>
  );
}
