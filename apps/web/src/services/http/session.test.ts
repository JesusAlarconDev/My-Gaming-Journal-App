import type { AuthResponse } from '@game-journal/contracts';
import { ServiceError } from '../errors';
import { createSession } from './session';

const answer = (accessToken: string): AuthResponse => ({
  accessToken,
  user: {
    id: 'u1',
    email: 'alex@example.com',
    displayName: 'Alex',
    preferences: {},
    createdAt: '2024-03-12T10:00:00.000Z',
  },
});

describe('the session', () => {
  it('keeps the access token it is given', () => {
    const session = createSession(async () => answer('new'));
    expect(session.token()).toBeUndefined();
    session.setToken('abc');
    expect(session.token()).toBe('abc');
    session.setToken(undefined);
    expect(session.token()).toBeUndefined();
  });

  it('renews once for calls made at the same time (CA 16)', async () => {
    let calls = 0;
    let finish: (value: AuthResponse) => void = () => {};
    const session = createSession(() => {
      calls += 1;
      return new Promise((resolve) => {
        finish = resolve;
      });
    });
    const renewals = [session.renew(), session.renew(), session.renew()];
    finish(answer('fresh'));
    const results = await Promise.all(renewals);
    expect(calls).toBe(1);
    expect(results.map((result) => result.accessToken)).toEqual(['fresh', 'fresh', 'fresh']);
    expect(session.token()).toBe('fresh');

    // A later renewal is a new one.
    const later = session.renew();
    finish(answer('later'));
    await later;
    expect(calls).toBe(2);
  });

  it('forgets the token and tells its listeners when the session is over', async () => {
    const session = createSession(async () => {
      throw new ServiceError('unauthorized', 'Sign in');
    });
    const listener = vi.fn();
    const stop = session.onExpired(listener);
    session.setToken('old');
    await expect(session.renew()).rejects.toMatchObject({ code: 'unauthorized' });
    expect(session.token()).toBeUndefined();
    expect(listener).toHaveBeenCalledTimes(1);

    stop();
    await expect(session.renew()).rejects.toBeDefined();
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('does not call the session over when the server cannot be reached', async () => {
    const session = createSession(async () => {
      throw new ServiceError('network', 'No connection');
    });
    const listener = vi.fn();
    session.onExpired(listener);
    session.setToken('old');
    await expect(session.renew()).rejects.toMatchObject({ code: 'network' });
    expect(listener).not.toHaveBeenCalled();
    expect(session.token()).toBe('old');
  });

  it('never writes the token where a script could read it (CA 18)', async () => {
    const session = createSession(async () => answer('secret-token'));
    session.setToken('secret-token');
    await session.renew();
    const everywhere = [
      JSON.stringify({ ...window.localStorage }),
      JSON.stringify({ ...window.sessionStorage }),
      document.cookie,
    ].join('\n');
    expect(everywhere).not.toContain('secret-token');
  });
});
