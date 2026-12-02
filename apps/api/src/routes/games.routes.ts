import { gameCreateInputSchema } from '@game-journal/contracts';
import { Router } from 'express';
import * as games from '../controllers/games.controller';
import { validateBody, validateObjectId } from '../middlewares/validate';
import type { GameCatalogProvider } from '../services/catalog/provider';

export function gameRoutes(catalog: GameCatalogProvider): Router {
  const router = Router();
  const id = validateObjectId('id');
  const { getGame, createGame } = games.gameCatalogController(catalog);
  router.get('/', games.listGames);
  router.post('/', validateBody(gameCreateInputSchema), createGame);
  router.get('/:id', id, getGame);
  router.delete('/:id', id, games.removeGame);
  router.post('/:id/restore', id, games.restoreGame);
  return router;
}
