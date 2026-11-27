import { Router } from 'express';
import { healthRoutes } from './health.routes';

/** Everything under `/api/v1`. */
export function apiRoutes(): Router {
  const router = Router();
  router.use(healthRoutes());
  return router;
}
