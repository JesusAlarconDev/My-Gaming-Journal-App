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
