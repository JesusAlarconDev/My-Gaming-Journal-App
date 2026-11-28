import '@testing-library/jest-dom/vitest';
import { setActiveLocale } from '@/lib/i18n';
import { resetTestServices } from './services';

/**
 * The app talks to the API, but tests never use the network: `services` is the mock from
 * `test/services.ts`. Everything else from `@/services` (`ServiceError`, `isServiceError`…) is the
 * real module, so errors raised by the mock are recognised as in the app.
 */
vi.mock('@/services', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/services')>()),
  services: (await import('./services')).testServices,
}));

/**
 * The mock services keep what the player writes in `localStorage`. Clear it after every test so a
 * set of services created later never starts from what an earlier test saved, and take the
 * `services` of the tests back to the sample data, so no test sees what the one before wrote.
 */
afterEach(async () => {
  await resetTestServices();
  window.localStorage.clear();
  // A test that switched the language leaves the next one in Spanish, as every test starts.
  setActiveLocale('es');
  document.documentElement.lang = 'es';
});

/**
 * Tests run as if the user asked for reduced motion, so the journal book changes pages instantly
 * and tests can press its buttons several times in a row. Animation tests opt in with
 * `allowMotion()` from `test/motion.ts`.
 */
window.matchMedia = ((query: string) => ({
  matches: query.includes('prefers-reduced-motion'),
  media: query,
  onchange: null,
  addListener: () => {},
  removeListener: () => {},
  addEventListener: () => {},
  removeEventListener: () => {},
  dispatchEvent: () => false,
})) as typeof window.matchMedia;
