import type { Locale } from '@game-journal/contracts';
import { useState, type ReactNode } from 'react';
import { LoadingState } from '@/components/ui/LoadingState';
import { useSession, type SessionState } from '@/hooks/useSession';
import { browserLocale } from '@/lib/i18n/detectLocale';
import { LocaleProvider } from './LocaleProvider';

interface Language {
  /** Who it belongs to: a new one starts the app over in its language. */
  key: string;
  locale: Locale;
}

const SIGNED_OUT = 'signed-out';

/**
 * The language for this session. A session that expires keeps the one it had, and with it the open
 * page (and any unsaved draft): only signing in as someone, or signing out, changes it.
 */
function languageFor(session: SessionState, current: Language, detected: Locale): Language {
  if (session.status === 'signedIn') {
    return current.key === session.user.id
      ? current
      : { key: session.user.id, locale: session.user.preferences.locale ?? detected };
  }
  if (session.status === 'signedOut' && session.reason !== 'expired') {
    return current.key === SIGNED_OUT ? current : { key: SIGNED_OUT, locale: detected };
  }
  return current;
}

/**
 * Waits for the session before painting the app, so it never shows up in another language first.
 * Meanwhile it says it is loading in the browser's language, which is also the language before
 * signing in, after signing out, and when the player never chose one.
 */
export function LocaleGate({ children }: { children: ReactNode }) {
  const { session } = useSession();
  const [detected] = useState(browserLocale);
  const [language, setLanguage] = useState<Language>({ key: SIGNED_OUT, locale: detected });

  const next = languageFor(session, language, detected);
  // Adjusting state while rendering: React renders again at once, before painting.
  if (next !== language) setLanguage(next);

  if (session.status === 'restoring') {
    return (
      <LocaleProvider key="loading" initialLocale={detected}>
        <LoadingState />
      </LocaleProvider>
    );
  }
  return (
    <LocaleProvider key={next.key} initialLocale={next.locale}>
      {children}
    </LocaleProvider>
  );
}
