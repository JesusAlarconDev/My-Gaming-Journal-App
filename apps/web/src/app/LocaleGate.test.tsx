import type { User } from '@game-journal/contracts';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useSession } from '@/hooks/useSession';
import { useT } from '@/lib/i18n';
import { services } from '@/services';
import { testServices } from '@/test/services';
import { LocaleGate } from './LocaleGate';
import { SessionProvider } from './SessionProvider';

const user = (preferences: User['preferences'], id = 'user-1'): User => ({
  id,
  email: 'alex@example.com',
  displayName: 'Alex',
  preferences,
  createdAt: '2024-03-12T10:00:00.000Z',
});

function Child() {
  const t = useT();
  const { logout, login } = useSession();
  return (
    <>
      <p data-testid="child">{t('common.loading') === 'Cargando…' ? 'es' : 'en'}</p>
      <button onClick={() => void logout()}>out</button>
      <button onClick={() => void login({ email: 'a@b.co', password: 'x' })}>in</button>
    </>
  );
}

function browserSays(...languages: string[]) {
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(languages);
}

/** Resolves the session the browser kept only when the test says so. */
function holdSession() {
  let resolve!: (value: User | undefined) => void;
  vi.spyOn(services.auth, 'restoreSession').mockReturnValue(
    new Promise<User | undefined>((res) => {
      resolve = res;
    }),
  );
  return (value: User | undefined) => resolve(value);
}

const renderGate = () =>
  render(
    <SessionProvider>
      <LocaleGate>
        <Child />
      </LocaleGate>
    </SessionProvider>,
  );

afterEach(() => vi.restoreAllMocks());

describe('LocaleGate', () => {
  it('says it is loading, in the language of the browser, until the session arrives', async () => {
    browserSays('es-ES');
    const answer = holdSession();
    renderGate();
    expect(screen.getByRole('status')).toHaveTextContent('Cargando…');
    expect(screen.queryByTestId('child')).not.toBeInTheDocument();
    answer(user({}));
    expect(await screen.findByTestId('child')).toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('says it is loading in English when the browser speaks English', () => {
    browserSays('en-US');
    holdSession();
    renderGate();
    expect(screen.getByRole('status')).toHaveTextContent('Loading…');
  });

  it('uses the saved language of the player even when the browser speaks another one', async () => {
    browserSays('en-US');
    vi.spyOn(services.auth, 'restoreSession').mockResolvedValue(user({ locale: 'es' }));
    renderGate();
    expect(await screen.findByTestId('child')).toHaveTextContent('es');
    await waitFor(() => expect(document.documentElement.lang).toBe('es'));
  });

  it.each([
    [['es-ES'], 'es'],
    [['en-US'], 'en'],
    [['fr-FR'], 'en'],
  ])('without a saved language, follows the browser: %j → %s', async (languages, expected) => {
    browserSays(...languages);
    vi.spyOn(services.auth, 'restoreSession').mockResolvedValue(user({}));
    const save = vi.spyOn(services.users, 'updatePreferences');
    renderGate();
    await screen.findByTestId('child');
    await waitFor(() => expect(document.documentElement.lang).toBe(expected));
    // Detecting the language is not choosing it: nothing is saved.
    expect(save).not.toHaveBeenCalled();
  });

  it('follows the browser before signing in, and when the session cannot be read (CA 21)', async () => {
    browserSays('en-GB');
    vi.spyOn(services.auth, 'restoreSession').mockResolvedValue(undefined);
    renderGate();
    expect(await screen.findByTestId('child')).toHaveTextContent('en');
    await waitFor(() => expect(document.documentElement.lang).toBe('en'));
  });

  it('takes the language of whoever signs in, and the browser’s again after signing out (CA 21)', async () => {
    browserSays('en-US');
    vi.spyOn(services.auth, 'restoreSession').mockResolvedValue(undefined);
    vi.spyOn(services.auth, 'login').mockResolvedValue(user({ locale: 'es' }));
    vi.spyOn(services.auth, 'logout').mockResolvedValue(undefined);
    renderGate();
    // `<html lang>` is set by an effect after the text changes: wait for both.
    const speaks = (locale: string) =>
      waitFor(() => {
        expect(screen.getByTestId('child')).toHaveTextContent(locale);
        expect(document.documentElement.lang).toBe(locale);
      });
    await speaks('en');

    fireEvent.click(screen.getByRole('button', { name: 'in' }));
    await speaks('es');

    fireEvent.click(screen.getByRole('button', { name: 'out' }));
    await speaks('en');
  });

  it('keeps the language, and the page, when the session expires on its own', async () => {
    browserSays('en-US');
    vi.spyOn(services.auth, 'restoreSession').mockResolvedValue(user({ locale: 'es' }));
    renderGate();
    const child = await screen.findByTestId('child');
    act(() => testServices.expireSession());
    expect(screen.getByTestId('child')).toBe(child);
    expect(child).toHaveTextContent('es');
  });
});
