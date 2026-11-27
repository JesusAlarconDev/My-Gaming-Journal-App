import type { Locale } from '@game-journal/contracts';
import { createContext, useContext } from 'react';

export interface LocaleControl {
  locale: Locale;
  /**
   * Changes the language at once and saves it as the player's preference. If saving fails, the
   * language goes back to the one saved before and the promise rejects.
   */
  setLocale: (locale: Locale) => Promise<void>;
}

export const LocaleControlContext = createContext<LocaleControl | null>(null);

/** The language and how to change it. Only inside `LocaleProvider`. */
export function useLocale(): LocaleControl {
  const control = useContext(LocaleControlContext);
  if (!control) throw new Error('useLocale must be used inside LocaleProvider');
  return control;
}
