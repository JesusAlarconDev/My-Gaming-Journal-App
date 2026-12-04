import type { GameStatus, JournalEntry, Rating } from '@game-journal/contracts';
import {
  DEFAULT_QUERY,
  activeFilterCount,
  applyCollectionQuery,
  availableGenres,
  collectionQueryToParams,
  isDefaultQuery,
  parseCollectionQuery,
  type CollectionQuery,
} from './collectionView';
import type { CollectionItem } from './library';

interface Options {
  id?: string;
  genres?: string[];
  status?: GameStatus;
  rating?: Rating;
  loggedAt?: string;
}

/** A collection item; it has an entry only when a status is given. */
function item(title: string, options: Options = {}): CollectionItem {
  const id = options.id ?? `g-${title}`;
  return {
    game: {
      id,
      title,
      source: 'custom',
      platforms: [],
      genres: (options.genres ?? []).map((name) => ({ name })),
    },
    entry: options.status
      ? ({
          id: `e-${id}`,
          userId: 'u',
          gameId: id,
          status: options.status,
          rating: options.rating,
          loggedAt: options.loggedAt ?? '2026-01-01T00:00:00.000Z',
          captures: [],
        } satisfies JournalEntry)
      : undefined,
  };
}

const query = (patch: Partial<CollectionQuery>): CollectionQuery => ({
  ...DEFAULT_QUERY,
  ...patch,
});
const titles = (items: CollectionItem[]) => items.map(({ game }) => game.title);

const labels = (options: { label: string }[]) => options.map((option) => option.label);

describe('availableGenres', () => {
  it('lists each genre once, in alphabetical order', () => {
    const collection = [
      item('A', { genres: ['RPG', 'Acción'] }),
      item('B', { genres: ['Aventura', 'RPG'] }),
      item('C', { genres: ['Plataformas'] }),
    ];
    expect(labels(availableGenres(collection))).toEqual([
      'Acción',
      'Aventura',
      'Plataformas',
      'RPG',
    ]);
    expect(labels(availableGenres(collection, 'en'))).toEqual([
      'Acción',
      'Aventura',
      'Plataformas',
      'RPG',
    ]);
  });

  it('treats the same genre with other capitals or accents as one, keeping the first spelling', () => {
    const collection = [
      item('A', { genres: ['Plataformas'] }),
      item('B', { genres: ['plataformas'] }),
      item('C', { genres: ['Exploración'] }),
      item('D', { genres: ['EXPLORACION'] }),
    ];
    expect(labels(availableGenres(collection))).toEqual(['Exploración', 'Plataformas']);
  });

  it('is empty when no game has genres, and for an empty collection', () => {
    expect(labels(availableGenres([item('A'), item('B', { genres: [] })]))).toEqual([]);
    expect(labels(availableGenres([]))).toEqual([]);
  });

  it('ignores blank genres', () => {
    expect(labels(availableGenres([item('A', { genres: ['', '  ', 'RPG'] })]))).toEqual(['RPG']);
  });
});

describe('isDefaultQuery', () => {
  it('is true for the default query and for a search of only spaces', () => {
    expect(isDefaultQuery(DEFAULT_QUERY)).toBe(true);
    expect(isDefaultQuery(query({ q: '   ' }))).toBe(true);
  });

  it.each([
    ['a search', { q: 'zelda' }],
    ['a status', { status: 'playing' as const }],
    ['a genre', { genre: 'RPG' }],
    ['an order', { sort: 'rating' as const }],
  ])('is false with %s', (_name, patch) => {
    expect(isDefaultQuery(query(patch))).toBe(false);
  });
});

describe('activeFilterCount', () => {
  it('counts status, genre and order that are not at their default', () => {
    expect(activeFilterCount(DEFAULT_QUERY)).toBe(0);
    expect(activeFilterCount(query({ status: 'none' }))).toBe(1);
    expect(activeFilterCount(query({ status: 'playing', genre: 'RPG' }))).toBe(2);
    expect(activeFilterCount(query({ status: 'playing', genre: 'RPG', sort: 'recent' }))).toBe(3);
  });

  it('does not count the search', () => {
    expect(activeFilterCount(query({ q: 'hades' }))).toBe(0);
  });
});

