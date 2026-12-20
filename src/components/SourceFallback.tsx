import type { GameSource } from "../data/source";
import { useI18n } from "../i18n";

export function SourceFallback({ source }: { source: GameSource | null }) {
  const { t } = useI18n();
  if (!source?.fallback) return null;
  return <p className="status-line source-fallback" role="status" data-testid="source-fallback">{t.source.fallback}</p>;
}
