import { createApp } from './app';
import { connectDatabase } from './config/database';
import { loadEnv } from './config/env';
import { describeStartupError } from './config/startupError';

try {
  const env = loadEnv();
  await connectDatabase(env.MONGODB_URI);
  createApp({ jwtSecret: env.JWT_SECRET }).listen(env.PORT, () => {
    console.log(`Game Journal API on http://localhost:${env.PORT}/api/v1 (${env.NODE_ENV})`);
  });
} catch (error) {
  console.error(describeStartupError(error));
  process.exit(1);
}
