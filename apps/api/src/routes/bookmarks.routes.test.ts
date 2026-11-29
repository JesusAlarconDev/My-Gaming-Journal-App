import { bookmarkSchema } from '@game-journal/contracts';
import { api, testPlayer, errorCode, expectNoInternalFields, withTestPlayer } from '../test/api';
import { withTestDatabase } from '../test/db';
import { insertEntry, insertGame } from '../test/factories';

withTestDatabase();
withTestPlayer();

const MISSING = '665f1c2b9a1e4d3f2c1b0a99';

let entryId: string;

beforeEach(async () => {
  const userId = await testPlayer();
  const game = await insertGame(userId, { title: 'Hades' });
  entryId = (await insertEntry(userId, game._id))._id.toString();
});

describe('POST and GET /api/v1/bookmarks', () => {
  it('puts a bookmark with 201 and lists it', async () => {
    const created = await api()
      .post('/api/v1/bookmarks')
      .send({ entryId, style: 'tab', color: 'blue' });
    expect(created.status).toBe(201);
    expect(bookmarkSchema.parse(created.body).entryId).toBe(entryId);
    expectNoInternalFields(created);
    const list = await api().get('/api/v1/bookmarks');
    expect(list.status).toBe(200);
    expect(list.body).toEqual([created.body]);
  });

  it('checks the look before the entry', async () => {
    const response = await api()
      .post('/api/v1/bookmarks')
      .send({ entryId: MISSING, style: 'sticker', color: 'blue' });
    expect(response.status).toBe(400);
    expect(errorCode(response)).toBe('invalid');
  });

  it('answers 404 for an unknown entry and 409 for a second bookmark', async () => {
    const unknown = await api()
      .post('/api/v1/bookmarks')
      .send({ entryId: MISSING, style: 'tab', color: 'blue' });
    expect(unknown.status).toBe(404);
    expect(errorCode(unknown)).toBe('not_found');
    await api().post('/api/v1/bookmarks').send({ entryId, style: 'tab', color: 'blue' });
    const second = await api()
      .post('/api/v1/bookmarks')
      .send({ entryId, style: 'washi', color: 'rose' });
    expect(second.status).toBe(409);
    expect(errorCode(second)).toBe('duplicate_bookmark');
  });
});

describe('PATCH and DELETE /api/v1/bookmarks/:entryId', () => {
  it('changes the look with 200 and removes it with 204', async () => {
    await api().post('/api/v1/bookmarks').send({ entryId, style: 'tab', color: 'blue' });
    const updated = await api()
      .patch(`/api/v1/bookmarks/${entryId}`)
      .send({ style: 'ribbon', color: 'gold' });
    expect(updated.status).toBe(200);
    expect(updated.body).toMatchObject({ entryId, style: 'ribbon', color: 'gold' });
    expect((await api().delete(`/api/v1/bookmarks/${entryId}`)).status).toBe(204);
    expect((await api().get('/api/v1/bookmarks')).body).toEqual([]);
  });

  it('answers 400 for a bad look and 404 when there is no bookmark', async () => {
    expect((await api().patch(`/api/v1/bookmarks/${entryId}`).send({ style: 'tab' })).status).toBe(
      400,
    );
    expect(
      (await api().patch(`/api/v1/bookmarks/${entryId}`).send({ style: 'tab', color: 'sage' }))
        .status,
    ).toBe(404);
    expect((await api().delete(`/api/v1/bookmarks/${entryId}`)).status).toBe(404);
    expect((await api().delete('/api/v1/bookmarks/abc')).status).toBe(404);
  });

  it('loses the bookmark when its entry is removed, and does not get it back', async () => {
    await api().post('/api/v1/bookmarks').send({ entryId, style: 'tab', color: 'blue' });
    await api().delete(`/api/v1/entries/${entryId}`);
    expect((await api().get('/api/v1/bookmarks')).body).toEqual([]);
    await api().post(`/api/v1/entries/${entryId}/restore`);
    expect((await api().get('/api/v1/bookmarks')).body).toEqual([]);
  });
});
