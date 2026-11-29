import { useEffect, useState } from 'react';
import { Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { LoadingState } from '@/components/ui/LoadingState';
import { useSession } from '@/hooks/useSession';
import { loginPath } from '@/lib/safeRedirect';

/** What the sign-in page receives when it opens because the session ended on its own. */
export interface LoginPageState {
  sessionExpired?: boolean;
}

/**
 * The pages of a signed-in player. Without a session it leads to the sign-in page, remembering
 * where the player was. When the session ends while a page is open, the page stays on screen and
 * the app only *navigates*: a journal draft's "leave without saving?" can still hold it back.
 */
export function RequireSession() {
  const { session } = useSession();
  const location = useLocation();
  const navigate = useNavigate();
  // Whether this page was opened signed in: then losing the session navigates instead of
  // swapping the page for a redirect.
  const [openedSignedIn] = useState(session.status === 'signedIn');
  const signedOut = session.status === 'signedOut';
  const expired = signedOut && session.reason === 'expired';

  useEffect(() => {
    if (!signedOut || !openedSignedIn) return;
    const state: LoginPageState | undefined = expired ? { sessionExpired: true } : undefined;
    void navigate(loginPath(location), { state });
  }, [signedOut, expired, openedSignedIn, location, navigate]);

  if (session.status === 'restoring') return <LoadingState />;
  if (signedOut && !openedSignedIn) return <Navigate to={loginPath(location)} replace />;
  return <Outlet />;
}
