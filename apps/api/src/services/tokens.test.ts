import { SignJWT, UnsecuredJWT } from 'jose';
import { ACCESS_TOKEN_TTL_SECONDS, createTokens } from './tokens';

const SECRET = 'a-test-secret-that-is-long-enough-123';
const tokens = createTokens(SECRET);
const claims = { userId: '665f1c2b9a1e4d3f2c1b0a01', sessionId: '665f1c2b9a1e4d3f2c1b0a02' };

/** A token like the API's, with some of its parts changed. */
function forged({
  secret = SECRET,
  alg = 'HS256',
  issuer = 'game-journal-api',
  audience = 'game-journal-web',
  payload = { sid: claims.sessionId } as Record<string, unknown>,
  expiresIn = '15m',
} = {}) {
  return new SignJWT(payload)
    .setProtectedHeader({ alg })
    .setSubject(claims.userId)
    .setIssuer(issuer)
    .setAudience(audience)
    .setIssuedAt()
    .setExpirationTime(expiresIn)
    .sign(new TextEncoder().encode(secret));
}

async function rejects(token: string) {
  await expect(tokens.verifyAccessToken(token)).rejects.toMatchObject({ code: 'unauthorized' });
}

afterEach(() => vi.useRealTimers());

describe('access tokens', () => {
  it('carry the user and the session, and nothing personal', async () => {
    const token = await tokens.signAccessToken(claims);
    expect(await tokens.verifyAccessToken(token)).toEqual(claims);
    const payload = JSON.parse(Buffer.from(token.split('.')[1]!, 'base64url').toString());
    expect(Object.keys(payload).sort()).toEqual(['aud', 'exp', 'iat', 'iss', 'sid', 'sub']);
    expect(payload.exp - payload.iat).toBe(ACCESS_TOKEN_TTL_SECONDS);
    expect(ACCESS_TOKEN_TTL_SECONDS).toBe(900);
  });

  it('expire after 15 minutes (CA 6)', async () => {
    vi.useFakeTimers({ now: new Date('2026-11-28T10:00:00Z') });
    const token = await tokens.signAccessToken(claims);
    vi.setSystemTime(new Date('2026-11-28T10:14:59Z'));
    expect(await tokens.verifyAccessToken(token)).toEqual(claims);
    vi.setSystemTime(new Date('2026-11-28T10:15:01Z'));
    await rejects(token);
  });

  it('reject another signature (CA 6)', async () => {
    await rejects(await forged({ secret: 'another-secret-that-is-long-enough-456' }));
    await rejects(
      await createTokens('another-secret-that-is-long-enough-456').signAccessToken(claims),
    );
  });

  it('reject an unsigned token, alg "none" (CA 6)', async () => {
    const unsigned = new UnsecuredJWT({ sid: claims.sessionId })
      .setSubject(claims.userId)
      .setIssuer('game-journal-api')
      .setAudience('game-journal-web')
      .setIssuedAt()
      .setExpirationTime('15m')
      .encode();
    await rejects(unsigned);
  });

  it('reject another algorithm, even with the right secret (CA 6)', async () => {
    await rejects(await forged({ alg: 'HS512' }));
  });

  it('reject another issuer or audience (CA 6)', async () => {
    await rejects(await forged({ issuer: 'someone-else' }));
    await rejects(await forged({ audience: 'another-app' }));
  });

  it('reject a token without a session (CA 6)', async () => {
    await rejects(await forged({ payload: {} }));
  });

  it('reject anything that is not a token', async () => {
    await rejects('');
    await rejects('not.a.token');
  });
});
