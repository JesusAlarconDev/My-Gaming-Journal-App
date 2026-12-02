import type { GameCreateInput } from '@game-journal/contracts';
import type { RequestHandler } from 'express';
import type { GameCatalogProvider } from '../services/catalog/provider';
import * as games from '../services/games.service';
import { param } from './params';

export const listGames: RequestHandler = async (req, res) => {
  res.json(await games.listGames(req.userId));
};

export const removeGame: RequestHandler = async (req, res) => {
  await games.removeGame(req.userId, param(req, 'id'));
  res.status(204).end();
};

export const restoreGame: RequestHandler = async (req, res) => {
  res.json(await games.restoreGame(req.userId, param(req, 'id')));
};

/** The handlers that ask the catalogue. */
export function gameCatalogController(catalog: GameCatalogProvider) {
  const getGame: RequestHandler = async (req, res) => {
    res.json(await games.getGame(catalog, req.userId, param(req, 'id')));
  };

  /**
   * From the catalogue: 201. By title: 201 when the game is new, 200 when the player already had
   * one of their own with that title.
   */
  const createGame: RequestHandler = async (req, res) => {
    const input = req.body as GameCreateInput;
    if ('igdbId' in input) {
      res.status(201).json(await games.addFromCatalog(catalog, req.userId, input.igdbId));
      return;
    }
    const { game, created } = await games.createGame(req.userId, input.title);
    res.status(created ? 201 : 200).json(game);
  };

  return { getGame, createGame };
}
