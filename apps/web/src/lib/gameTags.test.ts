import { tagLabel } from './gameTags';

describe('tagLabel (012 CA 16)', () => {
  it('translates a known slug in each language', () => {
    const platform = { slug: 'platform', name: 'Platform' };
    expect(tagLabel('es', 'genres', platform)).toBe('Plataformas');
    expect(tagLabel('en', 'genres', platform)).toBe('Platform');
    expect(tagLabel('es', 'themes', { slug: 'fantasy', name: 'Fantasy' })).toBe('Fantasía');
    expect(tagLabel('es', 'modes', { slug: 'single-player', name: 'Single player' })).toBe(
      'Un jugador',
    );
  });

  it('shows the catalogue name for a slug it does not know', () => {
    expect(tagLabel('es', 'genres', { slug: 'new-genre', name: 'New Genre' })).toBe('New Genre');
    // A slug of another list is not known here, nor is a property of every object.
    expect(tagLabel('es', 'genres', { slug: 'fantasy', name: 'Fantasy' })).toBe('Fantasy');
    expect(tagLabel('es', 'genres', { slug: 'constructor', name: 'X' })).toBe('X');
  });

  it('shows the text of a game of the player’s own as it is', () => {
    expect(tagLabel('en', 'genres', { name: 'Plataformas' })).toBe('Plataformas');
  });
});
