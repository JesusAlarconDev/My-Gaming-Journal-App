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
import { inTransaction } from '../models/transaction';
import { ensureDefaultUser } from '../services/users.service';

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

/** The seed command. It never touches a production database. */
export async function runSeed(env: Env): Promise<SeedResult> {
  if (env.NODE_ENV === 'production') {
    throw new Error('The seed never runs with NODE_ENV=production');
  }
  await connectDatabase(env.MONGODB_URI);
  try {
    return await seedSampleData(await ensureDefaultUser());
  } finally {
    await disconnectDatabase();
  }
}
