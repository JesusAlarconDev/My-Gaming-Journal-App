import { authResponseSchema } from '@game-journal/contracts';
import type { Response } from 'supertest';
import { SessionModel } from '../models/Session.model';
import { anonymous, as, errorCode, expectNoInternalFields, signedInUser } from '../test/api';
import { withTestDatabase } from '../test/db';
import { TEST_PASSWORD, insertUser } from '../test/factories';

withTestDatabase();

const JSON_TYPE = { 'Content-Type': 'application/json' };
const password = 'Cozy-journal';

const post = (path: string, body: object = {}, cookie?: string) => {
  const call = anonymous().post(`/api/v1/auth${path}`).set(JSON_TYPE);
  if (cookie) call.set('Cookie', cookie);
  return call.send(body);
};

/** The `gj_refresh=<token>` a response sets, ready to send back. */
function refreshCookie(response: Response): string | undefined {
  const cookies = ([] as string[]).concat(response.headers['set-cookie'] ?? []);
  return cookies.find((cookie) => cookie.startsWith('gj_refresh='))?.split(';')[0];
}

function expectSession(response: Response, status = 200): string {
  expect(response.status).toBe(status);
  authResponseSchema.parse(response.body);
  expect(Object.keys(response.body).sort()).toEqual(['accessToken', 'user']);
  expect(response.headers['cache-control']).toBe('no-store');
  expectNoInternalFields(response);
  const set = ([] as string[]).concat(response.headers['set-cookie'] ?? []).join('\n');
  expect(set).toMatch(
    /gj_refresh=[\w-]+; Max-Age=604800; Path=\/api\/v1\/auth; Expires=[^;]+; HttpOnly; Secure; SameSite=Strict/,
  );
  return refreshCookie(response)!;
}

describe('POST /api/v1/auth/register', () => {
  it('creates the account, opens a session and starts with nothing (CA 1, CA 5)', async () => {
    const response = await post('/register', {
      email: ' Alex@Example.com',
      password,
      displayName: 'Alex',
    });
    expectSession(response, 201);
    expect(response.body.user).toMatchObject({ email: 'alex@example.com', displayName: 'Alex' });
    const me = as(response.body);
    expect((await me.get('/api/v1/games')).body).toEqual([]);
    expect((await me.get('/api/v1/entries')).body).toEqual([]);
    expect((await me.get('/api/v1/bookmarks')).body).toEqual([]);
  });

  it('answers email_taken for an email in use, whatever its case or spaces (CA 2)', async () => {
    await insertUser({ email: 'alex@example.com' });
    const response = await post('/register', {
      email: 'ALEX@example.com ',
      password,
      displayName: 'Alex',
    });
    expect(response.status).toBe(409);
    expect(errorCode(response)).toBe('email_taken');
    expect(response.headers['set-cookie']).toBeUndefined();
  });

  it('says which field and which password rule failed (CA 2)', async () => {
    const response = await post('/register', {
      email: 'alex',
      password: 'cozyjournal',
      displayName: '',
    });
    expect(response.status).toBe(400);
    expect(errorCode(response)).toBe('invalid');
    expect(response.body.error.details).toEqual(
      expect.arrayContaining([
        { field: 'email', message: expect.any(String) },
        { field: 'password', message: 'min_length' },
        { field: 'password', message: 'uppercase' },
        { field: 'password', message: 'symbol' },
        { field: 'displayName', message: expect.any(String) },
      ]),
    );
    expect(
      (
        await post('/register', {
          email: 'a@b.co',
          password: `Aa!${'x'.repeat(126)}`,
          displayName: 'A',
        })
      ).body.error.details,
    ).toEqual([{ field: 'password', message: 'max_length' }]);
  });
});

describe('POST /api/v1/auth/login', () => {
  it('opens a session with the right email and password (CA 5)', async () => {
    const user = await insertUser({ email: 'robin@example.com' });
    const response = await post('/login', { email: 'Robin@example.com', password: TEST_PASSWORD });
    expectSession(response);
    expect(response.body.user.id).toBe(user._id.toString());
  });

  it('answers exactly the same for an unknown email and a wrong password (CA 4)', async () => {
    await insertUser({ email: 'robin@example.com' });
    const unknown = await post('/login', { email: 'nobody@example.com', password: TEST_PASSWORD });
    const wrong = await post('/login', { email: 'robin@example.com', password: 'Wrong-pass-1' });
    for (const response of [unknown, wrong]) {
      expect(response.status).toBe(401);
      expect(response.headers['set-cookie']).toBeUndefined();
      expect(response.headers['cache-control']).toBe('no-store');
    }
    expect(unknown.body).toEqual(wrong.body);
    expect(errorCode(unknown)).toBe('invalid_credentials');
  });
});

