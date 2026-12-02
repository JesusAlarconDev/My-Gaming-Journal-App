import { act, renderHook } from '@testing-library/react';
import { ServiceError } from '@/services/errors';
import { useRemoval, type RemovalSpec } from './useRemoval';
import { useUndoNotice } from './useUndoNotice';

function setup(reload: () => Promise<void> = () => Promise.resolve()) {
  const calls: string[] = [];
  const hook = renderHook(() => {
    const notices = useUndoNotice();
    const removal = useRemoval({
      reload: () => {
        calls.push('reload');
        return reload();
      },
      notices,
    });
    return { ...notices, ...removal };
  });
  const spec = (overrides: Partial<RemovalSpec> = {}): RemovalSpec => ({
    remove: () => {
      calls.push('remove');
      return Promise.resolve();
    },
    restore: () => {
      calls.push('restore');
      return Promise.resolve();
    },
    removedMessage: 'Eliminada',
    restoredMessage: 'Restaurada',
    failMessage: 'No se pudo',
    afterRemove: () => calls.push('afterRemove'),
    afterRestore: () => calls.push('afterRestore'),
    ...overrides,
  });
  return { ...hook, calls, spec };
}

describe('useRemoval', () => {
  it('removes, reads the data again, lets the caller react and offers to undo', async () => {
    const { result, calls, spec } = setup();
    let done = false;
    await act(async () => {
      done = await result.current.run(spec());
    });
    expect(done).toBe(true);
    expect(calls).toEqual(['remove', 'reload', 'afterRemove']);
    expect(result.current.notice).toMatchObject({ kind: 'undo', message: 'Eliminada' });
    expect(result.current.busy).toBe(false);
  });

  it('restores, reads the data again, lets the caller react and announces it', async () => {
    const { result, calls, spec } = setup();
    await act(async () => {
      await result.current.run(spec());
    });
    calls.length = 0;

    const notice = result.current.notice;
    expect(notice?.kind).toBe('undo');
    await act(async () => {
      if (notice?.kind === 'undo') await notice.undo();
    });
    expect(calls).toEqual(['restore', 'reload', 'afterRestore']);
    expect(result.current.notice).toMatchObject({ kind: 'info', message: 'Restaurada' });
  });

  it('just removes the notice after undoing when the caller announces the restored thing itself', async () => {
    const { result, spec } = setup();
    await act(async () => {
      await result.current.run(spec({ restoredMessage: undefined }));
    });
    const notice = result.current.notice;
    await act(async () => {
      if (notice?.kind === 'undo') await notice.undo();
    });
    expect(result.current.notice).toBeNull();
  });

  it('is busy while it works', async () => {
    let finish!: () => void;
    const { result, spec } = setup();
    const slow = spec({ remove: () => new Promise<void>((resolve) => (finish = resolve)) });
    let pending!: Promise<boolean>;
    act(() => {
      pending = result.current.run(slow);
    });
    expect(result.current.busy).toBe(true);
    await act(async () => {
      finish();
      await pending;
    });
    expect(result.current.busy).toBe(false);
  });

  it('does it once when it is asked twice at the same time', async () => {
    let finish!: () => void;
    const remove = vi.fn(() => new Promise<void>((resolve) => (finish = resolve)));
    const { result, spec } = setup();
    let first!: Promise<boolean>;
    let second!: Promise<boolean>;
    act(() => {
      first = result.current.run(spec({ remove }));
      second = result.current.run(spec({ remove }));
    });
    await act(async () => {
      finish();
      expect(await second).toBe(false);
      expect(await first).toBe(true);
    });
    expect(remove).toHaveBeenCalledOnce();
  });

  it('undoes once when it is asked twice', async () => {
    const restore = vi.fn(() => Promise.resolve());
    const { result, spec } = setup();
    await act(async () => {
      await result.current.run(spec({ restore }));
    });
    const notice = result.current.notice;
    await act(async () => {
      if (notice?.kind === 'undo') await Promise.all([notice.undo(), notice.undo()]);
    });
    expect(restore).toHaveBeenCalledOnce();
  });

  it('waits for the guard before restoring, and does nothing if it never lets it go', async () => {
    const { result, calls, spec } = setup();
    let go!: () => void;
    await act(async () => {
      await result.current.run(spec({ guardRestore: (proceed) => (go = proceed) }));
    });
    calls.length = 0;

    const notice = result.current.notice;
    await act(async () => {
      if (notice?.kind === 'undo') await notice.undo();
    });
    expect(calls).toEqual([]);
    expect(result.current.notice?.kind).toBe('undo'); // Still on offer.

    await act(async () => {
      if (notice?.kind === 'undo') await notice.undo(); // Pressed again; this time it goes ahead.
      go();
    });
    expect(calls).toEqual(['restore', 'reload', 'afterRestore']);
  });

  it('can be tried again after a failure, which changes nothing', async () => {
    const { result, calls, spec } = setup();
    const remove = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(new Error('boom'))
      .mockResolvedValueOnce();

    await act(async () => {
      expect(await result.current.run(spec({ remove }))).toBe(false);
    });
    expect(result.current.notice).toMatchObject({ kind: 'error', message: 'No se pudo' });
    expect(calls).toEqual([]); // No reload, no reaction: nothing changed.
    expect(result.current.busy).toBe(false);

    await act(async () => {
      expect(await result.current.run(spec({ remove }))).toBe(true);
    });
    expect(result.current.notice?.kind).toBe('undo');
  });

  it('says it could not read the data when that fails after removing', async () => {
    const { result, calls, spec } = setup(() => Promise.reject(new Error('boom')));
    await act(async () => {
      expect(await result.current.run(spec())).toBe(false);
    });
    expect(calls).toEqual(['remove', 'reload']);
    expect(result.current.notice).toMatchObject({
      kind: 'error',
      message: 'No se pudo cargar la información. Inténtalo de nuevo más tarde.',
    });
  });

  it.each([
    ['duplicate_entry', 'No se puede deshacer: ya hay una entrada para ese juego.'],
    ['duplicate_game', 'No se puede deshacer: ese juego ya vuelve a estar en tu colección.'],
    ['not_found', 'Ya no se puede deshacer.'],
  ] as const)('explains why it cannot undo (%s)', async (code, message) => {
    const { result, calls, spec } = setup();
    const restore = () => Promise.reject(new ServiceError(code, 'x'));
    await act(async () => {
      await result.current.run(spec({ restore }));
    });
    calls.length = 0;

    const notice = result.current.notice;
    await act(async () => {
      if (notice?.kind === 'undo') await notice.undo();
    });
    expect(result.current.notice).toMatchObject({ kind: 'error', message });
    expect(calls).toEqual([]); // Nothing was read again or reacted to.
  });

  it('uses a generic text when undoing fails for another reason', async () => {
    const { result, spec } = setup();
    await act(async () => {
      await result.current.run(spec({ restore: () => Promise.reject(new Error('boom')) }));
    });
    const notice = result.current.notice;
    await act(async () => {
      if (notice?.kind === 'undo') await notice.undo();
    });
    expect(result.current.notice).toMatchObject({
      kind: 'error',
      message: 'No se pudo deshacer. Inténtalo de nuevo.',
    });
  });
});

