import { SignJWT, jwtVerify } from 'jose';
import { ApiError } from '../errors/ApiError';

/** How long an access token is valid (ADR-004). The session lives on in the refresh token. */
export const ACCESS_TOKEN_TTL_SECONDS = 15 * 60;

const ALGORITHM = 'HS256';
const ISSUER = 'game-journal-api';
const AUDIENCE = 'game-journal-web';

export interface AccessClaims {
  userId: string;
  sessionId: string;
}

export interface Tokens {
  signAccessToken(claims: AccessClaims): Promise<string>;
  /** The claims of a valid token. Anything else is `unauthorized`, without saying why. */
  verifyAccessToken(token: string): Promise<AccessClaims>;
}

const unauthorized = () => new ApiError('unauthorized', 'Sign in to continue');

/**
 * Signs and checks access tokens with the API's secret. Only HS256 is accepted (never `none`, never
 * another algorithm), and the issuer, audience and expiry are always checked.
 */
export function createTokens(secret: string): Tokens {
  const key = new TextEncoder().encode(secret);

  return {
    signAccessToken: ({ userId, sessionId }) =>
      new SignJWT({ sid: sessionId })
        .setProtectedHeader({ alg: ALGORITHM, typ: 'JWT' })
        .setSubject(userId)
        .setIssuer(ISSUER)
        .setAudience(AUDIENCE)
        .setIssuedAt()
        .setExpirationTime(`${ACCESS_TOKEN_TTL_SECONDS}s`)
        .sign(key),

    verifyAccessToken: async (token) => {
      try {
        const { payload } = await jwtVerify(token, key, {
          algorithms: [ALGORITHM],
          issuer: ISSUER,
          audience: AUDIENCE,
          requiredClaims: ['sub', 'sid', 'exp', 'iat'],
        });
        if (typeof payload.sub !== 'string' || typeof payload.sid !== 'string')
          throw unauthorized();
        return { userId: payload.sub, sessionId: payload.sid };
      } catch {
        throw unauthorized();
      }
    },
  };
}
