import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { RATING_CATEGORIES } from '@game-journal/contracts';
import { createMockServices } from './mock';

const services = createMockServices({ storage: null });

describe('mock services', () => {
  it('lists games', async () => {
    const games = await services.games.listGames();
    expect(games.length).toBeGreaterThanOrEqual(6);
  });

  it('gets a game by id and returns undefined when missing', async () => {
    expect((await services.games.getGame('game-hades'))?.title).toBe('Hades');
    expect(await services.games.getGame('nope')).toBeUndefined();
  });

  it('lists entries newest first', async () => {
    const entries = await services.journal.listEntries();
    const dates = entries.map((e) => e.loggedAt);
    expect(dates).toEqual([...dates].sort().reverse());
  });

  it('has at most one entry per game and references existing games', async () => {
    const [entries, games] = await Promise.all([
      services.journal.listEntries(),
      services.games.listGames(),
    ]);
    const gameIds = entries.map((e) => e.gameId);
    expect(new Set(gameIds).size).toBe(gameIds.length);
    gameIds.forEach((id) => expect(games.some((g) => g.id === id)).toBe(true));
  });

  it('covers edge cases: entry without rating and without dates', async () => {
    const entries = await services.journal.listEntries();
    expect(entries.some((e) => e.rating === undefined)).toBe(true);
    expect(entries.some((e) => e.startedAt === undefined)).toBe(true);
  });

  it('covers the journal book fields: free texts, category ratings and suggested games', async () => {
    const entries = await services.journal.listEntries();
    const complete = (e: (typeof entries)[number]) =>
      RATING_CATEGORIES.every((category) => e.categoryRatings?.[category] !== undefined);

    expect(entries.filter(complete)).toHaveLength(3);
    expect(
      entries.filter(
        (e) => e.categoryRatings && !complete(e) && Object.keys(e.categoryRatings).length,
      ),
    ).toHaveLength(1);
    expect(entries.filter((e) => e.categoryRatings === undefined)).toHaveLength(2);

    // At least one entry has an empty or missing liked/disliked text.
    expect(entries.some((e) => !e.likedText || !e.dislikedText)).toBe(true);
    expect(entries.some((e) => e.likedText && e.dislikedText)).toBe(true);
  });

  it('suggests three sample games in most entries and none in at least one', async () => {
    const entries = await services.journal.listEntries();
    const withSuggestions = entries.filter((e) => e.suggestedGames?.length);
    expect(withSuggestions.length).toBeGreaterThan(entries.length / 2);
    withSuggestions.forEach((e) => expect(e.suggestedGames).toHaveLength(3));
    expect(entries.some((e) => !e.suggestedGames?.length)).toBe(true);
  });

  it('has 0 to 3 sample captures per entry, so the book shows photos and empty frames', async () => {
    const entries = await services.journal.listEntries();
    entries.forEach((e) => expect(e.captures.length).toBeLessThanOrEqual(3));
    expect(entries.some((e) => e.captures.length === 3)).toBe(true);
    expect(entries.some((e) => e.captures.length > 0 && e.captures.length < 3)).toBe(true);
    expect(entries.some((e) => e.captures.length === 0)).toBe(true);
  });

  it('has a catalogue of 19 games with unique ids and titles', async () => {
    const games = await services.games.listGames();
    expect(games).toHaveLength(19);
    expect(new Set(games.map((g) => g.id)).size).toBe(19);
    expect(new Set(games.map((g) => g.title)).size).toBe(19);
  });

  it('leaves most of the catalogue without an entry, so there is something to write about', async () => {
    const [games, entries] = await Promise.all([
      services.games.listGames(),
      services.journal.listEntries(),
    ]);
    const withoutEntry = games.filter((g) => !entries.some((e) => e.gameId === g.id));
    expect(withoutEntry.length).toBeGreaterThanOrEqual(13);
  });

  it('gives every game a sample cover that exists, except the long-titled one', async () => {
    const games = await services.games.listGames();
    const withoutCover = games.filter((g) => !g.coverUrl);
    expect(withoutCover.map((g) => g.id)).toEqual(['game-long-title']);

    const publicDir = join(import.meta.dirname, '..', '..', 'public');
    for (const game of games.filter((g) => g.coverUrl)) {
      expect(existsSync(join(publicDir, game.coverUrl!)), game.coverUrl).toBe(true);
    }
  });

  it('does not expose mutable mock data', async () => {
    const first = await services.games.listGames();
    first[0]!.title = 'Changed';
    const second = await services.games.listGames();
    expect(second[0]!.title).not.toBe('Changed');
  });

  it('returns the current user', async () => {
    expect((await services.users.getCurrentUser()).id).toBe('user-1');
  });
});