describe('useRemoval.offer', () => {
  const offerSpec = (calls: string[], overrides: Partial<RemovalSpec> = {}) => ({
    restore: () => {
      calls.push('restore');
      return Promise.resolve();
    },
    removedMessage: 'Eliminada',
    restoredMessage: 'Restaurada',
    afterRestore: () => calls.push('afterRestore'),
    ...overrides,
  });

  it('offers to undo something removed elsewhere, without removing anything', async () => {
    const { result, calls } = setup();
    act(() => result.current.offer(offerSpec(calls)));
    expect(result.current.notice).toMatchObject({ kind: 'undo', message: 'Eliminada' });
    expect(calls).toEqual([]);
  });

  it('restores, reads the data again, lets the caller react and announces it', async () => {
    const { result, calls } = setup();
    act(() => result.current.offer(offerSpec(calls)));
    const notice = result.current.notice;
    await act(async () => {
      if (notice?.kind === 'undo') await notice.undo();
    });
    expect(calls).toEqual(['restore', 'reload', 'afterRestore']);
    expect(result.current.notice).toMatchObject({ kind: 'info', message: 'Restaurada' });
  });

  it('says why when it cannot be undone', async () => {
    const { result, calls } = setup();
    const failing = offerSpec(calls, {
      restore: () => Promise.reject(new ServiceError('not_found', 'gone')),
    });
    act(() => result.current.offer(failing));
    const notice = result.current.notice;
    await act(async () => {
      if (notice?.kind === 'undo') await notice.undo();
    });
    expect(result.current.notice).toMatchObject({ kind: 'error' });
    expect(calls).toEqual([]);
  });

  it('restores once when "Deshacer" is pressed twice', async () => {
    const { result, calls } = setup();
    act(() => result.current.offer(offerSpec(calls)));
    const notice = result.current.notice;
    await act(async () => {
      if (notice?.kind === 'undo') await Promise.all([notice.undo(), notice.undo()]);
    });
    expect(calls.filter((call) => call === 'restore')).toHaveLength(1);
  });
});
