import { normalizeTitle, type Game, type GameWithDetails } from '@game-journal/contracts';
import { ApiError } from '../errors/ApiError';
import { isDuplicateKeyError } from '../errors/mongoErrors';
import { BookmarkModel } from '../models/Bookmark.model';
import { isObjectId } from '../models/fields';
import {
  GameModel,
  catalogCopy,
  toGame,
  toGameWithDetails,
  type GameDoc,
} from '../models/Game.model';
import { JournalEntryModel } from '../models/JournalEntry.model';
import { inTransaction } from '../models/transaction';
import { fromCatalog } from './catalog/fromCatalog';
import { ProviderUnavailableError, type GameCatalogProvider } from './catalog/provider';

/** How old the copy of a catalogue game can be before its page reads it again. */
export const CATALOG_COPY_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

function notFound(id: string): ApiError {
  return new ApiError('not_found', `There is no game ${id}`);
}

/** The player's live games, in alphabetical order regardless of case and accents. */
export async function listGames(userId: string): Promise<Game[]> {
  const docs = await GameModel.find({ userId, deletedAt: null }, { details: 0 })
    .sort({ normalizedTitle: 1, _id: 1 })
    .lean();
  return docs.map(toGame);
}

/** The copy read again from the catalogue, or the one there is when that is not possible. */
async function refreshed(doc: GameDoc, catalog: GameCatalogProvider): Promise<GameDoc> {
  const readAt = doc.catalogFetchedAt?.getTime() ?? 0;
  if (!doc.igdbId || Date.now() - readAt <= CATALOG_COPY_MAX_AGE_MS) return doc;
  let data;
  try {
    data = await catalog.getGame(doc.igdbId);
  } catch (error) {
    if (error instanceof ProviderUnavailableError) return doc;
    throw error;
  }
  if (!data) return doc;
  const copy = catalogCopy(data);
  // What the catalogue no longer says is removed from the copy too.
  const gone = (['coverUrl', 'releaseYear'] as const).filter((field) => !(field in copy));
  const updated = await GameModel.findOneAndUpdate(
    { _id: doc._id, userId: doc.userId, deletedAt: null },
    { $set: copy, $unset: Object.fromEntries(gone.map((field) => [field, ''])) },
    { returnDocument: 'after' },
  ).lean();
  return updated ?? doc;
}

/** A game with its page. A catalogue game whose copy is old is brought up to date first. */
export async function getGame(
  catalog: GameCatalogProvider,
  userId: string,
  id: string,
): Promise<GameWithDetails> {
  const doc = isObjectId(id)
    ? await GameModel.findOne({ _id: id, userId, deletedAt: null }).lean()
    : null;
  if (!doc) throw notFound(id);
  return toGameWithDetails(await refreshed(doc, catalog));
}

/** The player's own live game with that title; catalogue games do not count. */
async function liveOwnGame(userId: string, normalizedTitle: string): Promise<Game | null> {
  const doc = await GameModel.findOne({
    userId,
    normalizedTitle,
    igdbId: null,
    deletedAt: null,
  }).lean();
  return doc ? toGame(doc) : null;
}

/**
 * Creates a game of the player's own with an already clean title. When one of their own games has
 * the same title (ignoring case, accents and spaces) that game comes back and nothing is created.
 */
export async function createGame(
  userId: string,
  title: string,
): Promise<{ game: Game; created: boolean }> {
  const normalizedTitle = normalizeTitle(title);
  const existing = await liveOwnGame(userId, normalizedTitle);
  if (existing) return { game: existing, created: false };
  try {
    const doc = await GameModel.create({ userId, title, normalizedTitle });
    return { game: toGame(doc.toObject()), created: true };
  } catch (error) {
    // Another request created it a moment ago.
    if (!isDuplicateKeyError(error)) throw error;
    const winner = await liveOwnGame(userId, normalizedTitle);
    if (!winner) throw error;
    return { game: winner, created: false };
  }
}

function alreadyInCollection(): ApiError {
  return new ApiError('duplicate_game', 'The game is already in the collection');
}

/** Adds a catalogue game to the collection, keeping a copy of its page. */
export async function addFromCatalog(
  catalog: GameCatalogProvider,
  userId: string,
  igdbId: number,
): Promise<Game> {
  if (await GameModel.exists({ userId, igdbId, deletedAt: null })) throw alreadyInCollection();
  const data = await fromCatalog(() => catalog.getGame(igdbId));
  if (!data) throw new ApiError('not_found', `The catalogue has no game ${igdbId}`);
  try {
    const doc = await GameModel.create({ userId, ...catalogCopy(data) });
    return toGame(doc.toObject());
  } catch (error) {
    if (isDuplicateKeyError(error)) throw alreadyInCollection();
    throw error;
  }
}

/** Removes a game together with its entry (which can come back with it) and that entry's bookmark. */
export async function removeGame(userId: string, id: string): Promise<void> {
  if (!isObjectId(id)) throw notFound(id);
  await inTransaction(async (session) => {
    const now = new Date();
    const game = await GameModel.findOneAndUpdate(
      { _id: id, userId, deletedAt: null },
      { $set: { deletedAt: now } },
      { session },
    );
    if (!game) throw notFound(id);
    const entry = await JournalEntryModel.findOneAndUpdate(
      { userId, gameId: id, deletedAt: null },
      { $set: { deletedAt: now, deletedWithGame: true } },
      { session },
    );
    if (entry) await BookmarkModel.deleteOne({ userId, entryId: entry._id }, { session });
  });
}

/** Brings back a removed game and the entry removed with it, exactly as they were. */
export async function restoreGame(userId: string, id: string): Promise<Game> {
  if (!isObjectId(id)) throw notFound(id);
  const taken = () =>
    new ApiError('duplicate_game', 'There is already a game that takes its place');
  try {
    return await inTransaction(async (session) => {
      const removed = await GameModel.findOne({ _id: id, userId, deletedAt: { $ne: null } }, null, {
        session,
      }).lean();
      if (!removed) throw new ApiError('not_found', `There is nothing to restore for ${id}`);
      // A catalogue game clashes with itself added again; one of the player's own, with a title.
      const clash = await GameModel.exists({
        userId,
        deletedAt: null,
        ...(removed.igdbId
          ? { igdbId: removed.igdbId }
          : { normalizedTitle: removed.normalizedTitle, igdbId: null }),
      }).session(session);
      if (clash) throw taken();
      const game = await GameModel.findOneAndUpdate(
        { _id: id },
        { $set: { deletedAt: null } },
        { session, returnDocument: 'after' },
      ).lean();
      await JournalEntryModel.updateOne(
        { userId, gameId: id, deletedWithGame: true, deletedAt: { $ne: null } },
        { $set: { deletedAt: null, deletedWithGame: false } },
        { session },
      );
      if (!game) throw new ApiError('not_found', `There is nothing to restore for ${id}`);
      return toGame(game);
    });
  } catch (error) {
    if (isDuplicateKeyError(error)) throw taken();
    throw error;
  }
}
