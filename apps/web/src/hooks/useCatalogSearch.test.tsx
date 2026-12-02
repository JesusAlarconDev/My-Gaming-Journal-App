import { act, renderHook } from '@testing-library/react';
import { services } from '@/services';
import { ServiceError } from '@/services/errors';
import { useCatalogSearch, CATALOG_SEARCH_DELAY_MS } from './useCatalogSearch';

const hit = (title: string) => ({ igdbId: 1, title, platforms: [] });

/** Types into the hook, one value after another. */
function type(initial: string) {
  return renderHook(({ text }) => useCatalogSearch(text), { initialProps: { text: initial } });
}

const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('useCatalogSearch (012 CA 8)', () => {
  it('asks once, after the player stops typing', async () => {
    const search = vi.spyOn(services.catalog, 'search').mockResolvedValue([hit('Hollow')]);
    const { result, rerender } = type('ho');
    for (const text of ['hol', 'holl', 'hollow']) {
      await pass(100);
      rerender({ text });
    }
    expect(result.current.status).toBe('loading');
    expect(search).not.toHaveBeenCalled();
    await pass(CATALOG_SEARCH_DELAY_MS);
    expect(search.mock.calls).toEqual([['hollow']]);
    expect(result.current).toMatchObject({ status: 'success', hits: [hit('Hollow')] });
  });

  it('does not ask for less than two characters', async () => {
    const search = vi.spyOn(services.catalog, 'search');
    const { result } = type(' h ');
    await pass(1000);
    expect(result.current.status).toBe('idle');
    expect(search).not.toHaveBeenCalled();
  });

  it('ignores a late answer to an older text', async () => {
    const answers = new Map<string, (title: string) => void>();
    vi.spyOn(services.catalog, 'search').mockImplementation(
      (text) =>
        new Promise((resolve) => {
          answers.set(text, (title) => resolve([hit(title)]));
        }),
    );
    const { result, rerender } = type('doom');
    await pass(CATALOG_SEARCH_DELAY_MS);
    rerender({ text: 'hades' });
    await pass(CATALOG_SEARCH_DELAY_MS);
    await act(async () => answers.get('hades')!('Hades'));
    await act(async () => answers.get('doom')!('Doom'));
    expect(result.current).toMatchObject({ status: 'success', hits: [hit('Hades')] });
  });

  it('asks at once when submitted, and again after a failure', async () => {
    const search = vi
      .spyOn(services.catalog, 'search')
      .mockRejectedValueOnce(new ServiceError('provider_unavailable', 'down'))
      .mockResolvedValue([hit('Doom')]);
    const { result } = type('doom');
    act(() => result.current.submit());
    await pass(0);
    expect(result.current.status).toBe('error');
    act(() => result.current.submit());
    expect(result.current.status).toBe('loading');
    await pass(0);
    expect(result.current.status).toBe('success');
    expect(search).toHaveBeenCalledTimes(2);
  });
});
