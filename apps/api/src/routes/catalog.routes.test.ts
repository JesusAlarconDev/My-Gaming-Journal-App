import {
  catalogGameSchema,
  catalogSearchHitSchema,
  type CatalogSearchHit,
} from '@game-journal/contracts';
import request from 'supertest';
import { createApp } from '../app';
import { DEFAULT_RATE_LIMITS } from '../middlewares/rateLimits';
import { GameModel } from '../models/Game.model';
import {
  TEST_JWT_SECRET,
  TEST_RATE_LIMITS,
  anonymous,
  api,
  errorCode,
  expectNoInternalFields,
  signedInUser,
  testCaptures,
  testCatalog,
  testPlayer,
  withTestPlayer,
} from '../test/api';
import { withTestDatabase } from '../test/db';
import { insertEntry, insertGame } from '../test/factories';

withTestDatabase();
withTestPlayer();

const search = (q: string) => api().get('/api/v1/catalog/search').query({ q });

describe('GET /api/v1/catalog/search (012 CA 7, CA 9)', () => {
  it('answers the matches, marking the ones already in the collection', async () => {
    const userId = await testPlayer();
    const owned = await insertGame(userId, { title: 'Doom', igdbId: 103 });
    await insertGame(userId, { title: 'Doom', igdbId: 102, deletedAt: new Date() });
    await insertGame((await signedInUser()).id, { title: 'Doom', igdbId: 102 });

    const response = await search('  "doom"; ');
    expect(response.status).toBe(200);
    const hits = response.body as CatalogSearchHit[];
    for (const hit of hits) catalogSearchHitSchema.parse(hit);
    expect(hits.map((hit) => [hit.igdbId, hit.collectionGameId])).toEqual([
      [102, undefined],
      [103, owned._id.toString()],
    ]);
    // The text reaches the provider already clean.
    expect(testCatalog.calls).toEqual(['search:doom']);
    expectNoInternalFields(response);
  });

  it.each(['', 'a', ' " ', 'a'.repeat(101)])(
    'answers invalid for the text %j without asking the catalogue (CA 4)',
    async (q) => {
      const response = await search(q);
      expect(response.status).toBe(400);
      expect(errorCode(response)).toBe('invalid');
      expect(testCatalog.calls).toEqual([]);
    },
  );

  it('needs a session', async () => {
    const response = await anonymous().get('/api/v1/catalog/search?q=doom');
    expect(response.status).toBe(401);
    expect(errorCode(response)).toBe('unauthorized');
    expect(testCatalog.calls).toEqual([]);
  });
});

describe('GET /api/v1/catalog/:igdbId (012 CA 13)', () => {
  it('answers the game page, with the player’s game when they have it', async () => {
    const response = await api().get('/api/v1/catalog/101');
    expect(response.status).toBe(200);
    catalogGameSchema.parse(response.body);
    expect(response.body).toMatchObject({ title: 'Hollow Knight', igdbId: 101 });
    expect(response.body).not.toHaveProperty('collectionGameId');

    const owned = await insertGame(await testPlayer(), { title: 'Hollow Knight', igdbId: 101 });
    const again = await api().get('/api/v1/catalog/101');
    expect(again.body.collectionGameId).toBe(owned._id.toString());
  });

  it.each(['999999', 'abc', '0', '-1', '1.5', '12345678901'])(
    'answers 404 for the id %s',
    async (id) => {
      const response = await api().get(`/api/v1/catalog/${id}`);
      expect(response.status).toBe(404);
      expect(errorCode(response)).toBe('not_found');
    },
  );
});

describe('when the catalogue is down (012 CA 5)', () => {
  it('answers 503 provider_unavailable, without details, to what needs it', async () => {
    testCatalog.down = true;
    const requests = [
      () => search('doom'),
      () => api().get('/api/v1/catalog/101'),
      () => api().post('/api/v1/games').send({ igdbId: 101 }),
      () => api().post('/api/v1/entries/from-catalog').send({ igdbId: 101, status: 'playing' }),
    ];
    for (const send of requests) {
      const response = await send();
      expect(response.status).toBe(503);
      expect(response.body).toEqual({
        error: { code: 'provider_unavailable', message: 'The game catalogue is not answering' },
      });
    }
    expect(await GameModel.countDocuments()).toBe(0);
  });

  it('leaves games, entries and bookmarks working', async () => {
    testCatalog.down = true;
    const userId = await testPlayer();
    const game = await insertGame(userId, {
      title: 'Doom',
      igdbId: 103,
      catalogFetchedAt: new Date(0),
    });
    await insertEntry(userId, game._id);
    expect((await api().get('/api/v1/games')).status).toBe(200);
    // An old copy that cannot be refreshed is answered as it is.
    expect((await api().get(`/api/v1/games/${game._id.toString()}`)).status).toBe(200);
    expect((await api().get('/api/v1/entries')).status).toBe(200);
    expect((await api().get('/api/v1/bookmarks')).status).toBe(200);
    expect((await api().post('/api/v1/games').send({ title: 'Mi juego' })).status).toBe(201);
  });
});

describe('the limit per player (012 CA 4)', () => {
  it('refuses the 61st catalogue request in a minute, only to that player', async () => {
    expect(DEFAULT_RATE_LIMITS.catalog).toEqual({ windowMs: 60_000, limit: 60 });
    const app = createApp({
      jwtSecret: TEST_JWT_SECRET,
      catalog: testCatalog,
      captures: testCaptures,
      rateLimits: { ...TEST_RATE_LIMITS, catalog: DEFAULT_RATE_LIMITS.catalog },
    });
    const first = await signedInUser();
    const second = await signedInUser();
    const send = (token: string) =>
      request(app).get('/api/v1/catalog/search?q=doom').set('Authorization', `Bearer ${token}`);

    for (let i = 0; i < 60; i += 1) expect((await send(first.accessToken)).status).toBe(200);
    const refused = await send(first.accessToken);
    expect(refused.status).toBe(429);
    expect(refused.body.error.code).toBe('rate_limited');
    expect((await send(second.accessToken)).status).toBe(200);
  });
});
