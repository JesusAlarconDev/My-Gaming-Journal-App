import { loginInputSchema, registerInputSchema } from '@game-journal/contracts';
import { SESSION_TTL_MS, SessionModel } from '../models/Session.model';
import { UserModel } from '../models/User.model';
import { withTestDatabase } from '../test/db';
import { TEST_PASSWORD, insertUser } from '../test/factories';
import { REUSE_GRACE_MS, createAuthService } from './auth.service';
import { createTokens } from './tokens';

withTestDatabase();

const auth = createAuthService(createTokens('a-test-secret-that-is-long-enough-123'));
const password = 'Cozy-journal';

/** What the API receives once the body passed its schema. */
const register = (email = 'alex@example.com') =>
  auth.register(registerInputSchema.parse({ email, password, displayName: 'Alex' }));
const login = (email: string, pass: string) =>
  auth.login(loginInputSchema.parse({ email, password: pass }));

async function code(promise: Promise<unknown>): Promise<string | undefined> {
  try {
    await promise;
  } catch (error) {
    return (error as { code?: string }).code;
  }
  return undefined;
}

/** Only `Date` is faked: MongoDB's driver needs real timers. */
function clockAt(time: number) {
  vi.useFakeTimers({ toFake: ['Date'], now: time });
}

afterEach(() => vi.useRealTimers());

describe('register', () => {
  it('stores the normalised email and only a hash of the password (CA 2, CA 3)', async () => {
    const opened = await auth.register(
      registerInputSchema.parse({ email: '  Alex@Example.com ', password, displayName: 'Alex' }),
    );
    expect(opened.user).toMatchObject({ email: 'alex@example.com', displayName: 'Alex' });
    const doc = await UserModel.findById(opened.user.id).select('+passwordHash').lean();
    expect(doc?.passwordHash).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);
    expect(JSON.stringify(doc)).not.toContain(password);
  });

  it('answers email_taken for an email that already has an account, whatever its case (CA 2)', async () => {
    await register('alex@example.com');
    expect(await code(register(' ALEX@example.COM'))).toBe('email_taken');
    expect(await UserModel.countDocuments()).toBe(1);
  });

  it('opens a session that keeps only a hash of the refresh token (CA 3)', async () => {
    const opened = await register();
    const sessions = await SessionModel.find().lean();
    expect(sessions).toHaveLength(1);
    expect(sessions[0]?.refreshTokenHash).toMatch(/^[a-f\d]{64}$/);
    expect(sessions[0]?.refreshTokenHash).not.toBe(opened.refreshToken);
    expect(JSON.stringify(sessions)).not.toContain(opened.refreshToken);
    expect(Buffer.from(opened.refreshToken, 'base64url')).toHaveLength(32);
  });

  it('lasts seven days', async () => {
    clockAt(Date.parse('2026-11-28T10:00:00Z'));
    await register();
    const session = await SessionModel.findOne().lean();
    expect(session?.expiresAt.getTime()).toBe(Date.parse('2026-11-28T10:00:00Z') + SESSION_TTL_MS);
  });
});

describe('login', () => {
  it('opens a session with the right password', async () => {
    const user = await insertUser({ email: 'robin@example.com' });
    const opened = await login(' Robin@Example.com', TEST_PASSWORD);
    expect(opened.user.id).toBe(user._id.toString());
    expect(await auth.authenticate(opened.accessToken)).toMatchObject({
      userId: user._id.toString(),
    });
  });

  it('answers the same for an unknown email and a wrong password (CA 4)', async () => {
    await insertUser({ email: 'robin@example.com' });
    expect(await code(login('nobody@example.com', TEST_PASSWORD))).toBe('invalid_credentials');
    expect(await code(login('robin@example.com', 'Wrong-password-1'))).toBe('invalid_credentials');
    expect(await SessionModel.countDocuments()).toBe(0);
  });
});

