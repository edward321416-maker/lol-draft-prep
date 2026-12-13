import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { championName } from "../champions/catalog";
import { OFFLINE_DEMO } from "../demo";
import { en, type Messages } from "./en";
import { ko } from "./ko";

export type Locale = "en" | "ko";

/** Add a locale here and in the toggle (components/Masthead.tsx). */
export const MESSAGES: Record<Locale, Messages> = { en, ko };

// The offline demo keeps its own choice: on file:// every local page shares one storage, and the demo must not overwrite another one's.
const STORAGE_KEY = OFFLINE_DEMO ? "cloud9-draft-prep.demo.locale" : "cloud9-draft-prep.locale";

function readStoredLocale(): Locale {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored === "en" || stored === "ko") return stored;
  } catch {
    // Storage can be blocked; English is the default anyway.
  }
  return "en";
}

interface I18nValue {
  locale: Locale;
  t: Messages;
  setLocale: (locale: Locale) => void;
}

const I18nContext = createContext<I18nValue>({ locale: "en", t: en, setLocale: () => undefined });

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(readStoredLocale);

  const setLocale = useCallback((next: Locale) => {
    setLocaleState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Not remembered across visits; that is fine.
    }
  }, []);

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  const value = useMemo(() => ({ locale, t: MESSAGES[locale], setLocale }), [locale, setLocale]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nValue {
  return useContext(I18nContext);
}

/** Champion names as the coach reads them: the Korean name for a listed champion in Korean, the record's name otherwise. */
export function useChampionName(): (name: string) => string {
  const { locale } = useI18n();
  return useCallback((name: string) => championName(locale, name), [locale]);
}
