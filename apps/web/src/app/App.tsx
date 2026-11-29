import { createBrowserRouter, RouterProvider } from 'react-router-dom';
import { LocaleGate } from './LocaleGate';
import { routes } from './routes';
import { SessionProvider } from './SessionProvider';

const router = createBrowserRouter(routes);

export function App() {
  return (
    <SessionProvider>
      <LocaleGate>
        <RouterProvider router={router} />
      </LocaleGate>
    </SessionProvider>
  );
}
