import { withTestDatabase } from '../test/db';
import { insertUser } from '../test/factories';
import { getUser, updatePreferences } from './users.service';

withTestDatabase();

describe('getUser', () => {
  it('answers the user, without the password hash', async () => {
    const doc = await insertUser({ email: 'robin@example.com', displayName: 'Robin' });
    const user = await getUser(doc._id.toString());
    expect(user).toMatchObject({
      email: 'robin@example.com',
      displayName: 'Robin',
      preferences: {},
    });
    expect(user).not.toHaveProperty('passwordHash');
  });
});

describe('updatePreferences', () => {
  it('merges the changes into the saved preferences', async () => {
    const id = (await insertUser())._id.toString();
    expect((await updatePreferences(id, { locale: 'en' })).preferences).toEqual({ locale: 'en' });
    expect((await updatePreferences(id, {})).preferences).toEqual({ locale: 'en' });
    expect((await getUser(id)).preferences).toEqual({ locale: 'en' });
  });

  it('answers not_found for an unknown user', async () => {
    await expect(
      updatePreferences('665f1c2b9a1e4d3f2c1b0a99', { locale: 'es' }),
    ).rejects.toMatchObject({
      code: 'not_found',
    });
  });
});
