import { EnvError, loadEnv } from './env';

const SECRET_URI = 'mongodb+srv://alex:s3cr3t@cluster0.example.mongodb.net/journal';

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
        CORS_ORIGIN: 'https://journal.example.com',
      }),
    ).toEqual({
      NODE_ENV: 'production',
      PORT: 8080,
      MONGODB_URI: SECRET_URI,
      CORS_ORIGIN: 'https://journal.example.com',
    });
  });

  it('fills in the defaults', () => {
    expect(loadEnv({ MONGODB_URI: 'mongodb://localhost:27017/journal' })).toEqual({
      NODE_ENV: 'development',
      PORT: 3000,
      MONGODB_URI: 'mongodb://localhost:27017/journal',
      CORS_ORIGIN: 'http://localhost:5173',
    });
  });

  it('fails without MONGODB_URI and names it', () => {
    const error = failure({});
    expect(error.variables).toEqual(['MONGODB_URI']);
    expect(error.message).toContain('MONGODB_URI');
  });

  it('fails with a URI of another scheme without showing it', () => {
    const uri = 'postgres://alex:s3cr3t@db.example.com/journal';
    const error = failure({ MONGODB_URI: uri });
    expect(error.variables).toEqual(['MONGODB_URI']);
    expect(error.message).not.toContain('s3cr3t');
    expect(error.message).not.toContain(uri);
  });

  it('fails with a port that is not a number', () => {
    expect(failure({ MONGODB_URI: SECRET_URI, PORT: 'eighty' }).variables).toEqual(['PORT']);
  });

  it('lists every variable that fails, and no value', () => {
    const error = failure({ NODE_ENV: 'staging', CORS_ORIGIN: 'not a url' });
    expect(error.variables.sort()).toEqual(['CORS_ORIGIN', 'MONGODB_URI', 'NODE_ENV']);
    expect(error.message).not.toContain('staging');
    expect(error.message).not.toContain('not a url');
  });
});
