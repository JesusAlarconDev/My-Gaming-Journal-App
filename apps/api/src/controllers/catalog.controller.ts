import { catalogSearchQuerySchema } from '@game-journal/contracts';
import type { RequestHandler } from 'express';
import { ApiError } from '../errors/ApiError';
import { parse } from '../middlewares/validate';
import * as catalogService from '../services/catalog.service';
import type { GameCatalogProvider } from '../services/catalog/provider';
import { param } from './params';

/** A catalogue id from the address. One that cannot be an id is simply a game that is not there. */
function igdbId(value: string): number {
  if (!/^[1-9]\d{0,9}$/.test(value)) {
    throw new ApiError('not_found', `The catalogue has no game ${value}`);
  }
  return Number(value);
}

export function catalogController(catalog: GameCatalogProvider) {
  const search: RequestHandler = async (req, res) => {
    const { q } = parse(catalogSearchQuerySchema, req.query);
    res.json(await catalogService.searchCatalog(catalog, req.userId, q));
  };

  const getGame: RequestHandler = async (req, res) => {
    const id = igdbId(param(req, 'igdbId'));
    res.json(await catalogService.getCatalogGame(catalog, req.userId, id));
  };

  return { search, getGame };
}