describe('parseCollectionQuery', () => {
  const genres = ['Acción', 'Mundo abierto'].map((name) => ({ value: name, label: name }));
  const parse = (search: string) => parseCollectionQuery(new URLSearchParams(search), genres);

  it('gives the default query for an address without parameters', () => {
    expect(parse('')).toEqual(DEFAULT_QUERY);
  });

  it('reads every parameter', () => {
    expect(parse('q=zelda&status=playing&genre=Acci%C3%B3n&sort=title-desc')).toEqual({
      q: 'zelda',
      status: 'playing',
      genre: 'Acción',
      sort: 'title-desc',
    });
  });

  it.each(['playing', 'completed', 'backlog', 'abandoned', 'on_hold', 'none', 'all'])(
    'accepts the status %s',
    (status) => {
      expect(parse(`status=${status}`).status).toBe(status);
    },
  );

  it.each(['default', 'title-asc', 'title-desc', 'rating', 'recent'])(
    'accepts the order %s',
    (sort) => {
      expect(parse(`sort=${sort}`).sort).toBe(sort);
    },
  );

  it('ignores unknown, empty and badly written values', () => {
    expect(parse('status=foo&sort=bar&genre=inexistente')).toEqual(DEFAULT_QUERY);
    expect(parse('status=&sort=&genre=&q=')).toEqual(DEFAULT_QUERY);
    expect(parse('status=PLAYING&sort=RATING')).toEqual(DEFAULT_QUERY);
  });

  it('takes the first of a repeated parameter', () => {
    expect(parse('q=a&q=b&status=playing&status=completed').q).toBe('a');
    expect(parse('status=playing&status=completed').status).toBe('playing');
  });

  it('matches the genre with other capitals or accents, and returns the spelling of the data', () => {
    expect(parse('genre=accion').genre).toBe('Acción');
    expect(parse('genre=MUNDO%20ABIERTO').genre).toBe('Mundo abierto');
  });

  it('ignores a genre the collection does not have', () => {
    expect(parseCollectionQuery(new URLSearchParams('genre=RPG'), []).genre).toBe('');
  });

  it('keeps the search as typed', () => {
    expect(parse('q=%20zelda%20').q).toBe(' zelda ');
  });
});

describe('collectionQueryToParams', () => {
  it('writes nothing for the default query, nor for a search of only spaces', () => {
    expect(collectionQueryToParams(DEFAULT_QUERY).toString()).toBe('');
    expect(collectionQueryToParams(query({ q: '   ' })).toString()).toBe('');
  });

  it('leaves out what is at its default', () => {
    const params = collectionQueryToParams(query({ status: 'playing' }));
    expect([...params.keys()]).toEqual(['status']);
  });

  it('writes every parameter that is set, keeping the search as typed', () => {
    const params = collectionQueryToParams({
      q: ' zelda ',
      status: 'none',
      genre: 'Mundo abierto',
      sort: 'recent',
    });
    expect(params.get('q')).toBe(' zelda ');
    expect(params.get('status')).toBe('none');
    expect(params.get('genre')).toBe('Mundo abierto');
    expect(params.get('sort')).toBe('recent');
  });

  it('survives a round trip through the address', () => {
    const original: CollectionQuery = {
      q: 'dark souls (2)',
      status: 'on_hold',
      genre: 'Mundo abierto',
      sort: 'title-asc',
    };
    const params = new URLSearchParams(collectionQueryToParams(original).toString());
    const genres = [{ value: 'Mundo abierto', label: 'Mundo abierto' }];
    expect(parseCollectionQuery(params, genres)).toEqual(original);
  });
});

