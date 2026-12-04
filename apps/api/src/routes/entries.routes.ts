import {
  catalogEntryInputSchema,
  journalEntryFieldsSchema,
  journalEntryInputSchema,
} from '@game-journal/contracts';
import { Router } from 'express';
import * as captures from '../controllers/captures.controller';
import * as entries from '../controllers/entries.controller';
import { validateBody, validateObjectId } from '../middlewares/validate';
import type { CaptureStorage } from '../services/captures/storage';
import type { GameCatalogProvider } from '../services/catalog/provider';

export function entryRoutes(catalog: GameCatalogProvider, storage: CaptureStorage): Router {
  const router = Router();
  const id = validateObjectId('id');
  router.get('/', entries.listEntries(storage));
  router.post('/', validateBody(journalEntryInputSchema), entries.createEntry(storage));
  const fromCatalog = entries.createEntryFromCatalog(catalog, storage);
  router.post('/from-catalog', validateBody(catalogEntryInputSchema), fromCatalog);
  router.put('/:id', id, validateBody(journalEntryFieldsSchema), entries.updateEntry(storage));
  router.delete('/:id', id, entries.removeEntry);
  router.post('/:id/restore', id, entries.restoreEntry(storage));
  const captureId = validateObjectId('captureId');
  router.delete('/:id/captures/:captureId', id, captureId, captures.removeCapture(storage));
  return router;
}
