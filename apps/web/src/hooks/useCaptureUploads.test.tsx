import { act, renderHook } from '@testing-library/react';
import type { EntryCapture } from '@game-journal/contracts';
import { ServiceError, services } from '@/services';
import { useCaptureUploads } from './useCaptureUploads';

// happy-dom cannot decode a picture: the file goes on as it is.
vi.mock('@/lib/prepareCapture', () => ({ prepareCapture: async (file: Blob) => file }));

const capture = (id: string): EntryCapture => ({ id, url: `/${id}`, thumbUrl: `/${id}` });
const picture = (type = 'image/png') => new File(['x'], 'shot', { type });

/** An upload service whose answers the test gives by hand. */
function slowUploads() {
  const waiting: {
    finish: (value: EntryCapture) => void;
    fail: (reason: unknown) => void;
  }[] = [];
  const upload = vi
    .spyOn(services.captures, 'upload')
    .mockImplementation(() => new Promise((finish, fail) => void waiting.push({ finish, fail })));
  return { upload, waiting };
}

const setup = (count = 0) => {
  const onUploaded = vi.fn();
  const { result } = renderHook(() => useCaptureUploads({ count, onUploaded }));
  const add = async (file = picture()) => {
    await act(async () => {
      void result.current.add(file);
    });
  };
  return { result, onUploaded, add };
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe('useCaptureUploads', () => {
  it('takes a slot while uploading and hands over the capture at the end', async () => {
    const { upload, waiting } = slowUploads();
    const { result, onUploaded, add } = setup();
    const file = picture();
    await add(file);
    expect(upload).toHaveBeenCalledWith(file);
    expect(result.current.pending).toHaveLength(1);
    expect(result.current.isUploading).toBe(true);
    expect(result.current.hasPending()).toBe(true);

    await act(async () => waiting[0]!.finish(capture('a')));
    expect(onUploaded).toHaveBeenCalledWith(capture('a'));
    expect(result.current.pending).toEqual([]);
    expect(result.current.added).toBe(1);
    expect(result.current.error).toBeUndefined();
  });

  it('uploads several at once, never more than the free slots', async () => {
    const { upload, waiting } = slowUploads();
    const { result, onUploaded, add } = setup(1);
    await act(async () => {
      void result.current.add(picture());
      void result.current.add(picture());
      void result.current.add(picture());
    });
    expect(upload).toHaveBeenCalledTimes(2);
    expect(result.current.pending).toHaveLength(2);

    await act(async () => waiting[1]!.finish(capture('b')));
    expect(result.current.pending).toHaveLength(1);
    await act(async () => waiting[0]!.finish(capture('a')));
    expect(onUploaded.mock.calls.map(([added]) => added.id)).toEqual(['b', 'a']);
    expect(result.current.isUploading).toBe(false);
    await add();
    expect(upload).toHaveBeenCalledTimes(3);
  });

  it.each([
    ['unsupported_image', 'book.captureErrors.unsupported'],
    ['image_too_large', 'book.captureErrors.tooLarge'],
    ['storage_unavailable', 'book.captureErrors.storage'],
    ['rate_limited', 'book.captureErrors.rateLimited'],
    ['network', 'book.captureErrors.network'],
  ] as const)('says what %s means and frees the slot', async (code, key) => {
    vi.spyOn(services.captures, 'upload').mockRejectedValueOnce(new ServiceError(code, 'x'));
    const { result, onUploaded, add } = setup();
    await add();
    expect(result.current.error?.key).toBe(key);
    expect(result.current.pending).toEqual([]);
    expect(onUploaded).not.toHaveBeenCalled();
  });

  it('refuses a file of another type without calling the service', async () => {
    const upload = vi.spyOn(services.captures, 'upload');
    const { result, add } = setup();
    await add(picture('image/gif'));
    expect(result.current.error?.key).toBe('book.captureErrors.unsupported');
    expect(upload).not.toHaveBeenCalled();
  });

  it('forgets the last error when another file is chosen', async () => {
    slowUploads();
    const { result, add } = setup();
    await add(picture('image/gif'));
    await add();
    expect(result.current.error).toBeUndefined();
  });

  it('ignores an upload that ends after a reset, failed or not', async () => {
    const { waiting } = slowUploads();
    const { result, onUploaded, add } = setup();
    await add();
    await add();
    act(() => result.current.reset());
    expect(result.current.pending).toEqual([]);
    expect(result.current.hasPending()).toBe(false);

    await act(async () => {
      waiting[0]!.finish(capture('a'));
      waiting[1]!.fail(new Error('boom'));
    });
    expect(onUploaded).not.toHaveBeenCalled();
    expect(result.current.error).toBeUndefined();
    expect(result.current.added).toBe(0);
  });
});
