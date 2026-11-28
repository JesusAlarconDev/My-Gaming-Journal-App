import type { ApiErrorCode, Game, JournalEntryInput } from '@game-journal/contracts';
import { isServiceError, type ServiceErrorCode } from '../errors';
import { createClient, type Fetch } from './client';
import { createHttpServices } from './index';

interface Call {
  url: string;
  method: string;
  body: unknown;
  headers: Record<string, string>;
}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
const empty = (status: number) => new Response(null, { status });
const text = (status: number, body: string) =>
  new Response(body, { status, headers: { 'Content-Type': 'text/plain' } });
const apiError = (status: number, code: ApiErrorCode) =>
  json(status, { error: { code, message: `It failed: ${code}` } });

/** A `fetch` that answers `answer` and remembers what it was asked. */
function fakeFetch(answer: () => Response | Promise<Response> = () => json(200, {})) {
  const calls: Call[] = [];
  const fetch: Fetch = async (input, init) => {
    calls.push({
      url: String(input),
      method: init?.method ?? 'GET',
      body: typeof init?.body === 'string' ? JSON.parse(init.body) : undefined,
      headers: (init?.headers ?? {}) as Record<string, string>,
    });
    return answer();
  };
  return { fetch, calls };
}

async function failure(promise: Promise<unknown>): Promise<unknown> {
  return promise.then(
    () => {
      throw new Error('It should have failed');
    },
    (reason: unknown) => reason,
  );
}

async function expectCode(promise: Promise<unknown>, code: ServiceErrorCode) {
  expect(isServiceError(await failure(promise), code)).toBe(true);
}

const GAME: Game = { id: 'g1', title: 'Hades', platforms: [], genres: [] };
const INPUT: JournalEntryInput = { gameId: 'g1', status: 'playing', rating: 4 };

describe('the client', () => {
  const request = (answer: () => Response | Promise<Response>) =>
    createClient({ baseUrl: '/api/v1', ...fakeFetch(answer) });

  it('sends JSON and reads JSON', async () => {
    const { fetch, calls } = fakeFetch(() => json(201, GAME));
    const send = createClient({ baseUrl: '/api/v1', fetch });
    expect(await send('POST', '/games', { title: 'Hades' })).toEqual(GAME);
    expect(calls).toEqual([
      {
        url: '/api/v1/games',
        method: 'POST',
        body: { title: 'Hades' },
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      },
    ]);
  });

  it('sends no body nor content type when there is nothing to send', async () => {
    const { fetch, calls } = fakeFetch(() => json(200, []));
    await createClient({ baseUrl: '/api/v1', fetch })('GET', '/games');
    expect(calls[0]!.headers).toEqual({ Accept: 'application/json' });
    expect(calls[0]!.body).toBeUndefined();
  });

  it('resolves a 204 without reading a body', async () => {
    expect(await request(() => empty(204))('DELETE', '/games/g1')).toBeUndefined();
  });

  it.each([
    [400, 'invalid'],
    [404, 'not_found'],
    [409, 'duplicate_entry'],
    [409, 'duplicate_game'],
    [409, 'duplicate_bookmark'],
    [409, 'bookmark_limit'],
    [500, 'internal'],
  ] as const)('turns a %i with the code %s into that ServiceError', async (status, code) => {
    const error = await failure(request(() => apiError(status, code))('GET', '/games'));
    expect(isServiceError(error, code)).toBe(true);
    expect((error as Error).message).toBe(`It failed: ${code}`);
  });

  it('says the server cannot be reached when the request does not get there', async () => {
    await expectCode(
      request(() => Promise.reject(new TypeError('Failed to fetch')))('GET', '/games'),
      'network',
    );
  });

  it.each([500, 502, 503, 504])(
    'says the server cannot be reached for a %i that does not come from the API',
    async (status) => {
      await expectCode(request(() => empty(status))('GET', '/games'), 'network');
      await expectCode(request(() => text(status, 'proxy error'))('GET', '/games'), 'network');
    },
  );

  it('calls an answer it does not understand a server error', async () => {
    await expectCode(request(() => text(400, 'Bad request'))('GET', '/games'), 'internal');
    await expectCode(
      request(() => json(409, { error: { code: 'teapot', message: '?' } }))('GET', '/games'),
      'internal',
    );
    await expectCode(
      request(() => text(200, '<!doctype html><title>Game Journal</title>'))('GET', '/games'),
      'internal',
    );
  });
});

