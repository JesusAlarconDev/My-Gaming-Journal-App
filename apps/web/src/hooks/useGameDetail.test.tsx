import { renderHook, waitFor } from '@testing-library/react';
import { services } from '@/services';
import { useFastServices } from '@/test/fastServices';
import { useGameDetail } from './useGameDetail';

describe('useGameDetail', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('finds a game that has an entry', async () => {
    useFastServices();
    const { result } = renderHook(() => useGameDetail('game-hades'));
    await waitFor(() => expect(result.current.status).toBe('success'));
    const state = result.current;
    if (state.status !== 'success') throw new Error('not loaded');
    expect(state.item?.game.title).toBe('Hades');
    expect(state.item?.entry).toBeDefined();
  });

  it('finds a game that has no entry', async () => {
    const { fast } = useFastServices();
    const game = await fast.games.createGame('Mi juego');
    const { result } = renderHook(() => useGameDetail(game.id));
    await waitFor(() => expect(result.current.status).toBe('success'));
    const state = result.current;
    if (state.status !== 'success') throw new Error('not loaded');
    expect(state.item?.game.title).toBe('Mi juego');
    expect(state.item?.entry).toBeUndefined();
  });

  it('finds nothing for an unknown id', async () => {
    useFastServices();
    const { result } = renderHook(() => useGameDetail('game-nope'));
    await waitFor(() => expect(result.current.status).toBe('success'));
    const state = result.current;
    if (state.status !== 'success') throw new Error('not loaded');
    expect(state.item).toBeUndefined();
  });

  it('is in error when the services fail', async () => {
    vi.spyOn(services.games, 'listGames').mockRejectedValue(new Error('boom'));
    const { result } = renderHook(() => useGameDetail('game-hades'));
    await waitFor(() => expect(result.current.status).toBe('error'));
  });
});
