import { userPreferencesSchema } from '@game-journal/contracts';
import { Router } from 'express';
import * as users from '../controllers/users.controller';
import { currentUser } from '../middlewares/currentUser';
import { validateBody } from '../middlewares/validate';

export function userRoutes(): Router {
  const router = Router();
  router.use(currentUser);
  router.get('/me', users.getMe);
  router.patch('/me/preferences', validateBody(userPreferencesSchema), users.updateMyPreferences);
  return router;
}
