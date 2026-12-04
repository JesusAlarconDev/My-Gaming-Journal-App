/*
 * Signed delivery URLs of Cloudinary's `authenticated` files (ADR-006). The signature is the first
 * eight characters of the URL-safe base64 SHA-1 of what follows it in the address, with the API
 * secret appended. These addresses do not expire.
 */
import { createHash } from 'node:crypto';

/** The frame of the book is 4:3; twice its largest width keeps it sharp on dense screens. */
export const THUMB_TRANSFORMATION = 'c_fill,w_800,h_600/f_auto,q_auto';
/** The viewer: the whole picture, never enlarged. */
export const FULL_TRANSFORMATION = 'c_limit,w_2560,h_2560/f_auto,q_auto';

export interface SignedUrlInput {
  cloudName: string;
  apiSecret: string;
  transformation: string;
  publicId: string;
}

export function signedUrl({ cloudName, apiSecret, transformation, publicId }: SignedUrlInput) {
  const path = `${transformation}/${publicId}`;
  const signature = createHash('sha1')
    .update(path + apiSecret)
    .digest('base64url')
    .slice(0, 8);
  return `https://res.cloudinary.com/${cloudName}/image/authenticated/s--${signature}--/${path}`;
}

/** The two versions of a screenshot the app shows. */
export function captureUrls(
  cloudName: string,
  apiSecret: string,
  publicId: string,
): { url: string; thumbUrl: string } {
  const version = (transformation: string) =>
    signedUrl({ cloudName, apiSecret, transformation, publicId });
  return { url: version(FULL_TRANSFORMATION), thumbUrl: version(THUMB_TRANSFORMATION) };
}
