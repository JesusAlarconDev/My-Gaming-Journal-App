import { StorageUnavailableError } from '../storage';
import { createCloudinaryStorage } from './cloudinaryStorage';
import { captureUrls } from './signedUrl';

const SECRET = 'very-secret-value';

function storage(respond: (url: string, init: RequestInit) => Response | Promise<Response>) {
  const calls: { url: string; init: RequestInit }[] = [];
  const send = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return respond(url, init);
  }) as unknown as typeof fetch;
  const options = { cloudName: 'demo', apiKey: '123', apiSecret: SECRET, folder: 'journal-test' };
  return { calls, it: createCloudinaryStorage({ ...options, fetch: send, timeoutMs: 20 }) };
}

const json = (body: unknown, status = 200) => Response.json(body, { status });
const form = (init: RequestInit) => init.body as FormData;
/** Answers an upload as Cloudinary does: saying the id it kept. */
const accept = (_url: string, init: RequestInit) =>
  json({ public_id: form(init).get('public_id') });

async function failure(promise: Promise<unknown>): Promise<Error> {
  const error = await promise.then(
    () => undefined,
    (reason: unknown) => reason,
  );
  expect(error).toBeInstanceOf(StorageUnavailableError);
  expect((error as Error).message).not.toContain(SECRET);
  return error as Error;
}

describe('put', () => {
  it('uploads an authenticated file into the folder, signed in with the account', async () => {
    const cloud = storage(accept);
    const publicId = await cloud.it.put(Buffer.from('picture'), 'png');
    expect(publicId).toMatch(/^journal-test\/[0-9a-f-]{36}$/);

    const { url, init } = cloud.calls[0]!;
    expect(url).toBe('https://api.cloudinary.com/v1_1/demo/image/upload');
    expect(init.method).toBe('POST');
    expect(init.headers).toEqual({
      Authorization: `Basic ${Buffer.from(`123:${SECRET}`).toString('base64')}`,
    });
    expect(form(init).get('public_id')).toBe(publicId);
    expect(form(init).get('type')).toBe('authenticated');
    expect(form(init).get('overwrite')).toBe('false');
    const file = form(init).get('file') as Blob;
    expect(file.type).toBe('image/png');
    expect(await file.text()).toBe('picture');
  });

  it('gives every file its own id', async () => {
    const cloud = storage(accept);
    const first = await cloud.it.put(Buffer.from('a'), 'jpeg');
    expect(await cloud.it.put(Buffer.from('a'), 'jpeg')).not.toBe(first);
  });

  it.each([
    ['an error', () => json({ error: { message: 'File size too large' } }, 400)],
    ['a server failure', () => new Response('oops', { status: 502 })],
    ['an answer that is not JSON', () => new Response('<html>')],
    ['another id', () => json({ public_id: 'elsewhere' })],
    [
      'no network',
      () => {
        throw new TypeError(`fetch failed ${SECRET}`);
      },
    ],
  ])('says the storage is unavailable on %s', async (_name, respond) => {
    await failure(storage(respond).it.put(Buffer.from('a'), 'jpeg'));
  });

  it('gives up when there is no answer in time', async () => {
    const cloud = storage(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener('abort', () => reject(init.signal?.reason));
        }),
    );
    await failure(cloud.it.put(Buffer.from('a'), 'jpeg'));
  });
});

describe('remove', () => {
  it('destroys the file and its cached copies', async () => {
    const cloud = storage(() => json({ result: 'ok' }));
    await cloud.it.remove('journal-test/abc');
    const { url, init } = cloud.calls[0]!;
    expect(url).toBe('https://api.cloudinary.com/v1_1/demo/image/destroy');
    expect(form(init).get('public_id')).toBe('journal-test/abc');
    expect(form(init).get('type')).toBe('authenticated');
    expect(form(init).get('invalidate')).toBe('true');
  });

  it('accepts a file that is not there any more', async () => {
    const cloud = storage(() => json({ result: 'not found' }));
    await expect(cloud.it.remove('journal-test/abc')).resolves.toBeUndefined();
  });

  it('says the storage is unavailable otherwise', async () => {
    await failure(storage(() => json({ result: 'error' })).it.remove('x'));
    await failure(storage(() => json({}, 500)).it.remove('x'));
  });
});

describe('urls', () => {
  it('signs both versions without asking anyone', () => {
    const cloud = storage(accept);
    expect(cloud.it.urls('journal-test/abc')).toEqual(
      captureUrls('demo', SECRET, 'journal-test/abc'),
    );
    expect(cloud.calls).toEqual([]);
  });
});
