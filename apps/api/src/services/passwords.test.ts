import { dummyVerify, hashPassword, verifyPassword } from './passwords';

const password = 'Cozy-journal';

describe('hashPassword', () => {
  it('uses Argon2id with the OWASP minimum settings (CA 3)', async () => {
    expect(await hashPassword(password)).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);
  });

  it('salts every hash', async () => {
    expect(await hashPassword(password)).not.toBe(await hashPassword(password));
  });

  it('never contains the password', async () => {
    expect(await hashPassword(password)).not.toContain(password);
  });
});

describe('verifyPassword', () => {
  it('accepts the right password and rejects any other', async () => {
    const hash = await hashPassword(password);
    expect(await verifyPassword(hash, password)).toBe(true);
    expect(await verifyPassword(hash, 'cozy-journal')).toBe(false);
    expect(await verifyPassword(hash, '')).toBe(false);
  });

  it('rejects a malformed hash instead of failing', async () => {
    expect(await verifyPassword('not a hash', password)).toBe(false);
  });
});

describe('dummyVerify', () => {
  it('always fails', async () => {
    expect(await dummyVerify(password)).toBe(false);
  });
});
