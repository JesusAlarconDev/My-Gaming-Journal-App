import { Schema, model, type Types } from 'mongoose';

/** How long a session lasts without being used. Every renewal counts it again (ADR-004). */
export const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * One signed-in browser. Its `_id` is the `sid` of its access tokens; it only stores hashes of the
 * refresh token, never the token itself.
 */
export interface SessionDoc {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  /** SHA-256 (hex) of the refresh token in use. */
  refreshTokenHash: string;
  /** The one before the last rotation, still accepted for a moment (requests sent at once). */
  previousTokenHash?: string;
  rotatedAt?: Date;
  expiresAt: Date;
  createdAt: Date;
}

const sessionSchema = new Schema<SessionDoc>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    refreshTokenHash: { type: String, required: true },
    previousTokenHash: { type: String },
    rotatedAt: { type: Date },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

sessionSchema.index(
  { refreshTokenHash: 1 },
  { name: 'sessions_refresh_token_unique', unique: true },
);
sessionSchema.index({ previousTokenHash: 1 }, { name: 'sessions_previous_token', sparse: true });
sessionSchema.index({ userId: 1 }, { name: 'sessions_by_user' });
// MongoDB deletes a session once it expires.
sessionSchema.index({ expiresAt: 1 }, { name: 'sessions_expired_ttl', expireAfterSeconds: 0 });

export const SessionModel = model<SessionDoc>('Session', sessionSchema);
