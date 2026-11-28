import { isServiceError, type ServiceErrorCode } from '@/services/errors';
import type { TranslationKey } from './i18n';

/**
 * The id the focus goes to when `removedId` leaves the visible list: the next one, or the previous
 * one if it was the last. `undefined` when nothing else is left (or the id is not in the list).
 */
export function neighbourId(ids: readonly string[], removedId: string): string | undefined {
  const index = ids.indexOf(removedId);
  if (index < 0) return undefined;
  return ids[index + 1] ?? ids[index - 1];
}

const FAILURE_KEYS: Partial<Record<ServiceErrorCode, TranslationKey>> = {
  duplicate_entry: 'undo.failed.duplicateEntry',
  duplicate_game: 'undo.failed.duplicateGame',
  not_found: 'undo.failed.notFound',
};

/** The text that explains why a removal could not be undone. */
export function undoFailureKey(error: unknown): TranslationKey {
  if (isServiceError(error)) return FAILURE_KEYS[error.code] ?? 'undo.failed.generic';
  return 'undo.failed.generic';
}
