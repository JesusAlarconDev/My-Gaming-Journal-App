import { EnvError, loadEnv } from './env';

const SECRET_URI = 'mongodb+srv://alex:s3cr3t@cluster0.example.mongodb.net/journal';
const JWT_SECRET = 'k3Yb0ard-cat-very-long-secret-value-0123';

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
    expect(
      loadEnv({
        NODE_ENV: 'production',
        PORT: '8080',
        MONGODB_URI: SECRET_URI,
        JWT_SECRET,
      }),
    ).toEqual({
      NODE_ENV: 'production',
      PORT: 8080,
      MONGODB_URI: SECRET_URI,
      JWT_SECRET,
    });
  });

  it('fills in the defaults', () => {
    expect(loadEnv({ MONGODB_URI: 'mongodb://localhost:27017/journal', JWT_SECRET })).toEqual({
      NODE_ENV: 'development',
      PORT: 3000,
      MONGODB_URI: 'mongodb://localhost:27017/journal',
      JWT_SECRET,
    });
  });

  it('ignores variables it no longer uses, such as CORS_ORIGIN in an old .env', () => {
    expect(
      loadEnv({ MONGODB_URI: SECRET_URI, JWT_SECRET, CORS_ORIGIN: 'http://localhost:5173' }),
    ).toEqual({
      NODE_ENV: 'development',
      PORT: 3000,
      MONGODB_URI: SECRET_URI,
      JWT_SECRET,
    });
  });

  it('fails without MONGODB_URI and names it', () => {
    const error = failure({ JWT_SECRET });
    expect(error.variables).toEqual(['MONGODB_URI']);
    expect(error.message).toContain('MONGODB_URI');
  });

  it('fails with a URI of another scheme without showing it', () => {
    const uri = 'postgres://alex:s3cr3t@db.example.com/journal';
    const error = failure({ MONGODB_URI: uri, JWT_SECRET });
    expect(error.variables).toEqual(['MONGODB_URI']);
    expect(error.message).not.toContain('s3cr3t');
    expect(error.message).not.toContain(uri);
  });

  it('fails with a port that is not a number', () => {
    expect(failure({ MONGODB_URI: SECRET_URI, JWT_SECRET, PORT: 'eighty' }).variables).toEqual([
      'PORT',
    ]);
  });

  it('fails without JWT_SECRET and names it (CA 13)', () => {
    const error = failure({ MONGODB_URI: SECRET_URI });
    expect(error.variables).toEqual(['JWT_SECRET']);
    expect(error.message).toContain('JWT_SECRET');
  });

  it('fails with a JWT_SECRET shorter than 32 characters, without showing it (CA 13)', () => {
    const short = 'short-secret-of-31-characters!!';
    expect(short).toHaveLength(31);
    const error = failure({ MONGODB_URI: SECRET_URI, JWT_SECRET: short });
    expect(error.variables).toEqual(['JWT_SECRET']);
    expect(error.message).not.toContain(short);
    expect(loadEnv({ MONGODB_URI: SECRET_URI, JWT_SECRET: `${short}x` }).JWT_SECRET).toHaveLength(
      32,
    );
  });

  it('lists every variable that fails, and no value', () => {
    const error = failure({ NODE_ENV: 'staging', PORT: 'eighty' });
    expect(error.variables.sort()).toEqual(['JWT_SECRET', 'MONGODB_URI', 'NODE_ENV', 'PORT']);
    expect(error.message).not.toContain('staging');
    expect(error.message).not.toContain('eighty');
  });
});
