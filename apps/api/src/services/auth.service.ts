import { createHash, randomBytes } from 'node:crypto';
import type { ChangePasswordInput, LoginInput, RegisterInput, User } from '@game-journal/contracts';
import { ApiError } from '../errors/ApiError';
import { isDuplicateKeyError } from '../errors/mongoErrors';
import { isObjectId } from '../models/fields';
import { SESSION_TTL_MS, SessionModel } from '../models/Session.model';
import { UserModel, toUser } from '../models/User.model';
import { dummyVerify, hashPassword, verifyPassword } from './passwords';
import type { AccessClaims, Tokens } from './tokens';

/**
 * How long the refresh token before the last rotation is still accepted. Requests sent at the
 * same time (two tabs, several calls) all carry the same cookie; only the first one rotates it.
 */
export const REUSE_GRACE_MS = 30_000;

/** What opening a session gives the browser: the refresh token goes in its cookie. */
export interface OpenedSession {
  accessToken: string;
  refreshToken: string;
  user: User;
}

/** A renewal inside the grace period only gives an access token: the cookie is already new. */
export type Renewal = Omit<OpenedSession, 'refreshToken'> & { refreshToken?: string };

const unauthorized = () => new ApiError('unauthorized', 'Sign in to continue');
const invalidCredentials = () =>
  new ApiError('invalid_credentials', 'The email or the password is not right');

/** 256 random bits: nothing anyone can guess. */
function newRefreshToken(): string {
  return randomBytes(32).toString('base64url');
}

/** The database only keeps this. A fast hash is enough for 256 random bits, and it can be indexed. */
function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

function expiry(from: Date): Date {
  return new Date(from.getTime() + SESSION_TTL_MS);
}

async function userOrNothing(userId: string): Promise<User | undefined> {
  const doc = isObjectId(userId) ? await UserModel.findById(userId).lean() : null;
  return doc ? toUser(doc) : undefined;
}

export type AuthService = ReturnType<typeof createAuthService>;

/** Accounts and sessions (ADR-004). Knows nothing about HTTP: cookies are the controller's job. */
export function createAuthService(tokens: Tokens) {
  const accessTokenFor = (session: {
    _id: { toString(): string };
    userId: { toString(): string };
  }) =>
    tokens.signAccessToken({
      userId: session.userId.toString(),
      sessionId: session._id.toString(),
    });

  async function startSession(user: User): Promise<OpenedSession> {
    const refreshToken = newRefreshToken();
    const session = await SessionModel.create({
      userId: user.id,
      refreshTokenHash: hashToken(refreshToken),
      expiresAt: expiry(new Date()),
    });
    return { accessToken: await accessTokenFor(session), refreshToken, user };
  }

  return {
    startSession,

    async register(input: RegisterInput): Promise<OpenedSession> {
      let user: User;
      try {
        const doc = await UserModel.create({
          email: input.email,
          passwordHash: await hashPassword(input.password),
          displayName: input.displayName,
        });
        user = toUser(doc.toObject());
      } catch (error) {
        if (isDuplicateKeyError(error)) {
          throw new ApiError('email_taken', 'There is already an account with that email');
        }
        throw error;
      }
      return startSession(user);
    },

    async login({ email, password }: LoginInput): Promise<OpenedSession> {
      const doc = await UserModel.findOne({ email }).select('+passwordHash').lean();
      if (!doc) {
        await dummyVerify(password);
        throw invalidCredentials();
      }
      if (!(await verifyPassword(doc.passwordHash, password))) throw invalidCredentials();
      return startSession(toUser(doc));
    },

    /**
     * Swaps a refresh token for a new one (and a new access token). A token that was already
     * swapped means someone else has it: past the grace period, the whole session is closed.
     */
    async refresh(refreshToken: string): Promise<Renewal> {
      const hash = hashToken(refreshToken);
      const now = new Date();
      const next = newRefreshToken();
      const rotated = await SessionModel.findOneAndUpdate(
        { refreshTokenHash: hash, expiresAt: { $gt: now } },
        {
          $set: {
            refreshTokenHash: hashToken(next),
            previousTokenHash: hash,
            rotatedAt: now,
            expiresAt: expiry(now),
          },
        },
        { returnDocument: 'after' },
      ).lean();

      const session =
        rotated ??
        (await SessionModel.findOne({ previousTokenHash: hash, expiresAt: { $gt: now } }).lean());
      if (!session) throw unauthorized();

      const inGrace =
        !rotated &&
        session.rotatedAt !== undefined &&
        now.getTime() - session.rotatedAt.getTime() < REUSE_GRACE_MS;
      if (!rotated && !inGrace) {
        await SessionModel.deleteOne({ _id: session._id });
        throw unauthorized();
      }

      const user = await userOrNothing(session.userId.toString());
      if (!user) {
        await SessionModel.deleteOne({ _id: session._id });
        throw unauthorized();
      }
      const accessToken = await accessTokenFor(session);
      return rotated ? { accessToken, refreshToken: next, user } : { accessToken, user };
    },

    /** Closes the session of that refresh token, if there is one. */
    async logout(refreshToken: string | undefined): Promise<void> {
      if (!refreshToken) return;
      const hash = hashToken(refreshToken);
      await SessionModel.deleteOne({
        $or: [{ refreshTokenHash: hash }, { previousTokenHash: hash }],
      });
    },

    /** Closes every session of the player, this one included. */
    async logoutAll(userId: string): Promise<void> {
      await SessionModel.deleteMany({ userId });
    },

    /**
     * Changes the password and closes every session, this one included, then opens a new one: no
     * token from before keeps working, and this browser stays signed in.
     */
    async changePassword(userId: string, input: ChangePasswordInput): Promise<OpenedSession> {
      const doc = await UserModel.findById(userId).select('+passwordHash').lean();
      if (!doc) throw unauthorized();
      if (!(await verifyPassword(doc.passwordHash, input.currentPassword))) {
        throw invalidCredentials();
      }
      await UserModel.updateOne(
        { _id: doc._id },
        { $set: { passwordHash: await hashPassword(input.newPassword) } },
      );
      await SessionModel.deleteMany({ userId: doc._id });
      return startSession(toUser(doc));
    },

    /** The player and session of a valid access token whose session is still open. */
    async authenticate(accessToken: string): Promise<AccessClaims> {
      const claims = await tokens.verifyAccessToken(accessToken);
      if (!isObjectId(claims.userId) || !isObjectId(claims.sessionId)) throw unauthorized();
      const open = await SessionModel.exists({
        _id: claims.sessionId,
        userId: claims.userId,
        expiresAt: { $gt: new Date() },
      });
      if (!open) throw unauthorized();
      return claims;
    },
  };
}
