import type { RequestHandler } from 'express';
import * as games from '../services/games.service';
import { param } from './params';

export const listGames: RequestHandler = async (req, res) => {
  res.json(await games.listGames(req.userId));
};

export const getGame: RequestHandler = async (req, res) => {
  res.json(await games.getGame(req.userId, param(req, 'id')));
};

/** 201 when the game is new, 200 when a game with that title already existed. */
export const createGame: RequestHandler = async (req, res) => {
  const { title } = req.body as { title: string };
  const { game, created } = await games.createGame(req.userId, title);
  res.status(created ? 201 : 200).json(game);
};

export const removeGame: RequestHandler = async (req, res) => {
  await games.removeGame(req.userId, param(req, 'id'));
  res.status(204).end();
};

export const restoreGame: RequestHandler = async (req, res) => {
  res.json(await games.restoreGame(req.userId, param(req, 'id')));
};
