import { renderHook } from '@testing-library/react';
import type { Game, JournalEntry } from '@game-journal/contracts';
import { services } from '@/services';
import { useJournalActions } from './useJournalActions';

const ENTRY: JournalEntry = {
  id: 'e1',
  userId: 'u1',
  gameId: 'g1',
  status: 'playing',
  loggedAt: '2026-01-01T00:00:00.000Z',
  images: [],
};
const GAME: Game = { id: 'g1', title: 'Hades', platforms: [], genres: [] };

describe('useJournalActions', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('creates an entry through the journal service', async () => {
    const spy = vi.spyOn(services.journal, 'createEntry').mockResolvedValueOnce(ENTRY);
    const { result } = renderHook(() => useJournalActions());
    const input = { gameId: 'g1', status: 'playing' as const };
    await expect(result.current.createEntry(input)).resolves.toBe(ENTRY);
    expect(spy).toHaveBeenCalledWith(input);
  });

  it('updates an entry through the journal service', async () => {
    const spy = vi.spyOn(services.journal, 'updateEntry').mockResolvedValueOnce(ENTRY);
    const { result } = renderHook(() => useJournalActions());
    const input = { status: 'completed' as const, rating: 5 as const };
    await expect(result.current.updateEntry('e1', input)).resolves.toBe(ENTRY);
    expect(spy).toHaveBeenCalledWith('e1', input);
  });

  it('creates a game through the game service', async () => {
    const spy = vi.spyOn(services.games, 'createGame').mockResolvedValueOnce(GAME);
    const { result } = renderHook(() => useJournalActions());
    await expect(result.current.createGame('Hades')).resolves.toBe(GAME);
    expect(spy).toHaveBeenCalledWith('Hades');
  });

  it('passes the error of the service on', async () => {
    vi.spyOn(services.journal, 'createEntry').mockRejectedValueOnce(new Error('boom'));
    const { result } = renderHook(() => useJournalActions());
    await expect(result.current.createEntry({ gameId: 'g1', status: 'playing' })).rejects.toThrow(
      'boom',
    );
  });

  it('returns the same object on every render', () => {
    const { result, rerender } = renderHook(() => useJournalActions());
    const first = result.current;
    rerender();
    expect(result.current).toBe(first);
  });
});
