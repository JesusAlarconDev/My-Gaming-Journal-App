/** Seven days: how long removed games and entries can still be restored before MongoDB deletes them. */
export const REMOVED_TTL_SECONDS = 7 * 24 * 60 * 60;

/**
 * Only documents that are not removed. Partial indexes cannot use `$exists: false`, so a live
 * document keeps `deletedAt: null`, which the TTL index ignores because it is not a date.
 */
export const LIVE_ONLY = { deletedAt: { $type: 'null' } };

/** The object without its `undefined` properties, so responses only carry what exists. */
export function withoutUndefined<T extends object>(value: T): T {
  return Object.fromEntries(Object.entries(value).filter(([, field]) => field !== undefined)) as T;
}
