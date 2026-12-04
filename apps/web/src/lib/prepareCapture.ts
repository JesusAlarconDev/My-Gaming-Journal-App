/*
 * The part of adding a capture that needs the browser (decoding and a canvas). happy-dom has
 * neither: the tests of the views replace this module, and the real reduction is checked by hand.
 */
import { CAPTURE_MAX_BYTES } from '@game-journal/contracts';
import { ServiceError } from '@/services/errors';
import { needsReduction, reducedSize } from './captureFile';

const QUALITY = 0.9;
const unreadable = () => new ServiceError('unsupported_image', 'The picture could not be read');

/**
 * What to upload for a chosen file: the file itself when it is within the limits, and otherwise a
 * smaller JPEG of it (every browser can write JPEG).
 */
export async function prepareCapture(file: Blob): Promise<Blob> {
  let bitmap: ImageBitmap;
  try {
    // Applies the orientation of a photo, so a reduced one does not come out turned.
    bitmap = await createImageBitmap(file);
  } catch {
    throw unreadable();
  }
  try {
    if (!needsReduction(file.size, bitmap.width, bitmap.height)) return file;
    const { width, height } = reducedSize(bitmap.width, bitmap.height);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) throw unreadable();
    // JPEG has no transparency: without this, what was transparent would turn black.
    context.fillStyle = '#fff';
    context.fillRect(0, 0, width, height);
    context.drawImage(bitmap, 0, 0, width, height);
    const reduced = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', QUALITY),
    );
    if (!reduced) throw unreadable();
    if (reduced.size > CAPTURE_MAX_BYTES) {
      throw new ServiceError('image_too_large', 'The picture is still too big after reducing it');
    }
    return reduced;
  } finally {
    bitmap.close();
  }
}
