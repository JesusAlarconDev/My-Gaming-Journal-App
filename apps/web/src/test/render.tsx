import type { ReactElement } from 'react';
import { render as renderWithTestingLibrary, type RenderOptions } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

/**
 * `render` for pieces that contain links (the title of an entry leads to the page of its game), so
 * they have a router around them, as they do in the app. Tests that navigate use `renderRoutes`.
 */
export function render(ui: ReactElement, options?: Omit<RenderOptions, 'wrapper'>) {
  return renderWithTestingLibrary(ui, { wrapper: MemoryRouter, ...options });
}
