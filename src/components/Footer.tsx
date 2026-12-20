import type { GameSource } from "../data/source";
import { DDRAGON_VERSION } from "../champions/catalog";
import { OFFLINE_DEMO } from "../demo";
import { useI18n } from "../i18n";
import { RIOT_LEGAL_JIBBER_JABBER, RIOT_NOTICE } from "../legal";

export function Footer({ source }: { source: GameSource | null }) {
  const { t } = useI18n();
  // Real data is told as GRID data (with what it covers); only the invented demo games are called virtual,
  // and until the games are loaded nothing is said about where they come from.
  const sourcesBody = !source
    ? t.footer.sourcesBodyPending(DDRAGON_VERSION)
    : source.virtual
      ? t.footer.sourcesBody(DDRAGON_VERSION)
      : t.footer.gridSourcesBody(DDRAGON_VERSION, source.coverage ? t.footer.coverage(source.coverage) : "");
  return (
    <footer className="site-footer">
      <div className="footer-inner">
        {source?.virtual && <p>{t.footer.dataNote}</p>}
        {OFFLINE_DEMO && <p data-testid="demo-note">{t.footer.demoNote}</p>}
        <details className="sources">
          <summary>{t.footer.sourcesTitle}</summary>
          <p data-testid="sources-body">{sourcesBody}</p>
        </details>
        <p className="riot-notice" lang="en">
          {RIOT_NOTICE} {RIOT_LEGAL_JIBBER_JABBER}
        </p>
      </div>
    </footer>
  );
}
