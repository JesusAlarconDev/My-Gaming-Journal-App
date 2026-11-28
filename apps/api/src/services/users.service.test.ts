import { UserModel } from '../models/User.model';
import { withTestDatabase } from '../test/db';
import { insertUser } from '../test/factories';
import {
  DEFAULT_DISPLAY_NAME,
  defaultUserId,
  ensureDefaultUser,
  forgetDefaultUser,
  getUser,
  updatePreferences,
} from './users.service';

withTestDatabase();

describe('ensureDefaultUser', () => {
  it('creates the default user when there is none', async () => {
    const id = await ensureDefaultUser();
    const user = await getUser(id);
    expect(user.displayName).toBe(DEFAULT_DISPLAY_NAME);
    expect(user.preferences).toEqual({});
  });

  it('does not create another one the next time (CA-20)', async () => {
    const first = await ensureDefaultUser();
    expect(await ensureDefaultUser()).toBe(first);
    expect(await UserModel.countDocuments()).toBe(1);
  });

  it('uses the user that already exists', async () => {
    const existing = await insertUser({ displayName: 'Robin' });
    expect(await ensureDefaultUser()).toBe(existing._id.toString());
  });
});

describe('defaultUserId', () => {
  it('looks the user up once and remembers it', async () => {
    const id = await defaultUserId();
    await UserModel.deleteMany({});
    expect(await defaultUserId()).toBe(id);
    forgetDefaultUser();
    expect(await defaultUserId()).not.toBe(id);
  });
});

describe('updatePreferences', () => {
  it('merges the changes into the saved preferences', async () => {
    const id = await ensureDefaultUser();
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
