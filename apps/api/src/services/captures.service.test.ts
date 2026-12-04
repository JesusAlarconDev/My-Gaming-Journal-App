import { CAPTURE_MAX_BYTES, type CatalogEntryInput } from '@game-journal/contracts';
import type { Types } from 'mongoose';
import { CaptureModel } from '../models/Capture.model';
import { JournalEntryModel } from '../models/JournalEntry.model';
import { withTestDatabase } from '../test/db';
import { insertCapture, insertEntry, insertGame, insertUser, newId } from '../test/factories';
import { createFakeCaptureStorage } from '../test/fakeCaptureStorage';
import { createFakeCatalog } from '../test/fakeCatalog';
import { GPS_TEXT, exifBlock, jpeg, jpegSegment, png } from '../test/images';
import { cleanUpCaptures, removeCapture, uploadCapture } from './captures.service';
import { StorageUnavailableError } from './captures/storage';
import {
  createEntry,
  createEntryFromCatalog,
  listEntries,
  removeEntry,
  restoreEntry,
  updateEntry,
} from './entries.service';
import { removeGame, restoreGame } from './games.service';

withTestDatabase();

const storage = createFakeCaptureStorage();
let userId: Types.ObjectId;
let user: string;
let gameId: string;

beforeEach(async () => {
  storage.reset();
  userId = (await insertUser())._id;
  user = userId.toString();
  gameId = (await insertGame(userId))._id.toString();
});

const upload = async () => (await uploadCapture(storage, user, png())).id;
const ids = (entry: { captures: { id: string }[] }) => entry.captures.map(({ id }) => id);
const entryOf = async (captureId: string) =>
  (await CaptureModel.findById(captureId).lean())?.entryId?.toString() ?? null;
const createWith = (captureIds: string[]) =>
  createEntry(storage, user, { gameId, status: 'playing', captureIds });

describe('uploadCapture (CA 9, CA 10)', () => {
  it('keeps a picture loose, without its metadata, and answers its addresses', async () => {
    const photo = jpeg({ width: 800, height: 600, segments: [jpegSegment(0xe1, exifBlock(1))] });
    const capture = await uploadCapture(storage, user, photo);

    const doc = await CaptureModel.findById(capture.id).lean();
    expect(doc).toMatchObject({ width: 800, height: 600, entryId: null });
    expect(capture).toEqual({ id: capture.id, ...storage.urls(doc!.publicId) });
    const kept = storage.files.get(doc!.publicId)!;
    expect(kept.includes(Buffer.from(GPS_TEXT))).toBe(false);
    expect(kept).toHaveLength(doc!.bytes);
  });

  it.each([
    ['more than 4 MB', Buffer.alloc(CAPTURE_MAX_BYTES + 1), 'image_too_large'],
    ['more than 25 megapixels', png({ width: 6000, height: 4300 }), 'image_too_large'],
    ['text', Buffer.from('not a picture'), 'unsupported_image'],
    ['a picture cut short', jpeg().subarray(0, 30), 'unsupported_image'],
  ])('refuses %s without keeping anything', async (_name, bytes, code) => {
    await expect(uploadCapture(storage, user, bytes)).rejects.toMatchObject({ code });
    expect(storage.files.size).toBe(0);
    expect(await CaptureModel.countDocuments()).toBe(0);
  });

  it('takes a picture of exactly 25 megapixels', async () => {
    await expect(uploadCapture(storage, user, png({ width: 5000, height: 5000 }))).resolves.toEqual(
      expect.objectContaining({ id: expect.any(String) }),
    );
  });

  it('takes a picture of exactly 4 MB', async () => {
    // What comes after the end of the picture is cut off, but it counts as weight when it arrives.
    const atLimit = Buffer.concat([png(), Buffer.alloc(CAPTURE_MAX_BYTES - png().length)]);
    await expect(uploadCapture(storage, user, atLimit)).resolves.toEqual(
      expect.objectContaining({ id: expect.any(String) }),
    );
  });

  it('writes nothing when the storage is down', async () => {
    storage.down = true;
    await expect(uploadCapture(storage, user, png())).rejects.toThrow(StorageUnavailableError);
    expect(await CaptureModel.countDocuments()).toBe(0);
  });
});

