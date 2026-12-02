import { Router } from 'express';
import { catalogController } from '../controllers/catalog.controller';
import type { RateLimits } from '../middlewares/rateLimits';
import type { GameCatalogProvider } from '../services/catalog/provider';

/** `/api/v1/catalog`: searching the game catalogue, limited per player. */
export function catalogRoutes(catalog: GameCatalogProvider, limits: RateLimits): Router {
  const router = Router();
  const controller = catalogController(catalog);
  router.use(limits.catalog);
  router.get('/search', controller.search);
  router.get('/:igdbId', controller.getGame);
  return router;
}
