import {
  catalogEntryInputSchema,
  journalEntryFieldsSchema,
  journalEntryInputSchema,
} from '@game-journal/contracts';
import { Router } from 'express';
import * as entries from '../controllers/entries.controller';
import { validateBody, validateObjectId } from '../middlewares/validate';
import type { GameCatalogProvider } from '../services/catalog/provider';

export function entryRoutes(catalog: GameCatalogProvider): Router {
  const router = Router();
  const id = validateObjectId('id');
  router.get('/', entries.listEntries);
  router.post('/', validateBody(journalEntryInputSchema), entries.createEntry);
  const fromCatalog = entries.createEntryFromCatalog(catalog);
  router.post('/from-catalog', validateBody(catalogEntryInputSchema), fromCatalog);
  router.put('/:id', id, validateBody(journalEntryFieldsSchema), entries.updateEntry);
  router.delete('/:id', id, entries.removeEntry);
  router.post('/:id/restore', id, entries.restoreEntry);
  return router;
}
