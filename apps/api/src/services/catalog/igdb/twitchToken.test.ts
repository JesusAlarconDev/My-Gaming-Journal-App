import { ProviderUnavailableError } from '../provider';
import { createTwitchToken } from './twitchToken';

const SECRET = 'very-secret-client-secret';

/** A Twitch that hands out `token-1`, `token-2`… each lasting an hour. */
function twitch() {
  let issued = 0;
  return vi.fn<typeof fetch>(() => {
    issued += 1;
    return Promise.resolve(
      Response.json({ access_token: `token-${issued}`, expires_in: 3600, token_type: 'bearer' }),
    );
  });
}

const tokenOf = (send: typeof fetch) =>
  createTwitchToken({ clientId: 'client', clientSecret: SECRET, fetch: send });

afterEach(() => {
  vi.useRealTimers();
});

describe('createTwitchToken', () => {
  it('asks once, with the secret in the body, and reuses the token (012 CA 2)', async () => {
    const send = twitch();
    const token = tokenOf(send);
    expect(await token.get()).toBe('token-1');
    expect(await token.get()).toBe('token-1');
    expect(send).toHaveBeenCalledTimes(1);
    const [url, init] = send.mock.calls[0]!;
    expect(url).toBe('https://id.twitch.tv/oauth2/token');
    expect(init?.method).toBe('POST');
    expect(String(init?.body)).toBe(
      `client_id=client&client_secret=${SECRET}&grant_type=client_credentials`,
    );
  });

  it('renews it a minute before it expires', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(0);
    const token = tokenOf(twitch());
    await token.get();
    vi.setSystemTime((3600 - 61) * 1000);
    expect(await token.get()).toBe('token-1');
    vi.setSystemTime((3600 - 60) * 1000);
    expect(await token.get()).toBe('token-2');
  });

  it('shares one request between callers that arrive together', async () => {
    const send = twitch();
    const token = tokenOf(send);
    expect(await Promise.all([token.get(), token.get(), token.get()])).toEqual([
      'token-1',
      'token-1',
      'token-1',
    ]);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('forgets the rejected token, but not a newer one', async () => {
    const token = tokenOf(twitch());
    await token.get();
    token.invalidate('token-1');
    expect(await token.get()).toBe('token-2');
    token.invalidate('token-1');
    expect(await token.get()).toBe('token-2');
  });

  it.each([
    ['a refusal', () => Promise.resolve(new Response('{}', { status: 403 }))],
    ['a network failure', () => Promise.reject(new TypeError(`fetch failed ${SECRET}`))],
    ['an answer without a token', () => Promise.resolve(Response.json({}))],
  ])('fails on %s without showing the secret, and tries again later', async (_name, answer) => {
    const send = vi.fn<typeof fetch>(answer);
    const token = tokenOf(send);
    const error = await token.get().catch((reason: unknown) => reason);
    expect(error).toBeInstanceOf(ProviderUnavailableError);
    expect(String((error as Error).message)).not.toContain(SECRET);
    expect((error as Error).cause).toBeUndefined();
    await expect(token.get()).rejects.toThrow(ProviderUnavailableError);
    expect(send).toHaveBeenCalledTimes(2);
  });
});
