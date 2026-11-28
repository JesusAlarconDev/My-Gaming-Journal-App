import { EnvError } from './env';
import { describeStartupError } from './startupError';

describe('describeStartupError', () => {
  it('names the variables that fail and says how to fix them', () => {
    const message = describeStartupError(new EnvError(['MONGODB_URI']));
    expect(message).toContain('MONGODB_URI');
    expect(message).toContain('.env.example');
  });

  it('reports a MongoDB failure by its kind, never with the connection string', () => {
    const error = Object.assign(
      new Error(
        'getaddrinfo ENOTFOUND cluster0.example.mongodb.net for mongodb+srv://alex:s3cr3t@x',
      ),
      { name: 'MongooseServerSelectionError' },
    );
    const message = describeStartupError(error);
    expect(message).toContain('Could not connect to MongoDB (MongooseServerSelectionError)');
    expect(message).not.toContain('s3cr3t');
    expect(message).not.toContain('cluster0');
  });
});
