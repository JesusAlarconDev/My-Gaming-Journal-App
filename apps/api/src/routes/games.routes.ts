import { gameTitleInputSchema } from '@game-journal/contracts';
import { Router } from 'express';
import * as games from '../controllers/games.controller';
import { currentUser } from '../middlewares/currentUser';
import { validateBody, validateObjectId } from '../middlewares/validate';

export function gameRoutes(): Router {
  const router = Router();
  const id = validateObjectId('id');
  router.use(currentUser);
  router.get('/', games.listGames);
  router.post('/', validateBody(gameTitleInputSchema), games.createGame);
  router.get('/:id', id, games.getGame);
  router.delete('/:id', id, games.removeGame);
  router.post('/:id/restore', id, games.restoreGame);
  return router;
}
