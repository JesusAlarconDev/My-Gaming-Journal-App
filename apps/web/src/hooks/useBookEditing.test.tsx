import { act, renderHook } from '@testing-library/react';
import type { JournalEntry } from '@game-journal/contracts';
import { COMPLETE_ENTRY, makeItem } from '@/features/journal/testItems';
import { ServiceError, services } from '@/services';
import { useBookEditing } from './useBookEditing';

const SAVED: JournalEntry = {
  id: 'saved-1',
  userId: 'u1',
  gameId: 'g1',
  status: 'playing',
  loggedAt: '2026-11-09T10:00:00.000Z',
  captures: [],
};

const ITEM = makeItem({ id: 'e1', ...COMPLETE_ENTRY });
const OTHER_ITEM = makeItem({ id: 'e2', gameId: 'g2' }, { id: 'g2', title: 'Celeste' });

// happy-dom cannot decode a picture: the file goes on as it is.
vi.mock('@/lib/prepareCapture', () => ({ prepareCapture: async (file: Blob) => file }));

const setup = (options: Parameters<typeof useBookEditing>[0] = {}) =>
  renderHook(() => useBookEditing({ today: () => '2026-11-09', ...options }));

afterEach(() => {
  vi.restoreAllMocks();
});

describe('useBookEditing: modes and the draft', () => {
  it('starts in reading mode with an empty draft that is not dirty', () => {
    const { result } = setup();
    expect(result.current.mode).toBe('reading');
    expect(result.current.dirty).toBe(false);
    expect(result.current.confirming).toBe(false);
    expect(result.current.draft.game).toBeUndefined();
    expect(result.current.editingEntryId).toBeUndefined();
  });

  describe('startNew', () => {
    it('opens a new entry with an empty draft', () => {
      const { result } = setup();
      act(() => result.current.startNew());
      expect(result.current.mode).toBe('new');
      expect(result.current.draft.game).toBeUndefined();
      expect(result.current.dirty).toBe(false);
    });

    it('can start with the game already chosen, which is not a change', () => {
      const { result } = setup();
      act(() => result.current.startNew('g7'));
      expect(result.current.draft.game).toEqual({ kind: 'existing', gameId: 'g7' });
      expect(result.current.dirty).toBe(false);
    });

    it('is ignored while a new entry is already being written, keeping what was written', () => {
      const { result } = setup();
      act(() => result.current.startNew());
      act(() => result.current.setField('review', 'texto'));
      act(() => result.current.startNew('g7'));
      expect(result.current.draft.review).toBe('texto');
      expect(result.current.draft.game).toBeUndefined();
    });

    it('is ignored while an entry is being edited', () => {
      const { result } = setup();
      act(() => result.current.startEdit(ITEM));
      act(() => result.current.startNew());
      expect(result.current.mode).toBe('editing');
    });
  });

  describe('startEdit', () => {
    it('opens the entry with its own values, which is not a change', () => {
      const { result } = setup();
      act(() => result.current.startEdit(ITEM));
      expect(result.current.mode).toBe('editing');
      expect(result.current.editingEntryId).toBe('e1');
      expect(result.current.draft.review).toBe(COMPLETE_ENTRY.review);
      expect(result.current.draft.status).toBe('completed');
      expect(result.current.draft.game).toEqual({ kind: 'existing', gameId: 'g1' });
      expect(result.current.dirty).toBe(false);
    });

    it('is ignored while another entry is being edited or a new one written', () => {
      const { result } = setup();
      act(() => result.current.startEdit(ITEM));
      act(() => result.current.startEdit(OTHER_ITEM));
      expect(result.current.editingEntryId).toBe('e1');

      const second = setup();
      act(() => second.result.current.startNew());
      act(() => second.result.current.startEdit(ITEM));
      expect(second.result.current.mode).toBe('new');
    });
  });

  describe('setField', () => {
    it('makes the draft dirty, and clean again when the change is undone', () => {
      const { result } = setup();
      act(() => result.current.startEdit(ITEM));
      act(() => result.current.setField('review', 'otra cosa'));
      expect(result.current.dirty).toBe(true);
      act(() => result.current.setField('review', COMPLETE_ENTRY.review!));
      expect(result.current.dirty).toBe(false);
    });

    it('is dirty after choosing a game on the new page', () => {
      const { result } = setup();
      act(() => result.current.startNew());
      act(() => result.current.setField('game', { kind: 'existing', gameId: 'g1' }));
      expect(result.current.dirty).toBe(true);
    });
  });

  describe('guard', () => {
    it('runs the action at once while reading', () => {
      const { result } = setup();
      const action = vi.fn();
      act(() => result.current.guard(action));
      expect(action).toHaveBeenCalledTimes(1);
      expect(result.current.confirming).toBe(false);
    });

    it('runs the action and leaves the page when nothing was changed', () => {
      const { result } = setup();
      act(() => result.current.startNew());
      const action = vi.fn();
      act(() => result.current.guard(action));
      expect(action).toHaveBeenCalledTimes(1);
      expect(result.current.mode).toBe('reading');
    });

    it('holds the action and asks when there are changes', () => {
      const { result } = setup();
      act(() => result.current.startNew());
      act(() => result.current.setField('review', 'texto'));
      const action = vi.fn();
      act(() => result.current.guard(action));
      expect(action).not.toHaveBeenCalled();
      expect(result.current.confirming).toBe(true);
      expect(result.current.mode).toBe('new');
    });

    it('keeps the draft and drops the action when the player stays', () => {
      const { result } = setup();
      act(() => result.current.startNew());
      act(() => result.current.setField('review', 'texto'));
      const action = vi.fn();
      act(() => result.current.guard(action));
      act(() => result.current.stay());
      expect(action).not.toHaveBeenCalled();
      expect(result.current.confirming).toBe(false);
      expect(result.current.mode).toBe('new');
      expect(result.current.draft.review).toBe('texto');
    });

    it('leaves, throws the draft away and runs the action once when the player agrees', () => {
      const { result } = setup();
      act(() => result.current.startNew());
      act(() => result.current.setField('review', 'texto'));
      const action = vi.fn();
      act(() => result.current.guard(action));
      act(() => result.current.confirmLeave());
      expect(action).toHaveBeenCalledTimes(1);
      expect(result.current.mode).toBe('reading');
      expect(result.current.draft.review).toBe('');
      expect(result.current.confirming).toBe(false);
    });

    it('lets the action start another page, as when a pencil is pressed in the middle of an edit', () => {
      const { result } = setup();
      act(() => result.current.startEdit(ITEM));
      act(() => result.current.guard(() => result.current.startNew('g7')));
      expect(result.current.mode).toBe('new');
      expect(result.current.draft.game).toEqual({ kind: 'existing', gameId: 'g7' });

      const dirty = setup();
      act(() => dirty.result.current.startNew());
      act(() => dirty.result.current.setField('review', 'texto'));
      act(() => dirty.result.current.guard(() => dirty.result.current.startEdit(ITEM)));
      act(() => dirty.result.current.confirmLeave());
      expect(dirty.result.current.mode).toBe('editing');
      expect(dirty.result.current.editingEntryId).toBe('e1');
    });

    it('does nothing when asked to confirm without a question pending', () => {
      const { result } = setup();
      act(() => result.current.startNew());
      act(() => result.current.setField('review', 'texto'));
      act(() => result.current.confirmLeave());
      expect(result.current.mode).toBe('reading');
    });
  });

  describe('discard', () => {
    it('leaves at once and then runs the callback when there is nothing to lose', () => {
      const { result } = setup();
      act(() => result.current.startEdit(ITEM));
      const after = vi.fn();
      act(() => result.current.discard(after));
      expect(result.current.mode).toBe('reading');
      expect(after).toHaveBeenCalledTimes(1);
    });

    it('asks first when there are changes, and runs the callback only after the player agrees', () => {
      const { result } = setup();
      act(() => result.current.startEdit(ITEM));
      act(() => result.current.setField('review', 'cambiada'));
      const after = vi.fn();
      act(() => result.current.discard(after));
      expect(result.current.confirming).toBe(true);
      expect(after).not.toHaveBeenCalled();
      act(() => result.current.confirmLeave());
      expect(after).toHaveBeenCalledTimes(1);
      expect(result.current.mode).toBe('reading');
    });

    it('works without a callback', () => {
      const { result } = setup();
      act(() => result.current.startNew());
      act(() => result.current.discard());
      expect(result.current.mode).toBe('reading');
    });
  });
});

