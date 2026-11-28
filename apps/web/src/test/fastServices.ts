import { vi } from 'vitest';
import { services } from '@/services';
import { createMockServices } from '@/services/mock';
import { createFakeStorage, type FakeStorage } from './fakeStorage';

type Methods = Record<string, (...args: unknown[]) => unknown>;

/**
 * Points the app's `services` at a fresh mock with no delay and a fake storage, so a test that
 * reads and writes does not wait 250 ms per call nor share data with other tests. Call
 * `vi.restoreAllMocks()` afterwards (the tests do it in `afterEach`).
 */
export function useFastServices(options: { failWrites?: boolean } = {}): {
  fast: ReturnType<typeof createMockServices>;
  storage: FakeStorage;
} {
  const storage = createFakeStorage(options);
  const fast = createMockServices({ storage });
  for (const name of Object.keys(services) as (keyof typeof services)[]) {
    const real = services[name] as unknown as Methods;
    const stand = fast[name] as unknown as Methods;
    // `resetSampleData` of the mock is not a service.
    if (typeof stand !== 'object') continue;
    for (const method of Object.keys(stand)) {
      vi.spyOn(real, method).mockImplementation((...args) => stand[method]!(...args));
    }
  }
  return { fast, storage };
}
