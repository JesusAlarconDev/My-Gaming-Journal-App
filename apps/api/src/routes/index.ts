import { Router } from 'express';
import { authenticate } from '../middlewares/authenticate';
import type { RateLimits } from '../middlewares/rateLimits';
import type { AuthService } from '../services/auth.service';
import type { CaptureStorage } from '../services/captures/storage';
import type { GameCatalogProvider } from '../services/catalog/provider';
import { authRoutes } from './auth.routes';
import { bookmarkRoutes } from './bookmarks.routes';
import { captureRoutes } from './captures.routes';
import { catalogRoutes } from './catalog.routes';
import { entryRoutes } from './entries.routes';
import { gameRoutes } from './games.routes';
import { healthRoutes } from './health.routes';
import { userRoutes } from './users.routes';

/** Everything under `/api/v1`. Only `health` and the authentication routes work without signing in. */
export function apiRoutes(
  auth: AuthService,
  limits: RateLimits,
  catalog: GameCatalogProvider,
  storage: CaptureStorage,
): Router {
  const router = Router();
  const signedIn = authenticate(auth);
  router.use(healthRoutes());
  router.use('/auth', authRoutes(auth, limits));
  router.use('/users', signedIn, userRoutes());
  router.use('/catalog', signedIn, catalogRoutes(catalog, limits));
  router.use('/games', signedIn, gameRoutes(catalog));
  router.use('/entries', signedIn, entryRoutes(catalog, storage));
  router.use('/captures', signedIn, captureRoutes(storage, limits));
  router.use('/bookmarks', signedIn, bookmarkRoutes());
  return router;
}