describe('POST /api/v1/auth/refresh', () => {
  it('gives a new access token and swaps the cookie (CA 7)', async () => {
    const user = await signedInUser();
    const cookie = `gj_refresh=${user.refreshToken}`;
    const response = await post('/refresh', {}, cookie);
    const next = expectSession(response);
    expect(next).not.toBe(cookie);
    expect((await as(response.body).get('/api/v1/users/me')).status).toBe(200);
    expect(expectSession(await post('/refresh', {}, next))).not.toBe(next);
  });

  it('answers unauthorized without a cookie, and clears an unknown one (CA 7)', async () => {
    const without = await post('/refresh');
    expect(without.status).toBe(401);
    expect(errorCode(without)).toBe('unauthorized');
    const unknown = await post('/refresh', {}, 'gj_refresh=made-up');
    expect(unknown.status).toBe(401);
    expect(String(unknown.headers['set-cookie'])).toMatch(
      /^gj_refresh=;.*Expires=Thu, 01 Jan 1970/,
    );
  });

  it('refuses a request another site sends', async () => {
    const user = await signedInUser();
    const response = await anonymous()
      .post('/api/v1/auth/refresh')
      .set({
        ...JSON_TYPE,
        'Sec-Fetch-Site': 'cross-site',
        Cookie: `gj_refresh=${user.refreshToken}`,
      })
      .send({});
    expect(response.status).toBe(403);
  });
});

describe('POST /api/v1/auth/logout', () => {
  it('closes the session, clears the cookie, and the tokens stop working (CA 8)', async () => {
    const user = await signedInUser();
    const response = await post('/logout', {}, `gj_refresh=${user.refreshToken}`);
    expect(response.status).toBe(204);
    expect(String(response.headers['set-cookie'])).toMatch(/^gj_refresh=;/);
    expect((await as(user).get('/api/v1/users/me')).status).toBe(401);
    expect((await post('/refresh', {}, `gj_refresh=${user.refreshToken}`)).status).toBe(401);
  });

  it('answers 204 without a session too', async () => {
    expect((await post('/logout')).status).toBe(204);
    expect((await post('/logout', {}, 'gj_refresh=made-up')).status).toBe(204);
  });
});

describe('POST /api/v1/auth/logout-all', () => {
  it('closes every session of the player (CA 8)', async () => {
    const user = await signedInUser({ email: 'robin@example.com' });
    const elsewhere = await post('/login', { email: 'robin@example.com', password: TEST_PASSWORD });
    const response = await as(user).post('/api/v1/auth/logout-all').set(JSON_TYPE).send({});
    expect(response.status).toBe(204);
    expect(String(response.headers['set-cookie'])).toMatch(/^gj_refresh=;/);
    expect((await as(user).get('/api/v1/users/me')).status).toBe(401);
    expect((await as(elsewhere.body).get('/api/v1/users/me')).status).toBe(401);
    expect(await SessionModel.countDocuments()).toBe(0);
  });

  it('needs an access token', async () => {
    expect((await post('/logout-all')).status).toBe(401);
  });
});

describe('POST /api/v1/auth/password', () => {
  const newPassword = 'Another-journal-2';

  it('rejects a wrong current password (CA 9)', async () => {
    const user = await signedInUser();
    const response = await as(user)
      .post('/api/v1/auth/password')
      .set(JSON_TYPE)
      .send({ currentPassword: 'Wrong-pass-1', newPassword });
    expect(response.status).toBe(401);
    expect(errorCode(response)).toBe('invalid_credentials');
    expect((await as(user).get('/api/v1/users/me')).status).toBe(200);
  });

  it('checks the new password against the rules', async () => {
    const user = await signedInUser();
    const response = await as(user)
      .post('/api/v1/auth/password')
      .set(JSON_TYPE)
      .send({ currentPassword: TEST_PASSWORD, newPassword: 'short' });
    expect(response.status).toBe(400);
    expect(response.body.error.details[0].field).toBe('newPassword');
  });

  it('changes it, closes the other sessions and keeps this browser signed in (CA 8, CA 9)', async () => {
    const user = await signedInUser({ email: 'robin@example.com' });
    const elsewhere = await signedInUser({ email: 'other@example.com' });
    const second = await post('/login', { email: 'robin@example.com', password: TEST_PASSWORD });

    const response = await as(user)
      .post('/api/v1/auth/password')
      .set(JSON_TYPE)
      .send({ currentPassword: TEST_PASSWORD, newPassword });
    expectSession(response);

    expect((await as(user).get('/api/v1/users/me')).status).toBe(401);
    expect((await as(second.body).get('/api/v1/users/me')).status).toBe(401);
    expect((await as(response.body).get('/api/v1/users/me')).status).toBe(200);
    expect((await as(elsewhere).get('/api/v1/users/me')).status).toBe(200);
    expect(
      (await post('/login', { email: 'robin@example.com', password: TEST_PASSWORD })).status,
    ).toBe(401);
    expect(
      (await post('/login', { email: 'robin@example.com', password: newPassword })).status,
    ).toBe(200);
  });
});
