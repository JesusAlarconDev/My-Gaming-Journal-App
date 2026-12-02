import type { GameTag, Locale } from '@game-journal/contracts';
import { translate, type TranslationKey } from './i18n';
import { es } from './i18n/es';

/** Which list of the catalogue a tag belongs to. */
export type TagKind = keyof typeof es.catalog.tags;

/**
 * A genre, theme or game mode as the player reads it: translated when the catalogue's `slug` is a
 * known one, and otherwise the name as it comes (a game of the player's own only has names).
 */
export function tagLabel(locale: Locale, kind: TagKind, tag: GameTag): string {
  if (tag.slug && Object.hasOwn(es.catalog.tags[kind], tag.slug)) {
    return translate(locale, `catalog.tags.${kind}.${tag.slug}` as TranslationKey);
  }
  return tag.name;
}
