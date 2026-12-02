/** The longest title a game can have. */
export const TITLE_MAX = 120;

/** The longest a review, or what the player liked or disliked, can be. */
export const TEXT_MAX = 2000;

/**
 * Lower-cases, strips accents and collapses whitespace, so titles can be compared and searched
 * regardless of capitalisation, accents or stray spaces.
 */
export function normalizeTitle(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** A title as it is stored: trimmed, with runs of whitespace turned into a single space. */
export function cleanTitle(value: string): string {
  return value.trim().replace(/\s+/g, ' ');
}

/** The shortest and the longest text that is worth sending to the game catalogue. */
export const CATALOG_QUERY_MIN = 2;
export const CATALOG_QUERY_MAX = 100;

/**
 * A catalogue search as it is sent: quotes, backslashes, semicolons and control characters become
 * spaces, so the text can never end the provider's query string and add its own clauses.
 */
export function cleanCatalogQuery(value: string): string {
  return cleanTitle(value.replace(/[\p{Cc}"\\;]/gu, ' '));
}
