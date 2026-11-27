import { act, renderHook } from '@testing-library/react';
import { WIDE_SCREEN_QUERY, useMediaQuery } from './useMediaQuery';

afterEach(() => {
  vi.unstubAllGlobals();
});

/** A `matchMedia` whose answer the test changes, telling the listeners as a browser would. */
function stubMedia(initial: boolean) {
  let matches = initial;
  const listeners = new Set<() => void>();
  vi.stubGlobal('matchMedia', (query: string) => ({
    get matches() {
      return matches;
    },
    media: query,
    addEventListener: (_type: string, listener: () => void) => listeners.add(listener),
    removeEventListener: (_type: string, listener: () => void) => listeners.delete(listener),
  }));
  return (next: boolean) => {
    matches = next;
    listeners.forEach((listener) => listener());
  };
}

describe('useMediaQuery', () => {
  it('says whether the query matches', () => {
    stubMedia(true);
    expect(renderHook(() => useMediaQuery(WIDE_SCREEN_QUERY)).result.current).toBe(true);
  });

  it('follows the changes of the screen', () => {
    const change = stubMedia(false);
    const { result } = renderHook(() => useMediaQuery(WIDE_SCREEN_QUERY));
    expect(result.current).toBe(false);
    act(() => change(true));
    expect(result.current).toBe(true);
  });

  it('is false where matchMedia does not exist', () => {
    vi.stubGlobal('matchMedia', undefined);
    expect(renderHook(() => useMediaQuery(WIDE_SCREEN_QUERY)).result.current).toBe(false);
  });
});
