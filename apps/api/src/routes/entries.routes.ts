import { journalEntryFieldsSchema, journalEntryInputSchema } from '@game-journal/contracts';
import { Router } from 'express';
import * as entries from '../controllers/entries.controller';
import { currentUser } from '../middlewares/currentUser';
import { validateBody, validateObjectId } from '../middlewares/validate';

export function entryRoutes(): Router {
  const router = Router();
  const id = validateObjectId('id');
  router.use(currentUser);
  router.get('/', entries.listEntries);
  router.post('/', validateBody(journalEntryInputSchema), entries.createEntry);
  router.put('/:id', id, validateBody(journalEntryFieldsSchema), entries.updateEntry);
  router.delete('/:id', id, entries.removeEntry);
  router.post('/:id/restore', id, entries.restoreEntry);
  return router;
}
