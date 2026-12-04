import type { ApiErrorCode, Game, JournalEntryInput } from '@game-journal/contracts';
import { isServiceError, type ServiceErrorCode } from '../errors';
import { createClient, type Fetch } from './client';
import type { Services } from '../types';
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

const GAME: Game = { id: 'g1', title: 'Hades', source: 'custom', platforms: [], genres: [] };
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

const USER = {
  id: 'u1',
  email: 'alex@example.com',
  displayName: 'Alex',
  preferences: {},
  createdAt: '2024-03-12T10:00:00.000Z',
};
const session = (accessToken: string) => json(200, { accessToken, user: USER });

/** A `fetch` that answers each request with the function for its path, and remembers them. */
function routedFetch(routes: Record<string, (call: Call) => Response | Promise<Response>>) {
  const calls: Call[] = [];
  const fetch: Fetch = async (input, init) => {
    const call: Call = {
      url: String(input),
      method: init?.method ?? 'GET',
      body: typeof init?.body === 'string' ? JSON.parse(init.body) : undefined,
      headers: (init?.headers ?? {}) as Record<string, string>,
    };
    calls.push(call);
    const route = routes[call.url.replace('/api/v1', '')];
    if (!route) throw new Error(`Nothing answers ${call.url}`);
    return route(call);
  };
  return { services: createHttpServices({ fetch }), calls };
}

const bearer = (call: Call | undefined) => call?.headers.Authorization;

describe('the HTTP auth service', () => {
  it.each([
    [
      'register',
      (s: Services) =>
        s.auth.register({ email: 'a@b.co', password: 'Cozy-journal', displayName: 'A' }),
      '/auth/register',
      { email: 'a@b.co', password: 'Cozy-journal', displayName: 'A' },
    ],
    [
      'login',
      (s: Services) => s.auth.login({ email: 'a@b.co', password: 'x' }),
      '/auth/login',
      { email: 'a@b.co', password: 'x' },
    ],
    ['restoreSession', (s: Services) => s.auth.restoreSession(), '/auth/refresh', {}],
  ])('%s posts to %s and keeps the access token', async (_name, call, path, body) => {
    const { services, calls } = routedFetch({
      [path]: () => session('token-1'),
      '/games': () => json(200, []),
    });
    expect(await call(services)).toEqual(USER);
    expect(calls[0]).toMatchObject({ method: 'POST', url: `/api/v1${path}`, body });
    expect(calls[0]!.headers['Content-Type']).toBe('application/json');
    await services.games.listGames();
    expect(bearer(calls[1])).toBe('Bearer token-1');
  });

  it('restoreSession answers undefined when there is no session', async () => {
    const { services } = routedFetch({ '/auth/refresh': () => apiError(401, 'unauthorized') });
    expect(await services.auth.restoreSession()).toBeUndefined();
  });

  it('restoreSession raises other errors', async () => {
    const { services } = routedFetch({
      '/auth/refresh': () => {
        throw new TypeError('Failed to fetch');
      },
    });
    await expectCode(services.auth.restoreSession(), 'network');
  });

  it('changePassword sends both passwords and keeps the new access token', async () => {
    const { services, calls } = routedFetch({
      '/auth/login': () => session('old'),
      '/auth/password': () => session('new'),
      '/games': () => json(200, []),
    });
    await services.auth.login({ email: 'a@b.co', password: 'x' });
    await services.auth.changePassword({ currentPassword: 'x', newPassword: 'Cozy-journal' });
    expect(calls[1]).toMatchObject({
      method: 'POST',
      url: '/api/v1/auth/password',
      body: { currentPassword: 'x', newPassword: 'Cozy-journal' },
    });
    expect(bearer(calls[1])).toBe('Bearer old');
    await services.games.listGames();
    expect(bearer(calls[2])).toBe('Bearer new');
  });

  it('logout forgets the token even when the server cannot be reached', async () => {
    const { services, calls } = routedFetch({
      '/auth/login': () => session('token-1'),
      '/auth/logout': () => {
        throw new TypeError('Failed to fetch');
      },
      '/games': () => apiError(401, 'unauthorized'),
      '/auth/refresh': () => apiError(401, 'unauthorized'),
    });
    await services.auth.login({ email: 'a@b.co', password: 'x' });
    await services.auth.logout();
    expect(calls[1]).toMatchObject({ method: 'POST', url: '/api/v1/auth/logout', body: {} });
    await expectCode(services.games.listGames(), 'unauthorized');
    expect(bearer(calls[2])).toBeUndefined();
  });

  it('logoutAll forgets the token once it worked, and keeps it when it failed', async () => {
    let fails = true;
    const { services, calls } = routedFetch({
      '/auth/login': () => session('token-1'),
      '/auth/logout-all': () => (fails ? apiError(500, 'internal') : empty(204)),
      '/games': () => json(200, []),
    });
    await services.auth.login({ email: 'a@b.co', password: 'x' });
    await expectCode(services.auth.logoutAll(), 'internal');
    await services.games.listGames();
    expect(bearer(calls.at(-1))).toBe('Bearer token-1');
    fails = false;
    await services.auth.logoutAll();
    expect(bearer(calls.find((call) => call.url.endsWith('/logout-all')))).toBe('Bearer token-1');
    await services.games.listGames();
    expect(bearer(calls.at(-1))).toBeUndefined();
  });

  it('wrong credentials are not a session to renew', async () => {
    const { services, calls } = routedFetch({
      '/auth/login': () => apiError(401, 'invalid_credentials'),
    });
    await expectCode(
      services.auth.login({ email: 'a@b.co', password: 'x' }),
      'invalid_credentials',
    );
    expect(calls).toHaveLength(1);
  });
});

