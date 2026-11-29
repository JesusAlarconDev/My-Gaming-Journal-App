import type { ReactElement } from 'react';
import { render } from '@testing-library/react';
import {
  Link,
  Outlet,
  RouterProvider,
  createMemoryRouter,
  type RouteObject,
} from 'react-router-dom';
import type { Locale } from '@game-journal/contracts';
import { LocaleProvider } from '@/app/LocaleProvider';
import { SessionProvider } from '@/app/SessionProvider';
import type { SessionState } from '@/hooks/useSession';
import { MOCK_USER } from '@/services/mock/data/users';

/** Views are tested signed in as the sample player, like the mock (`test/services.ts`). */
export const SIGNED_IN: SessionState = { status: 'signedIn', user: MOCK_USER };

/**
 * Renders views inside a data router, which `useBlocker` and the navigation state need, in a
 * language (Spanish unless `locale` says otherwise). The router is returned so a test can read
 * where the app is (`router.state.location`).
 */
export function renderRoutes(
  routes: RouteObject[],
  initialEntries: Parameters<typeof createMemoryRouter>[1],
  locale: Locale = 'es',
  session: SessionState = SIGNED_IN,
) {
  const router = createMemoryRouter(routes, initialEntries);
  const result = render(
    <SessionProvider initial={session}>
      <LocaleProvider initialLocale={locale}>
        <RouterProvider router={router} />
      </LocaleProvider>
    </SessionProvider>,
  );
  return { router, ...result };
}

/** One view on any path, for the tests that do not navigate. */
export function renderView(view: ReactElement) {
  return renderRoutes([{ path: '*', element: view }], { initialEntries: ['/'] });
}

/**
 * The pages that talk to each other (Collection → Journal → away), under a layout with a link out
 * so a test can leave the journal the way the player does.
 */
export function renderApp(
  pages: {
    journal: ReactElement;
    collection: ReactElement;
    game?: ReactElement;
    profile?: ReactElement;
  },
  initialEntry: string | { pathname: string; state?: unknown } = '/journal',
) {
  return renderRoutes(
    [
      {
        path: '/',
        element: (
          <>
            <nav>
              <Link to="/collection">Ir a la colección</Link>
              <Link to="/profile">Ir al perfil</Link>
            </nav>
            <Outlet />
          </>
        ),
        children: [
          { index: true, element: <p>Inicio</p> },
          { path: 'journal', element: pages.journal },
          { path: 'collection', element: pages.collection },
          ...(pages.game ? [{ path: 'collection/:gameId', element: pages.game }] : []),
          { path: 'profile', element: pages.profile ?? <p>Perfil</p> },
        ],
      },
    ],
    { initialEntries: [initialEntry] },
  );
}
