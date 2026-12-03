import type { CatalogSearchHit } from '@game-journal/contracts';
import { mergeBookOptions, newestFirst, shouldSearch } from './catalogSearch';
import type { CollectionItem } from './library';

const item = (id: string, title: string, igdbId?: number): CollectionItem => ({
  game: {
    id,
    title,
    source: igdbId ? 'igdb' : 'custom',
    ...(igdbId ? { igdbId } : {}),
    platforms: [],
    genres: [],
  },
});
const hit = (igdbId: number, title: string): CatalogSearchHit => ({
  igdbId,
  title,
  platforms: [],
});

describe('shouldSearch', () => {
  it('needs 2 to 100 characters after cleaning', () => {
    expect(shouldSearch('ab')).toBe(true);
    expect(shouldSearch('  a  ')).toBe(false);
    expect(shouldSearch('"a";')).toBe(false);
    expect(shouldSearch('a'.repeat(101))).toBe(false);
  });
});

describe('newestFirst', () => {
  it('goes from the latest release to the oldest, with the undated last', () => {
    const hits = [
      { ...hit(1, 'Old'), releaseDate: '1993-12-10' },
      hit(2, 'Undated'),
      { ...hit(3, 'New'), releaseDate: '2025-09-04' },
      { ...hit(4, 'Middle'), releaseDate: '2017-02-24' },
    ];
    expect(newestFirst(hits).map((game) => game.title)).toEqual([
      'New',
      'Middle',
      'Old',
      'Undated',
    ]);
    expect(hits[0]?.title).toBe('Old');
  });
});

describe('mergeBookOptions', () => {
  const hollow = item('g1', 'Hollow Knight', 101);
  const own = item('g2', 'Hollow Dreams');
  const doom = item('g3', 'Doom', 102);

  it('leaves out of the catalogue what the player has, listing each game once', () => {
    const merged = mergeBookOptions(
      [hollow, own],
      [hit(101, 'Hollow Knight'), hit(104, 'Hollow Knight: Silksong')],
      [hollow, own, doom],
    );
    expect(merged.collection).toEqual([hollow, own]);
    expect(merged.catalog).toEqual([hit(104, 'Hollow Knight: Silksong')]);
  });

  it('adds to the collection group a game only the catalogue matched', () => {
    const merged = mergeBookOptions([], [hit(102, 'Doom')], [hollow, doom]);
    expect(merged).toEqual({ collection: [doom], catalog: [] });
  });
});
