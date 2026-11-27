import { browserLocale, detectLocale } from './detectLocale';

describe('detectLocale', () => {
  it.each([
    [['es-MX'], 'es'],
    [['EN-gb'], 'en'],
    [['es'], 'es'],
    [['fr', 'es'], 'es'],
    [['fr', 'en-US', 'es'], 'en'],
    [['fr'], 'en'],
    [['estonian-ish'], 'en'],
    [[], 'en'],
  ])('%j → %s', (languages, expected) => {
    expect(detectLocale(languages)).toBe(expected);
  });
});

describe('browserLocale', () => {
  afterEach(() => vi.restoreAllMocks());

  it('reads the list of languages of the browser', () => {
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['fr-FR', 'es-ES']);
    expect(browserLocale()).toBe('es');
  });

  it('falls back to its main language when the list is empty', () => {
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue([]);
    vi.spyOn(navigator, 'language', 'get').mockReturnValue('es-AR');
    expect(browserLocale()).toBe('es');
  });
});