describe('renewing the session (RF-19)', () => {
  it('renews an expired access token and sends the request again with the new one (CA 16)', async () => {
    let token = 'old';
    const { services, calls } = routedFetch({
      '/auth/login': () => session('old'),
      '/auth/refresh': () => {
        token = 'new';
        return session('new');
      },
      '/games': (call) =>
        bearer(call) === `Bearer ${token}` && token === 'new'
          ? json(200, [GAME])
          : apiError(401, 'unauthorized'),
    });
    await services.auth.login({ email: 'a@b.co', password: 'x' });
    expect(await services.games.listGames()).toEqual([GAME]);
    expect(calls.map((call) => call.url)).toEqual([
      '/api/v1/auth/login',
      '/api/v1/games',
      '/api/v1/auth/refresh',
      '/api/v1/games',
    ]);
    expect(bearer(calls[3])).toBe('Bearer new');
  });

  it('renews only once when several requests fail at the same time (CA 16)', async () => {
    let renewed = false;
    const { services, calls } = routedFetch({
      '/auth/refresh': async () => {
        await new Promise((resolve) => setTimeout(resolve, 10));
        renewed = true;
        return session('new');
      },
      '/games': () => (renewed ? json(200, []) : apiError(401, 'unauthorized')),
      '/entries': () => (renewed ? json(200, []) : apiError(401, 'unauthorized')),
      '/bookmarks': () => (renewed ? json(200, []) : apiError(401, 'unauthorized')),
    });
    await Promise.all([
      services.games.listGames(),
      services.journal.listEntries(),
      services.bookmarks.listBookmarks(),
    ]);
    expect(calls.filter((call) => call.url.endsWith('/auth/refresh'))).toHaveLength(1);
  });

  it('when renewing fails, the request fails with unauthorized and the app is told (CA 17)', async () => {
    const { services, calls } = routedFetch({
      '/auth/refresh': () => apiError(401, 'unauthorized'),
      '/games': () => apiError(401, 'unauthorized'),
    });
    const expired = vi.fn();
    services.auth.onSessionExpired(expired);
    await expectCode(services.games.listGames(), 'unauthorized');
    expect(expired).toHaveBeenCalledTimes(1);
    expect(calls).toHaveLength(2);
  });

  it('tries only once more: a second unauthorized is the answer', async () => {
    const { services, calls } = routedFetch({
      '/auth/refresh': () => session('new'),
      '/games': () => apiError(401, 'unauthorized'),
    });
    await expectCode(services.games.listGames(), 'unauthorized');
    expect(calls).toHaveLength(3);
  });

  it('does not renew for other errors', async () => {
    const { services, calls } = routedFetch({ '/games': () => apiError(404, 'not_found') });
    await expectCode(services.games.listGames(), 'not_found');
    expect(calls).toHaveLength(1);
  });

  it('a network failure while renewing is a network error, and the app is not told', async () => {
    const { services } = routedFetch({
      '/auth/refresh': () => {
        throw new TypeError('Failed to fetch');
      },
      '/games': () => apiError(401, 'unauthorized'),
    });
    const expired = vi.fn();
    services.auth.onSessionExpired(expired);
    await expectCode(services.games.listGames(), 'network');
    expect(expired).not.toHaveBeenCalled();
  });
});

