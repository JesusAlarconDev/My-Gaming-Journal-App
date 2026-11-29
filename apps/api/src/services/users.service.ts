import type { User, UserPreferences } from '@game-journal/contracts';
import { ApiError } from '../errors/ApiError';
import { UserModel, toUser } from '../models/User.model';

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
