import { Router } from 'express';
import { bookmarkRoutes } from './bookmarks.routes';
import { entryRoutes } from './entries.routes';
import { gameRoutes } from './games.routes';
import { healthRoutes } from './health.routes';
import { userRoutes } from './users.routes';

/** Everything under `/api/v1`. */
export function apiRoutes(): Router {
  const router = Router();
  router.use(healthRoutes());
  router.use('/users', userRoutes());
  router.use('/games', gameRoutes());
  router.use('/entries', entryRoutes());
  router.use('/bookmarks', bookmarkRoutes());
  return router;
}
