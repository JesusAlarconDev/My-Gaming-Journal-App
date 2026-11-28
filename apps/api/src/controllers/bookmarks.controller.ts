import type { BookmarkInput, BookmarkLook } from '@game-journal/contracts';
import type { RequestHandler } from 'express';
import * as bookmarks from '../services/bookmarks.service';
import { param } from './params';

export const listBookmarks: RequestHandler = async (req, res) => {
  res.json(await bookmarks.listBookmarks(req.userId));
};

export const addBookmark: RequestHandler = async (req, res) => {
  res.status(201).json(await bookmarks.addBookmark(req.userId, req.body as BookmarkInput));
};

export const updateBookmark: RequestHandler = async (req, res) => {
  const look = req.body as BookmarkLook;
  res.json(await bookmarks.updateBookmark(req.userId, param(req, 'entryId'), look));
};

export const removeBookmark: RequestHandler = async (req, res) => {
  await bookmarks.removeBookmark(req.userId, param(req, 'entryId'));
  res.status(204).end();
};
