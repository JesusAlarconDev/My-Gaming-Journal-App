import type { JournalEntryInput } from '@game-journal/contracts';
import { createFakeStorage } from '@/test/fakeStorage';
import { isServiceError } from './errors';
import { MOCK_ENTRIES } from './mock/data/entries';
import { MOCK_GAMES } from './mock/data/games';
import { createMockServices } from './mock';
import { STORAGE_KEY } from './mock/store';

/** A game of the catalogue that has no entry yet. */
const FREE_GAME = MOCK_GAMES.find((g) => !MOCK_ENTRIES.some((e) => e.gameId === g.id))!;

const INPUT: JournalEntryInput = {
  gameId: FREE_GAME.id,
  status: 'playing',
  rating: 4,
  review: 'Muy bien.',
  likedText: 'La música.',
  dislikedText: 'Los tiempos de carga.',
  categoryRatings: { music: 5 },
  startedAt: '2026-11-01T00:00:00.000Z',
  playtimeMinutes: 90,
};

const withStorage = () => {
  const storage = createFakeStorage();
  return { storage, services: createMockServices({ storage }) };
};

describe('createEntry', () => {
  it('creates the entry with what the player wrote plus id, user, date and no images', async () => {
    const { services } = withStorage();
    const before = Date.now();
    const entry = await services.journal.createEntry(INPUT);

    expect(entry).toMatchObject(INPUT);
    expect(entry.id).toMatch(/^entry-/);
    expect(entry.userId).toBe('user-1');
    expect(entry.images).toEqual([]);
    expect(Date.parse(entry.loggedAt)).toBeGreaterThanOrEqual(before - 1000);
    expect(Date.parse(entry.loggedAt)).toBeLessThanOrEqual(Date.now() + 1000);
  });

  it('gives each entry its own id', async () => {
    const { services } = withStorage();
    const games = (await services.games.listGames()).filter(
      (g) => !MOCK_ENTRIES.some((e) => e.gameId === g.id),
    );
    const a = await services.journal.createEntry({ gameId: games[0]!.id, status: 'backlog' });
    const b = await services.journal.createEntry({ gameId: games[1]!.id, status: 'backlog' });
    expect(a.id).not.toBe(b.id);
  });

  it('leaves out the optional fields that were empty', async () => {
    const { services } = withStorage();
    const entry = await services.journal.createEntry({
      gameId: FREE_GAME.id,
      status: 'backlog',
      review: '',
      likedText: '',
      categoryRatings: {},
    });
    expect(Object.keys(entry).sort()).toEqual(
      ['gameId', 'id', 'images', 'loggedAt', 'status', 'userId'].sort(),
    );
  });

  it('keeps an explicit playtime of zero', async () => {
    const { services } = withStorage();
    const entry = await services.journal.createEntry({
      gameId: FREE_GAME.id,
      status: 'backlog',
      playtimeMinutes: 0,
    });
    expect(entry.playtimeMinutes).toBe(0);
  });

  it('lists the new entry first, as the newest', async () => {
    const { services } = withStorage();
    const entry = await services.journal.createEntry(INPUT);
    const entries = await services.journal.listEntries();
    expect(entries).toHaveLength(MOCK_ENTRIES.length + 1);
    expect(entries[0]!.id).toBe(entry.id);
  });

  it('saves the entry, so a new set of services over the same storage finds it', async () => {
    const { storage, services } = withStorage();
    const entry = await services.journal.createEntry(INPUT);

    const reopened = createMockServices({ storage });
    const entries = await reopened.journal.listEntries();
    expect(entries.find((e) => e.id === entry.id)).toEqual(entry);
  });

  it('rejects a second entry for the same game', async () => {
    const { services } = withStorage();
    await services.journal.createEntry(INPUT);
    const second = services.journal.createEntry({ ...INPUT, status: 'completed' });
    await expect(second).rejects.toMatchObject({ name: 'ServiceError', code: 'duplicate_entry' });
    expect(await services.journal.listEntries()).toHaveLength(MOCK_ENTRIES.length + 1);
  });

  it('rejects an entry for a game that already has a sample entry', async () => {
    const { services } = withStorage();
    const taken = MOCK_ENTRIES[0]!.gameId;
    await expect(
      services.journal.createEntry({ gameId: taken, status: 'backlog' }),
    ).rejects.toMatchObject({ code: 'duplicate_entry' });
  });

  it('rejects an entry for an unknown game', async () => {
    const { services } = withStorage();
    await expect(
      services.journal.createEntry({ gameId: 'nope', status: 'backlog' }),
    ).rejects.toMatchObject({ code: 'not_found' });
  });

  it.each<[string, Partial<JournalEntryInput>]>([
    ['a rating of 6', { rating: 6 as never }],
    ['a negative playtime', { playtimeMinutes: -1 }],
    [
      'an end day before the start day',
      { startedAt: '2026-05-05T00:00:00.000Z', completedAt: '2026-05-04T00:00:00.000Z' },
    ],
    ['an unknown status', { status: 'finished' as never }],
  ])('rejects %s as invalid', async (_name, change) => {
    const { services } = withStorage();
    const result = services.journal.createEntry({ ...INPUT, ...change });
    await expect(result).rejects.toSatisfy((error) => isServiceError(error, 'invalid'));
    expect(await services.journal.listEntries()).toHaveLength(MOCK_ENTRIES.length);
  });

  it('returns a copy, not the stored entry', async () => {
    const { services } = withStorage();
    const entry = await services.journal.createEntry(INPUT);
    entry.review = 'Changed';
    const [stored] = (await services.journal.listEntries()).filter((e) => e.id === entry.id);
    expect(stored!.review).toBe('Muy bien.');
  });
});

