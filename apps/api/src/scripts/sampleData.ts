import { normalizeTitle } from '@game-journal/contracts';
import { Types } from 'mongoose';
// Temporary exception (spec 009, RF-24): the sample data is the web mock's, so it is not copied
// here. This is the only place the API imports from the web; it goes away with the game provider.
import { MOCK_ENTRIES } from '../../../web/src/services/mock/data/entries';
import { MOCK_GAMES } from '../../../web/src/services/mock/data/games';
import { connectDatabase, disconnectDatabase } from '../config/database';
import type { Env } from '../config/env';
import { BookmarkModel } from '../models/Bookmark.model';
import { GameModel } from '../models/Game.model';
import { JournalEntryModel } from '../models/JournalEntry.model';
import { SessionModel } from '../models/Session.model';
import { inTransaction } from '../models/transaction';
import { UserModel } from '../models/User.model';
import { hashPassword } from '../services/passwords';

/**
 * The development account that holds the sample data. Known on purpose (README, .env.example): the
 * seed never runs in production. The password meets the rules of a new password.
 */
export const DEMO_EMAIL = 'demo@example.com';
export const DEMO_PASSWORD = 'Diario-de-juegos-2026';
export const DEMO_DISPLAY_NAME = 'Alex';

export interface SeedResult {
  games: number;
  entries: number;
}

function optionalDate(value: string | undefined): Date | undefined {
  return value === undefined ? undefined : new Date(value);
}

/**
 * Starts the player over with the sample data: removes all their games, entries and bookmarks
 * (removed ones too) and loads the mock's. Their user and preferences stay, like "Restore sample
 * data" in the mock. Running it twice leaves the same data.
 */
export async function seedSampleData(userId: string): Promise<SeedResult> {
  return inTransaction(async (session) => {
    await BookmarkModel.deleteMany({ userId }, { session });
    await JournalEntryModel.deleteMany({ userId }, { session });
    await GameModel.deleteMany({ userId }, { session });

    const gameIds = new Map<string, Types.ObjectId>();
    const games = MOCK_GAMES.map(({ id, ...game }) => {
      const _id = new Types.ObjectId();
      gameIds.set(id, _id);
      return { ...game, _id, userId, normalizedTitle: normalizeTitle(game.title) };
    });
    await GameModel.insertMany(games, { session });

    const entries = MOCK_ENTRIES.map(
      // The sample's userId is overwritten below by the real player's.
      ({ id, gameId, loggedAt, startedAt, completedAt, ...entry }) => {
        const game = gameIds.get(gameId);
        if (!game) throw new Error(`The sample entry ${id} points to an unknown game ${gameId}`);
        return {
          ...entry,
          userId,
          gameId: game,
          loggedAt: new Date(loggedAt),
          startedAt: optionalDate(startedAt),
          completedAt: optionalDate(completedAt),
        };
      },
    );
    await JournalEntryModel.insertMany(entries, { session });

    return { games: games.length, entries: entries.length };
  });
}

/**
 * Removes the players saved before accounts existed (feature 011): they have no email, nobody can
 * sign in as them, and their data is not carried over. Answers how many there were.
 */
export async function removeAccountlessUsers(): Promise<number> {
  const users = await UserModel.find({ email: { $not: { $type: 'string' } } }, { _id: 1 }).lean();
  const userId = { $in: users.map((user) => user._id) };
  await BookmarkModel.deleteMany({ userId });
  await JournalEntryModel.deleteMany({ userId });
  await GameModel.deleteMany({ userId });
  await SessionModel.deleteMany({ userId });
  await UserModel.deleteMany({ _id: userId });
  return users.length;
}

/**
 * Creates the demo account, or gives it its known password back, and closes its sessions.
 * Its name and preferences stay if it already existed. Answers its id.
 */
export async function ensureDemoAccount(): Promise<string> {
  const passwordHash = await hashPassword(DEMO_PASSWORD);
  const doc = await UserModel.findOneAndUpdate(
    { email: DEMO_EMAIL },
    { $set: { passwordHash }, $setOnInsert: { displayName: DEMO_DISPLAY_NAME } },
    { upsert: true, returnDocument: 'after' },
  ).lean();
  if (!doc) throw new Error('The demo account could not be created');
  await SessionModel.deleteMany({ userId: doc._id });
  return doc._id.toString();
}

/** The seed command. It never touches a production database. */
export async function runSeed(env: Env): Promise<SeedResult> {
  if (env.NODE_ENV === 'production') {
    throw new Error('The seed never runs with NODE_ENV=production');
  }
  await connectDatabase(env.MONGODB_URI);
  try {
    await removeAccountlessUsers();
    return await seedSampleData(await ensureDemoAccount());
  } finally {
    await disconnectDatabase();
  }
}
