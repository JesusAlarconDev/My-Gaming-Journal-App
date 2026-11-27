import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    globals: true,
    globalSetup: ['./src/test/globalSetup.ts'],
    // The first run downloads the MongoDB binary, and a replica set takes a moment to elect.
    hookTimeout: 120_000,
    testTimeout: 20_000,
  },
});
