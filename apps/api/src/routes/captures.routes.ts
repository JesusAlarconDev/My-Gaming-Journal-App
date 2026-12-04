import { CAPTURE_MAX_BYTES, CAPTURE_TYPES, type CaptureType } from '@game-journal/contracts';
import express, { Router, type ErrorRequestHandler, type RequestHandler } from 'express';
import * as captures from '../controllers/captures.controller';
import { ApiError } from '../errors/ApiError';
import type { RateLimits } from '../middlewares/rateLimits';
import type { CaptureStorage } from '../services/captures/storage';

const notAPicture = () =>
  new ApiError('unsupported_image', 'Send a JPEG, PNG or WebP picture as the body');

/** Before reading anything: only the three kinds of picture are read at all. */
const pictureType: RequestHandler = (req, _res, next) => {
  const type = req.headers['content-type']?.split(';')[0]?.trim().toLowerCase();
  if (!CAPTURE_TYPES.includes(type as CaptureType)) throw notAPicture();
  next();
};

const picture: RequestHandler[] = [
  express.raw({ type: [...CAPTURE_TYPES], limit: CAPTURE_MAX_BYTES }),
  (req, _res, next) => {
    if (!Buffer.isBuffer(req.body)) throw notAPicture();
    next();
  },
];

/** The body parser's own error says nothing about pictures. */
const tooHeavy: ErrorRequestHandler = (error, _req, _res, next) => {
  const type = (error as { type?: unknown }).type;
  next(
    type === 'entity.too.large'
      ? new ApiError('image_too_large', 'The picture weighs more than 10 MB')
      : error,
  );
};

export function captureRoutes(storage: CaptureStorage, limits: RateLimits): Router {
  const router = Router();
  router.post(
    '/',
    limits.captures,
    pictureType,
    ...picture,
    captures.uploadCapture(storage),
    tooHeavy,
  );
  return router;
}