describe('applyCollectionQuery: search', () => {
  const collection = [
    item('The Legend of Zelda'),
    item('Zelda II', { status: 'completed' }),
    item('Hades', { status: 'playing' }),
    item('Dark Souls (Remastered)'),
    item('Pokémon Azul'),
  ];

  it('keeps the whole collection, in order, with no search', () => {
    expect(titles(applyCollectionQuery(collection, DEFAULT_QUERY))).toEqual(titles(collection));
  });

  it.each(['zelda', 'ZELDA', 'Zélda', '  zelda  '])('finds the Zelda games with "%s"', (text) => {
    expect(titles(applyCollectionQuery(collection, query({ q: text })))).toEqual([
      'The Legend of Zelda',
      'Zelda II',
    ]);
  });

  it('finds a title written with an accent without typing it', () => {
    expect(titles(applyCollectionQuery(collection, query({ q: 'pokemon' })))).toEqual([
      'Pokémon Azul',
    ]);
  });

  it('searches the middle of a title and treats the text as literal', () => {
    expect(titles(applyCollectionQuery(collection, query({ q: 'of zel' })))).toEqual([
      'The Legend of Zelda',
    ]);
    expect(titles(applyCollectionQuery(collection, query({ q: '(remaster' })))).toEqual([
      'Dark Souls (Remastered)',
    ]);
    expect(applyCollectionQuery(collection, query({ q: '(' }))).toHaveLength(1);
    expect(applyCollectionQuery(collection, query({ q: '*' }))).toHaveLength(0);
    expect(applyCollectionQuery(collection, query({ q: '[a-z]' }))).toHaveLength(0);
  });

  it('does not filter with a search of only spaces', () => {
    expect(applyCollectionQuery(collection, query({ q: '    ' }))).toHaveLength(collection.length);
  });

  it('finds nothing when nothing matches', () => {
    expect(applyCollectionQuery(collection, query({ q: 'minecraft' }))).toEqual([]);
  });

  it('works on an empty collection', () => {
    expect(applyCollectionQuery([], query({ q: 'a', status: 'playing' }))).toEqual([]);
  });

  it('does not change the collection it receives', () => {
    const copy = [...collection];
    applyCollectionQuery(collection, query({ q: 'zelda', sort: 'title-desc' }));
    expect(collection).toEqual(copy);
  });
});

describe('applyCollectionQuery: status', () => {
  const collection = [
    item('Playing', { status: 'playing' }),
    item('Completed', { status: 'completed' }),
    item('Backlog', { status: 'backlog' }),
    item('Abandoned', { status: 'abandoned' }),
    item('On hold', { status: 'on_hold' }),
    item('Without entry'),
  ];

  it('shows every game with "all"', () => {
    expect(applyCollectionQuery(collection, query({ status: 'all' }))).toHaveLength(6);
  });

  it.each([
    ['playing', 'Playing'],
    ['completed', 'Completed'],
    ['backlog', 'Backlog'],
    ['abandoned', 'Abandoned'],
    ['on_hold', 'On hold'],
  ] as const)('shows only the games that are %s', (status, title) => {
    expect(titles(applyCollectionQuery(collection, query({ status })))).toEqual([title]);
  });

  it('shows only the games without an entry with "none"', () => {
    expect(titles(applyCollectionQuery(collection, query({ status: 'none' })))).toEqual([
      'Without entry',
    ]);
  });

  it('leaves out the games without an entry when a state is chosen', () => {
    expect(titles(applyCollectionQuery(collection, query({ status: 'playing' })))).not.toContain(
      'Without entry',
    );
  });

  it('shows nothing when no game has that state', () => {
    const onlyPlaying = [item('A', { status: 'playing' })];
    expect(applyCollectionQuery(onlyPlaying, query({ status: 'completed' }))).toEqual([]);
    expect(applyCollectionQuery(onlyPlaying, query({ status: 'none' }))).toEqual([]);
  });
});

describe('applyCollectionQuery: genre', () => {
  const collection = [
    item('Hades', { genres: ['Roguelike', 'Acción'] }),
    item('Celeste', { genres: ['Plataformas'] }),
    item('Skyrim', { genres: ['RPG', 'Mundo abierto'] }),
    item('Elden Ring', { genres: ['RPG', 'Acción', 'Mundo abierto'] }),
    item('Mi juego propio', { genres: [] }),
  ];

  it('shows the games that have the genre among several', () => {
    expect(titles(applyCollectionQuery(collection, query({ genre: 'Acción' })))).toEqual([
      'Hades',
      'Elden Ring',
    ]);
    expect(titles(applyCollectionQuery(collection, query({ genre: 'RPG' })))).toEqual([
      'Skyrim',
      'Elden Ring',
    ]);
  });

  it('leaves out the games without genres when one is chosen, and keeps them with "all"', () => {
    expect(titles(applyCollectionQuery(collection, query({ genre: 'Plataformas' })))).toEqual([
      'Celeste',
    ]);
    expect(titles(applyCollectionQuery(collection, DEFAULT_QUERY))).toContain('Mi juego propio');
  });

  it('matches the genre ignoring capitals and accents', () => {
    expect(applyCollectionQuery(collection, query({ genre: 'accion' }))).toHaveLength(2);
  });
});

