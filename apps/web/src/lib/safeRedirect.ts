/** An origin no address of the app can have, to tell whether `next` would leave it. */
const BASE = 'https://app.invalid';

/** The pages that sign in: never somewhere to come back to, or the app would go round in circles. */
const AUTH_PAGES = new Set(['/login', '/register']);

/** Browsers read a backslash as a slash, and drop control characters: `/\evil` is `//evil`. */
function hasTrickyCharacters(value: string): boolean {
  return [...value].some((character) => {
    const code = character.charCodeAt(0);
    return character === '\\' || code < 0x20 || code === 0x7f;
  });
}

/**
 * Where to go after signing in. Only a path of the app is accepted (`/collection?q=hades`);
 * anything that could lead elsewhere (`//evil.example`, `https://…`, `/\evil`, `javascript:…`)
 * goes to the start page, so the sign-in page can never send the player to another site.
 */
export function safeRedirect(next: string | null | undefined): string {
  if (!next || !next.startsWith('/') || next.startsWith('//') || hasTrickyCharacters(next)) {
    return '/';
  }
  let url: URL;
  try {
    url = new URL(next, BASE);
  } catch {
    return '/';
  }
  if (url.origin !== BASE || AUTH_PAGES.has(url.pathname)) return '/';
  return `${url.pathname}${url.search}${url.hash}`;
}

/** The sign-in page, remembering where the player was (unless that is the start page). */
export function loginPath(location: { pathname: string; search: string; hash: string }): string {
  const here = `${location.pathname}${location.search}${location.hash}`;
  const next = safeRedirect(here);
  return next === '/' ? '/login' : `/login?next=${encodeURIComponent(next)}`;
}