describe('saving an entry with captures (CA 3, CA 11)', () => {
  it('creates it with them, in the order asked', async () => {
    const [first, second] = [await upload(), await upload()];
    const entry = await createWith([second, first]);
    expect(ids(entry)).toEqual([second, first]);
    expect(await entryOf(first)).toBe(entry.id);
    expect(ids((await listEntries(storage, user))[0]!)).toEqual([second, first]);
  });

  it('changes and reorders them when editing, leaving the ones taken out loose', async () => {
    const [a, b, c] = [await upload(), await upload(), await upload()];
    const entry = await createWith([a, b]);
    const edit = (captureIds?: string[]) =>
      updateEntry(storage, user, entry.id, { status: 'playing', captureIds });

    expect(ids(await edit([c, a, b]))).toEqual([c, a, b]);
    expect(ids(await edit([b]))).toEqual([b]);
    expect([await entryOf(a), await entryOf(b), await entryOf(c)]).toEqual([null, entry.id, null]);
    // Without `captureIds` nothing about them changes.
    expect(ids(await edit(undefined))).toEqual([b]);
    expect(ids(await edit([]))).toEqual([]);
  });

  it('refuses captures of another player or another entry, writing nothing', async () => {
    const mine = await upload();
    const stranger = (await insertCapture(newId()))._id.toString();
    const used = await upload();
    const other = await insertGame(userId, { title: 'Celeste' });
    const gameOfUsed = other._id.toString();
    await createEntry(storage, user, { gameId: gameOfUsed, status: 'playing', captureIds: [used] });

    await expect(createWith([mine, stranger, used, 'not-an-id'])).rejects.toMatchObject({
      code: 'invalid',
      details: [{ field: 'captureIds.1' }, { field: 'captureIds.2' }, { field: 'captureIds.3' }],
    });
    expect(await JournalEntryModel.countDocuments({ gameId })).toBe(0);
    expect(await entryOf(mine)).toBeNull();

    const entry = await createWith([mine]);
    await expect(
      updateEntry(storage, user, entry.id, { status: 'completed', captureIds: [used] }),
    ).rejects.toMatchObject({ code: 'invalid' });
    expect(await entryOf(mine)).toBe(entry.id);
    expect((await JournalEntryModel.findById(entry.id).lean())?.status).toBe('playing');
  });

  it('answers not_found for an unknown entry before looking at its captures', async () => {
    await expect(
      updateEntry(storage, user, newId().toString(), { status: 'playing', captureIds: ['x'] }),
    ).rejects.toMatchObject({ code: 'not_found' });
  });

  it('keeps them with the entry of a catalogue game added at the same time', async () => {
    const capture = await upload();
    const input = { igdbId: 101, status: 'playing', captureIds: [capture] } as CatalogEntryInput;
    const { entry } = await createEntryFromCatalog(createFakeCatalog(), storage, user, input);
    expect(ids(entry)).toEqual([capture]);
    expect(await entryOf(capture)).toBe(entry.id);
  });
});

describe('removeCapture (CA 6, CA 11)', () => {
  it('takes one out, keeps the others and the rest of the entry, and deletes it', async () => {
    const [a, b, c] = [await upload(), await upload(), await upload()];
    const entry = await createWith([a, b, c]);
    const { publicId } = (await CaptureModel.findById(b).lean())!;

    const after = await removeCapture(storage, user, entry.id, b);
    expect(after).toEqual({ ...entry, captures: [entry.captures[0], entry.captures[2]] });
    expect(storage.removed).toEqual([publicId]);
    expect(await CaptureModel.findById(b).lean()).toBeNull();
  });

  it('still takes it out when the storage is down, leaving it loose for later', async () => {
    const a = await upload();
    const entry = await createWith([a]);
    storage.down = true;
    expect(ids(await removeCapture(storage, user, entry.id, a))).toEqual([]);
    expect(await entryOf(a)).toBeNull();
    expect(await CaptureModel.findById(a).lean()).not.toBeNull();
  });

  it('answers not_found for what is not the player’s or not in the entry', async () => {
    const a = await upload();
    const entry = await createWith([a]);
    const loose = await upload();
    const stranger = (await insertUser())._id.toString();
    for (const [who, entryId, captureId] of [
      [stranger, entry.id, a],
      [user, entry.id, loose],
      [user, newId().toString(), a],
      [user, 'nope', a],
      [user, entry.id, 'nope'],
    ] as const) {
      await expect(removeCapture(storage, who, entryId, captureId)).rejects.toMatchObject({
        code: 'not_found',
      });
    }
    expect(await entryOf(a)).toBe(entry.id);
    expect(storage.removed).toEqual([]);
  });
});

describe('removing and restoring keep the captures (CA 14)', () => {
  it('brings an entry back with them', async () => {
    const entry = await createWith([await upload(), await upload()]);
    await removeEntry(user, entry.id);
    expect(await restoreEntry(storage, user, entry.id)).toEqual(entry);
  });

  it('brings them back with a removed game too', async () => {
    const entry = await createWith([await upload()]);
    await removeGame(user, gameId);
    await restoreGame(user, gameId);
    expect(await listEntries(storage, user)).toEqual([entry]);
    expect(storage.removed).toEqual([]);
  });
});

describe('cleanUpCaptures (CA 15)', () => {
  const hoursAgo = (hours: number) => new Date(Date.now() - hours * 60 * 60 * 1000);
  const remaining = async () =>
    (await CaptureModel.find().lean()).map((capture) => capture.publicId).sort();

  it('deletes the loose ones older than a day, and no younger ones', async () => {
    await insertCapture(userId, { publicId: 'old', createdAt: hoursAgo(25) });
    await insertCapture(userId, { publicId: 'new', createdAt: hoursAgo(1) });
    expect(await cleanUpCaptures(storage)).toBe(1);
    expect(storage.removed).toEqual(['old']);
    expect(await remaining()).toEqual(['new']);
  });

  it('deletes those of entries that are gone, not of entries that can come back', async () => {
    const removed = await insertEntry(userId, newId(), { deletedAt: new Date() });
    await insertCapture(userId, { publicId: 'restorable', entryId: removed._id });
    await insertCapture(userId, { publicId: 'orphan', entryId: newId() });
    expect(await cleanUpCaptures(storage)).toBe(1);
    expect(await remaining()).toEqual(['restorable']);
  });

  it('leaves for the next time what the storage cannot delete', async () => {
    await insertCapture(userId, { publicId: 'old', createdAt: hoursAgo(25) });
    storage.down = true;
    expect(await cleanUpCaptures(storage)).toBe(0);
    expect(await remaining()).toEqual(['old']);
    storage.down = false;
    expect(await cleanUpCaptures(storage)).toBe(1);
    expect(await remaining()).toEqual([]);
  });
});
