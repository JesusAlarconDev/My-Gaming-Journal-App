import { render, screen } from '@testing-library/react';
import type { Locale } from '@game-journal/contracts';
import { LocaleProvider } from '@/app/LocaleProvider';
import { ServiceError } from '@/services';
import { ErrorState } from './ErrorState';

function renderIn(locale: Locale, error?: unknown) {
  render(
    <LocaleProvider initialLocale={locale}>
      <ErrorState error={error} />
    </LocaleProvider>,
  );
  return screen.getByRole('alert');
}

describe('ErrorState', () => {
  it.each([
    [
      'es',
      new ServiceError('internal', 'boom'),
      'Error de servidor. Inténtalo de nuevo más tarde.',
    ],
    [
      'es',
      new ServiceError('network', 'offline'),
      'No se puede conectar con el servidor. Inténtalo de nuevo más tarde.',
    ],
    [
      'es',
      new ServiceError('not_found', 'gone'),
      'No se pudo cargar la información. Inténtalo de nuevo más tarde.',
    ],
    ['es', new Error('boom'), 'No se pudo cargar la información. Inténtalo de nuevo más tarde.'],
    ['es', undefined, 'No se pudo cargar la información. Inténtalo de nuevo más tarde.'],
    [
      'es',
      new ServiceError('provider_unavailable', 'down'),
      'El catálogo de juegos no responde ahora mismo. Inténtalo de nuevo más tarde.',
    ],
    [
      'en',
      new ServiceError('provider_unavailable', 'down'),
      'The game catalogue is not answering right now. Please try again later.',
    ],
    [
      'es',
      new ServiceError('storage_unavailable', 'down'),
      'No se pueden guardar imágenes ahora mismo.',
    ],
    ['en', new ServiceError('storage_unavailable', 'down'), 'Pictures cannot be saved right now.'],
    ['en', new ServiceError('internal', 'boom'), 'Server error. Please try again later.'],
    [
      'en',
      new ServiceError('network', 'offline'),
      "Can't connect to the server. Please try again later.",
    ],
    ['en', new Error('boom'), 'The information could not be loaded. Please try again later.'],
  ] as const)('in %s, says what went wrong (%s)', (locale, error, message) => {
    expect(renderIn(locale, error)).toHaveTextContent(message);
  });
});