describe('useBookEditing: saving', () => {
  const chooseGameAndStatus = (result: ReturnType<typeof setup>['result']) => {
    act(() => result.current.setField('game', { kind: 'existing', gameId: 'g1' }));
    act(() => result.current.setField('status', 'playing'));
  };

  it('does nothing while reading', async () => {
    const create = vi.spyOn(services.journal, 'createEntry');
    const { result } = setup();
    let saved: JournalEntry | undefined;
    await act(async () => {
      saved = await result.current.save();
    });
    expect(saved).toBeUndefined();
    expect(create).not.toHaveBeenCalled();
  });

  it('shows the errors and calls no service when the draft is not valid', async () => {
    const create = vi.spyOn(services.journal, 'createEntry');
    const createGame = vi.spyOn(services.games, 'createGame');
    const { result } = setup();
    act(() => result.current.startNew());
    await act(async () => {
      await result.current.save();
    });
    expect(Object.keys(result.current.errors).sort()).toEqual(['game', 'status']);
    expect(create).not.toHaveBeenCalled();
    expect(createGame).not.toHaveBeenCalled();
    expect(result.current.mode).toBe('new');
  });

  it('validates the days against today', async () => {
    const { result } = setup({ today: () => '2026-11-09' });
    act(() => result.current.startNew());
    chooseGameAndStatus(result);
    act(() => result.current.setField('startedAt', '2026-11-10'));
    await act(async () => {
      await result.current.save();
    });
    expect(result.current.errors.startedAt?.key).toBe('book.errors.dateInFuture');
  });

  it('clears the error of a field as soon as the player changes it', async () => {
    const { result } = setup();
    act(() => result.current.startNew());
    await act(async () => {
      await result.current.save();
    });
    act(() => result.current.setField('status', 'playing'));
    expect(result.current.errors.status).toBeUndefined();
    expect(result.current.errors.game).toBeDefined();
  });

  it('creates the entry of a game that exists and goes back to reading', async () => {
    const create = vi.spyOn(services.journal, 'createEntry').mockResolvedValueOnce(SAVED);
    const createGame = vi.spyOn(services.games, 'createGame');
    const { result } = setup();
    act(() => result.current.startNew());
    chooseGameAndStatus(result);
    act(() => result.current.setField('rating', 4));
    act(() => result.current.setField('hours', '2'));

    let saved: JournalEntry | undefined;
    await act(async () => {
      saved = await result.current.save();
    });

    expect(saved).toBe(SAVED);
    expect(create).toHaveBeenCalledWith({
      gameId: 'g1',
      status: 'playing',
      rating: 4,
      playtimeMinutes: 120,
    });
    expect(createGame).not.toHaveBeenCalled();
    expect(result.current.mode).toBe('reading');
    expect(result.current.dirty).toBe(false);
  });

  it('creates the game first when the player typed a title, then the entry of that game', async () => {
    const order: string[] = [];
    const createGame = vi.spyOn(services.games, 'createGame').mockImplementationOnce(async () => {
      order.push('game');
      return {
        id: 'game-custom-9',
        title: 'Mi juego',
        source: 'custom',
        platforms: [],
        genres: [],
      };
    });
    const create = vi.spyOn(services.journal, 'createEntry').mockImplementationOnce(async () => {
      order.push('entry');
      return SAVED;
    });
    const { result } = setup();
    act(() => result.current.startNew());
    act(() => result.current.setField('game', { kind: 'new', title: 'Mi juego' }));
    act(() => result.current.setField('status', 'backlog'));
    await act(async () => {
      await result.current.save();
    });
    expect(createGame).toHaveBeenCalledWith('Mi juego');
    expect(create).toHaveBeenCalledWith({ gameId: 'game-custom-9', status: 'backlog' });
    expect(order).toEqual(['game', 'entry']);
  });

  it('does not create the game when the draft is discarded instead of saved', () => {
    const createGame = vi.spyOn(services.games, 'createGame');
    const { result } = setup();
    act(() => result.current.startNew());
    act(() => result.current.setField('game', { kind: 'new', title: 'Mi juego' }));
    act(() => result.current.discard());
    act(() => result.current.confirmLeave());
    expect(createGame).not.toHaveBeenCalled();
  });

  it('updates the entry being edited with what the player wrote, without the game', async () => {
    const update = vi.spyOn(services.journal, 'updateEntry').mockResolvedValueOnce(SAVED);
    const { result } = setup();
    act(() => result.current.startEdit(ITEM));
    act(() => result.current.setField('review', 'Nueva reseña'));
    act(() => result.current.setField('rating', undefined));
    await act(async () => {
      await result.current.save();
    });
    expect(update).toHaveBeenCalledTimes(1);
    const [id, fields] = update.mock.calls[0]!;
    expect(id).toBe('e1');
    expect(fields).not.toHaveProperty('gameId');
    expect(fields).toMatchObject({ status: 'completed', review: 'Nueva reseña' });
    expect(fields).not.toHaveProperty('rating');
    expect(result.current.mode).toBe('reading');
  });

  it('runs onSaved with the entry before going back to reading', async () => {
    vi.spyOn(services.journal, 'createEntry').mockResolvedValueOnce(SAVED);
    let modeDuringOnSaved: string | undefined;
    const holder: { current?: ReturnType<typeof setup>['result'] } = {};
    const onSaved = vi.fn(() => {
      modeDuringOnSaved = holder.current?.current.mode;
    });
    const rendered = setup({ onSaved });
    holder.current = rendered.result;
    act(() => rendered.result.current.startNew());
    chooseGameAndStatus(rendered.result);
    await act(async () => {
      await rendered.result.current.save();
    });
    expect(onSaved).toHaveBeenCalledWith(SAVED);
    expect(modeDuringOnSaved).toBe('new');
    expect(rendered.result.current.mode).toBe('reading');
  });

  it('still counts as saved when onSaved fails', async () => {
    vi.spyOn(services.journal, 'createEntry').mockResolvedValueOnce(SAVED);
    const { result } = setup({
      onSaved: () => Promise.reject(new Error('reload failed')),
    });
    act(() => result.current.startNew());
    chooseGameAndStatus(result);
    let saved: JournalEntry | undefined;
    await act(async () => {
      saved = await result.current.save();
    });
    expect(saved).toBe(SAVED);
    expect(result.current.mode).toBe('reading');
    expect(result.current.saveFailed).toBe(false);
  });

  it('saves only once when saving is requested twice in a row', async () => {
    let finish!: (entry: JournalEntry) => void;
    const create = vi
      .spyOn(services.journal, 'createEntry')
      .mockImplementationOnce(() => new Promise((resolve) => (finish = resolve)));
    const { result } = setup();
    act(() => result.current.startNew());
    chooseGameAndStatus(result);

    let first!: Promise<JournalEntry | undefined>;
    let second!: Promise<JournalEntry | undefined>;
    act(() => {
      first = result.current.save();
      second = result.current.save();
    });
    expect(result.current.saving).toBe(true);
    await act(async () => {
      finish(SAVED);
      await Promise.all([first, second]);
    });

    expect(create).toHaveBeenCalledTimes(1);
    expect(await second).toBeUndefined();
    expect(result.current.saving).toBe(false);
  });

  describe('when the service fails', () => {
    it('keeps the draft and the page, says it failed and lets the player try again', async () => {
      const create = vi
        .spyOn(services.journal, 'createEntry')
        .mockRejectedValueOnce(new Error('boom'))
        .mockResolvedValueOnce(SAVED);
      const { result } = setup();
      act(() => result.current.startNew());
      chooseGameAndStatus(result);
      act(() => result.current.setField('review', 'Lo que escribí'));

      await act(async () => {
        await result.current.save();
      });
      expect(result.current.saveFailed).toBe(true);
      expect(result.current.mode).toBe('new');
      expect(result.current.draft.review).toBe('Lo que escribí');
      expect(result.current.saving).toBe(false);

      await act(async () => {
        await result.current.save();
      });
      expect(create).toHaveBeenCalledTimes(2);
      expect(result.current.saveFailed).toBe(false);
      expect(result.current.mode).toBe('reading');
    });

    it('forgets the failure as soon as the player edits something', async () => {
      vi.spyOn(services.journal, 'createEntry').mockRejectedValueOnce(new Error('boom'));
      const { result } = setup();
      act(() => result.current.startNew());
      chooseGameAndStatus(result);
      await act(async () => {
        await result.current.save();
      });
      expect(result.current.saveFailed).toBe(true);
      act(() => result.current.setField('review', 'algo'));
      expect(result.current.saveFailed).toBe(false);
    });

    it('reports an entry that already exists as an error of the game field', async () => {
      vi.spyOn(services.journal, 'createEntry').mockRejectedValueOnce(
        new ServiceError('duplicate_entry', 'There is already an entry for this game'),
      );
      const { result } = setup();
      act(() => result.current.startNew());
      chooseGameAndStatus(result);
      await act(async () => {
        await result.current.save();
      });
      expect(result.current.errors.game?.key).toBe('book.errors.duplicateEntry');
      expect(result.current.saveFailed).toBe(false);
      expect(result.current.mode).toBe('new');
    });

    it('reuses the game it already created when the entry failed and the player retries', async () => {
      const createGame = vi.spyOn(services.games, 'createGame').mockResolvedValue({
        id: 'game-custom-9',
        title: 'Mi juego',
        source: 'custom',
        platforms: [],
        genres: [],
      });
      const create = vi
        .spyOn(services.journal, 'createEntry')
        .mockRejectedValueOnce(new Error('boom'))
        .mockResolvedValueOnce(SAVED);
      const { result } = setup();
      act(() => result.current.startNew());
      act(() => result.current.setField('game', { kind: 'new', title: 'Mi juego' }));
      act(() => result.current.setField('status', 'backlog'));

      await act(async () => {
        await result.current.save();
      });
      await act(async () => {
        await result.current.save();
      });

      expect(createGame).toHaveBeenCalledTimes(2);
      expect(createGame).toHaveBeenNthCalledWith(2, 'Mi juego');
      expect(create).toHaveBeenLastCalledWith({ gameId: 'game-custom-9', status: 'backlog' });
      expect(result.current.mode).toBe('reading');
    });
  });
});