describe('refresh', () => {
  it('swaps the refresh token for a new one (CA 7)', async () => {
    const opened = await register();
    const renewed = await auth.refresh(opened.refreshToken);
    expect(renewed.refreshToken).toBeDefined();
    expect(renewed.refreshToken).not.toBe(opened.refreshToken);
    expect(renewed.user).toEqual(opened.user);
    expect(await auth.authenticate(renewed.accessToken)).toBeDefined();
    // The new one keeps working.
    expect((await auth.refresh(renewed.refreshToken!)).refreshToken).toBeDefined();
  });

  it('counts the seven days again', async () => {
    const start = Date.parse('2026-11-28T10:00:00Z');
    clockAt(start);
    const opened = await register();
    clockAt(start + 6 * 24 * 3600 * 1000);
    await auth.refresh(opened.refreshToken);
    const session = await SessionModel.findOne().lean();
    expect(session?.expiresAt.getTime()).toBe(start + 6 * 24 * 3600 * 1000 + SESSION_TTL_MS);
  });

  it('accepts the previous token for a moment, without rotating again (CA 7)', async () => {
    const start = Date.parse('2026-11-28T10:00:00Z');
    clockAt(start);
    const opened = await register();
    await auth.refresh(opened.refreshToken);
    clockAt(start + REUSE_GRACE_MS - 1000);
    const late = await auth.refresh(opened.refreshToken);
    expect(late.refreshToken).toBeUndefined();
    expect(await auth.authenticate(late.accessToken)).toBeDefined();
    expect(await SessionModel.countDocuments()).toBe(1);
  });

  it('closes the whole session when a used token comes back later (CA 7)', async () => {
    const start = Date.parse('2026-11-28T10:00:00Z');
    clockAt(start);
    const opened = await register();
    const renewed = await auth.refresh(opened.refreshToken);
    clockAt(start + REUSE_GRACE_MS + 1000);
    expect(await code(auth.refresh(opened.refreshToken))).toBe('unauthorized');
    expect(await SessionModel.countDocuments()).toBe(0);
    // Whoever had the new token is out too.
    expect(await code(auth.refresh(renewed.refreshToken!))).toBe('unauthorized');
    expect(await code(auth.authenticate(renewed.accessToken))).toBe('unauthorized');
  });

  it('answers unauthorized for an unknown token or an expired session (CA 7)', async () => {
    expect(await code(auth.refresh('made-up'))).toBe('unauthorized');
    const start = Date.parse('2026-11-28T10:00:00Z');
    clockAt(start);
    const opened = await register();
    clockAt(start + SESSION_TTL_MS + 1000);
    expect(await code(auth.refresh(opened.refreshToken))).toBe('unauthorized');
  });

  it('answers unauthorized when the user no longer exists', async () => {
    const opened = await register();
    await UserModel.deleteMany({});
    expect(await code(auth.refresh(opened.refreshToken))).toBe('unauthorized');
  });
});

describe('closing sessions', () => {
  it('logout closes that session only, and its access token stops working (CA 8)', async () => {
    const first = await register();
    const second = await login('alex@example.com', password);
    await auth.logout(first.refreshToken);
    expect(await code(auth.authenticate(first.accessToken))).toBe('unauthorized');
    expect(await code(auth.refresh(first.refreshToken))).toBe('unauthorized');
    expect(await auth.authenticate(second.accessToken)).toBeDefined();
  });

  it('logout without a token, or with an unknown one, does nothing', async () => {
    await register();
    await auth.logout(undefined);
    await auth.logout('made-up');
    expect(await SessionModel.countDocuments()).toBe(1);
  });

  it('logoutAll closes every session of the player and no one else’s (CA 8)', async () => {
    const first = await register();
    const second = await login('alex@example.com', password);
    const other = await register('robin@example.com');
    await auth.logoutAll(first.user.id);
    expect(await code(auth.authenticate(first.accessToken))).toBe('unauthorized');
    expect(await code(auth.authenticate(second.accessToken))).toBe('unauthorized');
    expect(await auth.authenticate(other.accessToken)).toBeDefined();
  });
});

describe('changePassword', () => {
  const newPassword = 'Another-journal-2';

  it('rejects a wrong current password (CA 9)', async () => {
    const opened = await register();
    expect(
      await code(
        auth.changePassword(opened.user.id, { currentPassword: 'Wrong-one-1', newPassword }),
      ),
    ).toBe('invalid_credentials');
    expect(await auth.authenticate(opened.accessToken)).toBeDefined();
  });

  it('changes it, closes every session and opens a new one (CA 8, CA 9)', async () => {
    const current = await register();
    const elsewhere = await login('alex@example.com', password);
    const changed = await auth.changePassword(current.user.id, {
      currentPassword: password,
      newPassword,
    });
    expect(await code(auth.authenticate(current.accessToken))).toBe('unauthorized');
    expect(await code(auth.authenticate(elsewhere.accessToken))).toBe('unauthorized');
    expect(await code(auth.refresh(elsewhere.refreshToken))).toBe('unauthorized');
    expect(await auth.authenticate(changed.accessToken)).toBeDefined();
    expect(await code(login('alex@example.com', password))).toBe('invalid_credentials');
    expect((await login('alex@example.com', newPassword)).user.id).toBe(current.user.id);
  });
});

describe('authenticate', () => {
  it('rejects a token whose ids are not ids', async () => {
    const tokens = createTokens('a-test-secret-that-is-long-enough-123');
    const token = await tokens.signAccessToken({ userId: 'x', sessionId: 'y' });
    expect(await code(auth.authenticate(token))).toBe('unauthorized');
  });

  it('rejects a token of a session that belongs to someone else', async () => {
    const mine = await register();
    const theirs = await register('robin@example.com');
    const tokens = createTokens('a-test-secret-that-is-long-enough-123');
    const session = await SessionModel.findOne({ userId: theirs.user.id }).lean();
    const token = await tokens.signAccessToken({
      userId: mine.user.id,
      sessionId: session!._id.toString(),
    });
    expect(await code(auth.authenticate(token))).toBe('unauthorized');
  });
});
