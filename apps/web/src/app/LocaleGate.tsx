import { useState, type ReactNode } from 'react';
import { LoadingState } from '@/components/ui/LoadingState';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { browserLocale } from '@/lib/i18n/detectLocale';
import { LocaleProvider } from './LocaleProvider';

/**
 * Waits for the player's saved language before painting the app, so it never shows up in another
 * language first. Meanwhile it says it is loading in the browser's language, which is also the
 * language when nothing was chosen or the preference cannot be read.
 */
export function LocaleGate({ children }: { children: ReactNode }) {
  const user = useCurrentUser();
  const [detected] = useState(browserLocale);

  if (user.status === 'loading') {
    return (
      <LocaleProvider key="loading" initialLocale={detected}>
        <LoadingState />
      </LocaleProvider>
    );
  }
  const initialLocale =
    user.status === 'success' ? (user.data.preferences.locale ?? detected) : detected;
  return (
    <LocaleProvider key="ready" initialLocale={initialLocale}>
      {children}
    </LocaleProvider>
  );
}
