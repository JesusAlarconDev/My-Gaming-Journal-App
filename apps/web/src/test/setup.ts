import '@testing-library/jest-dom/vitest';
import { setActiveLocale } from '@/lib/i18n';

/**
 * The mock services keep what the player writes in `localStorage`. Clear it after every test so a
 * set of services created later never starts from what an earlier test saved. (The `services`
 * object the app uses keeps its data in memory for the whole test file: a test that writes through
 * it restores the sample data itself with `services.sandbox.resetSampleData()`.)
 */
afterEach(() => {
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
