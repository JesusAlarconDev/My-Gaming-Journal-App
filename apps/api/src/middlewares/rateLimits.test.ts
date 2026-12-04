import request from 'supertest';
import { createApp } from '../app';
import { TEST_JWT_SECRET, TEST_RATE_LIMITS, testCaptures, testCatalog } from '../test/api';
import { withTestDatabase } from '../test/db';
import { TEST_PASSWORD, insertUser } from '../test/factories';
import { DEFAULT_RATE_LIMITS } from './rateLimits';

withTestDatabase();

const JSON_TYPE = { 'Content-Type': 'application/json' };

function login(app: ReturnType<typeof createApp>, email: string, password: string) {
  return request(app).post('/api/v1/auth/login').set(JSON_TYPE).send({ email, password });
}

describe('rate limits with the real settings', () => {
  it('lets 5 failed sign-ins for one email through and refuses the 6th with Retry-After (CA 12)', async () => {
    const app = createApp({
      jwtSecret: TEST_JWT_SECRET,
      catalog: testCatalog,
      captures: testCaptures,
    });
    await insertUser({ email: 'robin@example.com' });
    expect(DEFAULT_RATE_LIMITS.loginFailures).toEqual({ windowMs: 15 * 60_000, limit: 5 });

    for (let i = 0; i < 5; i += 1) {
      expect((await login(app, 'robin@example.com', 'Wrong-password-1')).status).toBe(401);
    }
    const refused = await login(app, 'Robin@Example.com ', TEST_PASSWORD);
    expect(refused.status).toBe(429);
    expect(refused.body.error.code).toBe('rate_limited');
    expect(Number(refused.headers['retry-after'])).toBeGreaterThan(0);

    // Another email from the same address is not slowed down.
    await insertUser({ email: 'alex@example.com' });
    expect((await login(app, 'alex@example.com', TEST_PASSWORD)).status).toBe(200);
  });

  it('does not count sign-ins that work', async () => {
    const app = createApp({
      jwtSecret: TEST_JWT_SECRET,
      catalog: testCatalog,
      captures: testCaptures,
    });
    await insertUser({ email: 'robin@example.com' });
    for (let i = 0; i < 8; i += 1) {
      expect((await login(app, 'robin@example.com', TEST_PASSWORD)).status).toBe(200);
    }
  });

  it('limits sign-ups and password changes too', async () => {
    expect(DEFAULT_RATE_LIMITS.register.limit).toBe(10);
    expect(DEFAULT_RATE_LIMITS.password.limit).toBe(5);
    const app = createApp({
      jwtSecret: TEST_JWT_SECRET,
      catalog: testCatalog,
      captures: testCaptures,
      rateLimits: { ...TEST_RATE_LIMITS, register: { windowMs: 60_000, limit: 2 } },
    });
    const register = (n: number) =>
      request(app)
        .post('/api/v1/auth/register')
        .set(JSON_TYPE)
        .send({ email: `p${n}@example.com`, password: 'Cozy-journal', displayName: 'P' });
    expect((await register(1)).status).toBe(201);
    expect((await register(2)).status).toBe(201);
    expect((await register(3)).status).toBe(429);
  });
});

describe('the window', () => {
  it('lets the attempts through again once it is over; no account stays locked (CA 12)', async () => {
    const app = createApp({
      jwtSecret: TEST_JWT_SECRET,
      catalog: testCatalog,
      captures: testCaptures,
      rateLimits: { ...TEST_RATE_LIMITS, loginFailures: { windowMs: 1000, limit: 1 } },
    });
    await insertUser({ email: 'robin@example.com' });
    expect((await login(app, 'robin@example.com', 'Wrong-password-1')).status).toBe(401);
    expect((await login(app, 'robin@example.com', TEST_PASSWORD)).status).toBe(429);
    await new Promise((resolve) => setTimeout(resolve, 1100));
    expect((await login(app, 'robin@example.com', TEST_PASSWORD)).status).toBe(200);
  });
});
