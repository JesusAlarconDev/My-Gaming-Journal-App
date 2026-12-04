import type { CatalogEntryInput, JournalEntryInput } from '@game-journal/contracts';
import type { RequestHandler } from 'express';
import type { CaptureStorage } from '../services/captures/storage';
import type { GameCatalogProvider } from '../services/catalog/provider';
import * as entries from '../services/entries.service';
import { param } from './params';

export function listEntries(storage: CaptureStorage): RequestHandler {
  return async (req, res) => {
    res.json(await entries.listEntries(storage, req.userId));
  };
}

export function createEntry(storage: CaptureStorage): RequestHandler {
  return async (req, res) => {
    const input = req.body as JournalEntryInput;
    res.status(201).json(await entries.createEntry(storage, req.userId, input));
  };
}

export function updateEntry(storage: CaptureStorage): RequestHandler {
  return async (req, res) => {
    const fields = req.body as Omit<JournalEntryInput, 'gameId'>;
    res.json(await entries.updateEntry(storage, req.userId, param(req, 'id'), fields));
  };
}

export const removeEntry: RequestHandler = async (req, res) => {
  await entries.removeEntry(req.userId, param(req, 'id'));
  res.status(204).end();
};

export function restoreEntry(storage: CaptureStorage): RequestHandler {
  return async (req, res) => {
    res.json(await entries.restoreEntry(storage, req.userId, param(req, 'id')));
  };
}

/** 201 with the entry and its game, which may have just been added to the collection. */
export function createEntryFromCatalog(
  catalog: GameCatalogProvider,
  storage: CaptureStorage,
): RequestHandler {
  return async (req, res) => {
    const input = req.body as CatalogEntryInput;
    const saved = await entries.createEntryFromCatalog(catalog, storage, req.userId, input);
    res.status(201).json(saved);
  };
}
