import type { ReactElement, ReactNode } from 'react';
import { render as renderWithTestingLibrary, type RenderOptions } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { LocaleProvider } from '@/app/LocaleProvider';
import { SessionProvider } from '@/app/SessionProvider';
import { SIGNED_IN } from './renderRoutes';

function Wrapper({ children }: { children: ReactNode }) {
  return (
    <SessionProvider initial={SIGNED_IN}>
      <LocaleProvider initialLocale="es">
        <MemoryRouter>{children}</MemoryRouter>
      </LocaleProvider>
    </SessionProvider>
  );
}

/**
 * `render` for pieces that contain links (the title of an entry leads to the page of its game), so
 * they have a router around them, as they do in the app, and a language (Spanish). Tests that
 * navigate use `renderRoutes`.
 */
export function render(ui: ReactElement, options?: Omit<RenderOptions, 'wrapper'>) {
  return renderWithTestingLibrary(ui, { wrapper: Wrapper, ...options });
}
