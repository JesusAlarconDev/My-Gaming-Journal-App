import {
  CAPTURE_MAX_BYTES,
  CAPTURE_MAX_PIXELS,
  CAPTURE_REDUCED_SIDE,
  CAPTURE_SOURCE_MAX_BYTES,
  CAPTURE_TYPES,
  type CaptureType,
} from '@game-journal/contracts';
import { isServiceError, type ServiceErrorCode } from '@/services/errors';
import type { TranslateParams, TranslationKey } from './i18n';

/** What is wrong with a file the player chose, before reading it; `undefined` when it can go on. */
export function checkChosenFile(file: {
  type: string;
  size: number;
}): 'unsupported_image' | 'image_too_large' | undefined {
  if (!CAPTURE_TYPES.includes(file.type as CaptureType)) return 'unsupported_image';
  return file.size > CAPTURE_SOURCE_MAX_BYTES ? 'image_too_large' : undefined;
}

/** True for a picture over the limits of the API, which has to be reduced before uploading it. */
export function needsReduction(bytes: number, width: number, height: number): boolean {
  return bytes > CAPTURE_MAX_BYTES || width * height > CAPTURE_MAX_PIXELS;
}

/**
 * The size a picture is reduced to: the same proportion, the longer side and the pixels within the
 * limits, and never bigger than it was.
 */
export function reducedSize(width: number, height: number): { width: number; height: number } {
  const scale = Math.min(
    1,
    CAPTURE_REDUCED_SIDE / Math.max(width, height),
    Math.sqrt(CAPTURE_MAX_PIXELS / (width * height)),
  );
  // The tiny extra keeps 3839.9999999 from becoming 3839.
  const side = (value: number) => Math.max(1, Math.floor(value * scale + 1e-6));
  return { width: side(width), height: side(height) };
}

export interface CaptureError {
  key: TranslationKey;
  params?: TranslateParams;
}

const ERROR_KEYS: Partial<Record<ServiceErrorCode, TranslationKey>> = {
  unsupported_image: 'book.captureErrors.unsupported',
  image_too_large: 'book.captureErrors.tooLarge',
  storage_unavailable: 'book.captureErrors.storage',
  rate_limited: 'book.captureErrors.rateLimited',
  network: 'book.captureErrors.network',
};

/** What to tell the player about a capture that could not be added. */
export function captureError(reason: unknown): CaptureError {
  const key =
    (isServiceError(reason) ? ERROR_KEYS[reason.code] : undefined) ?? 'book.captureErrors.failed';
  return key === 'book.captureErrors.tooLarge'
    ? { key, params: { max: CAPTURE_SOURCE_MAX_BYTES / (1024 * 1024) } }
    : { key };
}

/**
 * The ids that a refused save says are not available, out of the ones it sent. The service points at
 * each one by its position (`captureIds.<index>`).
 */
export function unavailableCaptures(reason: unknown, sent: readonly string[]): string[] {
  if (!isServiceError(reason, 'invalid')) return [];
  return (reason.details ?? []).flatMap(({ field }) => {
    const index = /^captureIds\.(\d+)$/.exec(field)?.[1];
    const id = index === undefined ? undefined : sent[Number(index)];
    return id === undefined ? [] : [id];
  });
}
