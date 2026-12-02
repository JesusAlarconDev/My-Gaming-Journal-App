import type {
  CatalogEntryInput,
  Game,
  JournalEntry,
  JournalEntryInput,
} from '@game-journal/contracts';
import { ApiError } from '../errors/ApiError';
import { isDuplicateKeyError } from '../errors/mongoErrors';
import { BookmarkModel } from '../models/Bookmark.model';
import { isObjectId } from '../models/fields';
import { GameModel, catalogCopy, toGame } from '../models/Game.model';
import { JournalEntryModel, toEntry, type JournalEntryDoc } from '../models/JournalEntry.model';
import { inTransaction } from '../models/transaction';
import { fromCatalog } from './catalog/fromCatalog';
import type { CatalogGameData, GameCatalogProvider } from './catalog/provider';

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
export async function listEntries(userId: string): Promise<JournalEntry[]> {
  const docs = await JournalEntryModel.find({ userId, deletedAt: null })
    .sort({ loggedAt: -1, _id: -1 })
    .lean();
  return docs.map(toEntry);
}

/** Creates the entry of a live game that has none. The API adds the logged date and the images. */
export async function createEntry(userId: string, input: JournalEntryInput): Promise<JournalEntry> {
  if (!(await isLiveGame(userId, input.gameId))) {
    throw new ApiError('not_found', `There is no game ${input.gameId}`);
  }
  if (await JournalEntryModel.exists({ userId, gameId: input.gameId, deletedAt: null })) {
    throw duplicateEntry();
  }
  try {
    const doc = await JournalEntryModel.create({
      userId,
      gameId: input.gameId,
      ...writtenFields(input),
      loggedAt: new Date(),
      images: [],
    });
    return toEntry(doc.toObject());
  } catch (error) {
    if (isDuplicateKeyError(error)) throw duplicateEntry();
    throw error;
  }
}

/** In one transaction: the catalogue game in the collection (added when missing) and its entry. */
async function addWithEntry(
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
    const [entry] = await JournalEntryModel.create(
      [{ userId, gameId, ...writtenFields(fields), loggedAt: new Date(), images: [] }],
      { session },
    );
    return { game: toGame(game), entry: toEntry(entry!.toObject()) };
  });
}

/**
 * Writes the entry of a catalogue game, adding the game to the collection first when it is not
 * there. Both happen or neither does. A game already added is used as it is.
 */
export async function createEntryFromCatalog(
  catalog: GameCatalogProvider,
  userId: string,
  { igdbId, ...fields }: CatalogEntryInput,
): Promise<{ game: Game; entry: JournalEntry }> {
  // Asked before the transaction, which must not wait for another server.
  const owned = await GameModel.exists({ userId, igdbId, deletedAt: null });
  const data = owned ? undefined : await fromCatalog(() => catalog.getGame(igdbId));
  try {
    return await addWithEntry(userId, igdbId, data, fields);
  } catch (error) {
    if (!isDuplicateKeyError(error)) throw error;
  }
  // Another request added the game, or wrote its entry, a moment ago: once more with what is there.
  try {
    return await addWithEntry(userId, igdbId, data, fields);
  } catch (error) {
    if (isDuplicateKeyError(error)) throw duplicateEntry();
    throw error;
  }
}

/**
 * Replaces what the player wrote. The id, the game, the logged date, the images and the suggested
 * games stay as they were.
 */
export async function updateEntry(
  userId: string,
  id: string,
  input: WrittenFields,
): Promise<JournalEntry> {
  if (!isObjectId(id)) throw notFound(id);
  const written = writtenFields(input);
  const unset = Object.fromEntries(
    WRITABLE.filter((field) => !(field in written)).map((field) => [field, '']),
  );
  const doc = await JournalEntryModel.findOneAndUpdate(
    { _id: id, userId, deletedAt: null },
    { $set: written, $unset: unset },
    { returnDocument: 'after' },
  ).lean();
  if (!doc) throw notFound(id);
  return toEntry(doc);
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
export async function restoreEntry(userId: string, id: string): Promise<JournalEntry> {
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
    return toEntry(doc);
  } catch (error) {
    if (isDuplicateKeyError(error)) throw duplicateEntry();
    throw error;
  }
}
