import type { User } from '@game-journal/contracts';
import { act, render, renderHook, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { useLocale } from '@/hooks/useLocale';
import { formatDecimal } from '@/lib/format';
import { getLocale, translate, useT } from '@/lib/i18n';
import { services } from '@/services';
import { LocaleProvider } from './LocaleProvider';

afterEach(() => vi.restoreAllMocks());

const USER: User = {
  id: 'user-1',
  email: 'alex@example.com',
  displayName: 'Alex',
  preferences: {},
  createdAt: '',
};

function Probe() {
  const t = useT();
  const { locale, setLocale } = useLocale();
  return (
    <>
      <p>{t('nav.journal')}</p>
      <p>{formatDecimal(1.5)}</p>
      <p data-testid="locale">{locale}</p>
      <button onClick={() => void setLocale('en').catch(() => {})}>en</button>
      <button onClick={() => void setLocale('es').catch(() => {})}>es</button>
    </>
  );
}

/** A promise the test settles by hand, to answer the service calls in any order. */
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('LocaleProvider', () => {
  it('translates in its language and sets the language of the document', () => {
    render(
      <LocaleProvider initialLocale="en">
        <Probe />
      </LocaleProvider>,
    );
    expect(screen.getByText(translate('en', 'nav.journal'))).toBeInTheDocument();
    expect(document.documentElement.lang).toBe('en');
    expect(getLocale()).toBe('en');
    expect(screen.getByText('1.5')).toBeInTheDocument();
  });

  it('changes at once and saves the choice', async () => {
    const save = vi.spyOn(services.users, 'updatePreferences').mockResolvedValue(USER);
    render(
      <LocaleProvider initialLocale="es">
        <Probe />
      </LocaleProvider>,
    );
    expect(screen.getByText('1,5')).toBeInTheDocument();
    act(() => screen.getByRole('button', { name: 'en' }).click());
    expect(screen.getByTestId('locale')).toHaveTextContent('en');
    expect(screen.getByText('1.5')).toBeInTheDocument();
    await waitFor(() => expect(document.documentElement.lang).toBe('en'));
    expect(save).toHaveBeenCalledWith({ locale: 'en' });
  });

  it('goes back to the saved language and rejects when saving fails', async () => {
    vi.spyOn(services.users, 'updatePreferences').mockRejectedValue(new Error('boom'));
    const wrapper = ({ children }: { children: ReactNode }) => (
      <LocaleProvider initialLocale="es">{children}</LocaleProvider>
    );
    const { result } = renderHook(() => useLocale(), { wrapper });
    let failure: unknown;
    await act(async () => {
      failure = await result.current.setLocale('en').catch((error: unknown) => error);
    });
    expect(failure).toBeInstanceOf(Error);
    expect(result.current.locale).toBe('es');
    expect(document.documentElement.lang).toBe('es');
  });

  it('keeps the last change when an older one answers later', async () => {
    const first = deferred<User>();
    const second = deferred<User>();
    vi.spyOn(services.users, 'updatePreferences')
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise);
    render(
      <LocaleProvider initialLocale="es">
        <Probe />
      </LocaleProvider>,
    );
    act(() => screen.getByRole('button', { name: 'en' }).click());
    act(() => screen.getByRole('button', { name: 'es' }).click());
    await act(async () => second.resolve(USER));
    await act(async () => first.reject(new Error('late')));
    expect(screen.getByTestId('locale')).toHaveTextContent('es');
  });

  it('keeps the newer change when an older one fails after it', async () => {
    const first = deferred<User>();
    const second = deferred<User>();
    vi.spyOn(services.users, 'updatePreferences')
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise)
      .mockResolvedValue(USER);
    render(
      <LocaleProvider initialLocale="es">
        <Probe />
      </LocaleProvider>,
    );
    act(() => screen.getByRole('button', { name: 'en' }).click());
    act(() => screen.getByRole('button', { name: 'es' }).click());
    act(() => screen.getByRole('button', { name: 'en' }).click());
    await act(async () => first.reject(new Error('late')));
    expect(screen.getByTestId('locale')).toHaveTextContent('en');
    await act(async () => second.resolve(USER));
  });
});

describe('useLocale', () => {
  it('fails outside the provider', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => renderHook(() => useLocale())).toThrow(/LocaleProvider/);
  });
});
