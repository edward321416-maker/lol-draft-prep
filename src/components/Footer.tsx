import type { GameSource } from "../data/source";
import { DDRAGON_VERSION } from "../champions/catalog";
import { OFFLINE_DEMO } from "../demo";
import { useI18n } from "../i18n";
import { RIOT_LEGAL_JIBBER_JABBER, RIOT_NOTICE } from "../legal";

export function Footer({ source }: { source: GameSource | null }) {
  const { t } = useI18n();
  return (
    <footer className="site-footer">
      <div className="footer-inner">
        {source?.virtual && <p>{t.footer.dataNote}</p>}
        {OFFLINE_DEMO && <p data-testid="demo-note">{t.footer.demoNote}</p>}
        <details className="sources">
          <summary>{t.footer.sourcesTitle}</summary>
          <p>{t.footer.sourcesBody(DDRAGON_VERSION)}</p>
        </details>
        <p className="riot-notice" lang="en">
          {RIOT_NOTICE} {RIOT_LEGAL_JIBBER_JABBER}
        </p>
      </div>
    </footer>
  );
}