describe('useBookEditing: captures (013)', () => {
  const capture = (id: string) => ({ id, url: `/${id}`, thumbUrl: `/${id}` });
  const WITH_CAPTURES = makeItem({ id: 'e1', captures: [capture('a'), capture('b')] });
  const picture = () => new File(['x'], 'shot.png', { type: 'image/png' });
  const ids = (result: ReturnType<typeof setup>['result']) =>
    result.current.draft.captures.map(({ id }) => id);

  const add = async (result: ReturnType<typeof setup>['result']) => {
    await act(async () => {
      void result.current.uploads.add(picture());
    });
  };
  /** An upload that ends when the test says. */
  const slowUpload = () => {
    let finish!: (value: ReturnType<typeof capture>) => void;
    vi.spyOn(services.captures, 'upload').mockImplementationOnce(
      () => new Promise((resolve) => (finish = resolve)),
    );
    return (id: string) => act(async () => finish(capture(id)));
  };
  const edit = (options: Parameters<typeof useBookEditing>[0] = {}) => {
    const rendered = setup(options);
    act(() => rendered.result.current.startEdit(WITH_CAPTURES));
    return rendered;
  };

  it('puts an uploaded capture after the ones of the entry, which is a change', async () => {
    vi.spyOn(services.captures, 'upload').mockResolvedValueOnce(capture('c'));
    const { result } = edit();
    await add(result);
    expect(ids(result)).toEqual(['a', 'b', 'c']);
    expect(result.current.dirty).toBe(true);
  });

  it('counts an upload under way as a change, and does not save meanwhile', async () => {
    const finish = slowUpload();
    const update = vi.spyOn(services.journal, 'updateEntry').mockResolvedValue(SAVED);
    const { result } = edit();
    await add(result);
    expect(result.current.uploads.isUploading).toBe(true);
    expect(result.current.dirty).toBe(true);
    await act(async () => {
      expect(await result.current.save()).toBeUndefined();
    });
    expect(update).not.toHaveBeenCalled();

    await finish('c');
    await act(async () => {
      await result.current.save();
    });
    expect(update).toHaveBeenCalledWith(
      'e1',
      expect.objectContaining({ captureIds: ['a', 'b', 'c'] }),
    );
  });

  it('drops an upload that ends after leaving', async () => {
    const finish = slowUpload();
    const { result } = edit();
    await add(result);
    act(() => result.current.discard());
    expect(result.current.confirming).toBe(true);
    act(() => result.current.confirmLeave());
    act(() => result.current.startEdit(WITH_CAPTURES));
    await finish('c');
    expect(ids(result)).toEqual(['a', 'b']);
    expect(result.current.dirty).toBe(false);
  });

  it('removes a saved capture at once, saving nothing else of the draft', async () => {
    const remove = vi.spyOn(services.journal, 'removeCapture').mockResolvedValueOnce(SAVED);
    const update = vi.spyOn(services.journal, 'updateEntry');
    const onSaved = vi.fn();
    const { result } = edit({ onSaved });
    act(() => result.current.setField('review', 'sin guardar'));
    await act(async () => {
      expect(await result.current.removeCapture('a')).toBe(true);
    });
    expect(remove).toHaveBeenCalledWith('e1', 'a');
    expect(update).not.toHaveBeenCalled();
    expect(onSaved).toHaveBeenCalledWith(SAVED);
    expect(ids(result)).toEqual(['b']);
    expect(result.current.mode).toBe('editing');
    expect(result.current.draft.review).toBe('sin guardar');
    // Only what is still unsaved counts: the removal is already done.
    act(() => result.current.setField('review', ''));
    expect(result.current.dirty).toBe(false);
  });

  it('keeps a saved capture and says so when it cannot be removed', async () => {
    vi.spyOn(services.journal, 'removeCapture').mockRejectedValueOnce(new Error('boom'));
    const { result } = edit();
    await act(async () => {
      expect(await result.current.removeCapture('a')).toBe(false);
    });
    expect(ids(result)).toEqual(['a', 'b']);
    expect(result.current.uploads.error?.key).toBe('book.captureErrors.removeFailed');
    expect(result.current.removingCapture).toBe(false);
  });

  it('takes an unsaved capture out of the draft without calling the service', async () => {
    vi.spyOn(services.captures, 'upload').mockResolvedValueOnce(capture('c'));
    const remove = vi.spyOn(services.journal, 'removeCapture');
    const { result } = edit();
    await add(result);
    await act(async () => {
      await result.current.removeCapture('c');
    });
    expect(remove).not.toHaveBeenCalled();
    expect(ids(result)).toEqual(['a', 'b']);
    expect(result.current.dirty).toBe(false);
  });

  it('drops the captures a save says are not available, and saves on the next try', async () => {
    const update = vi
      .spyOn(services.journal, 'updateEntry')
      .mockRejectedValueOnce(
        new ServiceError('invalid', 'x', [{ field: 'captureIds.1', message: 'x' }]),
      )
      .mockResolvedValueOnce(SAVED);
    const { result } = edit();
    await act(async () => {
      await result.current.save();
    });
    expect(ids(result)).toEqual(['a']);
    expect(result.current.uploads.error?.key).toBe('book.captureErrors.unavailable');
    expect(result.current.saveFailed).toBe(false);
    expect(result.current.dirty).toBe(false);

    await act(async () => {
      await result.current.save();
    });
    expect(update).toHaveBeenLastCalledWith('e1', expect.objectContaining({ captureIds: ['a'] }));
    expect(result.current.mode).toBe('reading');
  });

  it('creates a new entry with the captures uploaded while writing it', async () => {
    vi.spyOn(services.captures, 'upload').mockResolvedValueOnce(capture('c'));
    const create = vi.spyOn(services.journal, 'createEntry').mockResolvedValueOnce(SAVED);
    const { result } = setup();
    act(() => result.current.startNew('g1'));
    act(() => result.current.setField('status', 'playing'));
    await add(result);
    await act(async () => {
      await result.current.save();
    });
    expect(create).toHaveBeenCalledWith({ gameId: 'g1', status: 'playing', captureIds: ['c'] });
  });
});
