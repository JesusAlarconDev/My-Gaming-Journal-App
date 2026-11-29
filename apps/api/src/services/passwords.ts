import { randomBytes } from 'node:crypto';
import argon2 from 'argon2';

/** Argon2id with OWASP's minimum settings: 19 MiB, 2 passes, 1 lane. The hash records them. */
const OPTIONS = { type: argon2.argon2id, memoryCost: 19_456, timeCost: 2, parallelism: 1 } as const;

/** The hash to store, in PHC format (`$argon2id$v=19$m=19456,t=2,p=1$<salt>$<hash>`), with its own salt. */
export function hashPassword(password: string): Promise<string> {
  return argon2.hash(password, OPTIONS);
}

/** Compares in constant time. A malformed hash never matches. */
export async function verifyPassword(hash: string, password: string): Promise<boolean> {
  try {
    return await argon2.verify(hash, password);
  } catch {
    return false;
  }
}

let dummyHash: Promise<string> | undefined;

/**
 * Takes as long as checking a real password and always fails, so signing in with an email that
 * has no account is no faster than with a wrong password.
 */
export async function dummyVerify(password: string): Promise<false> {
  dummyHash ??= hashPassword(randomBytes(32).toString('base64url'));
  await verifyPassword(await dummyHash, password);
  return false;
}