describe('updateEntry', () => {
  const SAMPLE = MOCK_ENTRIES[0]!;

  it('replaces what the player wrote and keeps id, user, game, logged date, images and suggestions', async () => {
    const { services } = withStorage();
    const updated = await services.journal.updateEntry(SAMPLE.id, {
      status: 'completed',
      rating: 3,
      review: 'Nueva reseña',
    });

    expect(updated).toMatchObject({
      id: SAMPLE.id,
      userId: SAMPLE.userId,
      gameId: SAMPLE.gameId,
      loggedAt: SAMPLE.loggedAt,
      images: SAMPLE.images,
      suggestedGames: SAMPLE.suggestedGames,
      status: 'completed',
      rating: 3,
      review: 'Nueva reseña',
    });
  });

  it('removes the fields that were cleared', async () => {
    const { services } = withStorage();
    expect(SAMPLE.likedText).toBeDefined();
    const updated = await services.journal.updateEntry(SAMPLE.id, { status: SAMPLE.status });
    expect(updated).not.toHaveProperty('rating');
    expect(updated).not.toHaveProperty('review');
    expect(updated).not.toHaveProperty('likedText');
    expect(updated).not.toHaveProperty('categoryRatings');
    expect(updated).not.toHaveProperty('playtimeMinutes');
  });

  it('does not change the order or the number of entries', async () => {
    const { services } = withStorage();
    const before = (await services.journal.listEntries()).map((e) => e.id);
    await services.journal.updateEntry(SAMPLE.id, { status: 'abandoned', review: 'x' });
    expect((await services.journal.listEntries()).map((e) => e.id)).toEqual(before);
  });

  it('saves the change', async () => {
    const { storage, services } = withStorage();
    await services.journal.updateEntry(SAMPLE.id, { status: 'abandoned', review: 'Guardada' });
    const reopened = createMockServices({ storage });
    const found = (await reopened.journal.listEntries()).find((e) => e.id === SAMPLE.id);
    expect(found).toMatchObject({ status: 'abandoned', review: 'Guardada' });
  });

  it('also edits an entry the player created', async () => {
    const { services } = withStorage();
    const created = await services.journal.createEntry(INPUT);
    const updated = await services.journal.updateEntry(created.id, { status: 'completed' });
    expect(updated.loggedAt).toBe(created.loggedAt);
    expect(updated.status).toBe('completed');
    expect(updated).not.toHaveProperty('review');
  });

  it('rejects an entry that does not exist', async () => {
    const { services } = withStorage();
    await expect(services.journal.updateEntry('nope', { status: 'playing' })).rejects.toMatchObject(
      { code: 'not_found' },
    );
  });

  it('rejects data that breaks the model and leaves the entry as it was', async () => {
    const { services } = withStorage();
    await expect(
      services.journal.updateEntry(SAMPLE.id, { status: 'playing', playtimeMinutes: -5 }),
    ).rejects.toMatchObject({ code: 'invalid' });
    const found = (await services.journal.listEntries()).find((e) => e.id === SAMPLE.id);
    expect(found).toEqual(SAMPLE);
  });
});

