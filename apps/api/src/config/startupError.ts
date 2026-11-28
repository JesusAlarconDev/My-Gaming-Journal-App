import { EnvError } from './env';

/**
 * What to print when the API or the seed cannot start. Configuration errors already name only the
 * variables; anything else is reported by its kind, so a connection string never reaches the log.
 */
export function describeStartupError(error: unknown): string {
  if (error instanceof EnvError) {
    return `${error.message}. Copy apps/api/.env.example to apps/api/.env and fill it in.`;
  }
  const name = error instanceof Error ? error.name : 'Error';
  if (name.startsWith('Mongo')) {
    return `Could not connect to MongoDB (${name}). Check MONGODB_URI and that your IP is allowed in Atlas (Network Access).`;
  }
  return error instanceof Error ? error.message : name;
}
