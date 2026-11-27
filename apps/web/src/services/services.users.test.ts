import { createFakeStorage } from '@/test/fakeStorage';
import { isServiceError } from './errors';
import { createMockServices } from './mock';
import type { UserPreferences } from '@game-journal/contracts';

const fresh = () => createMockServices({ storage: createFakeStorage() });

describe('users', () => {
  it('starts without preferences', async () => {
    expect((await fresh().users.getCurrentUser()).preferences).toEqual({});
  });

  it('saves the language and reads it back', async () => {
    const services = fresh();
    const updated = await services.users.updatePreferences({ locale: 'en' });
    expect(updated).toMatchObject({ id: 'user-1', preferences: { locale: 'en' } });
    expect((await services.users.getCurrentUser()).preferences).toEqual({ locale: 'en' });
  });

  it('rejects a language that does not exist, and keeps the one there was', async () => {
    const services = fresh();
    await services.users.updatePreferences({ locale: 'en' });
    const error: unknown = await services.users
      .updatePreferences({ locale: 'fr' } as unknown as UserPreferences)
      .catch((reason: unknown) => reason);
    expect(isServiceError(error, 'invalid')).toBe(true);
    expect((await services.users.getCurrentUser()).preferences).toEqual({ locale: 'en' });
  });

  it('keeps the language between two sets of services on the same storage', async () => {
    const storage = createFakeStorage();
    await createMockServices({ storage }).users.updatePreferences({ locale: 'en' });
    const user = await createMockServices({ storage }).users.getCurrentUser();
    expect(user.preferences).toEqual({ locale: 'en' });
  });

  it('keeps the language when the sample data is restored', async () => {
    const services = fresh();
    await services.users.updatePreferences({ locale: 'en' });
    await services.sandbox.resetSampleData();
    expect((await services.users.getCurrentUser()).preferences).toEqual({ locale: 'en' });
  });

  it('hands out copies', async () => {
    const services = fresh();
    const user = await services.users.updatePreferences({ locale: 'en' });
    user.preferences.locale = 'es';
    (await services.users.getCurrentUser()).preferences.locale = 'es';
    expect((await services.users.getCurrentUser()).preferences).toEqual({ locale: 'en' });
  });
});
