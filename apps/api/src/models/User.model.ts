import { LOCALES, type Locale, type User } from '@game-journal/contracts';
import { Schema, model, type Types } from 'mongoose';
import { withoutUndefined } from './fields';

export interface UserDoc {
  _id: Types.ObjectId;
  /** Normalised (trimmed, lower-cased) and unique. */
  email: string;
  /** Argon2id, in PHC format. Never read unless asked for (`+passwordHash`) and never answered. */
  passwordHash: string;
  displayName: string;
  avatarUrl?: string;
  preferences?: { locale?: Locale };
  createdAt: Date;
}

const userSchema = new Schema<UserDoc>(
  {
    email: { type: String, required: true },
    passwordHash: { type: String, required: true, select: false },
    displayName: { type: String, required: true },
    avatarUrl: { type: String },
    preferences: { locale: { type: String, enum: LOCALES } },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

// Partial, so a user saved before accounts existed (without an email) never collides.
userSchema.index(
  { email: 1 },
  {
    name: 'users_email_unique',
    unique: true,
    partialFilterExpression: { email: { $type: 'string' } },
  },
);

export const UserModel = model<UserDoc>('User', userSchema);

/** What the player sees of their account: never the password hash. */
export function toUser(doc: Omit<UserDoc, 'passwordHash'>): User {
  return withoutUndefined({
    id: doc._id.toString(),
    email: doc.email,
    displayName: doc.displayName,
    avatarUrl: doc.avatarUrl,
    preferences: doc.preferences?.locale ? { locale: doc.preferences.locale } : {},
    createdAt: doc.createdAt.toISOString(),
  });
}
