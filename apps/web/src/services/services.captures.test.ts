import { CAPTURE_MAX_BYTES } from '@game-journal/contracts';
import { createFakeStorage } from '@/test/fakeStorage';
import { isServiceError, type ServiceErrorCode } from './errors';
import { createMockServices } from './mock';
import { MOCK_CATALOG } from './mock/data/catalog';

const picture = (type = 'image/png', size = 8) => new Blob([new Uint8Array(size)], { type });

let services: ReturnType<typeof createMockServices>;
beforeEach(() => {
  services = createMockServices({ storage: createFakeStorage() });
});

async function failure(promise: Promise<unknown>, code: ServiceErrorCode) {
  const error = await promise.then(
    () => undefined,
    (reason: unknown) => reason,
  );
  expect(isServiceError(error, code)).toBe(true);
  return error as { details?: { field: string }[] };
}

const upload = async () => (await services.captures.upload(picture())).id;
const ids = (entry: { captures: { id: string }[] }) => entry.captures.map(({ id }) => id);
const newEntry = async (captureIds?: string[], title = 'Mi juego') => {
  const game = await services.games.createGame(title);
  return services.journal.createEntry({ gameId: game.id, status: 'playing', captureIds });
};

describe('uploading', () => {
  it.each(['image/jpeg', 'image/png', 'image/webp'])('keeps a %s', async (type) => {
    const capture = await services.captures.upload(picture(type));
    expect(capture.thumbUrl).toContain('/mock/captures/');
    expect(capture.url).toBeTruthy();
  });

  it('keeps a picture of exactly 4 MB', async () => {
    await expect(
      services.captures.upload(picture('image/png', CAPTURE_MAX_BYTES)),
    ).resolves.toBeDefined();
  });

  it('refuses another type, too many bytes and a storage that is down', async () => {
    await failure(services.captures.upload(picture('image/gif')), 'unsupported_image');
    await failure(
      services.captures.upload(picture('image/png', CAPTURE_MAX_BYTES + 1)),
      'image_too_large',
    );
    services.failCaptures(true);
    await failure(services.captures.upload(picture()), 'storage_unavailable');
    await services.resetSampleData();
    await expect(services.captures.upload(picture())).resolves.toBeDefined();
  });
});

describe('entries with captures', () => {
  it('keeps them in the order asked, and changes them only when asked', async () => {
    const [a, b, c] = [await upload(), await upload(), await upload()];
    const entry = await newEntry([b, a]);
    expect(ids(entry)).toEqual([b, a]);

    const edit = (captureIds?: string[]) =>
      services.journal.updateEntry(entry.id, { status: 'playing', captureIds });
    expect(ids(await edit([c, a, b]))).toEqual([c, a, b]);
    expect(ids(await edit(undefined))).toEqual([c, a, b]);
    expect(ids(await edit([a]))).toEqual([a]);
    // The ones left out are loose again.
    expect(ids(await edit([a, c]))).toEqual([a, c]);
  });

  it('refuses a fourth capture and a repeated one', async () => {
    const [a, b, c, d] = [await upload(), await upload(), await upload(), await upload()];
    await failure(newEntry([a, b, c, d]), 'invalid');
    await failure(newEntry([a, a], 'Otro'), 'invalid');
  });

  it('says which captures are not available, writing nothing', async () => {
    const used = await upload();
    await newEntry([used]);
    const mine = await upload();
    const before = await services.journal.listEntries();
    const error = await failure(newEntry([mine, used, 'nope'], 'Otro'), 'invalid');
    expect(error.details?.map(({ field }) => field)).toEqual(['captureIds.1', 'captureIds.2']);
    expect(await services.journal.listEntries()).toEqual(before);
    await expect(newEntry([mine], 'Tercero')).resolves.toBeDefined();
  });

  it('keeps them with an entry of a catalogue game', async () => {
    const capture = await upload();
    const owned = new Set((await services.games.listGames()).map((game) => game.igdbId));
    const found = MOCK_CATALOG.find((game) => !owned.has(game.igdbId))!;
    const { entry } = await services.journal.createEntryFromCatalog(found.igdbId, {
      status: 'playing',
      captureIds: [capture],
    });
    expect(ids(entry)).toEqual([capture]);
  });

  it('takes one out right away, leaving the rest of the entry', async () => {
    const [a, b] = [await upload(), await upload()];
    const entry = await newEntry([a, b]);
    const after = await services.journal.removeCapture(entry.id, a);
    expect(after).toEqual({ ...entry, captures: [entry.captures[1]] });
    await failure(services.journal.removeCapture(entry.id, a), 'not_found');
    await failure(services.journal.removeCapture('nope', b), 'not_found');
    await failure(
      services.journal.updateEntry(entry.id, { status: 'playing', captureIds: [a] }),
      'invalid',
    );
  });

  it('brings them back when the entry or the game is restored', async () => {
    const entry = await newEntry([await upload()]);
    await services.journal.deleteEntry(entry.id);
    expect(await services.journal.restoreEntry(entry.id)).toEqual(entry);
    await services.games.deleteGame(entry.gameId);
    await services.games.restoreGame(entry.gameId);
    expect(await services.journal.listEntries()).toContainEqual(entry);
  });
});
