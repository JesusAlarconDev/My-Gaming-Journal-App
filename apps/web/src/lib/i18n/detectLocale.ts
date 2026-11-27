import type { Locale } from '@game-journal/contracts';

/**
 * The first of the browser's languages the interface is available in (regional variants and
 * capitals do not matter), or English when there is none.
 */
export function detectLocale(languages: readonly string[]): Locale {
  for (const language of languages) {
    const prefix = language.toLowerCase().split('-')[0];
    if (prefix === 'es' || prefix === 'en') return prefix;
  }
  return 'en';
}

/** `detectLocale` on what the browser says, in order of preference. */
export function browserLocale(): Locale {
  if (typeof navigator === 'undefined') return detectLocale([]);
  const languages = navigator.languages?.length ? navigator.languages : [navigator.language];
  return detectLocale(languages.filter((language): language is string => Boolean(language)));
}
