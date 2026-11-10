import type { StorageLike } from '@/services/mock/store';

export interface FakeStorage extends StorageLike {
  /** What is stored, for tests to read and to seed. */
  data: Map<string, string>;
}

/** An in-memory stand-in for `localStorage`. The options make it fail the way a real one can. */
export function createFakeStorage(
  options: { failReads?: boolean; failWrites?: boolean } = {},
): FakeStorage {
  const data = new Map<string, string>();
  return {
    data,
    getItem(key) {
      if (options.failReads) throw new Error('storage unavailable');
      return data.get(key) ?? null;
    },
    setItem(key, value) {
      if (options.failWrites) throw new Error('quota exceeded');
      data.set(key, value);
    },
    removeItem(key) {
      if (options.failWrites) throw new Error('storage unavailable');
      data.delete(key);
    },
  };
}
