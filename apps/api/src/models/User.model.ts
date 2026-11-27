import { LOCALES, type Locale, type User } from '@game-journal/contracts';
import { Schema, model, type Types } from 'mongoose';
import { withoutUndefined } from './fields';

export interface UserDoc {
  _id: Types.ObjectId;
  displayName: string;
  avatarUrl?: string;
  preferences?: { locale?: Locale };
  createdAt: Date;
}

const userSchema = new Schema<UserDoc>(
  {
    displayName: { type: String, required: true },
    avatarUrl: { type: String },
    preferences: { locale: { type: String, enum: LOCALES } },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

export const UserModel = model<UserDoc>('User', userSchema);

export function toUser(doc: UserDoc): User {
  return withoutUndefined({
    id: doc._id.toString(),
    displayName: doc.displayName,
    avatarUrl: doc.avatarUrl,
    preferences: doc.preferences?.locale ? { locale: doc.preferences.locale } : {},
    createdAt: doc.createdAt.toISOString(),
  });
}