describe('applyCollectionQuery: search, status and genre together', () => {
  const collection = [
    item('Hades', { status: 'completed', genres: ['Acción'] }),
    item('Hades II', { status: 'playing', genres: ['Acción'] }),
    item('Hollow Knight', { status: 'playing', genres: ['Metroidvania'] }),
    item('Halo', { genres: ['Acción'] }),
  ];

  it('keeps only what fits all of them', () => {
    expect(
      titles(
        applyCollectionQuery(collection, query({ q: 'had', status: 'playing', genre: 'Acción' })),
      ),
    ).toEqual(['Hades II']);
  });

  it('can leave nothing', () => {
    expect(
      applyCollectionQuery(collection, query({ q: 'hollow', status: 'playing', genre: 'Acción' })),
    ).toEqual([]);
  });

  it('applies the order to the result', () => {
    expect(
      titles(applyCollectionQuery(collection, query({ genre: 'Acción', sort: 'title-desc' }))),
    ).toEqual(['Halo', 'Hades II', 'Hades']);
  });
});

describe('applyCollectionQuery: order', () => {
  it('"default" keeps the order of the collection', () => {
    const collection = [item('B'), item('C'), item('A')];
    expect(titles(applyCollectionQuery(collection, query({ sort: 'default' })))).toEqual([
      'B',
      'C',
      'A',
    ]);
  });

  describe('by title', () => {
    const collection = [
      item('Zelda'),
      item('átomo'),
      item('Abzu'),
      item('10 Second Ninja'),
      item('2 Dark'),
      item('Éter'),
      item('¡Hola!'),
    ];

    it('goes from A to Z ignoring accents and capitals, with numbers in numeric order', () => {
      const result = titles(applyCollectionQuery(collection, query({ sort: 'title-asc' })));
      expect(result.indexOf('2 Dark')).toBeLessThan(result.indexOf('10 Second Ninja'));
      expect(result.indexOf('Abzu')).toBeLessThan(result.indexOf('átomo'));
      expect(result.indexOf('átomo')).toBeLessThan(result.indexOf('Éter'));
      expect(result.indexOf('Éter')).toBeLessThan(result.indexOf('Zelda'));
    });

    it('sorts the same way in English', () => {
      const spanish = titles(applyCollectionQuery(collection, query({ sort: 'title-asc' }), 'es'));
      const english = titles(applyCollectionQuery(collection, query({ sort: 'title-asc' }), 'en'));
      expect(english.indexOf('2 Dark')).toBeLessThan(english.indexOf('10 Second Ninja'));
      expect(english.indexOf('átomo')).toBeLessThan(english.indexOf('Éter'));
      expect(english).toHaveLength(spanish.length);
    });

    it('follows the alphabet of the language: ñ after n in Spanish', () => {
      const words = [item('Ñu'), item('Nube'), item('Oso')];
      expect(titles(applyCollectionQuery(words, query({ sort: 'title-asc' }), 'es'))).toEqual([
        'Nube',
        'Ñu',
        'Oso',
      ]);
      expect(titles(applyCollectionQuery(words, query({ sort: 'title-asc' }), 'en'))).toEqual(
        [...words.map(({ game }) => game.title)].sort((a, b) =>
          a.localeCompare(b, 'en-US', { sensitivity: 'base', numeric: true }),
        ),
      );
    });

    it('goes from Z to A the other way round', () => {
      const asc = titles(applyCollectionQuery(collection, query({ sort: 'title-asc' })));
      const desc = titles(applyCollectionQuery(collection, query({ sort: 'title-desc' })));
      expect(desc).toEqual([...asc].reverse());
    });

    it('is stable: games with the same title keep a fixed order by id', () => {
      const same = [
        item('Doom', { id: 'g-2' }),
        item('Doom', { id: 'g-1' }),
        item('Doom', { id: 'g-3' }),
      ];
      const result = applyCollectionQuery(same, query({ sort: 'title-asc' }));
      expect(result.map(({ game }) => game.id)).toEqual(['g-1', 'g-2', 'g-3']);
    });
  });

  describe('by rating', () => {
    it('goes from the best to the worst, ties by title, and the unrated at the end by title', () => {
      const collection = [
        item('Mala', { status: 'completed', rating: 1 }),
        item('Sin valorar B', { status: 'playing' }),
        item('Buena B', { status: 'completed', rating: 5 }),
        item('Sin entrada Z'),
        item('Buena A', { status: 'completed', rating: 5 }),
        item('Media', { status: 'completed', rating: 3 }),
        item('Sin entrada A'),
        item('Sin valorar A', { status: 'backlog' }),
      ];
      expect(titles(applyCollectionQuery(collection, query({ sort: 'rating' })))).toEqual([
        'Buena A',
        'Buena B',
        'Media',
        'Mala',
        'Sin entrada A',
        'Sin entrada Z',
        'Sin valorar A',
        'Sin valorar B',
      ]);
    });

    it('sorts by title when nothing is rated', () => {
      const collection = [item('C'), item('A', { status: 'playing' }), item('B')];
      expect(titles(applyCollectionQuery(collection, query({ sort: 'rating' })))).toEqual([
        'A',
        'B',
        'C',
      ]);
    });
  });

  describe('by most recent', () => {
    it('goes from the latest entry to the oldest and leaves the games without entry at the end', () => {
      const collection = [
        item('Vieja', { status: 'completed', loggedAt: '2025-01-01T00:00:00.000Z' }),
        item('Sin entrada B'),
        item('Nueva', { status: 'playing', loggedAt: '2026-06-01T00:00:00.000Z' }),
        item('Sin entrada A'),
        item('Media', { status: 'backlog', loggedAt: '2025-09-15T10:00:00.000Z' }),
      ];
      expect(titles(applyCollectionQuery(collection, query({ sort: 'recent' })))).toEqual([
        'Nueva',
        'Media',
        'Vieja',
        'Sin entrada A',
        'Sin entrada B',
      ]);
    });

    it('breaks a tie of the same moment by title', () => {
      const same = '2026-02-02T00:00:00.000Z';
      const collection = [
        item('B', { status: 'playing', loggedAt: same }),
        item('A', { status: 'playing', loggedAt: same }),
      ];
      expect(titles(applyCollectionQuery(collection, query({ sort: 'recent' })))).toEqual([
        'A',
        'B',
      ]);
    });

    it('sorts by title when no game has an entry', () => {
      const collection = [item('B'), item('A')];
      expect(titles(applyCollectionQuery(collection, query({ sort: 'recent' })))).toEqual([
        'A',
        'B',
      ]);
    });
  });
});

