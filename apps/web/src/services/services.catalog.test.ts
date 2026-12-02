import { emptyGameDetails, type JournalEntryInput } from '@game-journal/contracts';
import { createFakeStorage } from '@/test/fakeStorage';
import { isServiceError } from './errors';
import { createMockServices } from './mock';

const WRITTEN: Omit<JournalEntryInput, 'gameId'> = { status: 'completed', rating: 5 };

/** The mock catalogue has Hollow Knight (101, in the sample collection) and two games called Doom. */
const start = () => createMockServices({ storage: createFakeStorage() });

async function code(promise: Promise<unknown>) {
  const error = await promise.then(
    () => undefined,
    (reason: unknown) => reason,
  );
  return isServiceError(error) ? error.code : error;
}

describe('catalog', () => {
  it('searches by name, saying what is already in the collection', async () => {
    const { catalog } = start();
    const hits = await catalog.search('  "hollow" ');
    expect(hits.map((hit) => [hit.title, hit.collectionGameId])).toEqual([
      ['Hollow Knight', 'game-hollow'],
      ['Hollow Knight: Silksong', undefined],
    ]);
    expect(hits[0]).not.toHaveProperty('details');
  });

  it('refuses a text that is too short, and knows no unknown game', async () => {
    const { catalog } = start();
    expect(await code(catalog.search(' a '))).toBe('invalid');
    expect(await catalog.getGame(999)).toBeUndefined();
    expect(await catalog.getGame(101)).toMatchObject({ collectionGameId: 'game-hollow' });
  });

  it('does not answer while it is down, and the rest does', async () => {
    const services = start();
    services.failCatalog(true);
    expect(await code(services.catalog.search('doom'))).toBe('provider_unavailable');
    expect(await code(services.catalog.getGame(102))).toBe('provider_unavailable');
    expect(await code(services.games.addFromCatalog(102))).toBe('provider_unavailable');
    expect(await code(services.journal.createEntryFromCatalog(102, WRITTEN))).toBe(
      'provider_unavailable',
    );
    expect(await services.games.listGames()).not.toHaveLength(0);
    await services.resetSampleData();
    expect(await services.catalog.search('doom')).toHaveLength(2);
  });
});

describe('adding from the catalogue', () => {
  it('adds the game with its page and no entry', async () => {
    const { games, journal } = start();
    const entries = await journal.listEntries();
    const game = await games.addFromCatalog(104);
    expect(game).toMatchObject({ source: 'igdb', igdbId: 104 });
    expect(game).not.toHaveProperty('details');
    expect((await games.getGame(game.id))?.details.developers).toEqual(['Team Cherry']);
    expect(await journal.listEntries()).toEqual(entries);
  });

  it('keeps the added game and its page after reopening', async () => {
    const storage = createFakeStorage();
    const { id } = await createMockServices({ storage }).games.addFromCatalog(104);
    const reopened = createMockServices({ storage });
    expect((await reopened.games.getGame(id))?.details.summary).toBe('Explore a haunted kingdom.');
  });

  it('refuses a game already there and an unknown one', async () => {
    const { games } = start();
    expect(await code(games.addFromCatalog(101))).toBe('duplicate_game');
    expect(await code(games.addFromCatalog(999))).toBe('not_found');
  });

  it('lets two catalogue games and one of the player’s own share a title', async () => {
    const { games } = start();
    await games.addFromCatalog(102);
    await games.addFromCatalog(103);
    const own = await games.createGame('doom');
    expect(own.source).toBe('custom');
    expect((await games.createGame('DOOM')).id).toBe(own.id);
    const dooms = (await games.listGames()).filter((game) => game.title.toLowerCase() === 'doom');
    expect(dooms).toHaveLength(3);
    expect((await games.getGame(own.id))?.details).toEqual(emptyGameDetails());
  });

  it('refuses to bring back a catalogue game added again, but not one that only shares a title', async () => {
    const { games } = start();
    const first = await games.addFromCatalog(102);
    await games.deleteGame(first.id);
    await games.addFromCatalog(103);
    await expect(games.restoreGame(first.id)).resolves.toMatchObject({ igdbId: 102 });
    await games.deleteGame(first.id);
    await games.addFromCatalog(102);
    expect(await code(games.restoreGame(first.id))).toBe('duplicate_game');
  });
});

describe('writing the entry of a catalogue game', () => {
  it('adds the game and its entry together', async () => {
    const { games, journal } = start();
    const { game, entry } = await journal.createEntryFromCatalog(102, WRITTEN);
    expect(entry).toMatchObject({ gameId: game.id, status: 'completed', rating: 5 });
    expect(await games.listGames()).toContainEqual(game);
  });

  it('leaves no game behind when the entry is refused', async () => {
    const { games, journal } = start();
    const before = await games.listGames();
    const bad = { status: 'completed', rating: 9 } as unknown as typeof WRITTEN;
    expect(await code(journal.createEntryFromCatalog(102, bad))).toBe('invalid');
    expect(await games.listGames()).toEqual(before);
  });

  it('uses the game already in the collection, and refuses a second entry', async () => {
    const { games, journal } = start();
    const { id } = await games.addFromCatalog(103);
    const count = (await games.listGames()).length;
    const { game } = await journal.createEntryFromCatalog(103, WRITTEN);
    expect(game.id).toBe(id);
    expect(await code(journal.createEntryFromCatalog(103, WRITTEN))).toBe('duplicate_entry');
    expect(await games.listGames()).toHaveLength(count);
  });
});
