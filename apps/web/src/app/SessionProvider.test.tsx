import type { User } from '@game-journal/contracts';
import { act, render, screen, waitFor } from '@testing-library/react';
import { useEffect } from 'react';
import { useSession, type SessionControl } from '@/hooks/useSession';
import { ServiceError, services } from '@/services';
import { MOCK_USER } from '@/services/mock/data/users';
import { testServices } from '@/test/services';
import { SessionProvider } from './SessionProvider';

let control: SessionControl;

function Probe() {
  const current = useSession();
  useEffect(() => {
    control = current;
  });
  const { session } = current;
  return (
    <p data-testid="state">
      {session.status === 'signedIn'
        ? `in:${session.user.displayName}`
        : session.status === 'signedOut'
          ? `out:${session.reason ?? ''}`
          : 'restoring'}
    </p>
  );
}

const state = () => screen.getByTestId('state').textContent;

function renderProvider() {
  render(
    <SessionProvider>
      <Probe />
    </SessionProvider>,
  );
}

afterEach(() => vi.restoreAllMocks());

describe('SessionProvider', () => {
  it('restores the session the browser kept', async () => {
    renderProvider();
    expect(state()).toBe('restoring');
    await waitFor(() => expect(state()).toBe('in:Alex'));
  });

  it('is signed out when there is no session', async () => {
    vi.spyOn(services.auth, 'restoreSession').mockResolvedValue(undefined);
    renderProvider();
    await waitFor(() => expect(state()).toBe('out:'));
  });

  it('is signed out when the session cannot be read (the API is down)', async () => {
    vi.spyOn(services.auth, 'restoreSession').mockRejectedValue(new ServiceError('network', 'x'));
    renderProvider();
    await waitFor(() => expect(state()).toBe('out:'));
  });

  it('hears when the session expires on its own (CA 17)', async () => {
    renderProvider();
    await waitFor(() => expect(state()).toBe('in:Alex'));
    act(() => testServices.expireSession());
    expect(state()).toBe('out:expired');
  });

  it('signs in, signs out and signs out everywhere', async () => {
    const robin: User = { ...MOCK_USER, id: 'u2', displayName: 'Robin' };
    vi.spyOn(services.auth, 'login').mockResolvedValue(robin);
    renderProvider();
    await waitFor(() => expect(state()).toBe('in:Alex'));

    await act(() => control.logout());
    expect(state()).toBe('out:');
    await act(() => control.login({ email: 'robin@example.com', password: 'x' }));
    expect(state()).toBe('in:Robin');
    await act(() => control.logoutAll());
    expect(state()).toBe('out:');
  });

  it('stays signed in when signing in or out everywhere fails, and rejects', async () => {
    vi.spyOn(services.auth, 'logoutAll').mockRejectedValue(new ServiceError('network', 'x'));
    renderProvider();
    await waitFor(() => expect(state()).toBe('in:Alex'));
    await act(async () => {
      await expect(control.logoutAll()).rejects.toMatchObject({ code: 'network' });
    });
    expect(state()).toBe('in:Alex');
  });
});
