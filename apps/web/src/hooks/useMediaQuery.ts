import { useCallback, useSyncExternalStore } from 'react';

/** From Tailwind's `md` breakpoint, the same one the stylesheets use for the wide layout. */
export const WIDE_SCREEN_QUERY = '(min-width: 48rem)';

/**
 * True while the media query matches, e.g. `WIDE_SCREEN_QUERY`. Reacts to changes while mounted.
 * Where `matchMedia` does not exist it is false.
 */
export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      if (typeof window.matchMedia !== 'function') return () => {};
      const media = window.matchMedia(query);
      media.addEventListener('change', onChange);
      return () => media.removeEventListener('change', onChange);
    },
    [query],
  );
  const getSnapshot = () =>
    typeof window.matchMedia === 'function' && window.matchMedia(query).matches;
  return useSyncExternalStore(subscribe, getSnapshot, () => false);
}