describe('createGame', () => {
  it('creates a game with only its title', async () => {
    const { services } = withStorage();
    const game = await services.games.createGame('Mi juego raro');
    expect(game).toMatchObject({ title: 'Mi juego raro', platforms: [], genres: [] });
    expect(game.id).toMatch(/^game-custom-/);
    expect(game).not.toHaveProperty('coverUrl');
  });

  it('lists the new game after the catalogue and finds it by id', async () => {
    const { services } = withStorage();
    const game = await services.games.createGame('Mi juego raro');
    const games = await services.games.listGames();
    expect(games).toHaveLength(MOCK_GAMES.length + 1);
    expect(games.at(-1)).toEqual(game);
    expect(await services.games.getGame(game.id)).toEqual(game);
  });

  it('returns the same game for a title that differs only in case, accents or spaces', async () => {
    const { services } = withStorage();
    const first = await services.games.createGame('Mi Juego Raro');
    const again = await services.games.createGame('  mi   JUEGO raro ');
    expect(again.id).toBe(first.id);
    expect(await services.games.listGames()).toHaveLength(MOCK_GAMES.length + 1);
  });

  it('returns the catalogue game instead of creating a copy of it', async () => {
    const { services } = withStorage();
    const game = await services.games.createGame('HADES');
    expect(game.id).toBe('game-hades');
    expect(await services.games.listGames()).toHaveLength(MOCK_GAMES.length);
  });

  it('trims the title and collapses its spaces', async () => {
    const { services } = withStorage();
    const game = await services.games.createGame('  Otro   juego  ');
    expect(game.title).toBe('Otro juego');
  });

  it('rejects an empty title and one that is too long', async () => {
    const { services } = withStorage();
    await expect(services.games.createGame('   ')).rejects.toMatchObject({ code: 'invalid' });
    await expect(services.games.createGame('a'.repeat(121))).rejects.toMatchObject({
      code: 'invalid',
    });
    await expect(services.games.createGame('a'.repeat(120))).resolves.toBeDefined();
  });

  it('saves the game and lets an entry be created for it', async () => {
    const { storage, services } = withStorage();
    const game = await services.games.createGame('Mi juego raro');
    await services.journal.createEntry({ gameId: game.id, status: 'playing' });

    const reopened = createMockServices({ storage });
    expect((await reopened.games.getGame(game.id))?.title).toBe('Mi juego raro');
    expect((await reopened.journal.listEntries())[0]!.gameId).toBe(game.id);
  });
});

describe('the sandbox', () => {
  it('says whether changes are kept', async () => {
    expect(await createMockServices({ storage: createFakeStorage() }).sandbox.getStatus()).toEqual({
      persistent: true,
    });
    expect(await createMockServices({ storage: null }).sandbox.getStatus()).toEqual({
      persistent: false,
    });
  });

  it('says changes are not kept once the storage fails, and keeps working', async () => {
    const services = createMockServices({ storage: createFakeStorage({ failWrites: true }) });
    expect((await services.sandbox.getStatus()).persistent).toBe(false);
    await services.journal.createEntry(INPUT);
    expect(await services.journal.listEntries()).toHaveLength(MOCK_ENTRIES.length + 1);
  });

  it('keeps working when the storage cannot even be read', async () => {
    const services = createMockServices({ storage: createFakeStorage({ failReads: true }) });
    expect((await services.sandbox.getStatus()).persistent).toBe(false);
    expect(await services.journal.listEntries()).toHaveLength(MOCK_ENTRIES.length);
  });

  it('starts again from the sample data when the stored data is corrupt', async () => {
    const storage = createFakeStorage();
    storage.data.set(STORAGE_KEY, '{broken');
    const services = createMockServices({ storage });
    expect(await services.journal.listEntries()).toHaveLength(MOCK_ENTRIES.length);
    expect((await services.sandbox.getStatus()).persistent).toBe(true);
  });

  it('restores the sample data, removing what was created and edited', async () => {
    const { storage, services } = withStorage();
    const game = await services.games.createGame('Mi juego raro');
    await services.journal.createEntry({ gameId: game.id, status: 'playing' });
    await services.journal.updateEntry(MOCK_ENTRIES[0]!.id, { status: 'abandoned' });

    await services.sandbox.resetSampleData();

    expect(await services.games.listGames()).toHaveLength(MOCK_GAMES.length);
    const entries = await services.journal.listEntries();
    expect(entries).toHaveLength(MOCK_ENTRIES.length);
    expect(entries.find((e) => e.id === MOCK_ENTRIES[0]!.id)).toEqual(MOCK_ENTRIES[0]);
    expect(storage.data.has(STORAGE_KEY)).toBe(false);
    expect(await createMockServices({ storage }).journal.listEntries()).toHaveLength(
      MOCK_ENTRIES.length,
    );
  });

  it('lets the player write again after a restore', async () => {
    const { services } = withStorage();
    await services.journal.createEntry(INPUT);
    await services.sandbox.resetSampleData();
    await expect(services.journal.createEntry(INPUT)).resolves.toMatchObject({
      gameId: FREE_GAME.id,
    });
  });
});

describe('two sets of services', () => {
  it('do not share their changes unless they share a storage', async () => {
    const a = createMockServices({ storage: null });
    const b = createMockServices({ storage: null });
    await a.journal.createEntry(INPUT);
    expect(await b.journal.listEntries()).toHaveLength(MOCK_ENTRIES.length);
  });
});
