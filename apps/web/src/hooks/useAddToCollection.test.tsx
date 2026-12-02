import { act, renderHook, waitFor } from '@testing-library/react';
import { services } from '@/services';
import { useFastServices } from '@/test/fastServices';
import { useAddToCollection } from './useAddToCollection';
import { useCatalogGame } from './useCatalogGame';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('useAddToCollection', () => {
  it('adds the game and answers its id in the collection', async () => {
    useFastServices();
    const { result } = renderHook(() => useAddToCollection());
    const id = await act(() => result.current.add(102));
    expect((await services.games.getGame(id!))?.igdbId).toBe(102);
    expect(result.current.adding).toBeUndefined();
  });

  it('answers the existing id for a game already there', async () => {
    useFastServices();
    const { result } = renderHook(() => useAddToCollection());
    expect(await act(() => result.current.add(101))).toBe('game-hollow');
  });

  it('runs one addition at a time and passes on a failure', async () => {
    const { fast } = useFastServices();
    const { result } = renderHook(() => useAddToCollection());
    await act(async () => {
      const first = result.current.add(102);
      expect(await result.current.add(103)).toBeUndefined();
      await first;
    });
    fast.failCatalog(true);
    await act(async () => {
      await expect(result.current.add(103)).rejects.toMatchObject({
        code: 'provider_unavailable',
      });
    });
  });
});

describe('useCatalogGame', () => {
  it('loads the page, or nothing for an unknown game', async () => {
    useFastServices();
    const found = renderHook(() => useCatalogGame(101));
    await waitFor(() => expect(found.result.current.status).toBe('success'));
    expect(found.result.current).toMatchObject({
      data: { title: 'Hollow Knight', collectionGameId: 'game-hollow' },
    });
    const missing = renderHook(() => useCatalogGame(999));
    await waitFor(() => expect(missing.result.current.status).toBe('success'));
    expect(missing.result.current).toMatchObject({ data: undefined });
  });
});
