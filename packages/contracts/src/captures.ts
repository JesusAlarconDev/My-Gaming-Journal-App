import type { z } from 'zod';
import type { entryCaptureSchema } from './schemas/journal-entry';

/** Screenshots of an entry (013). Shared by the web and the API; the only place to change them. */

/** At most this many in an entry. */
export const CAPTURE_LIMIT = 3;

/**
 * The heaviest picture the API takes. Cloudinary's free plan takes up to 10 MB; less is stored on
 * purpose, to spend less of its quota.
 */
export const CAPTURE_MAX_BYTES = 4 * 1024 * 1024;

export const CAPTURE_MAX_PIXELS = 25_000_000;

/**
 * The longest side of a picture the web has to make smaller before uploading it: the biggest the
 * viewer ever shows.
 */
export const CAPTURE_REDUCED_SIDE = 2560;

/** The heaviest file the player may choose, so the device does not run out of memory. */
export const CAPTURE_SOURCE_MAX_BYTES = 50 * 1024 * 1024;

export const CAPTURE_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;

export type CaptureType = (typeof CAPTURE_TYPES)[number];

/** A screenshot as the app shows it: its two addresses are signed by the API. */
export type EntryCapture = z.infer<typeof entryCaptureSchema>;
