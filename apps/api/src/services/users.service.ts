import type { User, UserPreferences } from '@game-journal/contracts';
import { ApiError } from '../errors/ApiError';
import { randomBytes } from 'node:crypto';
import { UserModel, toUser } from '../models/User.model';
import { hashPassword } from './passwords';

/** The name of the user the API creates while there is no authentication: the mock's player. */
export const DEFAULT_DISPLAY_NAME = 'Alex';

let defaultId: Promise<string> | undefined;

/**
 * Until authentication exists (011) the API acts for a single player. When the database has no
 * user at all it creates one; otherwise it uses the oldest. Returns its id.
 */
export async function ensureDefaultUser(): Promise<string> {
  const existing = await UserModel.findOne().sort({ createdAt: 1, _id: 1 }).lean();
  if (existing) return existing._id.toString();
  // Until 011 C5 removes it: an account nobody can sign in to (its password is random).
  const created = await UserModel.create({
    displayName: DEFAULT_DISPLAY_NAME,
    email: 'default@example.com',
    passwordHash: await hashPassword(randomBytes(32).toString('base64url')),
  });
  return created._id.toString();
}

/** The default player's id, looked up once per process. */
export function defaultUserId(): Promise<string> {
  defaultId ??= ensureDefaultUser().catch((error: unknown) => {
    defaultId = undefined;
    throw error;
  });
  return defaultId;
}

/** Forgets the remembered id, for tests that empty the database between cases. */
export function forgetDefaultUser(): void {
  defaultId = undefined;
}

export async function getUser(userId: string): Promise<User> {
  const doc = await UserModel.findById(userId).lean();
  if (!doc) throw new ApiError('not_found', 'The user does not exist');
  return toUser(doc);
}

/** Merges the changes into the saved preferences, like the mock's `updatePreferences`. */
export async function updatePreferences(userId: string, changes: UserPreferences): Promise<User> {
  const set: Record<string, unknown> = {};
  if (changes.locale !== undefined) set['preferences.locale'] = changes.locale;
  if (Object.keys(set).length === 0) return getUser(userId);
  const doc = await UserModel.findByIdAndUpdate(
    userId,
    { $set: set },
    { returnDocument: 'after' },
  ).lean();
  if (!doc) throw new ApiError('not_found', 'The user does not exist');
  return toUser(doc);
}
