import {
  collectionPath,
  collectionParams,
  gameDetailPath,
  catalogGamePath,
} from './collectionLinks';

describe('collectionParams', () => {
  it('keeps the four parameters of the Collection and drops the rest', () => {
    const kept = collectionParams(
      new URLSearchParams('q=hades&status=playing&genre=RPG&sort=rating&utm=1&x=2'),
    );
    expect(kept.toString()).toBe('q=hades&status=playing&genre=RPG&sort=rating');
  });

  it('is empty when there is nothing of the Collection', () => {
    expect(collectionParams(new URLSearchParams('x=1')).toString()).toBe('');
  });
});

describe('gameDetailPath', () => {
  it('has no question mark without a query', () => {
    expect(gameDetailPath('game-stardew')).toBe('/collection/game-stardew');
    expect(gameDetailPath('game-stardew', new URLSearchParams())).toBe('/collection/game-stardew');
  });

  it('carries the query', () => {
    expect(gameDetailPath('game-hades', new URLSearchParams({ status: 'playing' }))).toBe(
      '/collection/game-hades?status=playing',
    );
  });

  it('encodes the id', () => {
    expect(gameDetailPath('a b/c')).toBe('/collection/a%20b%2Fc');
  });

  it('makes a round trip with a search with spaces and accents', () => {
    const path = gameDetailPath('game-x', new URLSearchParams({ q: 'Pokémon rojo' }));
    const params = new URL(path, 'http://localhost').searchParams;
    expect(collectionParams(params).get('q')).toBe('Pokémon rojo');
  });
});

describe('collectionPath', () => {
  it('goes to the Collection, with its query if there is one', () => {
    expect(collectionPath()).toBe('/collection');
    expect(collectionPath(new URLSearchParams({ sort: 'rating' }))).toBe('/collection?sort=rating');
  });
});

describe('the catalogue search in the address (012 CA 14)', () => {
  it('is kept with the Collection’s query and carried to a catalogue game', () => {
    const params = collectionParams(new URLSearchParams('catalog=hollow&sort=rating&utm=1'));
    expect(params.toString()).toBe('sort=rating&catalog=hollow');
    expect(catalogGamePath(101, params)).toBe('/collection/catalog/101?sort=rating&catalog=hollow');
    expect(catalogGamePath(101)).toBe('/collection/catalog/101');
  });
});
