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
  captures: [],
};
const GAME: Game = { id: 'g1', title: 'Hades', source: 'custom', platforms: [], genres: [] };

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

  it('removes and restores an entry through the journal service', async () => {
    const remove = vi.spyOn(services.journal, 'deleteEntry').mockResolvedValueOnce();
    const restore = vi.spyOn(services.journal, 'restoreEntry').mockResolvedValueOnce(ENTRY);
    const { result } = renderHook(() => useJournalActions());
    await expect(result.current.deleteEntry('e1')).resolves.toBeUndefined();
    await expect(result.current.restoreEntry('e1')).resolves.toBe(ENTRY);
    expect(remove).toHaveBeenCalledWith('e1');
    expect(restore).toHaveBeenCalledWith('e1');
  });

  it('uploads and removes captures through the services', async () => {
    const capture = { id: 'c1', url: '/c.png', thumbUrl: '/c.png' };
    const upload = vi.spyOn(services.captures, 'upload').mockResolvedValueOnce(capture);
    const remove = vi.spyOn(services.journal, 'removeCapture').mockResolvedValueOnce(ENTRY);
    const { result } = renderHook(() => useJournalActions());
    const image = new Blob(['x'], { type: 'image/png' });
    await expect(result.current.uploadCapture(image)).resolves.toBe(capture);
    await expect(result.current.removeCapture('e1', 'c1')).resolves.toBe(ENTRY);
    expect(upload).toHaveBeenCalledWith(image);
    expect(remove).toHaveBeenCalledWith('e1', 'c1');
  });

  it('removes and restores a game through the game service', async () => {
    const remove = vi.spyOn(services.games, 'deleteGame').mockResolvedValueOnce();
    const restore = vi.spyOn(services.games, 'restoreGame').mockResolvedValueOnce(GAME);
    const { result } = renderHook(() => useJournalActions());
    await expect(result.current.deleteGame('g1')).resolves.toBeUndefined();
    await expect(result.current.restoreGame('g1')).resolves.toBe(GAME);
    expect(remove).toHaveBeenCalledWith('g1');
    expect(restore).toHaveBeenCalledWith('g1');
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
