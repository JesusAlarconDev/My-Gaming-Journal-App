import { createFakeStorage } from '@/test/fakeStorage';
import { isServiceError, type ServiceErrorCode } from './errors';
import { createMockServices } from './mock';
import { MOCK_PASSWORD, MOCK_USER } from './mock/data/users';

const fresh = () => createMockServices({ storage: createFakeStorage() });

async function code(promise: Promise<unknown>): Promise<ServiceErrorCode | undefined> {
  try {
    await promise;
  } catch (error) {
    return isServiceError(error) ? error.code : undefined;
  }
  return undefined;
}

describe('the mock auth service', () => {
  it('starts signed in as the sample player, so views work as before', async () => {
    expect(await fresh().auth.restoreSession()).toEqual(MOCK_USER);
  });

  it('signs out, and signs in again with the sample password', async () => {
    const services = fresh();
    await services.auth.logout();
    expect(await services.auth.restoreSession()).toBeUndefined();
    expect(await code(services.auth.login({ email: MOCK_USER.email, password: 'nope' }))).toBe(
      'invalid_credentials',
    );
    expect(
      await services.auth.login({ email: ' ALEX@example.com ', password: MOCK_PASSWORD }),
    ).toEqual(MOCK_USER);
    expect(await services.auth.restoreSession()).toEqual(MOCK_USER);
  });

  it('logoutAll signs out too', async () => {
    const services = fresh();
    await services.auth.logoutAll();
    expect(await services.auth.restoreSession()).toBeUndefined();
  });

  it('registers a new account, and refuses the sample email or a weak password', async () => {
    const services = fresh();
    expect(
      await code(
        services.auth.register({
          email: MOCK_USER.email,
          password: 'Cozy-journal',
          displayName: 'A',
        }),
      ),
    ).toBe('email_taken');
    expect(
      await code(
        services.auth.register({ email: 'new@example.com', password: 'weak', displayName: 'A' }),
      ),
    ).toBe('invalid');
    const user = await services.auth.register({
      email: 'New@Example.com',
      password: 'Cozy-journal',
      displayName: 'Robin',
    });
    expect(user).toMatchObject({ email: 'new@example.com', displayName: 'Robin' });
    expect(await services.auth.restoreSession()).toEqual(user);
  });

  it('changes the password after checking the current one', async () => {
    const services = fresh();
    expect(
      await code(
        services.auth.changePassword({ currentPassword: 'nope', newPassword: 'Another-pass-1' }),
      ),
    ).toBe('invalid_credentials');
    expect(
      await code(
        services.auth.changePassword({ currentPassword: MOCK_PASSWORD, newPassword: 'weak' }),
      ),
    ).toBe('invalid');
    await services.auth.changePassword({
      currentPassword: MOCK_PASSWORD,
      newPassword: 'Another-pass-1',
    });
    await services.auth.logout();
    expect(
      await code(services.auth.login({ email: MOCK_USER.email, password: MOCK_PASSWORD })),
    ).toBe('invalid_credentials');
    await services.auth.login({ email: MOCK_USER.email, password: 'Another-pass-1' });
  });

  it('expireSession ends the session and tells the listeners that still listen', async () => {
    const services = fresh();
    const listener = vi.fn();
    const other = vi.fn();
    services.auth.onSessionExpired(listener);
    const stop = services.auth.onSessionExpired(other);
    stop();
    services.expireSession();
    expect(listener).toHaveBeenCalledTimes(1);
    expect(other).not.toHaveBeenCalled();
    expect(await services.auth.restoreSession()).toBeUndefined();
  });

  it('resetSampleData signs the sample player in again with the sample password', async () => {
    const services = fresh();
    await services.auth.changePassword({
      currentPassword: MOCK_PASSWORD,
      newPassword: 'Another-pass-1',
    });
    await services.auth.logout();
    await services.resetSampleData();
    expect(await services.auth.restoreSession()).toEqual(MOCK_USER);
    await services.auth.logout();
    expect(await services.auth.login({ email: MOCK_USER.email, password: MOCK_PASSWORD })).toEqual(
      MOCK_USER,
    );
  });
});