describe('genres of catalogue games (012 CA 16)', () => {
  const tagged = (title: string, genres: { slug?: string; name: string }[]): CollectionItem => ({
    game: { id: title, title, source: 'custom', platforms: [], genres },
  });
  const collection = [
    tagged('Celeste', [{ name: 'Plataformas' }]),
    tagged('Ori', [{ slug: 'platform', name: 'Platform' }]),
    tagged('Odd', [{ slug: 'new-genre', name: 'New Genre' }]),
  ];
  const filtered = (genre: string, locale: 'es' | 'en') =>
    titles(applyCollectionQuery(collection, query({ genre }), locale));

  it('offers each genre once by what the player reads, with the slug as its value', () => {
    expect(availableGenres(collection, 'es')).toEqual([
      { value: 'new-genre', label: 'New Genre' },
      { value: 'platform', label: 'Plataformas' },
    ]);
    expect(availableGenres(collection, 'en').map((option) => option.label)).toEqual([
      'New Genre',
      'Plataformas',
      'Platform',
    ]);
  });

  it('filters by slug and by the translated text', () => {
    expect(filtered('platform', 'es')).toEqual(['Celeste', 'Ori']);
    expect(filtered('platform', 'en')).toEqual(['Ori']);
    expect(filtered('Plataformas', 'en')).toEqual(['Celeste']);
    expect(filtered('new-genre', 'es')).toEqual(['Odd']);
  });

  it('reads the address by slug or by label, and ignores a genre that is not there', () => {
    const genres = availableGenres(collection, 'es');
    const parse = (genre: string) =>
      parseCollectionQuery(new URLSearchParams({ genre }), genres).genre;
    expect(parse('platform')).toBe('platform');
    expect(parse('plataformas')).toBe('platform');
    expect(parse('shooter')).toBe('');
  });
});
