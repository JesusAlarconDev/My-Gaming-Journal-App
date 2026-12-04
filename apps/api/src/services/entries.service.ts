import type {
  CatalogEntryInput,
  Game,
  JournalEntry,
  JournalEntryInput,
} from '@game-journal/contracts';
import { Types } from 'mongoose';
import { ApiError } from '../errors/ApiError';
import { isDuplicateKeyError } from '../errors/mongoErrors';
import { BookmarkModel } from '../models/Bookmark.model';
import { isObjectId } from '../models/fields';
import { GameModel, catalogCopy, toGame } from '../models/Game.model';
import { JournalEntryModel, toEntry, type JournalEntryDoc } from '../models/JournalEntry.model';
import { inTransaction } from '../models/transaction';
import { attachCaptures } from './captures.service';
import type { CaptureStorage } from './captures/storage';
import { fromCatalog } from './catalog/fromCatalog';
import type { CatalogGameData, GameCatalogProvider } from './catalog/provider';

/** What the player sends: what they write and the screenshots the entry ends up with. */
type WrittenFields = Omit<JournalEntryInput, 'gameId'>;

/** What the player writes in an entry, as it is stored. */
type StoredFields = Pick<
  JournalEntryDoc,
  | 'status'
  | 'rating'
  | 'review'
  | 'likedText'
  | 'dislikedText'
  | 'categoryRatings'
  | 'startedAt'
  | 'completedAt'
  | 'playtimeMinutes'
>;

const WRITABLE: (keyof StoredFields)[] = [
  'status',
  'rating',
  'review',
  'likedText',
  'dislikedText',
  'categoryRatings',
  'startedAt',
  'completedAt',
  'playtimeMinutes',
];

/** The fields the player wrote, without the ones left empty, so a cleared field really disappears. */
function writtenFields(input: WrittenFields): Partial<StoredFields> {
  const fields: Partial<StoredFields> = { status: input.status };
  if (input.rating !== undefined) fields.rating = input.rating;
  if (input.review) fields.review = input.review;
  if (input.likedText) fields.likedText = input.likedText;
  if (input.dislikedText) fields.dislikedText = input.dislikedText;
  if (input.categoryRatings && Object.keys(input.categoryRatings).length > 0) {
    fields.categoryRatings = { ...input.categoryRatings };
  }
  if (input.startedAt) fields.startedAt = new Date(input.startedAt);
  if (input.completedAt) fields.completedAt = new Date(input.completedAt);
  if (input.playtimeMinutes !== undefined) fields.playtimeMinutes = input.playtimeMinutes;
  return fields;
}

function duplicateEntry(): ApiError {
  return new ApiError('duplicate_entry', 'There is already an entry for this game');
}

function notFound(id: string): ApiError {
  return new ApiError('not_found', `There is no entry ${id}`);
}

async function isLiveGame(userId: string, gameId: string): Promise<boolean> {
  return (
    isObjectId(gameId) &&
    (await GameModel.exists({ _id: gameId, userId, deletedAt: null })) !== null
  );
}

/** The player's live entries, newest first. */
export async function listEntries(
  storage: CaptureStorage,
  userId: string,
): Promise<JournalEntry[]> {
  const docs = await JournalEntryModel.find({ userId, deletedAt: null })
    .sort({ loggedAt: -1, _id: -1 })
    .lean();
  return docs.map((doc) => toEntry(doc, storage));
}

/** Creates the entry of a live game that has none. The API adds the logged date. */
export async function createEntry(
  storage: CaptureStorage,
  userId: string,
  input: JournalEntryInput,
): Promise<JournalEntry> {
  if (!(await isLiveGame(userId, input.gameId))) {
    throw new ApiError('not_found', `There is no game ${input.gameId}`);
  }
  if (await JournalEntryModel.exists({ userId, gameId: input.gameId, deletedAt: null })) {
    throw duplicateEntry();
  }
  try {
    return await inTransaction(async (session) => {
      const _id = new Types.ObjectId();
      const captures = await attachCaptures(session, userId, _id, input.captureIds ?? []);
      const [doc] = await JournalEntryModel.create(
        [
          {
            _id,
            userId,
            gameId: input.gameId,
            ...writtenFields(input),
            loggedAt: new Date(),
            captures,
          },
        ],
        { session },
      );
      return toEntry(doc!.toObject(), storage);
    });
  } catch (error) {
    if (isDuplicateKeyError(error)) throw duplicateEntry();
    throw error;
  }
}

