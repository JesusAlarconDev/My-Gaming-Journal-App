import express, { type Express } from 'express';
import helmet from 'helmet';
import { errorHandler } from './middlewares/errorHandler';
import { notFound } from './middlewares/notFound';
import { apiRoutes } from './routes';

/**
 * Builds the app without connecting or listening, so tests can use it as it is. There is no CORS:
 * the web reaches the API through its own origin (the Vite proxy), and browsers block every other
 * origin.
 */
export function createApp(): Express {
  const app = express();
  app.use(helmet());
  app.use(express.json({ limit: '100kb' }));
  app.use('/api/v1', apiRoutes());
  app.use(notFound);
  app.use(errorHandler);
  return app;
}
