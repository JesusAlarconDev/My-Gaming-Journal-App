import type { Locale } from '@game-journal/contracts';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { LocaleControlContext, type LocaleControl } from '@/hooks/useLocale';
import { LocaleContext, setActiveLocale } from '@/lib/i18n';
import { services } from '@/services';

interface LocaleProviderProps {
  initialLocale: Locale;
  children: ReactNode;
}

/** Holds the language of the interface and saves the player's choice. */
export function LocaleProvider({ initialLocale, children }: LocaleProviderProps) {
  const [locale, setLocaleState] = useState(initialLocale);
  // What the service last accepted: where a failed change goes back to.
  const saved = useRef(initialLocale);
  const latest = useRef(0);

  // Before the children paint, so `t` in `lib/` translates to the same language as `useT`.
  setActiveLocale(locale);

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  const setLocale = useCallback(async (next: Locale) => {
    const request = ++latest.current;
    setLocaleState(next);
    try {
      await services.users.updatePreferences({ locale: next });
      if (request === latest.current) saved.current = next;
    } catch (error) {
      // An older change that fails does not undo a newer one.
      if (request === latest.current) setLocaleState(saved.current);
      throw error;
    }
  }, []);

  const control = useMemo<LocaleControl>(() => ({ locale, setLocale }), [locale, setLocale]);

  return (
    <LocaleContext.Provider value={locale}>
      <LocaleControlContext.Provider value={control}>{children}</LocaleControlContext.Provider>
    </LocaleContext.Provider>
  );
}
