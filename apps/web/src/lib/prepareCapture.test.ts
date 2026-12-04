import { CAPTURE_MAX_BYTES } from '@game-journal/contracts';
import { isServiceError, type ServiceErrorCode } from '@/services/errors';
import { prepareCapture } from './prepareCapture';

/** A file that says it weighs `size`, without holding that many bytes. */
function file(size = 1000): File {
  const picture = new File(['x'], 'shot.png', { type: 'image/png' });
  Object.defineProperty(picture, 'size', { value: size });
  return picture;
}

/** The browser decodes a picture of this size. */
function decodes(width: number, height: number) {
  const bitmap = { width, height, close: vi.fn() };
  vi.stubGlobal(
    'createImageBitmap',
    vi.fn(async () => bitmap),
  );
  return bitmap;
}

/** A canvas that writes `result`, remembering what it was asked. */
function canvasWrites(result: Blob | null) {
  const drawn: { width: number; height: number; type?: string; quality?: number }[] = [];
  const context = { fillStyle: '', fillRect: vi.fn(), drawImage: vi.fn() };
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
    context as unknown as CanvasRenderingContext2D,
  );
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(function (
    this: HTMLCanvasElement,
    callback,
    type,
    quality,
  ) {
    drawn.push({ width: this.width, height: this.height, type, quality: quality as number });
    callback(result);
  });
  return { drawn, context };
}

async function expectCode(promise: Promise<unknown>, code: ServiceErrorCode) {
  const error = await promise.then(
    () => undefined,
    (reason: unknown) => reason,
  );
  expect(isServiceError(error, code)).toBe(true);
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('prepareCapture', () => {
  it('uploads a picture within the limits as it is', async () => {
    const bitmap = decodes(3840, 2160);
    const { drawn } = canvasWrites(new Blob(['small']));
    const chosen = file();
    expect(await prepareCapture(chosen)).toBe(chosen);
    expect(drawn).toEqual([]);
    expect(bitmap.close).toHaveBeenCalled();
  });

  it('reduces a picture with too many pixels to a JPEG', async () => {
    decodes(7680, 4320);
    const reduced = new Blob(['small'], { type: 'image/jpeg' });
    const { drawn, context } = canvasWrites(reduced);
    expect(await prepareCapture(file())).toBe(reduced);
    expect(drawn).toEqual([{ width: 2560, height: 1440, type: 'image/jpeg', quality: 0.9 }]);
    expect(context.drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, 2560, 1440);
  });

  it('writes again a picture that only weighs too much', async () => {
    decodes(1920, 1080);
    const { drawn } = canvasWrites(new Blob(['small']));
    await prepareCapture(file(CAPTURE_MAX_BYTES + 1));
    expect(drawn[0]).toMatchObject({ width: 1920, height: 1080 });
  });

  it('makes a 4K picture that weighs too much smaller too', async () => {
    decodes(3840, 2160);
    const { drawn } = canvasWrites(new Blob(['small']));
    await prepareCapture(file(CAPTURE_MAX_BYTES + 1));
    expect(drawn[0]).toMatchObject({ width: 2560, height: 1440 });
  });

  it('gives up when the reduced picture is still too big', async () => {
    decodes(7680, 4320);
    const huge = new Blob(['x']);
    Object.defineProperty(huge, 'size', { value: CAPTURE_MAX_BYTES + 1 });
    canvasWrites(huge);
    await expectCode(prepareCapture(file()), 'image_too_large');
  });

  it('says a picture that cannot be read is not supported', async () => {
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(async () => {
        throw new Error('broken');
      }),
    );
    await expectCode(prepareCapture(file()), 'unsupported_image');

    decodes(7680, 4320);
    canvasWrites(null);
    await expectCode(prepareCapture(file()), 'unsupported_image');
  });
});
