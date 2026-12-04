import { EnvError, loadEnv } from './env';

const SECRET_URI = 'mongodb+srv://alex:s3cr3t@cluster0.example.mongodb.net/journal';
const JWT_SECRET = 'k3Yb0ard-cat-very-long-secret-value-0123';
const IGDB = { IGDB_CLIENT_ID: 'client-id-abc', IGDB_CLIENT_SECRET: 'client-secret-xyz' };
const CLOUDINARY = {
  CLOUDINARY_CLOUD_NAME: 'cloud-name-abc',
  CLOUDINARY_API_KEY: 'api-key-123',
  CLOUDINARY_API_SECRET: 'api-secret-xyz',
};
/** Every required variable with a valid value. */
const VALID = { MONGODB_URI: SECRET_URI, JWT_SECRET, ...IGDB, ...CLOUDINARY };
const DEFAULTS = { CLOUDINARY_FOLDER: 'game-journal-dev' };

function failure(source: Record<string, string | undefined>): EnvError {
  try {
    loadEnv(source);
  } catch (error) {
    if (error instanceof EnvError) return error;
    throw error;
  }
  throw new Error('loadEnv did not fail');
}

describe('loadEnv', () => {
  it('reads valid variables', () => {
    expect(loadEnv({ ...VALID, NODE_ENV: 'production', PORT: '8080' })).toEqual({
      ...VALID,
      ...DEFAULTS,
      NODE_ENV: 'production',
      PORT: 8080,
    });
  });

  it('fills in the defaults', () => {
    expect(loadEnv(VALID)).toEqual({
      ...VALID,
      ...DEFAULTS,
      NODE_ENV: 'development',
      PORT: 3000,
    });
  });

  it('ignores variables it no longer uses, such as CORS_ORIGIN in an old .env', () => {
    expect(loadEnv({ ...VALID, CORS_ORIGIN: 'http://localhost:5173' })).toEqual({
      ...VALID,
      ...DEFAULTS,
      NODE_ENV: 'development',
      PORT: 3000,
    });
  });

  it('fails without MONGODB_URI and names it', () => {
    const error = failure({ ...VALID, MONGODB_URI: undefined });
    expect(error.variables).toEqual(['MONGODB_URI']);
    expect(error.message).toContain('MONGODB_URI');
  });

  it('fails with a URI of another scheme without showing it', () => {
    const uri = 'postgres://alex:s3cr3t@db.example.com/journal';
    const error = failure({ ...VALID, MONGODB_URI: uri });
    expect(error.variables).toEqual(['MONGODB_URI']);
    expect(error.message).not.toContain('s3cr3t');
    expect(error.message).not.toContain(uri);
  });

  it('fails with a port that is not a number', () => {
    expect(failure({ ...VALID, PORT: 'eighty' }).variables).toEqual(['PORT']);
  });

  it('fails without JWT_SECRET and names it (CA 13)', () => {
    const error = failure({ ...VALID, JWT_SECRET: undefined });
    expect(error.variables).toEqual(['JWT_SECRET']);
    expect(error.message).toContain('JWT_SECRET');
  });

  it('fails with a JWT_SECRET shorter than 32 characters, without showing it (CA 13)', () => {
    const short = 'short-secret-of-31-characters!!';
    expect(short).toHaveLength(31);
    const error = failure({ ...VALID, JWT_SECRET: short });
    expect(error.variables).toEqual(['JWT_SECRET']);
    expect(error.message).not.toContain(short);
    expect(loadEnv({ ...VALID, JWT_SECRET: `${short}x` }).JWT_SECRET).toHaveLength(32);
  });

  it.each(['IGDB_CLIENT_ID', 'IGDB_CLIENT_SECRET'])(
    'fails when %s is missing or blank, naming it and no value (012 CA 1)',
    (name) => {
      for (const value of [undefined, '', '   ']) {
        const error = failure({ ...VALID, [name]: value });
        expect(error.variables).toEqual([name]);
        expect(error.message).toContain(name);
        expect(error.message).not.toContain(IGDB.IGDB_CLIENT_ID);
        expect(error.message).not.toContain(IGDB.IGDB_CLIENT_SECRET);
      }
    },
  );

  it.each(['CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET'])(
    'fails when %s is missing or blank, naming it and no value (013)',
    (name) => {
      for (const value of [undefined, '', '   ']) {
        const error = failure({ ...VALID, [name]: value });
        expect(error.variables).toEqual([name]);
        expect(error.message).toContain(name);
        for (const secret of Object.values(CLOUDINARY)) {
          expect(error.message).not.toContain(secret);
        }
      }
    },
  );

  it('reads CLOUDINARY_FOLDER and refuses one that would break the address', () => {
    expect(loadEnv({ ...VALID, CLOUDINARY_FOLDER: 'journal/prod_1' }).CLOUDINARY_FOLDER).toBe(
      'journal/prod_1',
    );
    for (const folder of ['', '/journal', 'journal/', 'my journal', 'a?b']) {
      expect(failure({ ...VALID, CLOUDINARY_FOLDER: folder }).variables).toEqual([
        'CLOUDINARY_FOLDER',
      ]);
    }
  });

  it('lists every variable that fails, and no value', () => {
    const error = failure({ NODE_ENV: 'staging', PORT: 'eighty' });
    expect(error.variables.sort()).toEqual([
      'CLOUDINARY_API_KEY',
      'CLOUDINARY_API_SECRET',
      'CLOUDINARY_CLOUD_NAME',
      'IGDB_CLIENT_ID',
      'IGDB_CLIENT_SECRET',
      'JWT_SECRET',
      'MONGODB_URI',
      'NODE_ENV',
      'PORT',
    ]);
    expect(error.message).not.toContain('staging');
    expect(error.message).not.toContain('eighty');
  });
});
