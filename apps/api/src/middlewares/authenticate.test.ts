import { anonymous, errorCode, signedInUser, testAuth } from '../test/api';
import { withTestDatabase } from '../test/db';

withTestDatabase();

const ME = '/api/v1/users/me';

async function refused(authorization?: string) {
  const call = anonymous().get(ME);
  const response = await (authorization === undefined
    ? call
    : call.set('Authorization', authorization));
  expect(response.status).toBe(401);
  expect(errorCode(response)).toBe('unauthorized');
  expect(response.body.error).not.toHaveProperty('details');
  return response;
}

describe('authenticate', () => {
  it('lets a valid access token through and acts for its player', async () => {
    const user = await signedInUser({ displayName: 'Robin' });
    const response = await anonymous().get(ME).set('Authorization', `Bearer ${user.accessToken}`);
    expect(response.status).toBe(200);
    expect(response.body.id).toBe(user.id.toString());
  });

  it('accepts the scheme in any case', async () => {
    const user = await signedInUser();
    const response = await anonymous().get(ME).set('Authorization', `bearer ${user.accessToken}`);
    expect(response.status).toBe(200);
  });

  it('refuses a request without a token, with another scheme or with a bad token', async () => {
    const user = await signedInUser();
    await refused();
    await refused('');
    await refused(`Basic ${user.accessToken}`);
    await refused(user.accessToken);
    await refused('Bearer ');
    await refused('Bearer not.a.token');
    await refused(`Bearer ${user.accessToken}x`);
  });

  it('refuses the token of a closed session', async () => {
    const user = await signedInUser();
    await testAuth.logout(user.refreshToken);
    await refused(`Bearer ${user.accessToken}`);
  });
});
