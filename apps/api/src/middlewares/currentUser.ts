import type { RequestHandler } from 'express';
import { defaultUserId } from '../services/users.service';

/**
 * Every request acts for the default player until authentication (011) replaces this middleware.
 * Services and models do not change then: they already receive the id.
 */
export const currentUser: RequestHandler = async (req, _res, next) => {
  req.userId = await defaultUserId();
  next();
};
