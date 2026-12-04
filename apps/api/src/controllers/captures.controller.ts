import type { RequestHandler } from 'express';
import * as captures from '../services/captures.service';
import { fromStorage } from '../services/captures/fromStorage';
import type { CaptureStorage } from '../services/captures/storage';
import { param } from './params';

/** 201 with the screenshot just kept; the body of the request is the picture itself. */
export function uploadCapture(storage: CaptureStorage): RequestHandler {
  return async (req, res) => {
    const bytes = req.body as Buffer;
    res
      .status(201)
      .json(await fromStorage(() => captures.uploadCapture(storage, req.userId, bytes)));
  };
}

/** The entry as it is without the screenshot. */
export function removeCapture(storage: CaptureStorage): RequestHandler {
  return async (req, res) => {
    const [entryId, captureId] = [param(req, 'id'), param(req, 'captureId')];
    res.json(await captures.removeCapture(storage, req.userId, entryId, captureId));
  };
}
