import { act, renderHook, waitFor } from '@testing-library/react';
import { useAsync } from './useAsync';

describe('useAsync', () => {
  it('goes from loading to success', async () => {
    const load = () => Promise.resolve(42);
    const { result } = renderHook(() => useAsync(load));
    expect(result.current.status).toBe('loading');
    await waitFor(() => expect(result.current).toMatchObject({ status: 'success', data: 42 }));
  });

  it('reports errors', async () => {
    const load = () => Promise.reject(new Error('boom'));
    const { result } = renderHook(() => useAsync(load));
    await waitFor(() => expect(result.current.status).toBe('error'));
    expect(result.current.status === 'error' && result.current.error.message).toBe('boom');
  });

  it('reloads and shows loading when the loader changes', async () => {
    const a = () => Promise.resolve('a');
    const b = () => Promise.resolve('b');
    const { result, rerender } = renderHook(({ load }) => useAsync(load), {
      initialProps: { load: a },
    });
    await waitFor(() => expect(result.current).toMatchObject({ status: 'success', data: 'a' }));
    rerender({ load: b });
    expect(result.current.status).toBe('loading');
    await waitFor(() => expect(result.current).toMatchObject({ status: 'success', data: 'b' }));
  });

  describe('reload', () => {
    it('loads again and swaps in the new data without going back to loading', async () => {
      let count = 0;
      const load = () => Promise.resolve(++count);
      const { result } = renderHook(() => useAsync(load));
      await waitFor(() => expect(result.current).toMatchObject({ status: 'success', data: 1 }));

      const statuses: string[] = [];
      let pending: Promise<void>;
      act(() => {
        pending = result.current.reload();
      });
      statuses.push(result.current.status);
      await act(async () => {
        await pending;
      });
      statuses.push(result.current.status);

      expect(statuses).toEqual(['success', 'success']);
      expect(result.current).toMatchObject({ status: 'success', data: 2 });
    });

    it('keeps showing the old data until the new data arrives', async () => {
      let resolveSecond!: (value: string) => void;
      const loads = [
        () => Promise.resolve('first'),
        () => new Promise<string>((resolve) => (resolveSecond = resolve)),
      ];
      let call = 0;
      const load = () => loads[Math.min(call++, 1)]!();
      const { result } = renderHook(() => useAsync(load));
      await waitFor(() => expect(result.current).toMatchObject({ data: 'first' }));

      let pending!: Promise<void>;
      act(() => {
        pending = result.current.reload();
      });
      expect(result.current).toMatchObject({ status: 'success', data: 'first' });

      await act(async () => {
        resolveSecond('second');
        await pending;
      });
      expect(result.current).toMatchObject({ status: 'success', data: 'second' });
    });

    it('keeps the data and rejects when the reload fails', async () => {
      let fail = false;
      const load = () => (fail ? Promise.reject(new Error('boom')) : Promise.resolve('data'));
      const { result } = renderHook(() => useAsync(load));
      await waitFor(() => expect(result.current).toMatchObject({ data: 'data' }));

      fail = true;
      let outcome: unknown;
      await act(async () => {
        outcome = await result.current.reload().catch((error: unknown) => error);
      });
      expect((outcome as Error).message).toBe('boom');
      expect(result.current).toMatchObject({ status: 'success', data: 'data' });
    });

    it('ignores a reload that finishes after the loader has changed', async () => {
      let resolveSlow!: (value: string) => void;
      let calls = 0;
      const a = () =>
        calls++ === 0
          ? Promise.resolve('a, first load')
          : new Promise<string>((resolve) => (resolveSlow = resolve));
      const b = () => Promise.resolve('b');
      const { result, rerender } = renderHook(({ load }) => useAsync(load), {
        initialProps: { load: a },
      });
      await waitFor(() => expect(result.current).toMatchObject({ data: 'a, first load' }));

      let pending!: Promise<void>;
      act(() => {
        pending = result.current.reload();
      });
      rerender({ load: b });
      await waitFor(() => expect(result.current).toMatchObject({ data: 'b' }));

      await act(async () => {
        resolveSlow('a, late reload');
        await pending;
      });
      expect(result.current).toMatchObject({ status: 'success', data: 'b' });
    });
  });
});
