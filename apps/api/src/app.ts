import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import { errorHandler } from './middlewares/errorHandler';
import { notFound } from './middlewares/notFound';
import { apiRoutes } from './routes';

export interface AppOptions {
  /** The only origin allowed to call the API from a browser. */
  corsOrigin: string;
}

/** Builds the app without connecting or listening, so tests can use it as it is. */
export function createApp({ corsOrigin }: AppOptions): Express {
  const app = express();
  app.use(helmet());
  app.use(cors({ origin: corsOrigin }));
  app.use(express.json({ limit: '100kb' }));
  app.use('/api/v1', apiRoutes());
  app.use(notFound);
  app.use(errorHandler);
  return app;
}