describe('captures over HTTP (013)', () => {
  const CAPTURE = { id: 'c1', url: 'https://x/full', thumbUrl: 'https://x/thumb' };
  const picture = new Blob(['picture'], { type: 'image/png' });

  /** A `fetch` that keeps what it is sent as it is. */
  function rawFetch(answers: Response[]) {
    const sent: { url: string; init: RequestInit }[] = [];
    const fetch: Fetch = async (input, init) => {
      sent.push({ url: String(input), init: init! });
      return answers.shift()!;
    };
    return { sent, services: createHttpServices({ fetch }) };
  }

  it('sends the file as it is, with its own type', async () => {
    const { sent, services } = rawFetch([json(201, CAPTURE)]);
    expect(await services.captures.upload(picture)).toEqual(CAPTURE);
    expect(sent[0]!.url).toBe('/api/v1/captures');
    expect(sent[0]!.init.method).toBe('POST');
    expect(sent[0]!.init.body).toBe(picture);
    expect(sent[0]!.init.headers).toMatchObject({ 'Content-Type': 'image/png' });
  });

  it('sends the same file again after renewing the session', async () => {
    const { sent, services } = rawFetch([
      apiError(401, 'unauthorized'),
      json(200, { accessToken: 'new-token', user: {} }),
      json(201, CAPTURE),
    ]);
    await services.captures.upload(picture);
    expect(sent.map(({ url }) => url)).toEqual([
      '/api/v1/captures',
      '/api/v1/auth/refresh',
      '/api/v1/captures',
    ]);
    expect(sent[2]!.init.body).toBe(picture);
    expect(sent[2]!.init.headers).toMatchObject({ Authorization: 'Bearer new-token' });
  });

  it.each([
    [413, 'image_too_large'],
    [415, 'unsupported_image'],
    [503, 'storage_unavailable'],
    [429, 'rate_limited'],
  ] as const)('raises a %i as %s', async (status, code) => {
    const { services } = rawFetch([apiError(status, code)]);
    await expectCode(services.captures.upload(picture), code);
  });

  it('writes an entry with its captures and takes one out', async () => {
    const { fetch, calls } = fakeFetch();
    const { journal } = createHttpServices({ fetch });
    await journal.createEntry({ ...INPUT, captureIds: ['c1'] });
    await journal.updateEntry('e1', { status: 'playing', captureIds: ['c2', 'c1'] });
    await journal.removeCapture('e1', 'c/1');
    expect(calls.map(({ method, url, body }) => [method, url, body])).toEqual([
      ['POST', '/api/v1/entries', { ...INPUT, captureIds: ['c1'] }],
      ['PUT', '/api/v1/entries/e1', { status: 'playing', captureIds: ['c2', 'c1'] }],
      ['DELETE', '/api/v1/entries/e1/captures/c%2F1', undefined],
    ]);
  });
});

describe('the catalogue over HTTP (012)', () => {
  const services = (answer: () => Response) => {
    const { fetch, calls } = fakeFetch(answer);
    return { api: createHttpServices({ baseUrl: '/api/v1', fetch }), calls };
  };

  it('searches and reads a catalogue game', async () => {
    const { api, calls } = services(() => json(200, []));
    await api.catalog.search('tom & jerry?');
    await api.catalog.getGame(101);
    expect(calls.map((call) => [call.method, call.url])).toEqual([
      ['GET', '/api/v1/catalog/search?q=tom%20%26%20jerry%3F'],
      ['GET', '/api/v1/catalog/101'],
    ]);
  });

  it('answers undefined for a catalogue game that is not there', async () => {
    const { api } = services(() => apiError(404, 'not_found'));
    expect(await api.catalog.getGame(999)).toBeUndefined();
  });

  it('adds a game and writes the entry of a catalogue game', async () => {
    const { api, calls } = services(() => json(201, GAME));
    await api.games.addFromCatalog(101);
    await api.journal.createEntryFromCatalog(102, { status: 'playing', rating: 4 });
    expect(calls.map((call) => [call.method, call.url, call.body])).toEqual([
      ['POST', '/api/v1/games', { igdbId: 101 }],
      ['POST', '/api/v1/entries/from-catalog', { igdbId: 102, status: 'playing', rating: 4 }],
    ]);
  });

  it('keeps provider_unavailable, although it is a 503', async () => {
    const { api } = services(() => apiError(503, 'provider_unavailable'));
    await expectCode(api.catalog.search('doom'), 'provider_unavailable');
  });
});
