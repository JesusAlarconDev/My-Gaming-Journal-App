import { act, renderHook, waitFor } from '@testing-library/react';
import type { Bookmark } from '@game-journal/contracts';
import { services } from '@/services';
import { ServiceError } from '@/services/errors';
import { useBookmarks } from './useBookmarks';

const bookmark = (entryId: string, color: Bookmark['color'] = 'sage'): Bookmark => ({
  entryId,
  userId: 'u1',
  style: 'ribbon',
  color,
  createdAt: '2026-11-26T00:00:00.000Z',
});

/** A promise the test settles by hand, to look at the state while the service is still working. */
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

async function loaded(list: Bookmark[]) {
  vi.spyOn(services.bookmarks, 'listBookmarks').mockResolvedValue(list);
  const hook = renderHook(() => useBookmarks());
  await waitFor(() => expect(hook.result.current.status).toBe('success'));
  return hook;
}

describe('useBookmarks', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('has none while loading, then the ones of the service', async () => {
    vi.spyOn(services.bookmarks, 'listBookmarks').mockResolvedValue([bookmark('e1')]);
    const { result } = renderHook(() => useBookmarks());
    expect(result.current.status).toBe('loading');
    expect(result.current.bookmarks).toEqual([]);
    await waitFor(() => expect(result.current.bookmarks).toEqual([bookmark('e1')]));
  });

  it('has none when loading fails', async () => {
    vi.spyOn(services.bookmarks, 'listBookmarks').mockRejectedValue(new Error('down'));
    const { result } = renderHook(() => useBookmarks());
    await waitFor(() => expect(result.current.status).toBe('error'));
    expect(result.current.bookmarks).toEqual([]);
  });

  it('shows a new bookmark before the service answers, as a ribbon in the next free colour', async () => {
    const { result } = await loaded([bookmark('e1', 'sage')]);
    const answer = deferred<Bookmark>();
    const add = vi.spyOn(services.bookmarks, 'addBookmark').mockReturnValue(answer.promise);

    let done!: Promise<void>;
    act(() => {
      done = result.current.add('e2');
    });
    expect(add).toHaveBeenCalledWith('e2', { style: 'ribbon', color: 'rose' });
    expect(result.current.bookmarks.map((b) => [b.entryId, b.color])).toEqual([
      ['e1', 'sage'],
      ['e2', 'rose'],
    ]);

    await act(async () => {
      answer.resolve(bookmark('e2', 'rose'));
      await done;
    });
    expect(result.current.bookmarks).toEqual([bookmark('e1', 'sage'), bookmark('e2', 'rose')]);
  });

  it('changes the look at once and keeps what the service saved', async () => {
    const { result } = await loaded([bookmark('e1')]);
    const answer = deferred<Bookmark>();
    vi.spyOn(services.bookmarks, 'updateBookmark').mockReturnValue(answer.promise);

    let done!: Promise<void>;
    act(() => {
      done = result.current.update('e1', { style: 'washi', color: 'blue' });
    });
    expect(result.current.bookmarks[0]).toMatchObject({ style: 'washi', color: 'blue' });
    await act(async () => {
      answer.resolve({ ...bookmark('e1'), style: 'washi', color: 'blue' });
      await done;
    });
    expect(result.current.bookmarks).toEqual([
      { ...bookmark('e1'), style: 'washi', color: 'blue' },
    ]);
  });

  it('removes at once', async () => {
    const { result } = await loaded([bookmark('e1'), bookmark('e2', 'rose')]);
    vi.spyOn(services.bookmarks, 'removeBookmark').mockResolvedValue();
    await act(() => result.current.remove('e1'));
    expect(result.current.bookmarks).toEqual([bookmark('e2', 'rose')]);
  });

  it.each([
    ['adding', 'addBookmark', (api: ReturnType<typeof useBookmarks>) => api.add('e2')],
    [
      'changing',
      'updateBookmark',
      (api: ReturnType<typeof useBookmarks>) => api.update('e1', { style: 'tab', color: 'gold' }),
    ],
    ['removing', 'removeBookmark', (api: ReturnType<typeof useBookmarks>) => api.remove('e1')],
  ] as const)('goes back to how it was and rejects when %s fails', async (_case, method, run) => {
    const { result } = await loaded([bookmark('e1')]);
    const failure = new ServiceError('bookmark_limit', 'full');
    vi.spyOn(services.bookmarks, method).mockRejectedValue(failure);

    let outcome: unknown;
    await act(async () => {
      outcome = await run(result.current).catch((error: unknown) => error);
    });
    expect(outcome).toBe(failure);
    expect(result.current.bookmarks).toEqual([bookmark('e1')]);
  });

  it('reads them again on reload', async () => {
    const { result } = await loaded([bookmark('e1')]);
    vi.spyOn(services.bookmarks, 'listBookmarks').mockResolvedValue([]);
    await act(() => result.current.reload());
    expect(result.current.bookmarks).toEqual([]);
  });
});
