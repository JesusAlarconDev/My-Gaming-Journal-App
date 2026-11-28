import { createApp } from './app';
import { connectDatabase } from './config/database';
import { loadEnv } from './config/env';
import { describeStartupError } from './config/startupError';
import { ensureDefaultUser } from './services/users.service';

try {
  const env = loadEnv();
  await connectDatabase(env.MONGODB_URI);
  await ensureDefaultUser();
  createApp({ corsOrigin: env.CORS_ORIGIN }).listen(env.PORT, () => {
    console.log(`Game Journal API on http://localhost:${env.PORT}/api/v1 (${env.NODE_ENV})`);
  });
} catch (error) {
  console.error(describeStartupError(error));
  process.exit(1);
}
