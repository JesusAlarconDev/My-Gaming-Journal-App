import type { JournalEntryInput } from '@game-journal/contracts';
import type { RequestHandler } from 'express';
import * as entries from '../services/entries.service';
import { param } from './params';

export const listEntries: RequestHandler = async (req, res) => {
  res.json(await entries.listEntries(req.userId));
};

export const createEntry: RequestHandler = async (req, res) => {
  res.status(201).json(await entries.createEntry(req.userId, req.body as JournalEntryInput));
};

export const updateEntry: RequestHandler = async (req, res) => {
  const fields = req.body as Omit<JournalEntryInput, 'gameId'>;
  res.json(await entries.updateEntry(req.userId, param(req, 'id'), fields));
};

export const removeEntry: RequestHandler = async (req, res) => {
  await entries.removeEntry(req.userId, param(req, 'id'));
  res.status(204).end();
};

export const restoreEntry: RequestHandler = async (req, res) => {
  res.json(await entries.restoreEntry(req.userId, param(req, 'id')));
};
