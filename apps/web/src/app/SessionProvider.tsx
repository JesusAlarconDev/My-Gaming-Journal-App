import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { SessionContext, type SessionControl, type SessionState } from '@/hooks/useSession';
import { services } from '@/services';

interface SessionProviderProps {
  children: ReactNode;
  /** Starts from this state instead of asking for the browser's session (tests). */
  initial?: SessionState;
}

/**
 * Knows whether the player is signed in. On start it asks for the session the browser kept (the
 * refresh cookie); later it hears when the session ends on its own.
 */
export function SessionProvider({ children, initial }: SessionProviderProps) {
  const [session, setSession] = useState<SessionState>(initial ?? { status: 'restoring' });
  const restore = initial === undefined;

  useEffect(() => {
    if (!restore) return;
    let active = true;
    services.auth.restoreSession().then(
      (user) => {
        if (active) setSession(user ? { status: 'signedIn', user } : { status: 'signedOut' });
      },
      // Without the API there is no session to show; the sign-in page says it cannot connect.
      () => {
        if (active) setSession({ status: 'signedOut' });
      },
    );
    return () => {
      active = false;
    };
  }, [restore]);

  useEffect(
    () =>
      services.auth.onSessionExpired(() => setSession({ status: 'signedOut', reason: 'expired' })),
    [],
  );

  const control = useMemo<SessionControl>(
    () => ({
      session,
      login: async (input) => {
        setSession({ status: 'signedIn', user: await services.auth.login(input) });
      },
      register: async (input) => {
        setSession({ status: 'signedIn', user: await services.auth.register(input) });
      },
      logout: async () => {
        await services.auth.logout();
        setSession({ status: 'signedOut' });
      },
      logoutAll: async () => {
        await services.auth.logoutAll();
        setSession({ status: 'signedOut' });
      },
      changePassword: (input) => services.auth.changePassword(input),
    }),
    [session],
  );

  return <SessionContext.Provider value={control}>{children}</SessionContext.Provider>;
}
