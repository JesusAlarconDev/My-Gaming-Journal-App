import { journalEntrySchema, TEXT_MAX } from '@game-journal/contracts';
import { api, testPlayer, errorCode, expectNoInternalFields, withTestPlayer } from '../test/api';
import { withTestDatabase } from '../test/db';
import { insertGame } from '../test/factories';

withTestDatabase();
withTestPlayer();

const MISSING = '665f1c2b9a1e4d3f2c1b0a99';
const DAY = 86_400_000;

/** Midnight UTC, `days` from today. */
function dayFromToday(days: number): string {
  return new Date(Math.floor(Date.now() / DAY) * DAY + days * DAY).toISOString();
}

let gameId: string;

beforeEach(async () => {
  gameId = (await insertGame(await testPlayer(), { title: 'Hades' }))._id.toString();
});

describe('GET and POST /api/v1/entries', () => {
  it('creates an entry with 201 and lists it', async () => {
    const created = await api()
      .post('/api/v1/entries')
      .send({
        gameId,
        status: 'playing',
        rating: 5,
        images: ['x'],
        loggedAt: '2020-01-01T00:00:00.000Z',
      });
    expect(created.status).toBe(201);
    const entry = journalEntrySchema.parse(created.body);
    expect(entry.images).toEqual([]);
    expect(entry.loggedAt).not.toBe('2020-01-01T00:00:00.000Z');
    expectNoInternalFields(created);

    const list = await api().get('/api/v1/entries');
    expect(list.status).toBe(200);
    expect(list.body).toEqual([created.body]);
    expectNoInternalFields(list);
  });

  it('answers 404 for an unknown game and 409 for a second entry', async () => {
    const unknown = await api()
      .post('/api/v1/entries')
      .send({ gameId: MISSING, status: 'playing' });
    expect(unknown.status).toBe(404);
    expect(errorCode(unknown)).toBe('not_found');
    await api().post('/api/v1/entries').send({ gameId, status: 'playing' });
    const second = await api().post('/api/v1/entries').send({ gameId, status: 'backlog' });
    expect(second.status).toBe(409);
    expect(errorCode(second)).toBe('duplicate_entry');
  });

  it('answers 400 with details for bad data (CA-7, CA-22)', async () => {
    const cases: [Record<string, unknown>, string][] = [
      [{ rating: '5' }, 'rating'],
      [{ rating: 4.5 }, 'rating'],
      [{ playtimeMinutes: -1 }, 'playtimeMinutes'],
      [{ review: 'a'.repeat(TEXT_MAX + 1) }, 'review'],
      [{ startedAt: dayFromToday(2) }, 'startedAt'],
      [{ startedAt: dayFromToday(-1), completedAt: dayFromToday(-3) }, 'completedAt'],
    ];
    for (const [fields, field] of cases) {
      const response = await api()
        .post('/api/v1/entries')
        .send({ gameId, status: 'playing', ...fields });
      expect(response.status).toBe(400);
      expect(errorCode(response)).toBe('invalid');
      expect(response.body.error.details.map((d: { field: string }) => d.field)).toContain(field);
    }
  });

  it('accepts tomorrow and a text of exactly the limit (CA-22)', async () => {
    const response = await api()
      .post('/api/v1/entries')
      .send({
        gameId,
        status: 'playing',
        startedAt: dayFromToday(1),
        review: 'a'.repeat(TEXT_MAX),
      });
    expect(response.status).toBe(201);
  });
});

describe('PUT /api/v1/entries/:id', () => {
  it('replaces what was written; an empty review disappears and gameId is ignored', async () => {
    const created = await api()
      .post('/api/v1/entries')
      .send({ gameId, status: 'playing', review: 'Hola' });
    const other = (await insertGame(await testPlayer(), { title: 'Celeste' }))._id.toString();
    const response = await api()
      .put(`/api/v1/entries/${created.body.id}`)
      .send({ status: 'completed', review: '', gameId: other });
    expect(response.status).toBe(200);
    expect(response.body).not.toHaveProperty('review');
    expect(response.body.status).toBe('completed');
    expect(response.body.gameId).toBe(gameId);
    expect(response.body.loggedAt).toBe(created.body.loggedAt);
  });

  it('answers 404 for an unknown or malformed id and 400 for bad data', async () => {
    expect((await api().put(`/api/v1/entries/${MISSING}`).send({ status: 'playing' })).status).toBe(
      404,
    );
    expect((await api().put('/api/v1/entries/abc').send({ status: 'playing' })).status).toBe(404);
    const created = await api().post('/api/v1/entries').send({ gameId, status: 'playing' });
    const bad = await api().put(`/api/v1/entries/${created.body.id}`).send({ status: 'finished' });
    expect(bad.status).toBe(400);
  });
});

describe('DELETE /api/v1/entries/:id and POST /api/v1/entries/:id/restore', () => {
  it('removes with 204 and restores the same entry with 200', async () => {
    const created = await api().post('/api/v1/entries').send({ gameId, status: 'playing' });
    const removed = await api().delete(`/api/v1/entries/${created.body.id}`);
    expect(removed.status).toBe(204);
    expect((await api().get('/api/v1/entries')).body).toEqual([]);
    expect((await api().get('/api/v1/games')).body).toHaveLength(1);
    const restored = await api().post(`/api/v1/entries/${created.body.id}/restore`);
    expect(restored.status).toBe(200);
    expect(restored.body).toEqual(created.body);
  });

  it('answers 404 and 409 like the service', async () => {
    expect((await api().delete(`/api/v1/entries/${MISSING}`)).status).toBe(404);
    expect((await api().post(`/api/v1/entries/${MISSING}/restore`)).status).toBe(404);
    const created = await api().post('/api/v1/entries').send({ gameId, status: 'playing' });
    await api().delete(`/api/v1/entries/${created.body.id}`);
    await api().post('/api/v1/entries').send({ gameId, status: 'backlog' });
    const clash = await api().post(`/api/v1/entries/${created.body.id}/restore`);
    expect(clash.status).toBe(409);
    expect(errorCode(clash)).toBe('duplicate_entry');
  });
});
