import type { AddressInfo } from 'node:net';
import { createApp } from '../app';
import { TEST_JWT_SECRET, TEST_RATE_LIMITS } from './api';
// The web's own HTTP services, as the app runs them. Second exception to "the API never imports
// the web" (the first is the seed), and only in tests: the contract test proves the web and the
// API fit. Those files only import relative paths and `@game-journal/contracts`, so they compile
// here.
import { createHttpServices } from '../../../web/src/services/http';
import type { Services } from '../../../web/src/services/types';

export interface WebServices {
  services: Services;
  /** Stops the server. */
  close(): Promise<void>;
}

/**
 * Starts the real API on a free local port and points the web's HTTP services at it, with Node's
 * own `fetch`. Use it with `withTestDatabase()`, which connects the database it talks to.
 */
export async function startWebServices(): Promise<WebServices> {
  const server = createApp({ jwtSecret: TEST_JWT_SECRET, rateLimits: TEST_RATE_LIMITS }).listen(
    0,
    '127.0.0.1',
  );
  await new Promise<void>((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  const { port } = server.address() as AddressInfo;
  return {
    services: createHttpServices({ baseUrl: `http://127.0.0.1:${port}/api/v1` }),
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
        // Node's `fetch` keeps connections open; without this, `close` waits for them.
        server.closeAllConnections();
      }),
  };
}
