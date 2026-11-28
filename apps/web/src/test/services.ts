import { createMockServices } from '@/services/mock';

/**
 * What `services` from `@/services` is in every test (`setup.ts` swaps it in): the mock, with the
 * same delay the app used to have so loading states can be seen, keeping its data in the
 * `localStorage` that `setup.ts` empties after each test.
 */
export const testServices = createMockServices({ delayMs: 250 });

/** Goes back to the sample data. `setup.ts` does it after every test. */
export function resetTestServices(): Promise<void> {
  return testServices.resetSampleData();
}
