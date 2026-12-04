import type { Game, JournalEntry } from '@game-journal/contracts';
import { searchGames } from './gameSearch';
import type { CollectionItem } from './library';

const game = (id: string, title: string): Game => ({
  id,
  title,
  source: 'custom',
  platforms: [],
  genres: [],
});
const entry = (gameId: string): JournalEntry => ({
  id: `e-${gameId}`,
  userId: 'u1',
  gameId,
  status: 'playing',
  loggedAt: '2026-01-01T00:00:00.000Z',
  captures: [],
});

const collection: CollectionItem[] = [
  { game: game('hades', 'Hades') },
  { game: game('hollow', 'Hollow Knight'), entry: entry('hollow') },
  { game: game('disco', 'Disco Elysium') },
  { game: game('pokemon', 'Pokémon Rojo') },
  { game: game('zelda', 'The Legend of Zelda: Breath of the Wild') },
  { game: game('hades2', 'Hades II') },
  { game: game('shades', 'Shades of Red') },
];

const ids = (text: string, limit?: number) =>
  searchGames(collection, text, limit).results.map((item) => item.game.id);

describe('searchGames', () => {
  it('matches ignoring case', () => {
    expect(ids('HADES')).toContain('hades');
    expect(ids('hollow knight')).toEqual(['hollow']);
  });

  it('matches ignoring accents, in both directions', () => {
    expect(ids('pokemon')).toEqual(['pokemon']);
    expect(ids('Pokémon')).toEqual(['pokemon']);
    expect(ids('rójo')).toEqual(['pokemon']);
  });

  it('ignores extra spaces', () => {
    expect(ids('  disco   elysium ')).toEqual(['disco']);
  });

  it('puts titles that start with the text before the ones that only contain it', () => {
    expect(ids('hades')).toEqual(['hades', 'hades2', 'shades']);
  });

  it('orders each group alphabetically', () => {
    expect(ids('h')).toEqual(['hades', 'hades2', 'hollow', 'shades', 'zelda']);
  });

  it('keeps only as many results as the limit allows', () => {
    expect(ids('e', 3)).toHaveLength(3);
    expect(ids('e', 0)).toEqual([]);
  });

  it('returns the entry of the games that already have one', () => {
    const [result] = searchGames(collection, 'hollow').results;
    expect(result?.entry?.id).toBe('e-hollow');
    const [other] = searchGames(collection, 'disco').results;
    expect(other?.entry).toBeUndefined();
  });

  it('returns nothing for blank text and does not offer to create a game', () => {
    expect(searchGames(collection, '')).toEqual({ results: [], canCreate: false, createTitle: '' });
    expect(searchGames(collection, '   ').canCreate).toBe(false);
  });

  it('offers to create a game when nothing matches', () => {
    expect(searchGames(collection, 'Mi juego raro')).toEqual({
      results: [],
      canCreate: true,
      createTitle: 'Mi juego raro',
    });
  });

  it('offers to create a game when there are only partial matches', () => {
    const search = searchGames(collection, 'Hades III');
    expect(search.results).toEqual([]);
    const partial = searchGames(collection, 'Had');
    expect(partial.results.length).toBeGreaterThan(0);
    expect(partial.canCreate).toBe(true);
  });

  it('does not offer to create a game whose title already exists, whatever its case or accents', () => {
    expect(searchGames(collection, 'hades').canCreate).toBe(false);
    expect(searchGames(collection, 'POKEMON ROJO').canCreate).toBe(false);
    // Also when that game already has an entry.
    expect(searchGames(collection, 'Hollow Knight').canCreate).toBe(false);
  });

  it('cleans the text offered as the title of a new game', () => {
    expect(searchGames(collection, '  Mi   juego  ').createTitle).toBe('Mi juego');
  });

  it('gives the same results in English', () => {
    expect(searchGames(collection, 'o', 8, 'en').results.map((item) => item.game.id)).toEqual(
      searchGames(collection, 'o', 8, 'es').results.map((item) => item.game.id),
    );
  });

  it('works with an empty collection', () => {
    expect(searchGames([], 'algo')).toEqual({ results: [], canCreate: true, createTitle: 'algo' });
  });
});
