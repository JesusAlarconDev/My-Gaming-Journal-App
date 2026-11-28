import type { UserPreferences } from '@game-journal/contracts';
import type { RequestHandler } from 'express';
import * as users from '../services/users.service';

export const getMe: RequestHandler = async (req, res) => {
  res.json(await users.getUser(req.userId));
};

export const updateMyPreferences: RequestHandler = async (req, res) => {
  res.json(await users.updatePreferences(req.userId, req.body as UserPreferences));
};
