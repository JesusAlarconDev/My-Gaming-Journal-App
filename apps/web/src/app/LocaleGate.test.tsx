import type { User } from '@game-journal/contracts';
import { render, screen } from '@testing-library/react';
import { useT } from '@/lib/i18n';
import { services } from '@/services';
import { LocaleGate } from './LocaleGate';

const user = (preferences: User['preferences']): User => ({
  id: 'user-1',
  email: 'alex@example.com',
  displayName: 'Alex',
  preferences,
  createdAt: '2024-03-12T10:00:00.000Z',
});

function Child() {
  const t = useT();
  return <p data-testid="child">{t('common.loading') === 'Cargando…' ? 'es' : 'en'}</p>;
}

function browserSays(...languages: string[]) {
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(languages);
}

/** Resolves the current user only when the test says so. */
function holdUser() {
  let resolve!: (value: User) => void;
  vi.spyOn(services.users, 'getCurrentUser').mockReturnValue(
    new Promise<User>((res) => {
      resolve = res;
    }),
  );
  return (value: User) => resolve(value);
}

afterEach(() => vi.restoreAllMocks());

describe('LocaleGate', () => {
  it('says it is loading, in the language of the browser, until the preference arrives', async () => {
    browserSays('es-ES');
    const answer = holdUser();
    render(
      <LocaleGate>
        <Child />
      </LocaleGate>,
    );
    expect(screen.getByRole('status')).toHaveTextContent('Cargando…');
    expect(screen.queryByTestId('child')).not.toBeInTheDocument();
    answer(user({}));
    expect(await screen.findByTestId('child')).toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('says it is loading in English when the browser speaks English', () => {
    browserSays('en-US');
    holdUser();
    render(
      <LocaleGate>
        <Child />
      </LocaleGate>,
    );
    expect(screen.getByRole('status')).toHaveTextContent('Loading…');
  });

  it('uses the saved language even when the browser speaks another one', async () => {
    browserSays('en-US');
    vi.spyOn(services.users, 'getCurrentUser').mockResolvedValue(user({ locale: 'es' }));
    render(
      <LocaleGate>
        <Child />
      </LocaleGate>,
    );
    expect(await screen.findByTestId('child')).toHaveTextContent('es');
    expect(document.documentElement.lang).toBe('es');
  });

  it.each([
    [['es-ES'], 'es'],
    [['en-US'], 'en'],
    [['fr-FR'], 'en'],
  ])('without a saved language, follows the browser: %j → %s', async (languages, expected) => {
    browserSays(...languages);
    vi.spyOn(services.users, 'getCurrentUser').mockResolvedValue(user({}));
    const save = vi.spyOn(services.users, 'updatePreferences');
    render(
      <LocaleGate>
        <p data-testid="ready" />
      </LocaleGate>,
    );
    await screen.findByTestId('ready');
    expect(document.documentElement.lang).toBe(expected);
    // Detecting the language is not choosing it: nothing is saved.
    expect(save).not.toHaveBeenCalled();
  });

  it('follows the browser when the preference cannot be read', async () => {
    browserSays('en-GB');
    vi.spyOn(services.users, 'getCurrentUser').mockRejectedValue(new Error('boom'));
    render(
      <LocaleGate>
        <p data-testid="ready" />
      </LocaleGate>,
    );
    await screen.findByTestId('ready');
    expect(document.documentElement.lang).toBe('en');
  });
});
