import type { Types } from 'mongoose';
import request from 'supertest';
import type { Response } from 'supertest';
import { createApp } from '../app';
import type { RateLimitSettings } from '../middlewares/rateLimits';
import type { UserDoc } from '../models/User.model';
import { toUser } from '../models/User.model';
import { createAuthService } from '../services/auth.service';
import { createTokens } from '../services/tokens';
import { insertUser } from './factories';
import { createFakeCaptureStorage } from './fakeCaptureStorage';
import { createFakeCatalog } from './fakeCatalog';

/** The `JWT_SECRET` of every test app. */
export const TEST_JWT_SECRET = 'a-test-secret-that-is-long-enough-123';

const UNLIMITED = { windowMs: 60_000, limit: 10_000 };

/** Tests send many requests from the same address; only the rate limit tests use the real limits. */
export const TEST_RATE_LIMITS: RateLimitSettings = {
  loginFailures: UNLIMITED,
  loginTotal: UNLIMITED,
  register: UNLIMITED,
  refresh: UNLIMITED,
  password: UNLIMITED,
  catalog: UNLIMITED,
  captures: UNLIMITED,
};

/** The catalogue of the test app. Tests may take it down; `withTestPlayer` resets it. */
export const testCatalog = createFakeCatalog();

/** The storage of the test app. Tests may take it down; withTestPlayer empties it. */
export const testCaptures = createFakeCaptureStorage();

const app = createApp({
  jwtSecret: TEST_JWT_SECRET,
  rateLimits: TEST_RATE_LIMITS,
  catalog: testCatalog,
  captures: testCaptures,
});

/** Opens sessions straight through the service, as signing in would, without hashing again. */
export const testAuth = createAuthService(createTokens(TEST_JWT_SECRET));

/** Requests against the whole app, without opening a port and without signing in. */
export function anonymous() {
  return request(app);
}

export interface SignedInUser {
  id: Types.ObjectId;
  email: string;
  accessToken: string;
  refreshToken: string;
}

/** A player with an open session. Their password is `TEST_PASSWORD`. */
export async function signedInUser(fields: Partial<UserDoc> = {}): Promise<SignedInUser> {
  const doc = await insertUser(fields);
  const { accessToken, refreshToken } = await testAuth.startSession(toUser(doc));
  return { id: doc._id, email: doc.email, accessToken, refreshToken };
}

/** Requests sent as that player, with their access token. */
export function as(user: Pick<SignedInUser, 'accessToken'>) {
  const authorization = `Bearer ${user.accessToken}`;
  return {
    get: (url: string) => request(app).get(url).set('Authorization', authorization),
    post: (url: string) => request(app).post(url).set('Authorization', authorization),
    put: (url: string) => request(app).put(url).set('Authorization', authorization),
    patch: (url: string) => request(app).patch(url).set('Authorization', authorization),
    delete: (url: string) => request(app).delete(url).set('Authorization', authorization),
  };
}

let player: SignedInUser | undefined;

/**
 * Gives every test of the file its own signed-in player, created after the database is emptied:
 * call it right after `withTestDatabase()`. `api()` then sends its requests as that player.
 */
export function withTestPlayer(): void {
  beforeEach(async () => {
    testCatalog.reset();
    testCaptures.reset();
    player = await signedInUser();
  });
  afterEach(() => {
    player = undefined;
  });
}

function currentPlayer(): SignedInUser {
  if (!player) throw new Error('Call withTestPlayer() after withTestDatabase() in this file');
  return player;
}

/** The id of the test's player (`withTestPlayer`). */
export async function testPlayer(): Promise<Types.ObjectId> {
  return currentPlayer().id;
}

/** Requests sent as the test's player (`withTestPlayer`). */
export function api() {
  return as(currentPlayer());
}

const INTERNAL_FIELDS = new Set([
  '_id',
  '__v',
  'deletedAt',
  'normalizedTitle',
  'deletedWithGame',
  'passwordHash',
  'refreshTokenHash',
  'previousTokenHash',
  'publicId',
  'captureId',
]);

function internalFieldsIn(value: unknown, path = 'body'): string[] {
  if (Array.isArray(value))
    return value.flatMap((item, i) => internalFieldsIn(item, `${path}[${i}]`));
  if (typeof value !== 'object' || value === null) return [];
  return Object.entries(value).flatMap(([key, field]) => [
    ...(INTERNAL_FIELDS.has(key) ? [`${path}.${key}`] : []),
    ...internalFieldsIn(field, `${path}.${key}`),
  ]);
}

/** No response may show how documents are stored (CA-8 of 009, CA 3 of 011). */
export function expectNoInternalFields(response: Response): void {
  expect(internalFieldsIn(response.body)).toEqual([]);
}

/** The error code of an error response, after checking its shape. */
export function errorCode(response: Response): string {
  expect(response.body).toEqual({
    error: expect.objectContaining({ code: expect.any(String), message: expect.any(String) }),
  });
  return response.body.error.code;
}
