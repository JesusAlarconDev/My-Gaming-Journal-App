import { gameQuery, searchQuery, timeToBeatQuery } from './queries';

const ADDABLE =
  'game_type.type = ("Main Game","Remake","Remaster","Expanded Game") & version_parent = null';

const NOW = new Date('2026-12-02T00:00:00Z');
const RELEASED = `first_release_date <= ${NOW.getTime() / 1000}`;

describe('IGDB queries', () => {
  it('searches only released games that can be added (012 CA 3, CA 7)', () => {
    expect(searchQuery('hollow', NOW)).toBe(
      `search "hollow"; fields name,cover.image_id,first_release_date,platforms.name,total_rating_count; where ${ADDABLE} & ${RELEASED}; limit 500;`,
    );
  });

  it('cannot be broken out of by the searched text (012 CA 3)', () => {
    const query = searchQuery('x"; where id = 1; \\"');
    expect(query.startsWith('search "x where id = 1"; fields ')).toBe(true);
    expect(query.match(/"/g)).toHaveLength(searchQuery('x').match(/"/g)!.length);
    expect(query.match(/;/g)).toHaveLength(searchQuery('x').match(/;/g)!.length);
  });

  it('asks for a game by id, only if it can be added, with no deprecated field', () => {
    const query = gameQuery(14593, NOW);
    expect(query).toContain(`where id = 14593 & ${ADDABLE} & ${RELEASED}; limit 1;`);
    expect(query).toContain('websites.url,websites.type.type');
    expect(query).toContain('age_ratings.rating_category.rating');
    const fields = query.slice('fields '.length, query.indexOf(';')).split(',');
    for (const deprecated of ['category', 'collection', 'status', 'follows']) {
      expect(fields).not.toContain(deprecated);
    }
  });

  it('asks for the time to beat of that game', () => {
    expect(timeToBeatQuery(7)).toBe(
      'fields hastily,normally,completely; where game_id = 7; limit 1;',
    );
  });
});