describe('the HTTP services', () => {
  function servicesAnswering(answer: () => Response = () => json(200, {})) {
    const { fetch, calls } = fakeFetch(answer);
    return { services: createHttpServices({ baseUrl: '/api/v1', fetch }), calls };
  }

  const lastCall = (calls: Call[]) => {
    const { url, method, body } = calls.at(-1)!;
    return { url, method, body };
  };

  it.each([
    ['games.listGames', (s) => s.games.listGames(), 'GET', '/api/v1/games', undefined],
    ['games.getGame', (s) => s.games.getGame('g1'), 'GET', '/api/v1/games/g1', undefined],
    [
      'games.createGame',
      (s) => s.games.createGame('Hades'),
      'POST',
      '/api/v1/games',
      { title: 'Hades' },
    ],
    ['games.deleteGame', (s) => s.games.deleteGame('g1'), 'DELETE', '/api/v1/games/g1', undefined],
    [
      'games.restoreGame',
      (s) => s.games.restoreGame('g1'),
      'POST',
      '/api/v1/games/g1/restore',
      undefined,
    ],
    ['journal.listEntries', (s) => s.journal.listEntries(), 'GET', '/api/v1/entries', undefined],
    ['journal.createEntry', (s) => s.journal.createEntry(INPUT), 'POST', '/api/v1/entries', INPUT],
    [
      'journal.updateEntry',
      (s) => s.journal.updateEntry('e1', { status: 'completed', review: 'Great' }),
      'PUT',
      '/api/v1/entries/e1',
      { status: 'completed', review: 'Great' },
    ],
    [
      'journal.deleteEntry',
      (s) => s.journal.deleteEntry('e1'),
      'DELETE',
      '/api/v1/entries/e1',
      undefined,
    ],
    [
      'journal.restoreEntry',
      (s) => s.journal.restoreEntry('e1'),
      'POST',
      '/api/v1/entries/e1/restore',
      undefined,
    ],
    [
      'bookmarks.listBookmarks',
      (s) => s.bookmarks.listBookmarks(),
      'GET',
      '/api/v1/bookmarks',
      undefined,
    ],
    [
      'bookmarks.addBookmark',
      (s) => s.bookmarks.addBookmark('e1', { style: 'ribbon', color: 'sage' }),
      'POST',
      '/api/v1/bookmarks',
      { entryId: 'e1', style: 'ribbon', color: 'sage' },
    ],
    [
      'bookmarks.updateBookmark',
      (s) => s.bookmarks.updateBookmark('e1', { style: 'washi', color: 'gold' }),
      'PATCH',
      '/api/v1/bookmarks/e1',
      { style: 'washi', color: 'gold' },
    ],
    [
      'bookmarks.removeBookmark',
      (s) => s.bookmarks.removeBookmark('e1'),
      'DELETE',
      '/api/v1/bookmarks/e1',
      undefined,
    ],
    ['users.getCurrentUser', (s) => s.users.getCurrentUser(), 'GET', '/api/v1/users/me', undefined],
    [
      'users.updatePreferences',
      (s) => s.users.updatePreferences({ locale: 'en' }),
      'PATCH',
      '/api/v1/users/me/preferences',
      { locale: 'en' },
    ],
  ] satisfies [
    string,
    (services: ReturnType<typeof createHttpServices>) => Promise<unknown>,
    string,
    string,
    unknown,
  ][])('%s calls %s %s', async (_name, call, method, url, body) => {
    const { services, calls } = servicesAnswering();
    await call(services);
    expect(lastCall(calls)).toEqual({ url, method, body });
  });

  it('answers what the API returned', async () => {
    const { services } = servicesAnswering(() => json(200, [GAME]));
    expect(await services.games.listGames()).toEqual([GAME]);
  });

  it('sends only the look of a bookmark, not anything else it was given', async () => {
    const { services, calls } = servicesAnswering();
    const look = { style: 'tab', color: 'rose', extra: true } as const;
    await services.bookmarks.updateBookmark('e1', look);
    expect(calls[0]!.body).toEqual({ style: 'tab', color: 'rose' });
  });

  it('escapes ids in the path', async () => {
    const { services, calls } = servicesAnswering(() => empty(204));
    await services.journal.deleteEntry('a/b?c');
    expect(calls[0]!.url).toBe('/api/v1/entries/a%2Fb%3Fc');
  });

  it('finds no game when the API does not have it', async () => {
    const { services } = servicesAnswering(() => apiError(404, 'not_found'));
    expect(await services.games.getGame('missing')).toBeUndefined();
  });

  it('still fails getGame for anything other than a missing game', async () => {
    const { services } = servicesAnswering(() => apiError(500, 'internal'));
    await expectCode(services.games.getGame('g1'), 'internal');
  });

  it('resolves removals, which answer 204', async () => {
    const { services } = servicesAnswering(() => empty(204));
    await expect(services.games.deleteGame('g1')).resolves.toBeUndefined();
    await expect(services.journal.deleteEntry('e1')).resolves.toBeUndefined();
    await expect(services.bookmarks.removeBookmark('e1')).resolves.toBeUndefined();
  });

  it('raises the business errors of the API with their code', async () => {
    await expectCode(
      servicesAnswering(() => apiError(409, 'duplicate_entry')).services.journal.createEntry(INPUT),
      'duplicate_entry',
    );
    await expectCode(
      servicesAnswering(() => apiError(409, 'bookmark_limit')).services.bookmarks.addBookmark(
        'e1',
        { style: 'ribbon', color: 'sage' },
      ),
      'bookmark_limit',
    );
    await expectCode(
      servicesAnswering(() => apiError(409, 'duplicate_game')).services.games.restoreGame('g1'),
      'duplicate_game',
    );
    await expectCode(
      servicesAnswering(() => apiError(400, 'invalid')).services.users.updatePreferences({
        locale: 'en',
      }),
      'invalid',
    );
  });

  it('uses /api/v1 by default', async () => {
    const { fetch, calls } = fakeFetch(() => json(200, []));
    await createHttpServices({ fetch }).games.listGames();
    expect(calls[0]!.url).toBe('/api/v1/games');
  });
});
