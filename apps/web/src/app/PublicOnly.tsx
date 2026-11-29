import { Navigate, Outlet, useSearchParams } from 'react-router-dom';
import { LoadingState } from '@/components/ui/LoadingState';
import { useSession } from '@/hooks/useSession';
import { safeRedirect } from '@/lib/safeRedirect';

/**
 * The sign-in and sign-up pages. Once the player is signed in (also right after doing it here)
 * they go where they were heading, or to the start page.
 */
export function PublicOnly() {
  const { session } = useSession();
  const [params] = useSearchParams();
  if (session.status === 'restoring') return <LoadingState />;
  if (session.status === 'signedIn') {
    return <Navigate to={safeRedirect(params.get('next'))} replace />;
  }
  return <Outlet />;
}
