import { anonymous, errorCode, signedInUser, testAuth } from '../test/api';
import { withTestDatabase } from '../test/db';

withTestDatabase();

const ID = '665f1c2b9a1e4d3f2c1b0a01';

/** Every route that acts for a player (RF-12). */
const PROTECTED = [
  ['get', '/api/v1/users/me'],
  ['patch', '/api/v1/users/me/preferences'],
  ['get', '/api/v1/games'],
  ['post', '/api/v1/games'],
  ['get', `/api/v1/games/${ID}`],
  ['delete', `/api/v1/games/${ID}`],
  ['post', `/api/v1/games/${ID}/restore`],
  ['get', '/api/v1/entries'],
  ['post', '/api/v1/entries'],
  ['put', `/api/v1/entries/${ID}`],
  ['delete', `/api/v1/entries/${ID}`],
  ['post', `/api/v1/entries/${ID}/restore`],
  ['get', '/api/v1/bookmarks'],
  ['post', '/api/v1/bookmarks'],
  ['patch', `/api/v1/bookmarks/${ID}`],
  ['delete', `/api/v1/bookmarks/${ID}`],
  ['post', '/api/v1/auth/logout-all'],
  ['post', '/api/v1/auth/password'],
] as const;

describe('protected routes', () => {
  it.each(PROTECTED)('%s %s answers 401 without a token (CA 10)', async (method, path) => {
    const client = anonymous();
    const response = await client[method](path).set('Content-Type', 'application/json').send({});
    expect(response.status).toBe(401);
    expect(errorCode(response)).toBe('unauthorized');
  });

  it.each(PROTECTED)('%s %s answers 401 with a token of a closed session', async (method, path) => {
    const user = await signedInUser();
    await testAuth.logoutAll(user.id.toString());
    const client = anonymous();
    const response = await client[method](path)
      .set('Authorization', `Bearer ${user.accessToken}`)
      .set('Content-Type', 'application/json')
      .send({});
    expect(response.status).toBe(401);
  });
});

describe('public routes', () => {
  it('health, register, login, refresh and logout need no token (CA 10)', async () => {
    expect((await anonymous().get('/api/v1/health')).status).toBe(200);
    const json = { 'Content-Type': 'application/json' };
    // Each answers for its own reason (validation, wrong credentials, no cookie), never "sign in".
    const register = await anonymous().post('/api/v1/auth/register').set(json).send({});
    expect(register.status).toBe(400);
    const login = await anonymous()
      .post('/api/v1/auth/login')
      .set(json)
      .send({ email: 'nobody@example.com', password: 'x' });
    expect(errorCode(login)).toBe('invalid_credentials');
    const refresh = await anonymous().post('/api/v1/auth/refresh').set(json).send({});
    expect(refresh.status).toBe(401);
    expect((await anonymous().post('/api/v1/auth/logout').set(json).send({})).status).toBe(204);
  });
});
