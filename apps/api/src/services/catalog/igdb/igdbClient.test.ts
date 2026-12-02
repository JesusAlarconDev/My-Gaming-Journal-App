import { ProviderUnavailableError } from '../provider';
import { createIgdbClient } from './igdbClient';
import { createRequestQueue } from './requestQueue';
import type { TwitchToken } from './twitchToken';

const SECRET_TOKEN = 'secret-token';

function fakeToken() {
  let version = 1;
  return {
    get: vi.fn(() => Promise.resolve(`${SECRET_TOKEN}-${version}`)),
    invalidate: vi.fn(() => {
      version += 1;
    }),
  } satisfies TwitchToken;
}

function setup(answers: (() => Promise<Response>)[], timeoutMs?: number) {
  const send = vi.fn<typeof fetch>(() => answers.shift()!());
  const token = fakeToken();
  const client = createIgdbClient({
    clientId: 'client',
    token,
    queue: createRequestQueue({ perWindow: 100 }),
    fetch: send,
    ...(timeoutMs ? { timeoutMs } : {}),
  });
  return { client, send, token };
}

const ok = (rows: unknown[]) => () => Promise.resolve(Response.json(rows));
const status = (code: number) => () => Promise.resolve(new Response('{}', { status: code }));

async function failureOf(promise: Promise<unknown>): Promise<Error> {
  const error = await promise.then(
    () => undefined,
    (reason: unknown) => reason,
  );
  expect(error).toBeInstanceOf(ProviderUnavailableError);
  expect((error as Error).message).not.toContain(SECRET_TOKEN);
  expect((error as Error).cause).toBeUndefined();
  return error as Error;
}

describe('createIgdbClient', () => {
  it('posts the query with the client id and the token', async () => {
    const { client, send } = setup([ok([{ id: 1 }])]);
    expect(await client.post('games', 'fields name;')).toEqual([{ id: 1 }]);
    const [url, init] = send.mock.calls[0]!;
    expect(url).toBe('https://api.igdb.com/v4/games');
    expect(init?.method).toBe('POST');
    expect(init?.body).toBe('fields name;');
    expect(init?.headers).toMatchObject({
      'Client-ID': 'client',
      Authorization: `Bearer ${SECRET_TOKEN}-1`,
    });
  });

  it('renews the token and retries once after a 401 (012 CA 2)', async () => {
    const { client, send, token } = setup([status(401), ok([])]);
    expect(await client.post('games', 'q')).toEqual([]);
    expect(token.invalidate).toHaveBeenCalledWith(`${SECRET_TOKEN}-1`);
    expect(send.mock.calls[1]![1]?.headers).toMatchObject({
      Authorization: `Bearer ${SECRET_TOKEN}-2`,
    });
  });

  it('gives up after a second 401', async () => {
    const { client, send } = setup([status(401), status(401)]);
    await failureOf(client.post('games', 'q'));
    expect(send).toHaveBeenCalledTimes(2);
  });

  it.each([429, 500, 503, 400])('fails on a %i (012 CA 5)', async (code) => {
    const { client } = setup([status(code)]);
    const error = await failureOf(client.post('games', 'q'));
    expect(error.message).toContain(String(code));
  });

  it('fails when the network does', async () => {
    const { client } = setup([() => Promise.reject(new TypeError('fetch failed'))]);
    await failureOf(client.post('games', 'q'));
  });

  it('fails when the answer is not a list', async () => {
    const { client } = setup([() => Promise.resolve(new Response('<html>'))]);
    await failureOf(client.post('games', 'q'));
  });

  it('gives up on a request that takes too long', async () => {
    const send = vi.fn<typeof fetch>(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(new DOMException('', 'AbortError')));
        }),
    );
    const client = createIgdbClient({
      clientId: 'client',
      token: fakeToken(),
      queue: createRequestQueue(),
      fetch: send,
      timeoutMs: 20,
    });
    await failureOf(client.post('games', 'q'));
  });
});
