import type { AddressInfo } from 'node:net';
import type { User } from '@game-journal/contracts';
import { Types } from 'mongoose';
import { createApp } from '../app';
import { TEST_JWT_SECRET, TEST_RATE_LIMITS } from './api';
import { createFakeCaptureStorage, type FakeCaptureStorage } from './fakeCaptureStorage';
import { createFakeCatalog, type FakeCatalog } from './fakeCatalog';
// The web's own HTTP services, as the app runs them. Second exception to "the API never imports
// the web" (the first is the seed), and only in tests: the contract test proves the web and the
// API fit. Those files only import relative paths and `@game-journal/contracts`, so they compile
// here.
import { createHttpServices } from '../../../web/src/services/http';
import type { Services } from '../../../web/src/services/types';

/** A password that meets the rules, for the accounts the contract test creates. */
export const CONTRACT_PASSWORD = 'Cozy-journal-2026';

/**
 * What a browser keeps for the app: the refresh cookie. Node's `fetch` keeps no cookies, so this
 * one stores `gj_refresh` from `Set-Cookie` (forgetting it when it is cleared) and sends it back to
 * the paths the cookie is for, as a browser would.
 */
export class CookieJar {
  private refresh: string | undefined;

  get refreshToken(): string | undefined {
    return this.refresh;
  }

  readonly fetch: typeof fetch = async (input, init = {}) => {
    const url = new URL(String(input));
    const headers = new Headers(init.headers);
    if (this.refresh && url.pathname.startsWith('/api/v1/auth')) {
      headers.set('Cookie', `gj_refresh=${this.refresh}`);
    }
    const response = await fetch(input, { ...init, headers });
    for (const cookie of response.headers.getSetCookie()) this.keep(cookie);
    return response;
  };

  private keep(setCookie: string): void {
    const [pair = '', ...attributes] = setCookie.split(';').map((part) => part.trim());
    const separator = pair.indexOf('=');
    if (pair.slice(0, separator) !== 'gj_refresh') return;
    const value = pair.slice(separator + 1);
    const cleared = attributes.some(
      (attribute) =>
        attribute.toLowerCase() === 'max-age=0' ||
        (attribute.toLowerCase().startsWith('expires=') &&
          Date.parse(attribute.slice('expires='.length)) <= Date.now()),
    );
    this.refresh = value === '' || cleared ? undefined : value;
  }
}

/** One browser: the web's services with their own cookies. */
export interface Browser {
  services: Services;
  cookies: CookieJar;
  /** Creates an account through the web's services and stays signed in. Answers its player. */
  signUp(email?: string): Promise<User & { objectId: Types.ObjectId }>;
}

export interface WebServices {
  /** A new browser, signed out, against the same API. */
  browser(cookies?: CookieJar): Browser;
  /** The API’s fake game catalogue, which a test can take down. */
  catalog: FakeCatalog;
  /** The API's fake storage of screenshots, which a test can take down. */
  captures: FakeCaptureStorage;
  /** Stops the server. */
  close(): Promise<void>;
}

let accounts = 0;

/**
 * Starts the real API on a free local port and points the web's HTTP services at it, with Node's
 * own `fetch`. Use it with `withTestDatabase()`, which connects the database it talks to.
 */
export async function startWebServices(): Promise<WebServices> {
  const catalog = createFakeCatalog();
  const captures = createFakeCaptureStorage();
  const app = createApp({
    jwtSecret: TEST_JWT_SECRET,
    rateLimits: TEST_RATE_LIMITS,
    catalog,
    captures,
  });
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  const { port } = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${port}/api/v1`;

  return {
    catalog,
    captures,
    browser: (cookies = new CookieJar()) => {
      const services = createHttpServices({ baseUrl, fetch: cookies.fetch });
      return {
        services,
        cookies,
        signUp: async (email) => {
          accounts += 1;
          const user = await services.auth.register({
            email: email ?? `player${accounts}@example.com`,
            password: CONTRACT_PASSWORD,
            displayName: 'Alex',
          });
          return { ...user, objectId: new Types.ObjectId(user.id) };
        },
      };
    },
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
        // Node's `fetch` keeps connections open; without this, `close` waits for them.
        server.closeAllConnections();
      }),
  };
}
