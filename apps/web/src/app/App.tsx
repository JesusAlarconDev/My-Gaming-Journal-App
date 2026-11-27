import { createBrowserRouter, RouterProvider } from 'react-router-dom';
import { LocaleGate } from './LocaleGate';
import { routes } from './routes';

const router = createBrowserRouter(routes);

export function App() {
  return (
    <LocaleGate>
      <RouterProvider router={router} />
    </LocaleGate>
  );
}
