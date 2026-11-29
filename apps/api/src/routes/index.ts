import { Router } from 'express';
import { authenticate } from '../middlewares/authenticate';
import type { RateLimits } from '../middlewares/rateLimits';
import type { AuthService } from '../services/auth.service';
import { authRoutes } from './auth.routes';
import { bookmarkRoutes } from './bookmarks.routes';
import { entryRoutes } from './entries.routes';
import { gameRoutes } from './games.routes';
import { healthRoutes } from './health.routes';
import { userRoutes } from './users.routes';

/** Everything under `/api/v1`. Only `health` and the authentication routes work without signing in. */
export function apiRoutes(auth: AuthService, limits: RateLimits): Router {
  const router = Router();
  const signedIn = authenticate(auth);
  router.use(healthRoutes());
  router.use('/auth', authRoutes(auth, limits));
  router.use('/users', signedIn, userRoutes());
  router.use('/games', signedIn, gameRoutes());
  router.use('/entries', signedIn, entryRoutes());
  router.use('/bookmarks', signedIn, bookmarkRoutes());
  return router;
}