/** In one transaction: the catalogue game in the collection (added when missing) and its entry. */
async function addWithEntry(
  storage: CaptureStorage,
  userId: string,
  igdbId: number,
  data: CatalogGameData | undefined,
  fields: WrittenFields,
): Promise<{ game: Game; entry: JournalEntry }> {
  return inTransaction(async (session) => {
    let game = await GameModel.findOne({ userId, igdbId, deletedAt: null }, null, {
      session,
    }).lean();
    if (!game) {
      if (!data) throw new ApiError('not_found', `The catalogue has no game ${igdbId}`);
      const [created] = await GameModel.create([{ userId, ...catalogCopy(data) }], { session });
      game = created!.toObject();
    }
    const gameId = game._id;
    if (await JournalEntryModel.exists({ userId, gameId, deletedAt: null }).session(session)) {
      throw duplicateEntry();
    }
    const _id = new Types.ObjectId();
    const captures = await attachCaptures(session, userId, _id, fields.captureIds ?? []);
    const [entry] = await JournalEntryModel.create(
      [{ _id, userId, gameId, ...writtenFields(fields), loggedAt: new Date(), captures }],
      { session },
    );
    return { game: toGame(game), entry: toEntry(entry!.toObject(), storage) };
  });
}

/**
 * Writes the entry of a catalogue game, adding the game to the collection first when it is not
 * there. Both happen or neither does. A game already added is used as it is.
 */
export async function createEntryFromCatalog(
  catalog: GameCatalogProvider,
  storage: CaptureStorage,
  userId: string,
  { igdbId, ...fields }: CatalogEntryInput,
): Promise<{ game: Game; entry: JournalEntry }> {
  // Asked before the transaction, which must not wait for another server.
  const owned = await GameModel.exists({ userId, igdbId, deletedAt: null });
  const data = owned ? undefined : await fromCatalog(() => catalog.getGame(igdbId));
  try {
    return await addWithEntry(storage, userId, igdbId, data, fields);
  } catch (error) {
    if (!isDuplicateKeyError(error)) throw error;
  }
  // Another request added the game, or wrote its entry, a moment ago: once more with what is there.
  try {
    return await addWithEntry(storage, userId, igdbId, data, fields);
  } catch (error) {
    if (isDuplicateKeyError(error)) throw duplicateEntry();
    throw error;
  }
}

/**
 * Replaces what the player wrote, and its screenshots when `captureIds` comes. The id, the game,
 * the logged date and the suggested games stay as they were.
 */
export async function updateEntry(
  storage: CaptureStorage,
  userId: string,
  id: string,
  input: WrittenFields,
): Promise<JournalEntry> {
  if (!isObjectId(id)) throw notFound(id);
  const written = writtenFields(input);
  const unset = Object.fromEntries(
    WRITABLE.filter((field) => !(field in written)).map((field) => [field, '']),
  );
  const live = { _id: id, userId, deletedAt: null };
  return inTransaction(async (session) => {
    // Looked for first: the screenshots of an unknown entry are not the problem to report.
    if (!(await JournalEntryModel.exists(live).session(session))) throw notFound(id);
    const captures =
      input.captureIds &&
      (await attachCaptures(session, userId, new Types.ObjectId(id), input.captureIds));
    const doc = await JournalEntryModel.findOneAndUpdate(
      live,
      { $set: captures ? { ...written, captures } : written, $unset: unset },
      { session, returnDocument: 'after' },
    ).lean();
    if (!doc) throw notFound(id);
    return toEntry(doc, storage);
  });
}
/** Removes an entry and its bookmark; its game stays. */
export async function removeEntry(userId: string, id: string): Promise<void> {
  if (!isObjectId(id)) throw notFound(id);
  await inTransaction(async (session) => {
    const entry = await JournalEntryModel.findOneAndUpdate(
      { _id: id, userId, deletedAt: null },
      { $set: { deletedAt: new Date(), deletedWithGame: false } },
      { session },
    );
    if (!entry) throw notFound(id);
    await BookmarkModel.deleteOne({ userId, entryId: entry._id }, { session });
  });
}

/** Brings back a removed entry exactly as it was (same id, same logged date), without its bookmark. */
export async function restoreEntry(
  storage: CaptureStorage,
  userId: string,
  id: string,
): Promise<JournalEntry> {
  const removed = isObjectId(id)
    ? await JournalEntryModel.findOne({ _id: id, userId, deletedAt: { $ne: null } }).lean()
    : null;
  if (!removed) throw new ApiError('not_found', `There is nothing to restore for ${id}`);
  if (!(await isLiveGame(userId, removed.gameId.toString()))) {
    throw new ApiError('not_found', `There is no game ${removed.gameId.toString()}`);
  }
  if (await JournalEntryModel.exists({ userId, gameId: removed.gameId, deletedAt: null })) {
    throw duplicateEntry();
  }
  try {
    const doc = await JournalEntryModel.findOneAndUpdate(
      { _id: id, userId, deletedAt: { $ne: null } },
      { $set: { deletedAt: null, deletedWithGame: false } },
      { returnDocument: 'after' },
    ).lean();
    if (!doc) throw new ApiError('not_found', `There is nothing to restore for ${id}`);
    return toEntry(doc, storage);
  } catch (error) {
    if (isDuplicateKeyError(error)) throw duplicateEntry();
    throw error;
  }
}
