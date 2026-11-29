import { loginPath, safeRedirect } from './safeRedirect';

describe('safeRedirect (CA 14)', () => {
  it('keeps a path of the app with its query and hash', () => {
    expect(safeRedirect('/collection?q=x')).toBe('/collection?q=x');
    expect(safeRedirect('/collection/g1')).toBe('/collection/g1');
    expect(safeRedirect('/journal#top')).toBe('/journal#top');
    expect(safeRedirect('/')).toBe('/');
  });

  it.each([
    ['nothing', undefined],
    ['null', null],
    ['empty', ''],
    ['another site, protocol-relative', '//evil.example'],
    ['another site, with a protocol', 'https://evil.example'],
    ['a backslash browsers read as a slash', '/\\evil.example'],
    ['a backslash further on', '/collection\\..\\evil'],
    ['a script', 'javascript:alert(1)'],
    ['a relative path', 'collection'],
    ['a control character', '/collection\n//evil.example'],
    ['the sign-in page', '/login'],
    ['the sign-in page with a query', '/login?next=/journal'],
    ['the sign-up page', '/register'],
  ])('sends %s to the start page', (_case, next) => {
    expect(safeRedirect(next)).toBe('/');
  });
});

describe('loginPath', () => {
  it('remembers where the player was', () => {
    expect(loginPath({ pathname: '/collection', search: '?q=zelda', hash: '' })).toBe(
      '/login?next=%2Fcollection%3Fq%3Dzelda',
    );
  });

  it('does not bother for the start page', () => {
    expect(loginPath({ pathname: '/', search: '', hash: '' })).toBe('/login');
  });
});
