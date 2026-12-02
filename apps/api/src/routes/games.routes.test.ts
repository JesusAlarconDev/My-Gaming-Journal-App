import { gameSchema, gameWithDetailsSchema, TITLE_MAX } from '@game-journal/contracts';
import { GameModel } from '../models/Game.model';
import { api, testPlayer, errorCode, expectNoInternalFields, withTestPlayer } from '../test/api';
import { withTestDatabase } from '../test/db';
import { insertEntry, insertGame } from '../test/factories';

withTestDatabase();
withTestPlayer();

const MISSING = '665f1c2b9a1e4d3f2c1b0a99';

describe('GET /api/v1/games', () => {
  it('answers the games in alphabetical order', async () => {
    const userId = await testPlayer();
    await insertGame(userId, { title: 'Zelda' });
    await insertGame(userId, { title: 'Celeste', genres: [{ name: 'Plataformas' }] });
    const response = await api().get('/api/v1/games');
    expect(response.status).toBe(200);
    expect(response.body.map((game: { title: string }) => game.title)).toEqual([
      'Celeste',
      'Zelda',
    ]);
    for (const game of response.body) gameSchema.parse(game);
    expectNoInternalFields(response);
    expect(response.body[0]).not.toHaveProperty('userId');
  });
});

describe('GET /api/v1/games/:id', () => {
  it('answers the game', async () => {
    const game = await insertGame(await testPlayer(), { title: 'Hades' });
    const response = await api().get(`/api/v1/games/${game._id.toString()}`);
    expect(response.status).toBe(200);
    expect(response.body.title).toBe('Hades');
    expectNoInternalFields(response);
  });

  it('answers 404 for an unknown or malformed id', async () => {
    for (const id of [MISSING, 'abc']) {
      const response = await api().get(`/api/v1/games/${id}`);
      expect(response.status).toBe(404);
      expect(errorCode(response)).toBe('not_found');
    }
  });
});

describe('POST /api/v1/games', () => {
  it('answers 201 for a new game, cleaned of stray spaces', async () => {
    const response = await api().post('/api/v1/games').send({ title: '  Hollow   Knight ' });
    expect(response.status).toBe(201);
    expect(response.body).toEqual({
      id: expect.any(String),
      title: 'Hollow Knight',
      platforms: [],
      genres: [],
      source: 'custom',
    });
  });

  it('answers 200 with the existing game for the same title (CA-10)', async () => {
    const first = await api().post('/api/v1/games').send({ title: 'Pokémon Rojo' });
    const again = await api().post('/api/v1/games').send({ title: 'pokemon   ROJO' });
    expect(again.status).toBe(200);
    expect(again.body.id).toBe(first.body.id);
  });

  it('answers 400 for an empty or too long title', async () => {
    for (const title of ['', '   ', 'a'.repeat(TITLE_MAX + 1)]) {
      const response = await api().post('/api/v1/games').send({ title });
      expect(response.status).toBe(400);
      expect(errorCode(response)).toBe('invalid');
      expect(response.body.error.details[0].field).toBe('title');
    }
  });
});

describe('DELETE /api/v1/games/:id and POST /api/v1/games/:id/restore', () => {
  it('removes with 204 and restores with 200 and the same id', async () => {
    const userId = await testPlayer();
    const game = await insertGame(userId, { title: 'Hades' });
    await insertEntry(userId, game._id);
    const id = game._id.toString();

    const removed = await api().delete(`/api/v1/games/${id}`);
    expect(removed.status).toBe(204);
    expect((await api().get('/api/v1/games')).body).toEqual([]);
    expect((await api().get('/api/v1/entries')).body).toEqual([]);

    const restored = await api().post(`/api/v1/games/${id}/restore`);
    expect(restored.status).toBe(200);
    expect(restored.body.id).toBe(id);
    expectNoInternalFields(restored);
    expect((await api().get('/api/v1/entries')).body).toHaveLength(1);
  });

  it('answers 404 when there is nothing to remove or restore', async () => {
    for (const request of [
      api().delete(`/api/v1/games/${MISSING}`),
      api().delete('/api/v1/games/abc'),
      api().post(`/api/v1/games/${MISSING}/restore`),
    ]) {
      const response = await request;
      expect(response.status).toBe(404);
      expect(errorCode(response)).toBe('not_found');
    }
  });

  it('answers 409 duplicate_game when restoring clashes with a title', async () => {
    const game = await insertGame(await testPlayer(), { title: 'Hades' });
    await api().delete(`/api/v1/games/${game._id.toString()}`);
    await api().post('/api/v1/games').send({ title: 'Hades' });
    const response = await api().post(`/api/v1/games/${game._id.toString()}/restore`);
    expect(response.status).toBe(409);
    expect(errorCode(response)).toBe('duplicate_game');
  });
});

describe('the catalogue and the collection (012 CA 10, CA 11, CA 12)', () => {
  it('adds a catalogue game with 201 and answers duplicate_game the second time', async () => {
    const added = await api().post('/api/v1/games').send({ igdbId: 101 });
    expect(added.status).toBe(201);
    gameSchema.parse(added.body);
    expect(added.body).toMatchObject({ source: 'igdb', igdbId: 101 });
    expectNoInternalFields(added);

    const again = await api().post('/api/v1/games').send({ igdbId: 101 });
    expect(again.status).toBe(409);
    expect(errorCode(again)).toBe('duplicate_game');
  });

  it('answers the details only for one game', async () => {
    const { body } = await api().post('/api/v1/games').send({ igdbId: 101 });
    const list = await api().get('/api/v1/games');
    expect(list.body[0]).not.toHaveProperty('details');
    const page = await api().get(`/api/v1/games/${body.id}`);
    gameWithDetailsSchema.parse(page.body);
    expect(page.body.details.developers).toEqual(['Team Cherry']);
    expect(page.body).not.toHaveProperty('catalogFetchedAt');
    expectNoInternalFields(page);
  });

  it('answers invalid for a title and an id at once, or an id that is not one', async () => {
    for (const body of [{ title: 'Hades', igdbId: 101 }, { igdbId: 'abc' }, { igdbId: -1 }, {}]) {
      const response = await api().post('/api/v1/games').send(body);
      expect(response.status).toBe(400);
      expect(errorCode(response)).toBe('invalid');
    }
  });

  it('reads a game saved before the catalogue (012 CA 27)', async () => {
    const userId = await testPlayer();
    const { insertedId } = await GameModel.collection.insertOne({
      userId,
      title: 'Antiguo',
      normalizedTitle: 'antiguo',
      platforms: ['PC'],
      genres: ['Plataformas'],
      developer: 'Estudio',
      description: 'Un juego de antes.',
      deletedAt: null,
      createdAt: new Date(),
    });
    const list = await api().get('/api/v1/games');
    expect(list.body).toEqual([
      {
        id: insertedId.toString(),
        title: 'Antiguo',
        source: 'custom',
        platforms: ['PC'],
        genres: [{ name: 'Plataformas' }],
      },
    ]);
    const page = await api().get(`/api/v1/games/${insertedId.toString()}`);
    gameWithDetailsSchema.parse(page.body);
    expect(page.body.details).toMatchObject({
      developers: ['Estudio'],
      summary: 'Un juego de antes.',
      stores: [],
    });
  });
});
