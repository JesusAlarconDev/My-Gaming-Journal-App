import { act, renderHook } from '@testing-library/react';
import { useUndoNotice } from './useUndoNotice';

describe('useUndoNotice', () => {
  it('starts without a notice', () => {
    const { result } = renderHook(() => useUndoNotice());
    expect(result.current.notice).toBeNull();
  });

  it('offers to undo with a message and the action', () => {
    const undo = vi.fn();
    const { result } = renderHook(() => useUndoNotice());
    act(() => result.current.offerUndo('Eliminada', undo));
    expect(result.current.notice).toMatchObject({ kind: 'undo', message: 'Eliminada', undo });
  });

  it('shows an error and an announcement', () => {
    const { result } = renderHook(() => useUndoNotice());
    act(() => result.current.fail('Falló'));
    expect(result.current.notice).toMatchObject({ kind: 'error', message: 'Falló' });
    act(() => result.current.announce('Restaurada'));
    expect(result.current.notice).toMatchObject({ kind: 'info', message: 'Restaurada' });
  });

  it('replaces the notice, so the earlier action is no longer offered', () => {
    const first = vi.fn();
    const second = vi.fn();
    const { result } = renderHook(() => useUndoNotice());
    act(() => result.current.offerUndo('Primera', first));
    const firstId = result.current.notice!.id;
    act(() => result.current.offerUndo('Segunda', second));
    expect(result.current.notice).toMatchObject({ kind: 'undo', message: 'Segunda', undo: second });
    expect(result.current.notice!.id).not.toBe(firstId);
  });

  it('gives a new id even to the same message', () => {
    const { result } = renderHook(() => useUndoNotice());
    act(() => result.current.fail('Igual'));
    const id = result.current.notice!.id;
    act(() => result.current.fail('Igual'));
    expect(result.current.notice!.id).not.toBe(id);
  });

  it('removes the notice on dismiss', () => {
    const { result } = renderHook(() => useUndoNotice());
    act(() => result.current.offerUndo('Eliminada', vi.fn()));
    act(() => result.current.dismiss());
    expect(result.current.notice).toBeNull();
  });

  it('returns the same functions on every render', () => {
    const { result, rerender } = renderHook(() => useUndoNotice());
    const { offerUndo, fail, announce, dismiss } = result.current;
    rerender();
    expect(result.current.offerUndo).toBe(offerUndo);
    expect(result.current.fail).toBe(fail);
    expect(result.current.announce).toBe(announce);
    expect(result.current.dismiss).toBe(dismiss);
  });
});
