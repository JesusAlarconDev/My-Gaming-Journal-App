import { useCallback, useEffect, useRef, useState } from 'react';

export type AsyncState<T> =
  { status: 'loading' } | { status: 'success'; data: T } | { status: 'error'; error: Error };

/** The state plus `reload`, which loads again without going back to `loading`. */
export type AsyncResult<T> = AsyncState<T> & { reload: () => Promise<void> };

type Settled<T> =
  | { source: () => Promise<T>; status: 'success'; data: T }
  | { source: () => Promise<T>; status: 'error'; error: Error };

/**
 * Runs `load` and tracks its state. `load` must be referentially stable
 * (module-level function or `useCallback`); a new function triggers a new load.
 *
 * `reload()` runs `load` again and, once it succeeds, swaps in the new data. Until then the data
 * on screen stays as it was, so a view that shows it is not replaced by a loading state. If the
 * reload fails the data is kept and the returned promise rejects with the error.
 */
export function useAsync<T>(load: () => Promise<T>): AsyncResult<T> {
  const [settled, setSettled] = useState<Settled<T> | null>(null);
  const current = useRef(load);

  useEffect(() => {
    current.current = load;
    let cancelled = false;
    load().then(
      (data) => {
        if (!cancelled) setSettled({ source: load, status: 'success', data });
      },
      (error: unknown) => {
        if (!cancelled) {
          const err = error instanceof Error ? error : new Error(String(error));
          setSettled({ source: load, status: 'error', error: err });
        }
      },
    );
    return () => {
      cancelled = true;
    };
  }, [load]);

  const reload = useCallback(async () => {
    const source = current.current;
    const data = await source();
    // Another `load` took over while this one was running: its result is the stale one.
    if (current.current === source) setSettled({ source, status: 'success', data });
  }, []);

  if (!settled || settled.source !== load) return { status: 'loading', reload };
  return settled.status === 'success'
    ? { status: 'success', data: settled.data, reload }
    : { status: 'error', error: settled.error, reload };
}
