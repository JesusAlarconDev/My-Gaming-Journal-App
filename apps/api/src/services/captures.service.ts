import {
  CAPTURE_MAX_BYTES,
  CAPTURE_MAX_PIXELS,
  type EntryCapture,
  type JournalEntry,
} from '@game-journal/contracts';
import type { ClientSession, Types } from 'mongoose';
import { ApiError } from '../errors/ApiError';
import { CaptureModel, type CaptureDoc } from '../models/Capture.model';
import { isObjectId } from '../models/fields';
import { JournalEntryModel, toEntry, type EntryCaptureDoc } from '../models/JournalEntry.model';
import { inTransaction } from '../models/transaction';
import { imageSize, sniffImage, stripMetadata } from './captures/imageFile';
import { StorageUnavailableError, type CaptureStorage } from './captures/storage';

/** How long an uploaded screenshot waits for its entry to be saved before it is removed. */
export const LOOSE_CAPTURE_MAX_AGE_MS = 24 * 60 * 60 * 1000;

const tooLarge = (message: string) => new ApiError('image_too_large', message);
const unsupported = () =>
  new ApiError('unsupported_image', 'The file is not a JPEG, PNG or WebP picture that can be read');

/**
 * Checks what the file really is, takes its metadata out and keeps it, loose until an entry that
 * uses it is saved. A storage that fails raises `StorageUnavailableError`.
 */
export async function uploadCapture(
  storage: CaptureStorage,
  userId: string,
  bytes: Buffer,
): Promise<EntryCapture> {
  if (bytes.length > CAPTURE_MAX_BYTES) throw tooLarge('The picture weighs more than 10 MB');
  const format = sniffImage(bytes);
  const size = format && imageSize(bytes, format);
  if (!format || !size) throw unsupported();
  if (size.width * size.height > CAPTURE_MAX_PIXELS) {
    throw tooLarge('The picture has more than 25 megapixels');
  }
  const clean = stripMetadata(bytes, format);
  if (!clean) throw unsupported();
  const publicId = await storage.put(clean, format);
  try {
    const doc = await CaptureModel.create({ userId, publicId, ...size, bytes: clean.length });
    return { id: doc._id.toString(), ...storage.urls(publicId) };
  } catch (error) {
    // Without its document nothing would ever remove the file.
    await storage.remove(publicId).catch(() => {});
    throw error;
  }
}

/**
 * Makes `captureIds` the screenshots of an entry, inside the transaction that writes it: each one
 * has to be the player's and loose or already of this entry; the ones left out become loose.
 * Answers what the entry keeps, in the order asked.
 */
export async function attachCaptures(
  session: ClientSession,
  userId: string,
  entryId: Types.ObjectId,
  captureIds: readonly string[],
): Promise<EntryCaptureDoc[]> {
  const found = captureIds.length
    ? await CaptureModel.find(
        {
          _id: { $in: captureIds.filter(isObjectId) },
          userId,
          entryId: { $in: [null, entryId] },
        },
        null,
        { session },
      ).lean()
    : [];
  const byId = new Map<string, CaptureDoc>(found.map((doc) => [doc._id.toString(), doc]));
  const missing = captureIds.flatMap((id, index) =>
    byId.has(id)
      ? []
      : [{ field: `captureIds.${index}`, message: 'This capture is not available' }],
  );
  if (missing.length > 0) {
    throw new ApiError('invalid', 'Some captures are not available', missing);
  }
  const ids = found.map((doc) => doc._id);
  await CaptureModel.updateMany(
    { userId, entryId, _id: { $nin: ids } },
    { $set: { entryId: null } },
    { session },
  );
  await CaptureModel.updateMany({ _id: { $in: ids } }, { $set: { entryId } }, { session });
  return captureIds.map((id) => ({
    captureId: byId.get(id)!._id,
    publicId: byId.get(id)!.publicId,
  }));
}

/** Deletes the file and then its document. What the storage cannot delete now waits for later. */
async function discard(storage: CaptureStorage, capture: CaptureDoc): Promise<boolean> {
  try {
    await storage.remove(capture.publicId);
  } catch (error) {
    if (error instanceof StorageUnavailableError) return false;
    throw error;
  }
  await CaptureModel.deleteOne({ _id: capture._id });
  return true;
}

/**
 * Takes one screenshot out of an entry right away, saving nothing else, and deletes it. Answers the
 * entry as it is now.
 */
export async function removeCapture(
  storage: CaptureStorage,
  userId: string,
  entryId: string,
  captureId: string,
): Promise<JournalEntry> {
  const missing = () => new ApiError('not_found', `There is no capture ${captureId} to remove`);
  if (!isObjectId(entryId) || !isObjectId(captureId)) throw missing();
  const { entry, capture } = await inTransaction(async (session) => {
    const entry = await JournalEntryModel.findOneAndUpdate(
      { _id: entryId, userId, deletedAt: null, 'captures.captureId': captureId },
      { $pull: { captures: { captureId } } },
      { session, returnDocument: 'after' },
    ).lean();
    if (!entry) throw missing();
    const capture = await CaptureModel.findOneAndUpdate(
      { _id: captureId, userId },
      { $set: { entryId: null } },
      { session, returnDocument: 'after' },
    ).lean();
    return { entry, capture };
  });
  if (capture) await discard(storage, capture);
  return toEntry(entry, storage);
}

/**
 * Deletes the screenshots nobody will use: the loose ones older than a day and the ones of entries
 * that do not exist any more (purged a week after being removed). An entry that can still be
 * restored keeps its own. Answers how many were deleted.
 */
export async function cleanUpCaptures(
  storage: CaptureStorage,
  now: Date = new Date(),
): Promise<number> {
  const loose = await CaptureModel.find({
    entryId: null,
    createdAt: { $lt: new Date(now.getTime() - LOOSE_CAPTURE_MAX_AGE_MS) },
  }).lean();
  const used = await CaptureModel.distinct('entryId', { entryId: { $ne: null } });
  const existing = await JournalEntryModel.find({ _id: { $in: used } }, { _id: 1 }).lean();
  const alive = new Set(existing.map((entry) => entry._id.toString()));
  const gone = used.filter((id) => id && !alive.has(id.toString()));
  const orphaned = gone.length ? await CaptureModel.find({ entryId: { $in: gone } }).lean() : [];

  let deleted = 0;
  for (const capture of [...loose, ...orphaned]) {
    if (await discard(storage, capture)) deleted += 1;
  }
  return deleted;
}
