import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  MONGODB_URI: z
    .string()
    .regex(/^mongodb(\+srv)?:\/\//, 'must start with mongodb:// or mongodb+srv://'),
  /** Signs the access tokens (ADR-004). At least 32 characters: 256 bits as random base64url. */
  JWT_SECRET: z.string().min(32, 'must be at least 32 characters'),
  /** The application registered in the Twitch developer console, to reach IGDB (ADR-005). */
  IGDB_CLIENT_ID: z.string().trim().min(1, 'is empty'),
  IGDB_CLIENT_SECRET: z.string().trim().min(1, 'is empty'),
  /** Where the screenshots of the entries are kept (ADR-006). */
  CLOUDINARY_CLOUD_NAME: z.string().trim().min(1, 'is empty'),
  CLOUDINARY_API_KEY: z.string().trim().min(1, 'is empty'),
  CLOUDINARY_API_SECRET: z.string().trim().min(1, 'is empty'),
  /** Keeps each environment's files apart. Part of every file's id, so only safe characters. */
  CLOUDINARY_FOLDER: z
    .string()
    .trim()
    .regex(/^[\w-]+(\/[\w-]+)*$/, 'only letters, numbers, - and _, separated by /')
    .default('game-journal-dev'),
});

export type Env = z.infer<typeof envSchema>;

/** Thrown when the configuration is not valid. Its message names the variables, never their values. */
export class EnvError extends Error {
  constructor(readonly variables: string[]) {
    super(`Invalid or missing environment variables: ${variables.join(', ')}`);
    this.name = 'EnvError';
  }
}

/** Reads and checks the configuration. Without it the API does not start. */
export function loadEnv(source: Record<string, string | undefined> = process.env): Env {
  const result = envSchema.safeParse(source);
  if (result.success) return result.data;
  const variables = [...new Set(result.error.issues.map((issue) => String(issue.path[0])))];
  throw new EnvError(variables);
}
