import { CAPTURE_MAX_BYTES, CAPTURE_SOURCE_MAX_BYTES } from '@game-journal/contracts';
import { ServiceError } from '@/services/errors';
import {
  captureError,
  checkChosenFile,
  needsReduction,
  reducedSize,
  unavailableCaptures,
} from './captureFile';

describe('checkChosenFile', () => {
  it.each(['image/jpeg', 'image/png', 'image/webp'])('accepts a %s', (type) => {
    expect(checkChosenFile({ type, size: 1000 })).toBeUndefined();
  });

  it.each(['image/gif', 'image/heic', 'video/mp4', 'text/plain', ''])('refuses "%s"', (type) => {
    expect(checkChosenFile({ type, size: 1000 })).toBe('unsupported_image');
  });

  it('accepts up to 50 MB and not one byte more', () => {
    const file = (size: number) => ({ type: 'image/png', size });
    expect(checkChosenFile(file(CAPTURE_SOURCE_MAX_BYTES))).toBeUndefined();
    expect(checkChosenFile(file(CAPTURE_SOURCE_MAX_BYTES + 1))).toBe('image_too_large');
  });
});

describe('needsReduction', () => {
  it('is for pictures over 4 MB or over 25 megapixels only', () => {
    expect(needsReduction(CAPTURE_MAX_BYTES, 5000, 5000)).toBe(false);
    expect(needsReduction(CAPTURE_MAX_BYTES + 1, 1920, 1080)).toBe(true);
    expect(needsReduction(5 * 1024 * 1024, 1920, 1080)).toBe(true);
    expect(needsReduction(3 * 1024 * 1024, 7000, 4300)).toBe(true);
    expect(needsReduction(1000, 3840, 2160)).toBe(false);
  });
});

describe('reducedSize', () => {
  it('brings the longer side to 2560, keeping the proportion', () => {
    expect(reducedSize(7680, 4320)).toEqual({ width: 2560, height: 1440 });
    expect(reducedSize(4320, 7680)).toEqual({ width: 1440, height: 2560 });
    expect(reducedSize(5000, 4000)).toEqual({ width: 2560, height: 2048 });
    expect(reducedSize(3840, 2160)).toEqual({ width: 2560, height: 1440 });
  });

  it('never makes a picture bigger', () => {
    expect(reducedSize(1920, 1080)).toEqual({ width: 1920, height: 1080 });
    expect(reducedSize(1, 1)).toEqual({ width: 1, height: 1 });
  });

  it('keeps any shape within the pixel limit', () => {
    for (const [width, height] of [
      [6000, 6000],
      [12000, 300],
      [9999, 9998],
    ] as const) {
      const size = reducedSize(width, height);
      expect(Math.max(size.width, size.height)).toBeLessThanOrEqual(2560);
      expect(size.width * size.height).toBeLessThanOrEqual(25_000_000);
    }
  });
});

describe('captureError', () => {
  it.each([
    ['unsupported_image', 'book.captureErrors.unsupported'],
    ['storage_unavailable', 'book.captureErrors.storage'],
    ['rate_limited', 'book.captureErrors.rateLimited'],
    ['network', 'book.captureErrors.network'],
    ['internal', 'book.captureErrors.failed'],
  ] as const)('says what %s means', (code, key) => {
    expect(captureError(new ServiceError(code, 'x'))).toEqual({ key });
  });

  it('says how big a picture can be', () => {
    expect(captureError(new ServiceError('image_too_large', 'x'))).toEqual({
      key: 'book.captureErrors.tooLarge',
      params: { max: 50 },
    });
  });

  it('has a message for anything else too', () => {
    expect(captureError(new Error('boom'))).toEqual({ key: 'book.captureErrors.failed' });
  });
});

describe('unavailableCaptures', () => {
  const refused = (fields: string[]) =>
    new ServiceError(
      'invalid',
      'x',
      fields.map((field) => ({ field, message: 'x' })),
    );

  it('turns the positions of the details into the ids that were sent', () => {
    expect(unavailableCaptures(refused(['captureIds.0', 'captureIds.2']), ['a', 'b', 'c'])).toEqual(
      ['a', 'c'],
    );
  });

  it('is empty for any other refusal', () => {
    expect(unavailableCaptures(refused(['rating', 'captureIds']), ['a'])).toEqual([]);
    expect(unavailableCaptures(refused(['captureIds.5']), ['a'])).toEqual([]);
    expect(unavailableCaptures(new ServiceError('network', 'x'), ['a'])).toEqual([]);
    expect(unavailableCaptures(new Error('boom'), ['a'])).toEqual([]);
  });
});
