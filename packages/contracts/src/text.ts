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
