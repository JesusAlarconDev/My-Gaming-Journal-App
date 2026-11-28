import { bookmarkInputSchema, bookmarkLookSchema } from '@game-journal/contracts';
import { Router } from 'express';
import * as bookmarks from '../controllers/bookmarks.controller';
import { currentUser } from '../middlewares/currentUser';
import { validateBody, validateObjectId } from '../middlewares/validate';

export function bookmarkRoutes(): Router {
  const router = Router();
  const entryId = validateObjectId('entryId');
  router.use(currentUser);
  router.get('/', bookmarks.listBookmarks);
  // The look is checked before the entry, as in the mock: the service checks the entry id.
  router.post('/', validateBody(bookmarkInputSchema), bookmarks.addBookmark);
  router.patch('/:entryId', entryId, validateBody(bookmarkLookSchema), bookmarks.updateBookmark);
  router.delete('/:entryId', entryId, bookmarks.removeBookmark);
  return router;
}
