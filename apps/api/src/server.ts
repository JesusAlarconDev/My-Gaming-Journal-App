import { createApp } from './app';
import { connectDatabase } from './config/database';
import { loadEnv } from './config/env';
import { describeStartupError } from './config/startupError';
import { createCloudinaryStorage } from './services/captures/cloudinary/cloudinaryStorage';
import { scheduleCaptureCleanup } from './services/captures/scheduleCleanup';
import { cleanUpCaptures } from './services/captures.service';
import { createIgdbProvider } from './services/catalog/igdb/igdbProvider';

try {
  const env = loadEnv();
  await connectDatabase(env.MONGODB_URI);
  const catalog = createIgdbProvider({
    clientId: env.IGDB_CLIENT_ID,
    clientSecret: env.IGDB_CLIENT_SECRET,
  });
  const captures = createCloudinaryStorage({
    cloudName: env.CLOUDINARY_CLOUD_NAME,
    apiKey: env.CLOUDINARY_API_KEY,
    apiSecret: env.CLOUDINARY_API_SECRET,
    folder: env.CLOUDINARY_FOLDER,
  });
  scheduleCaptureCleanup(() => cleanUpCaptures(captures));
  createApp({ jwtSecret: env.JWT_SECRET, catalog, captures }).listen(env.PORT, () => {
    console.log(`Game Journal API on http://localhost:${env.PORT}/api/v1 (${env.NODE_ENV})`);
  });
} catch (error) {
  console.error(describeStartupError(error));
  process.exit(1);
}
