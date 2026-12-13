import type { GameSource } from "../data/source";
import { useI18n } from "../i18n";
import { RIOT_NOTICE } from "../legal";

export function Footer({ source }: { source: GameSource | null }) {
  const { t } = useI18n();
  return (
    <footer className="site-footer">
      <div className="footer-inner">
        {source?.virtual && <p>{t.footer.dataNote}</p>}
        <p className="riot-notice" lang="en">
          {RIOT_NOTICE}
        </p>
      </div>
    </footer>
  );
}
