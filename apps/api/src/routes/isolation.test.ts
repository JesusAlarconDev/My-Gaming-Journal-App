import { BookmarkModel } from '../models/Bookmark.model';
import { GameModel } from '../models/Game.model';
import { JournalEntryModel } from '../models/JournalEntry.model';
import { as, errorCode, signedInUser, type SignedInUser } from '../test/api';
import { withTestDatabase } from '../test/db';
import { insertBookmark, insertCapture, insertEntry, insertGame } from '../test/factories';

withTestDatabase();

/** Robin's game, entry and bookmark, and a removed game and entry Robin could restore. */
async function robinsThings(robin: SignedInUser) {
  const game = await insertGame(robin.id, { title: 'Hades' });
  const entry = await insertEntry(robin.id, game._id, { status: 'playing' });
  await insertBookmark(robin.id, entry._id);
  const removedGame = await insertGame(robin.id, { title: 'Celeste', deletedAt: new Date() });
  const other = await insertGame(robin.id, { title: 'Tunic' });
  const removedEntry = await insertEntry(robin.id, other._id, { deletedAt: new Date() });
  return {
    gameId: game._id.toString(),
    entryId: entry._id.toString(),
    removedGameId: removedGame._id.toString(),
    removedEntryId: removedEntry._id.toString(),
  };
}

async function expectNotFound(response: Promise<{ status: number; body: unknown }>) {
  const answer = await response;
  expect(answer.status).toBe(404);
  expect(errorCode(answer as never)).toBe('not_found');
}

describe('two players never see or touch each other’s data (CA 11)', () => {
  it('lists only their own games, entries and bookmarks', async () => {
    const robin = await signedInUser({ email: 'robin@example.com' });
    const alex = await signedInUser({ email: 'alex@example.com' });
    await robinsThings(robin);
    for (const path of ['/api/v1/games', '/api/v1/entries', '/api/v1/bookmarks']) {
      expect((await as(alex).get(path)).body).toEqual([]);
      expect((await as(robin).get(path)).body).not.toEqual([]);
    }
  });

  it('answers not_found when reading, changing, removing or restoring the other’s', async () => {
    const robin = await signedInUser({ email: 'robin@example.com' });
    const alex = await signedInUser({ email: 'alex@example.com' });
    const { gameId, entryId, removedGameId, removedEntryId } = await robinsThings(robin);
    const me = as(alex);

    await expectNotFound(me.get(`/api/v1/games/${gameId}`));
    await expectNotFound(me.delete(`/api/v1/games/${gameId}`));
    await expectNotFound(me.post(`/api/v1/games/${removedGameId}/restore`));
    await expectNotFound(me.post('/api/v1/entries').send({ gameId, status: 'completed' }));
    await expectNotFound(me.put(`/api/v1/entries/${entryId}`).send({ status: 'completed' }));
    await expectNotFound(me.delete(`/api/v1/entries/${entryId}`));
    await expectNotFound(me.post(`/api/v1/entries/${removedEntryId}/restore`));
    await expectNotFound(
      me.post('/api/v1/bookmarks').send({ entryId, style: 'tab', color: 'blue' }),
    );
    await expectNotFound(
      me.patch(`/api/v1/bookmarks/${entryId}`).send({ style: 'tab', color: 'blue' }),
    );
    await expectNotFound(me.delete(`/api/v1/bookmarks/${entryId}`));

    // Robin's things are as they were.
    expect((await GameModel.findById(gameId).lean())?.deletedAt).toBeNull();
    expect((await GameModel.findById(removedGameId).lean())?.deletedAt).toBeInstanceOf(Date);
    expect((await JournalEntryModel.findById(entryId).lean())?.status).toBe('playing');
    expect((await JournalEntryModel.findById(removedEntryId).lean())?.deletedAt).toBeInstanceOf(
      Date,
    );
    expect(await BookmarkModel.countDocuments({ userId: robin.id })).toBe(1);
  });

  it('lets each one have a game with the same title', async () => {
    const robin = await signedInUser({ email: 'robin@example.com' });
    const alex = await signedInUser({ email: 'alex@example.com' });
    await robinsThings(robin);
    const created = await as(alex).post('/api/v1/games').send({ title: 'HADES' });
    expect(created.status).toBe(201);
    expect(await GameModel.countDocuments({ title: { $in: ['Hades', 'HADES'] } })).toBe(2);
  });

  it('keeps the bookmark limit per player', async () => {
    const robin = await signedInUser({ email: 'robin@example.com' });
    const alex = await signedInUser({ email: 'alex@example.com' });
    for (let i = 0; i < 8; i += 1) {
      const game = await insertGame(robin.id, { title: `Juego ${i}` });
      const entry = await insertEntry(robin.id, game._id);
      await insertBookmark(robin.id, entry._id);
    }
    const game = await insertGame(alex.id, { title: 'Mío' });
    const entry = await insertEntry(alex.id, game._id);
    const response = await as(alex)
      .post('/api/v1/bookmarks')
      .send({ entryId: entry._id.toString(), style: 'tab', color: 'blue' });
    expect(response.status).toBe(201);
  });
});

describe('captures belong to their player (013 CA 11)', () => {
  it('cannot be used or removed by another one', async () => {
    const robin = await signedInUser({ email: 'robin@example.com' });
    const alex = await signedInUser({ email: 'alex@example.com' });
    const capture = await insertCapture(robin.id);
    const captureId = capture._id.toString();
    const game = await insertGame(alex.id, { title: 'Hades' });
    const used = await as(alex)
      .post('/api/v1/entries')
      .send({ gameId: game._id.toString(), status: 'playing', captureIds: [captureId] });
    expect(used.status).toBe(400);
    expect(errorCode(used)).toBe('invalid');

    const robinsGame = await insertGame(robin.id, { title: 'Hades' });
    const entry = await insertEntry(robin.id, robinsGame._id, {
      captures: [{ captureId: capture._id, publicId: capture.publicId }],
    });
    const path = `/api/v1/entries/${entry._id.toString()}/captures/${captureId}`;
    await expectNotFound(as(alex).delete(path));
    expect((await JournalEntryModel.findById(entry._id).lean())?.captures).toHaveLength(1);
  });
});
